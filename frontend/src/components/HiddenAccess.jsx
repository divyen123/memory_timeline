import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Eye, EyeOff, KeyRound, LoaderCircle, LockKeyholeOpen } from "lucide-react";
import { AlbumDialog } from "./AlbumDialog";
import { JournalTitle } from "./JournalPage";
import { createHidePinValue, hasStoredHidePin, isFourDigitHidePin, verifyHidePinValue } from "../pinPrivacy";
import { saveSettings } from "../settings";
import { updateAppearanceSettings } from "../services/api";

function useAttemptLimit(limit, minutes){
  const failures = useRef(0);
  const [until, setUntil] = useState(0);
  const [remaining, setRemaining] = useState(0);

  useEffect(()=>{
    if(!until){ return; }
    const tick = ()=>{
      const seconds = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setRemaining(seconds);
      if(!seconds){ setUntil(0); }
    };
    const timer = window.setInterval(tick, 1000);
    return ()=>window.clearInterval(timer);
  }, [until]);

  const fail = (limited = false)=>{
    failures.current++;
    if(limited || failures.current >= limit){
      failures.current = 0;
      setUntil(Date.now() + minutes * 60000);
      setRemaining(minutes * 60);
    }
  };
  const time = Math.floor(remaining / 60) + ":" + String(remaining % 60).padStart(2, "0");
  return {fail, locked:remaining > 0, time};
}

function PinField({label, value, onChange, disabled, inputRef, invalid, next}){
  const [cursor, setCursor] = useState(0);
  return (
    <label className="hidden-code">
      <span>{label}</span>
      <span className="hidden-digits">
        <input type="password" inputMode="numeric" pattern="[0-9]*" maxLength={4} autoComplete="one-time-code"
          value={value} ref={inputRef} aria-invalid={invalid} disabled={disabled} enterKeyHint={next ? "next" : "go"}
          onKeyDown={event=>{
            if(next && event.key === "Enter" && value.length === 4){
              event.preventDefault();
              next.current.focus();
            }
          }}
          onFocus={event=>event.currentTarget.setSelectionRange(value.length, value.length)}
          onSelect={event=>setCursor(event.currentTarget.selectionStart)}
          onChange={event=>{
            const digits = event.target.value.replace(/\D/g, "").slice(0,4);
            onChange(digits);
            setCursor(digits.length);
          }} />
        {[0,1,2,3].map(index=>(
          <i key={index} aria-hidden="true" data-filled={index < value.length}
            data-current={index === Math.min(3, cursor)} />
        ))}
      </span>
    </label>
  );
}

function LockArtwork({progress}){
  return (
    <div className="hidden-art" aria-hidden="true" style={{"--pin-progress":progress}}>
      <span className="hidden-snapshot" /><span className="hidden-snapshot" />
      <svg viewBox="0 0 164 190" fill="none">
        <defs>
          <linearGradient id="hidden-chrome" x1="30" x2="138" y1="54" y2="58" gradientUnits="userSpaceOnUse">
            <stop stopColor="#ad9dea"/><stop offset=".12" stopColor="#fffaff"/>
            <stop offset=".23" stopColor="#d4c0fa"/><stop offset=".46" stopColor="#f4efff"/>
            <stop offset=".65" stopColor="#b1a3ee"/><stop offset=".82" stopColor="#fff"/>
            <stop offset="1" stopColor="#c29ccd"/>
          </linearGradient>
          <linearGradient id="hidden-enamel" x1="12" x2="154" y1="64" y2="173" gradientUnits="userSpaceOnUse">
            <stop stopColor="#e6dcff"/><stop offset=".32" stopColor="#b7aff9"/>
            <stop offset=".66" stopColor="#d5afff"/><stop offset="1" stopColor="#ffbad6"/>
          </linearGradient>
          <linearGradient id="hidden-lip" x1="0" x2="0" y1="70" y2="184" gradientUnits="userSpaceOnUse">
            <stop stopColor="white"/><stop offset=".65" stopColor="#b194ec"/><stop offset="1" stopColor="#9b629a"/>
          </linearGradient>
          <radialGradient id="hidden-shine" cx=".16" cy=".02" r=".93">
            <stop stopColor="white" stopOpacity=".78"/><stop offset="1" stopColor="white" stopOpacity="0"/>
          </radialGradient>
        </defs>
        <g className="hidden-shackle" strokeWidth="19">
          <path d="M41 87V60a41 41 0 0 1 82 0v27" stroke="#8274ba" strokeWidth="23"/>
          <path d="M41 85V57a41 41 0 0 1 82 0v28" stroke="url(#hidden-chrome)"/>
          <path d="M35 79V56a47 47 0 0 1 94 0v23" stroke="#fff" strokeOpacity=".65" strokeWidth="2.2"/>
        </g>
        <rect x="10" y="68" width="144" height="116" rx="31" fill="url(#hidden-lip)"/>
        <rect x="11" y="67" width="142" height="111" rx="30" fill="url(#hidden-enamel)" stroke="#fff2ff" strokeWidth="2"/>
        <rect x="14" y="69" width="136" height="105" rx="28" fill="url(#hidden-shine)"/>
        <path d="M17 102Q14 73 46 72H117" stroke="white" strokeOpacity=".68" strokeWidth="3" strokeLinecap="round"/>
        <path d="M90 124a15 15 0 1 0-16 0l-5 18q-1 4 4 4h18q5 0 4-4Z" fill="#38285f" stroke="#f0dfff" strokeWidth="2"/>
        <path d="M68 111a14 14 0 0 1 28 0q-14-17-28 0" fill="#251752"/>
      </svg>
      <i /><i /><i /><i />
    </div>
  );
}

export default function HiddenAccess({settings, deviceProfile, onUnlock}){
  const navigate = useNavigate();
  const saved = hasStoredHidePin(settings.hidePasswordValue);
  const [pin, setPin] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const first = useRef(null);
  const second = useRef(null);
  const passwordRef = useRef(null);
  const attempts = useAttemptLimit(5, 5);
  const approvals = useAttemptLimit(3, 10);

  const submit = async event=>{
    event.preventDefault();
    if(busy || attempts.locked || verifying){ return; }
    if(!isFourDigitHidePin(pin)){
      setError("Enter all four digits.");
      first.current.focus();
      return;
    }
    if(!saved){
      if(confirmation !== pin){
        setError("The PINs don’t match. Enter the same four digits.");
        setConfirmation("");
        second.current.focus();
        return;
      }
      setVerifying(true);
      setError("");
      return;
    }
    setBusy(true);
    try{
      if(await verifyHidePinValue(pin, settings.hidePasswordValue)){
        onUnlock(settings.hidePasswordValue);
        return;
      }
      attempts.fail();
      setPin("");
      setError("Incorrect PIN. Please try again.");
      window.requestAnimationFrame(()=>first.current?.focus());
    }finally{ setBusy(false); }
  };

  const close = ()=>{
    if(busy){ return; }
    setVerifying(false);
    setPassword("");
    setVisible(false);
    setError("");
  };
  const save = async event=>{
    event.preventDefault();
    if(!password || saved || busy || approvals.locked){ return; }
    setBusy(true);
    setError("");
    try{
      const hidePasswordValue = await createHidePinValue(pin);
      const next = {hidePasswordEnabled:true, hidePasswordType:"pin", hidePasswordValue};
      const {data} = await updateAppearanceSettings(deviceProfile, next, password);
      const returned = data.settings?.hidePasswordValue;
      const updated = saveSettings({...settings, ...data.settings, ...next,
        hidePasswordValue:hasStoredHidePin(returned) ? returned : hidePasswordValue}, deviceProfile);
      onUnlock(updated.hidePasswordValue);
    }catch(err){
      const status = err.response?.status;
      if(status === 400 || status === 401 || status === 429){ approvals.fail(status === 429); }
      setError(err.response?.data?.message || "Couldn’t save your PIN. Please try again.");
      setPassword("");
      setVisible(false);
      window.requestAnimationFrame(()=>passwordRef.current?.focus());
    }finally{ setBusy(false); }
  };

  return (
    <div className="hidden-entry" data-setup={!saved}>
      <LockArtwork progress={pin.length} />
      <JournalTitle>Hidden <em>images</em></JournalTitle>
      <p>{saved ? "Enter your four-digit PIN to view your hidden images." : "Create a four-digit PIN for your hidden images."}</p>
      <form onSubmit={submit} className="hidden-pin-form">
        <PinField inputRef={first} next={saved ? null : second} label={saved ? "4-digit PIN" : "New PIN"} value={pin}
          onChange={digits=>{ setPin(digits); setError(""); }} invalid={!!error && saved}
          disabled={busy || attempts.locked} />
        {!saved && <PinField inputRef={second} label="Confirm PIN" value={confirmation}
          onChange={digits=>{ setConfirmation(digits); setError(""); }} invalid={!!error && !verifying}
          disabled={busy} />}
        {attempts.locked ? <p className="hidden-error">Too many attempts. Try again in {attempts.time}.</p>
          : !verifying && error && <p className="hidden-error" role="alert">{error}</p>}
        <button type="submit" className="journal-new" disabled={busy || attempts.locked}>
          {busy && !verifying ? <><LoaderCircle className="hidden-spinner" />Checking…</>
            : saved ? <><LockKeyholeOpen />Unlock</> : <>Continue<ArrowRight /></>}
        </button>
      </form>
      <button type="button" className="hidden-back" onClick={()=>navigate("/timeline")}>
        <ArrowLeft />Back to memories
      </button>
      {verifying && (
        <AlbumDialog title="Confirm your password" className="hidden-password-dialog" nameInput={passwordRef}
          onClose={close} saving={busy}>
          <p>Enter your application password to save your new PIN.</p>
          <form onSubmit={save}>
            <div className="hidden-password">
              <KeyRound />
              <input ref={passwordRef} type={visible ? "text" : "password"} autoComplete="current-password"
                aria-label="Application password" placeholder="Application password" value={password}
                disabled={busy || approvals.locked} onChange={event=>{ setPassword(event.target.value); setError(""); }} />
              <button type="button" aria-label={visible ? "Hide password" : "Show password"} onClick={()=>setVisible(!visible)}>
                {visible ? <EyeOff /> : <Eye />}
              </button>
            </div>
            {approvals.locked ? <p className="hidden-error">Too many attempts. Try again in {approvals.time}.</p>
              : error && <p className="hidden-error" role="alert">{error}</p>}
            <div className="album-dialog-actions">
              <button type="button" disabled={busy} onClick={close}>Cancel</button>
              <button type="submit" className="album-save-button" disabled={!password || busy || approvals.locked}>
                {busy ? "Saving…" : "Save PIN"}
              </button>
            </div>
          </form>
        </AlbumDialog>
      )}
    </div>
  );
}

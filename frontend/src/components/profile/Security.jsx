import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { EyeOff, KeyRound } from "lucide-react";
import { updateAppearanceSettings, updatePassword } from "../../services/api";
import { clearAuthenticatedUser } from "../../auth";
import { passwordRules } from "../../authValidation";
import { createHidePinValue, hasStoredHidePin, isFourDigitHidePin } from "../../pinPrivacy";
import { loadSettings, saveSettings } from "../../settings";
import { ProfileDialog, SecretField } from "./ProfileDialog";

const pinProps = {autoComplete:"off", inputMode:"numeric", maxLength:4, pattern:"[0-9]{4}",
  onInput:event=>{ event.target.value = event.target.value.replace(/\D/g,""); }};

export default function Security({device, settings, notify, attempts, setAttempts}){
  const navigate = useNavigate();
  const [dialog, setDialog] = useState("");
  const [pending, setPending] = useState("");
  const {lockedUntil} = attempts;
  const focus = useRef(null);
  const hasPin = hasStoredHidePin(settings.hidePasswordValue);
  const locked = Boolean(lockedUntil);
  useEffect(()=>{
    if(!lockedUntil){ return; }
    const timer = setTimeout(()=>setAttempts({count:0, lockedUntil:0}), Math.max(0, lockedUntil - Date.now()));
    return ()=>clearTimeout(timer);
  }, [lockedUntil, setAttempts]);
  const close = ()=>{ setDialog(""); setPending(""); };

  const password = async form=>{
    const newPassword = form.get("newPassword");
    if(!passwordRules.every(rule=>rule.test(newPassword))){ throw new Error("Include all four password requirements."); }
    if(newPassword !== form.get("confirmPassword")){ throw new Error("Passwords do not match."); }
    await updatePassword({currentPassword:form.get("currentPassword"), newPassword});
    clearAuthenticatedUser();
    navigate("/", {replace:true, state:{passwordChanged:true}});
  };
  const prepare = form=>{
    const pin = form.get("pin");
    if(!isFourDigitHidePin(pin)){ throw new Error("Use a four-digit PIN."); }
    if(pin !== form.get("repeatPin")){ throw new Error("PINs do not match."); }
    setPending(pin);
    setDialog("verify");
  };
  const confirm = async form=>{
    if(locked || !pending){ return; }
    const pin = {hidePasswordEnabled:true, hidePasswordType:"pin", hidePasswordValue:await createHidePinValue(pending)};
    try{
      const {data} = await updateAppearanceSettings(device, pin, form.get("appPassword"));
      const value = data.settings?.hidePasswordValue;
      saveSettings({...loadSettings(device), ...pin, hidePasswordValue:hasStoredHidePin(value) ? value : pin.hidePasswordValue}, device);
      setAttempts({count:0, lockedUntil:0});
      close();
      notify(hasPin ? "Hiding PIN updated" : "Hiding PIN saved");
    }catch(err){
      const status = err.response?.status;
      const count = attempts.count + 1;
      if(status === 429 || ([400,401].includes(status) && count >= 3)){
        setAttempts({count:0, lockedUntil:Date.now() + 600000});
        close();
        return;
      }
      if([400,401].includes(status)){ setAttempts({count, lockedUntil:0}); }
      throw err;
    }
  };
  return (
    <div className="pf-panel pf-stack">
      <h2>Security</h2>
      <div className="pf-row">
        <div><h3><KeyRound/>Password</h3><p>Changing your password signs you out on every device.</p></div>
        <button className="pf-button" onClick={()=>setDialog("password")}>Change password</button>
      </div>
      <div className="pf-row">
        <div><h3><EyeOff/>Hidden Images PIN</h3>
          <p>{hasPin ? "Your four-digit PIN is set." : "Set a four-digit PIN to protect hidden images."}</p>
          {locked && <p role="alert">Too many password attempts. Try again after {new Date(lockedUntil).toLocaleTimeString()}.</p>}
        </div>
        <button className="pf-button" disabled={locked} onClick={()=>setDialog("pin")}>{hasPin ? "Update PIN" : "Set PIN"}</button>
      </div>
      {dialog === "password" && (
        <ProfileDialog title="Change password" confirm="Change password" onClose={close} onConfirm={password} inputRef={focus}>
          <SecretField name="currentPassword" label="Current password" inputRef={focus} autoComplete="current-password"/>
          <SecretField name="newPassword" label="New password" autoComplete="new-password"/>
          <p>Use at least 10 characters with uppercase and lowercase letters and a number.</p>
          <SecretField name="confirmPassword" label="Confirm password" autoComplete="new-password"/>
          <p>You’ll need to log in again on all devices.</p>
        </ProfileDialog>
      )}
      {dialog === "pin" && (
        <ProfileDialog title="Hidden Images PIN" confirm="Continue" onClose={close} onConfirm={prepare} inputRef={focus}>
          <p>Choose four digits. You’ll confirm with your account password.</p>
          <SecretField name="pin" inputRef={focus} label={hasPin ? "New PIN" : "Enter PIN"} {...pinProps}/>
          <SecretField name="repeatPin" label="Confirm PIN" {...pinProps}/>
        </ProfileDialog>
      )}
      {dialog === "verify" && (
        <ProfileDialog title="Confirm application password" confirm={hasPin ? "Update PIN" : "Save hiding PIN"}
          onClose={close} onConfirm={confirm} inputRef={focus}>
          <p>Enter your password to save your Hidden Images PIN.</p>
          <SecretField name="appPassword" inputRef={focus} label="Application password" autoComplete="current-password"/>
        </ProfileDialog>
      )}
    </div>
  );
}

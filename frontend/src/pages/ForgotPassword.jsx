import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, CircleCheck, Mail } from "lucide-react";
import AuthStage from "../components/AuthStage";
import { AuthMessage, AuthSubmit, Field, PasswordFields } from "../components/AuthControls";
import { emailError, validateReset } from "../authValidation";
import { requestResetCode, resetPassword } from "../services/api";
import { getApiErrorMessage } from "../services/apiError";
import "./ForgotPassword.css";

function RecoveryLetter(){
  return (
    <svg className="recovery-letter" viewBox="0 0 130 92" aria-hidden="true">
      <defs>
        <linearGradient id="letter-edge" x2="1" y2="1">
          <stop stopColor="#c0c0ff" />
          <stop offset="1" stopColor="#ffc4e2" />
        </linearGradient>
      </defs>
      <g stroke="url(#letter-edge)" strokeWidth="2.2" strokeLinejoin="round">
        <path fill="#453668" d="M29 40L61 16Q65 13 69 16L101 40V76Q101 82 95 82H35Q29 82 29 76Z" />
        <g className="recovery-note">
          <rect x="38" y="19" width="54" height="50" rx="5" fill="#fff8ef" stroke="none" />
          <path d="M65 50C61 46 53 41 53 35C53 29 61 26 65 33C69 26 77 29 77 35C77 41 69 46 65 50Z" fill="#f48daa" stroke="none" />
        </g>
        <path fill="#57457f" d="M29 40L65 64L101 40V76Q101 82 95 82H35Q29 82 29 76Z" />
        <path fill="#433768" d="M31 80L60 60Q65 56 70 60L99 80Q98 82 94 82H36Q32 82 31 80Z" />
      </g>
      <path fill="#eed7ff" d="M19 17Q20 25 26 26Q20 27 19 35Q18 27 12 26Q18 25 19 17 M107 7Q108 17 115 18Q108 19 107 29Q106 19 99 18Q106 17 107 7 M117 47Q118 53 122 54Q118 55 117 61Q116 55 112 54Q116 53 117 47" />
    </svg>
  );
}

function CodeField({code, onChange, onResend, resending, busy, error, inputRef}){
  const [position, setPosition] = useState(0);
  return (
    <div className="auth-field">
      <label className="auth-label" htmlFor="verification-code">Verification code</label>
      <div className="recovery-code">
        {Array.from({length:6}, (_, index)=>(
          <span key={index} aria-hidden="true" data-active={index === Math.min(position, code.length, 5)}
            data-filled={index < code.length} />
        ))}
        <input id="verification-code" ref={inputRef} name="code" type="text" inputMode="numeric"
          autoComplete="one-time-code" required disabled={busy} maxLength={6} value={code}
          aria-invalid={Boolean(error)} aria-describedby={error ? "code-error" : undefined}
          onSelect={event=>setPosition(event.target.selectionStart)}
          onChange={event=>{
            const digits = event.target.value.replace(/\D/g, "");
            setPosition(Math.min(event.target.selectionStart, digits.length));
            onChange(digits);
          }}
          onPaste={event=>{
            const digits = event.clipboardData.getData("text").replace(/[\s-]/g, "");
            if(/^\d{6}$/.test(digits)){
              event.preventDefault();
              setPosition(digits.length);
              onChange(digits);
            }
          }} />
      </div>
      <button type="button" className="auth-link" onClick={onResend} disabled={busy}>
        {resending ? "Requesting…" : "Get new code"}
      </button>
      {error && <p className="auth-error" id="code-error" role="alert">{error}</p>}
    </div>
  );
}

export default function ForgotPassword(){
  const navigate = useNavigate();
  const {state} = useLocation();
  const [email, setEmail] = useState(()=>typeof state?.recoveryEmail === "string" ? state.recoveryEmail : "");
  const [step, setStep] = useState("request");
  const [pending, setPending] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [devCode, setDevCode] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [attempted, setAttempted] = useState(false);
  const codeRef = useRef(null);
  const headingRef = useRef(null);
  const requesting = step === "request";
  const busy = Boolean(pending);
  const errors = validateReset({code, password, confirmPassword});
  const invalidEmail = emailError(email);

  useEffect(()=>{
    if(step === "request"){
      headingRef.current?.focus({preventScroll:true});
    }
    if(step === "done"){
      const timer = window.setTimeout(()=>{
        navigate("/", {replace:true, state:{recoveryEmail:email}});
      }, 1200);
      return ()=>window.clearTimeout(timer);
    }
  }, [step, email, navigate]);

  useEffect(()=>{
    if(step === "reset" && !pending){
      codeRef.current?.focus();
    }
  }, [step, pending]);

  function leaveReset(nextStep){
    setPassword("");
    setConfirmPassword("");
    setCode("");
    setDevCode("");
    setFeedback(null);
    setAttempted(false);
    setStep(nextStep);
  }

  async function requestCode(){
    if(busy){ return; }
    setFeedback(null);
    setPending(requesting ? "request" : "resend");
    try{
      const {data} = await requestResetCode({email:email.trim()});
      setEmail(email.trim());
      setDevCode(data.devCode || "");
      setCode("");
      setAttempted(false);
      if(!requesting){
        setFeedback({message:"New code requested. Use the latest code.", isNotice:true});
      }
      setStep("reset");
    }
    catch(error){
      setFeedback({message:getApiErrorMessage(error, "Could not request a code. Please try again.")});
    }
    finally{
      setPending(null);
    }
  }

  async function submit(event){
    event.preventDefault();
    if(busy){ return; }
    setAttempted(true);
    const firstError = requesting ? invalidEmail && "email" : Object.keys(errors)[0];
    if(firstError){
      event.currentTarget.elements.namedItem(firstError).focus();
      return;
    }
    if(requesting){
      return requestCode();
    }

    setPending("reset");
    setFeedback(null);
    try{
      await resetPassword({email, code, password});
      leaveReset("done");
    }
    catch(error){
      setFeedback({message:getApiErrorMessage(error, "Could not reset your password. Please try again.")});
    }
    finally{
      setPending(null);
    }
  }

  const submitLabel = requesting
    ? (busy ? "Requesting code…" : "Request code")
    : (pending === "reset" ? "Resetting password…" : "Reset password");

  return (
    <div className="auth-page">
      <AuthStage>
        {step === "done" ? (
          <section className="auth-panel recovery-success" role="status">
            <CircleCheck size={52} strokeWidth={1.4} aria-hidden="true" />
            <header>
              <h2>Password updated</h2>
              <p>Returning to login…</p>
            </header>
          </section>
        ) : (
          <form key={step} className="auth-panel recovery-panel" onSubmit={submit} onChange={()=>setFeedback(null)}
            aria-labelledby="recovery-heading" noValidate>
            <header>
              {requesting && <RecoveryLetter />}
              <h2 id="recovery-heading" ref={headingRef} tabIndex={-1}>
                {requesting ? "Forgot password?" : "Reset password"}
              </h2>
              {requesting ? (
                <p>Enter your account email to request a six-digit verification code.</p>
              ) : (
                <div className="recovery-address">
                  <Mail size={16} aria-hidden="true" />
                  <span>{email}</span>
                  <button className="auth-link" type="button" disabled={busy} aria-label="Change email"
                    onClick={()=>leaveReset("request")}>Change</button>
                </div>
              )}
            </header>
            <AuthMessage message={feedback?.message} isNotice={feedback?.isNotice} />
            {requesting ? (
              <Field name="email" label="Email" value={email} autoComplete="email"
                placeholder="you@example.com" onChange={setEmail} disabled={busy}
                error={attempted && invalidEmail} />
            ) : (
              <>
                {devCode && <p className="recovery-dev" role="status">Development code <strong>{devCode}</strong></p>}
                <CodeField code={code} onChange={setCode} inputRef={codeRef}
                  busy={busy} resending={pending === "resend"} onResend={requestCode}
                  error={attempted && errors.code} />
                <PasswordFields newPassword label="New password"
                  password={password} setPassword={setPassword}
                  confirmPassword={confirmPassword} setConfirmPassword={setConfirmPassword}
                  errors={errors} attempted={attempted} busy={busy} />
              </>
            )}
            <AuthSubmit status={busy ? "loading" : "idle"}>{submitLabel}</AuthSubmit>
            <div className="auth-divider" aria-hidden="true"><i /></div>
            <p className="auth-switch">
              <button className="auth-link recovery-return" type="button" disabled={busy}
                onClick={()=>navigate("/", {replace:true, state:{recoveryEmail:email.trim()}})}>
                <ArrowLeft size={17} aria-hidden="true" /> Back to login
              </button>
            </p>
          </form>
        )}
      </AuthStage>
    </div>
  );
}

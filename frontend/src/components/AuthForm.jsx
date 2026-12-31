import { useState } from "react";
import { validateCredentials } from "../authValidation";
import { AuthMessage, AuthSubmit, Field, PasswordFields } from "./AuthControls";

export default function AuthForm({registering, headingRef, email, onEmailChange, message, isNotice, status, onSubmit, onSwitch, onForgotPassword}){
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [attempted, setAttempted] = useState(false);
  const busy = status !== "idle";
  const errors = validateCredentials({email, password, confirmPassword}, registering);

  function submit(event){
    event.preventDefault();
    if(busy){ return; }
    setAttempted(true);
    const firstError = Object.keys(errors)[0];
    if(firstError){
      event.currentTarget.elements.namedItem(firstError).focus();
      return;
    }
    onSubmit(password);
  }

  const buttonLabel = status === "success" ? "Logged in"
    : status === "loading" ? (registering ? "Creating account…" : "Logging in…")
    : registering ? "Create account" : "Log in";

  return (
    <form className="auth-panel" onSubmit={submit} aria-labelledby="auth-heading" noValidate>
      <header>
        <h2 id="auth-heading" ref={headingRef} tabIndex={-1}>{registering ? "Create an account" : "Welcome back"}</h2>
        <p>{registering ? "Save your first memory today." : "Log in to revisit your memories."}</p>
      </header>
      <AuthMessage message={message} isNotice={isNotice} />
      <Field name="email" label="Email" placeholder="you@example.com" autoComplete="email"
        value={email} onChange={onEmailChange} error={attempted && errors.email} disabled={busy} />
      <PasswordFields newPassword={registering} onForgotPassword={onForgotPassword}
        password={password} setPassword={setPassword}
        confirmPassword={confirmPassword} setConfirmPassword={setConfirmPassword}
        errors={errors} attempted={attempted} busy={busy} />
      <AuthSubmit status={status}>{buttonLabel}</AuthSubmit>
      <div className="auth-divider" aria-hidden="true"><i /></div>
      <p className="auth-switch">
        {registering ? "Already have an account?" : "Don’t have an account?"}{" "}
        <button type="button" className="auth-link" onClick={onSwitch} disabled={busy}>
          {registering ? "Log in" : "Register"}
        </button>
      </p>
    </form>
  );
}

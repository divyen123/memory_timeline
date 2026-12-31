import { useState } from "react";
import { ArrowRight, Check, CircleAlert, CircleCheck, Eye, EyeOff, LoaderCircle, LockKeyhole, Mail } from "lucide-react";
import { passwordRules } from "../authValidation";

export function Field({name, label, placeholder, value, onChange, onBlur, autoComplete, error, disabled, action, children}){
  const [visible, setVisible] = useState(false);
  const isEmail = name === "email";
  const Icon = isEmail ? Mail : LockKeyhole;
  const ToggleIcon = visible ? EyeOff : Eye;
  const id = "auth-" + name;
  const descriptions = [error && id + "-error", children && "password-rules"].filter(Boolean).join(" ");

  return (
    <div className="auth-field">
      <label className="auth-label" htmlFor={id}>{label}</label>
      <div className="auth-input">
        <Icon size={19} strokeWidth={1.65} aria-hidden="true" />
        <input id={id} name={name} type={isEmail ? "email" : visible ? "text" : "password"}
          autoComplete={autoComplete} autoCapitalize="none" spellCheck={false}
          placeholder={placeholder} value={value} onChange={event=>onChange(event.target.value)} onBlur={onBlur}
          aria-invalid={Boolean(error)} aria-describedby={descriptions || undefined}
          required disabled={disabled} />
        {!isEmail && (
          <button type="button" className="auth-eye" disabled={disabled}
            aria-label={(visible ? "Hide " : "Show ") + (name === "password" ? "password" : "password confirmation")}
            onClick={()=>setVisible(shown=>!shown)}>
            <ToggleIcon size={19} strokeWidth={1.65} aria-hidden="true" />
          </button>
        )}
      </div>
      {action}
      {children}
      {error && <p id={id + "-error"} className="auth-error" role="alert">{error}</p>}
    </div>
  );
}

export function AuthMessage({message, isNotice}){
  if(!message){ return null; }
  return (
    <p className="auth-message" role={isNotice ? "status" : "alert"}>
      {isNotice ? <CircleCheck size={18} aria-hidden="true" /> : <CircleAlert size={18} aria-hidden="true" />}
      {message}
    </p>
  );
}

export function AuthSubmit({status, children}){
  const ButtonIcon = status === "loading" ? LoaderCircle : status === "success" ? Check : ArrowRight;
  return (
    <button type="submit" className="auth-submit" data-status={status} disabled={status !== "idle"} aria-live="polite">
      {children}
      <ButtonIcon size={19} aria-hidden="true" />
    </button>
  );
}

export function PasswordFields({
  password, setPassword, confirmPassword, setConfirmPassword, errors, attempted, busy,
  newPassword, label = "Password", onForgotPassword
}){
  const [confirmed, setConfirmed] = useState(false);
  return (
    <>
      <Field name="password" label={label} autoComplete={newPassword ? "new-password" : "current-password"}
        placeholder={newPassword ? "Create a password" : "Enter your password"}
        value={password} onChange={setPassword} error={attempted && errors.password} disabled={busy}
        action={!newPassword && (
          <button type="button" className="auth-link" disabled={busy} onClick={onForgotPassword}>Forgot password?</button>
        )}>
        {newPassword && (
          <ul id="password-rules" className="auth-rules" aria-label="Password requirements">
            {passwordRules.map(({test, label})=>{
              const met = test(password);
              return (
                <li key={label} data-met={met}>
                  <span>{met && <Check size={11} strokeWidth={3} aria-label="Met" />}</span>
                  {label}
                </li>
              );
            })}
          </ul>
        )}
      </Field>
      {newPassword && (
        <Field name="confirmPassword" label="Confirm password" autoComplete="new-password"
          placeholder="Repeat password" value={confirmPassword} onChange={setConfirmPassword}
          onBlur={()=>setConfirmed(Boolean(confirmPassword))}
          error={(attempted || confirmed) && errors.confirmPassword} disabled={busy} />
      )}
    </>
  );
}

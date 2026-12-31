import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { AlbumDialog } from "../AlbumDialog";
import { getApiErrorMessage } from "../../services/apiError";

export function SecretField({label, inputRef, ...props}){
  const [visible, setVisible] = useState(false);
  return (
    <div className="pf-field">
      <label htmlFor={props.name}>{label}</label>
      <div className="pf-secret">
        <input ref={inputRef} id={props.name} type={visible ? "text" : "password"} required {...props}/>
        <button type="button" aria-label={(visible ? "Hide " : "Show ") + label.toLowerCase()}
          onClick={()=>setVisible(!visible)}>{visible ? <EyeOff/> : <Eye/>}</button>
      </div>
    </div>
  );
}

export function ProfileDialog({title, confirm, danger, onConfirm, onClose, children, inputRef, disabled}){
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async event=>{
    event.preventDefault();
    if(busy || disabled){ return; }
    setError("");
    setBusy(true);
    try{
      await onConfirm(new FormData(event.currentTarget));
    }catch(err){
      setError(getApiErrorMessage(err, err.message || "Please try again."));
    }finally{ setBusy(false); }
  };
  return (
    <AlbumDialog className="pf-dialog" title={title} nameInput={inputRef} saving={busy} onClose={onClose}>
      <form onSubmit={submit}>
        <fieldset disabled={busy} className="pf-stack">{children}</fieldset>
        {error && <p role="alert">{error}</p>}
        <div className="pf-actions">
          <button className="pf-button" type="button" onClick={onClose} disabled={busy}>Cancel</button>
          <button className={"pf-button " + (danger ? "pf-danger" : "pf-primary")} disabled={busy || disabled}>
            {busy ? "Working…" : confirm}
          </button>
        </div>
      </form>
    </AlbumDialog>
  );
}

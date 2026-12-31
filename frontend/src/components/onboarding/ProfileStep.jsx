import { useRef, useState } from "react";
import { Cake, Camera, UserRound } from "lucide-react";
import { updateProfile } from "../../services/api";
import { getApiErrorMessage } from "../../services/apiError";
import { AuthMessage, AuthSubmit } from "../AuthControls";
import { compressFirstProfilePhoto } from "./profilePhoto";
import { ProfilePrint } from "./TourPreviews";

export default function ProfileStep({email, onSaved}){
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [photo, setPhoto] = useState("");
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const [attempted, setAttempted] = useState(false);
  const fileInput = useRef(null);
  const busy = Boolean(pending);
  const ageValid = /^\d+$/.test(age) && Number(age) >= 1 && Number(age) <= 120;

  async function addPhoto(event){
    const file = event.target.files?.[0];
    event.target.value = "";
    if(!file || busy){ return; }
    setError("");
    setPending("photo");
    try{
      setPhoto(await compressFirstProfilePhoto(file));
    }
    catch(err){
      setError(err.message || "Could not prepare that photo.");
    }
    finally{
      setPending("");
    }
  }

  async function submit(event){
    event.preventDefault();
    if(busy){ return; }
    setAttempted(true);
    setError("");
    if(!name.trim() || !ageValid){
      event.currentTarget.elements.namedItem(!name.trim() ? "name" : "age").focus();
      return;
    }
    setPending("profile");
    try{
      const {data} = await updateProfile({email, name:name.trim(), age:Number(age), profilePhoto:photo});
      onSaved({name:data?.name || name.trim(), photo});
    }
    catch(err){
      setPending("");
      setError(getApiErrorMessage(err, "Could not save your profile. Please try again."));
    }
  }

  return (
    <>
      <ProfilePrint name={name} photo={photo} />
      <form className="auth-panel journey-profile" aria-labelledby="journey-title" onSubmit={submit} noValidate>
        <header>
          <h1 id="journey-title" tabIndex={-1}>Set up your profile</h1>
          <p>Add your name and age. A photo is optional.</p>
        </header>
        <div className="journey-photo">
          <button className="photo-upload" type="button" onClick={()=>fileInput.current?.click()} disabled={busy}>
            {photo ? <img src={photo} alt="" /> : <Camera size={21} aria-hidden="true" />}
            {photo ? "Change photo" : "Upload photo"}
          </button>
          {photo && (
            <button type="button" className="auth-link" disabled={busy}
              onClick={()=>{ setPhoto(""); setError(""); }}>Remove</button>
          )}
          <input type="file" ref={fileInput} accept="image/jpeg,image/png,image/webp"
            hidden aria-label="Profile photo" onChange={addPhoto} />
        </div>
        <div className="auth-field">
          <label className="auth-label" htmlFor="profile-name">Name</label>
          <div className="auth-input">
            <UserRound size={19} aria-hidden="true" />
            <input id="profile-name" name="name" value={name} onChange={e=>setName(e.target.value)}
              placeholder="Your name" autoComplete="name" required disabled={busy}
              aria-invalid={attempted && !name.trim()} aria-describedby={!name.trim() && attempted ? "name-error" : undefined} />
          </div>
          {attempted && !name.trim() && <p className="auth-error" id="name-error" role="alert">Enter your name.</p>}
        </div>
        <div className="auth-field">
          <label className="auth-label" htmlFor="profile-age">Age</label>
          <div className="auth-input">
            <Cake size={19} aria-hidden="true" />
            <input id="profile-age" name="age" value={age} onChange={e=>setAge(e.target.value)}
              placeholder="Your age" inputMode="numeric" required disabled={busy}
              aria-invalid={attempted && !ageValid} aria-describedby={!ageValid && attempted ? "age-error" : undefined} />
          </div>
          {attempted && !ageValid && <p className="auth-error" id="age-error" role="alert">Enter a whole number from 1 to 120.</p>}
        </div>
        <AuthMessage message={error} />
        <AuthSubmit status={busy ? "loading" : "idle"}>
          {pending === "photo" ? "Preparing photo…" : pending === "profile" ? "Saving…" : "Save profile"}
        </AuthSubmit>
      </form>
    </>
  );
}

import { useLayoutEffect, useRef, useState } from "react";
import { Archive, ArrowLeft, ArrowRight, Bell, CalendarDays, Check, Heart, Images, PenLine } from "lucide-react";
import { completeOnboarding } from "../../services/api";
import { getApiErrorMessage } from "../../services/apiError";
import { AuthMessage, AuthSubmit } from "../AuthControls";
import ProfileStep from "./ProfileStep";
import { TourPreview, ProfilePrint, ViewPreview } from "./TourPreviews";
import "../AuthStage.css";
import "./Onboarding.css";

const steps = [
  {
    id:"welcome", label:"Welcome", icon:Heart,
    title:"Your memories,", accent:"all in one place.",
    copy:"Keep photos, dates and stories together. Tap the center photo to read the story behind it."
  },
  {
    id:"create", label:"Create", icon:PenLine,
    title:"Every photo", accent:"has a story.",
    copy:"Give a moment a title, add a date and write down what happened. Try renaming this sample photo."
  },
  {
    id:"reminders", label:"Reminders", icon:Bell,
    title:"Remember the", accent:"special days.",
    copy:"Set reminders for birthdays, anniversaries and other dates you care about. Try the reminder switch on this sample."
  },
  {
    id:"calendar", label:"Calendar", icon:CalendarDays,
    title:"Go back to", accent:"a favorite day.",
    copy:"Browse your calendar to find a memory by date. Use the arrows to jump between months with photos."
  },
  {
    id:"export", label:"Export", icon:Archive,
    title:"Keep a copy", accent:"of your stories.",
    copy:"Export all your memories, filter them or pick a few by hand. Try selecting the sample photos."
  },
  {
    id:"timeline", label:"Timeline", icon:Images,
    title:"Find your", accent:"favorites.",
    copy:"Your timeline brings each moment back in date order. Tap the hearts to mark the memories you love."
  }
];

function Progress({index, go}){
  return (
    <nav className="journey-progress" aria-label="Tour progress">
      <svg viewBox="0 0 1200 100" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="tour-arc">
            <stop stopColor="#b9bcff" stopOpacity="0" />
            <stop offset=".12" stopColor="#b9bcff" />
            <stop offset=".5" stopColor="#ffe7ff" />
            <stop offset=".88" stopColor="#ffbcdc" />
            <stop offset="1" stopColor="#ffbcdc" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M0 100 Q600 -100 1200 100" stroke="url(#tour-arc)" fill="none" vectorEffect="non-scaling-stroke" />
      </svg>
      {steps.map(({id, label}, i)=>(
        <button type="button" key={id} className="journey-stop" style={{"--rise":((i - 2.5) / 3) ** 2}}
          aria-label={"Go to " + label} aria-current={index === i ? "step" : undefined}
          disabled={i >= index} onClick={()=>go(i)}>
          <span>{i < index && <Check size={12} strokeWidth={3} aria-hidden="true" />}</span>
          <b>{label}</b>
        </button>
      ))}
    </nav>
  );
}

function TourCard({index, go}){
  const {label, title, accent, copy, icon:Icon} = steps[index];
  const last = index === steps.length - 1;
  return (
    <section className="auth-panel journey-card">
      <div className="journey-copy" key={label}>
        <div className="journey-tag">
          <Icon size={18} aria-hidden="true" />{label}
          <span aria-label={`Step ${index + 1} of ${steps.length}`}>0{index + 1} / 0{steps.length}</span>
        </div>
        <h1 id="journey-title" tabIndex={-1}>{title} <em>{accent}</em></h1>
        <p>{copy}</p>
      </div>
      <div className="journey-actions">
        {index > 0 && (
          <button type="button" className="journey-back" aria-label="Back" onClick={()=>go(index - 1)}>
            <ArrowLeft size={21} aria-hidden="true" />
          </button>
        )}
        <button className="auth-submit" type="button" onClick={()=>go(index + 1)}>
          {last ? "Set up profile" : "Next"} <ArrowRight size={19} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}

function ClosingCard({profile, onComplete, onContinue, choosingView}){
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event){
    event.preventDefault();
    if(!choosingView){ onContinue(); return; }
    if(saving){ return; }
    setSaving(true);
    setError("");
    try{
      await completeOnboarding();
      onComplete();
    }
    catch(err){
      setError(getApiErrorMessage(err, "Could not finish setup. Please try again."));
      setSaving(false);
    }
  }

  return (
    <form className="auth-panel journey-card" onSubmit={submit}>
      <div className="journey-copy">
        {choosingView ? (
          <>
            <div className="journey-tag"><Images size={18} aria-hidden="true" />Memory view</div>
            <h1 id="journey-title" tabIndex={-1}>Make it <em>yours.</em></h1>
            <p>Preview the three layouts here. To set the one you see first, choose <strong>Default memory view</strong> in Settings.</p>
          </>
        ) : (
          <>
            <div className="journey-tag"><Heart size={18} aria-hidden="true" />Profile saved</div>
            <h1 id="journey-title" tabIndex={-1}>Welcome, <em>{profile.name}!</em></h1>
            <p>Your timeline is ready. Start with a photo and a story. You can share a memory or hide it behind a PIN.</p>
          </>
        )}
      </div>
      <AuthMessage message={error} />
      <AuthSubmit status={saving ? "loading" : "idle"}>
        {saving ? "Opening…" : choosingView ? "Open timeline" : "Continue"}
      </AuthSubmit>
    </form>
  );
}

export default function OnboardingFlow({email, onComplete}){
  const [index, setIndex] = useState(0);
  const [profile, setProfile] = useState(null);
  const dialog = useRef(null);
  const touch = useRef(null);
  const touring = index < steps.length;
  const editing = index === steps.length;
  const choosingView = index === steps.length + 2;

  function go(target){
    setIndex(Math.max(0, Math.min(steps.length, target)));
  }

  useLayoutEffect(()=>{
    dialog.current.scrollTop = 0;
    dialog.current.querySelector("#journey-title")?.focus({preventScroll:true});
  }, [index]);

  function onKey(event){
    if(!touring || event.altKey || event.metaKey || event.ctrlKey || event.target.matches("input")){ return; }
    if(event.key === "ArrowRight" && index < steps.length - 1){ go(index + 1); }
    if(event.key === "ArrowLeft"){ go(index - 1); }
  }

  function startSwipe(event){
    touch.current = touring && event.touches.length === 1 && !event.target.closest("input")
      ? event.touches[0] : null;
  }

  function endSwipe(event){
    if(!touch.current){ return; }
    const dx = event.changedTouches[0].clientX - touch.current.clientX;
    const dy = event.changedTouches[0].clientY - touch.current.clientY;
    touch.current = null;
    if(Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.5){
      go(Math.min(steps.length - 1, index + (dx < 0 ? 1 : -1)));
    }
  }

  return (
    <div ref={dialog} className="mt-onboarding-overlay auth-page" role="dialog" aria-modal="true"
      aria-labelledby="journey-title" onKeyDown={onKey} onTouchStart={startSwipe} onTouchEnd={endSwipe}>
      <div className="journey auth-stage">
        <div className="journey-header">
          <div className="journey-logo"><Heart aria-hidden="true" />Memory <em>Timeline</em></div>
          {touring && (
            <button type="button" className="journey-skip" onClick={()=>go(steps.length)}>
              Skip tour <ArrowRight size={16} aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="journey-stage">
          {touring ? (
            <>
              <TourPreview id={steps[index].id} key={steps[index].id} />
              <TourCard index={index} go={go} />
            </>
          ) : editing ? (
            <ProfileStep email={email} onSaved={value=>{ setProfile(value); setIndex(steps.length + 1); }} />
          ) : (
            <>
              {choosingView ? <ViewPreview /> : <ProfilePrint {...profile} />}
              <ClosingCard key={index} profile={profile} choosingView={choosingView}
                onContinue={()=>setIndex(steps.length + 2)} onComplete={onComplete} />
            </>
          )}
        </div>
        {touring && <Progress index={index} go={go} />}
      </div>
    </div>
  );
}

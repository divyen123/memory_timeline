import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeft, Bell, Check, ChevronRight, Database, LayoutGrid, Monitor, Palette,
  RotateCcw, ShieldCheck, Smartphone, UserRound
} from "lucide-react";
import PageTransition from "../components/PageTransition";
import { JournalPage, JournalTitle, LibraryHeader } from "../components/JournalPage";
import useAutoDismissMessage from "../components/useAutoDismissMessage";
import ProfileOverview from "../components/profile/ProfileOverview";
import { Appearance, TimelinePreferences } from "../components/profile/Appearance";
import Notifications from "../components/profile/Notifications";
import Security from "../components/profile/Security";
import ProfileData from "../components/profile/ProfileData";
import { ProfileDialog } from "../components/profile/ProfileDialog";
import { updateAppearanceSettings } from "../services/api";
import { defaultSettings, loadSettings, normalizeSettings, previewSettings, saveSettings, SETTINGS_UPDATED_EVENT } from "../settings";
import { preferencesOnly } from "../profilePreferences";
import "./Profile.css";

const sections = [
  {id:"profile", label:"My profile", icon:UserRound},
  {id:"appearance", label:"Appearance", icon:Palette},
  {id:"timeline", label:"Timeline", icon:LayoutGrid},
  {id:"notifications", label:"Notifications", icon:Bell},
  {id:"security", label:"Security", icon:ShieldCheck},
  {id:"data", label:"Data & account", icon:Database}
];

export default function Profile({device, onLogout}){
  const navigate = useNavigate();
  const {hash} = useLocation();
  const active = sections.find(section=>"#" + section.id === hash) || sections[0];
  const [saved, setSaved] = useState(()=>loadSettings(device));
  const [draft, setDraft] = useState({});
  const [saving, setSaving] = useState(false);
  const [reset, setReset] = useState(false);
  const [message, notify] = useState("");
  const [attempts, setAttempts] = useState({count:0, lockedUntil:0});
  const settings = useMemo(()=>normalizeSettings({...saved, ...draft}), [saved, draft]);
  const dirty = Object.keys(draft).some(key=>settings[key] !== saved[key]);
  const dark = settings.defaultTheme === "dark";
  const mobile = device === "mobile";
  const preferences = ["appearance","timeline","notifications"].includes(active.id);
  useAutoDismissMessage(message, notify);

  // App loads the authenticated device settings. Keep incoming updates separate
  // from the preview so a late response cannot overwrite a control being edited.
  useEffect(()=>{
    const sync = ()=>setSaved(loadSettings(device));
    window.addEventListener(SETTINGS_UPDATED_EVENT, sync);
    window.addEventListener("storage", sync);
    return ()=>{
      window.removeEventListener(SETTINGS_UPDATED_EVENT, sync);
      window.removeEventListener("storage", sync);
      previewSettings(loadSettings());
    };
  }, [device]);
  useEffect(()=>{ previewSettings(settings); }, [settings]);

  useEffect(()=>{
    const frame = requestAnimationFrame(()=>{
      const target = document.getElementById(active.id);
      if(hash){ target?.focus({preventScroll:true}); }
      if(target && (target.getBoundingClientRect().top < 0 || target.getBoundingClientRect().top > window.innerHeight * .55)){
        target.scrollIntoView({block:"start"});
      }
    });
    return ()=>cancelAnimationFrame(frame);
  }, [active, hash]);

  const change = updates=>{
    setDraft(current=>({
      ...current,
      ...updates,
      ...(updates.animationBackgroundTheme && updates.animationBackgroundTheme !== "static" ? {defaultTheme:"dark"} : {})
    }));
  };
  const apply = async (values, action)=>{
    setSaving(true);
    try{
      const preferences = preferencesOnly(values);
      let next = preferences;
      const label = mobile ? "Mobile" : "Desktop";
      try{
        const {data} = await updateAppearanceSettings(device, preferences);
        next = {...preferences, ...preferencesOnly(data.settings || {})};
        notify(action === "restored" ? "Backup restored" : label + " settings " + action);
      }catch(error){
        if(action === "restored"){ throw error; }
        notify("Settings " + action + " on this device. Cloud sync failed.");
      }
      saveSettings({...loadSettings(device), ...next}, device);
      setDraft({});
      setReset(false);
    }finally{ setSaving(false); }
  };
  const controls = {settings, change, mobile};
  const goTo = id=>navigate("/profile" + (id === "profile" ? "" : "#" + id), {replace:true});

  return (
    <PageTransition>
      <JournalPage className="profile-journal" settings={settings} darkMode={dark}>
        <LibraryHeader active="settings" darkMode={dark} onLogout={onLogout}
          onToggleTheme={!saving && settings.animationBackgroundTheme === "static"
            ? ()=>change({defaultTheme:dark ? "light" : "dark"}) : undefined}/>
        <JournalTitle>Profile <em>&amp; settings</em></JournalTitle>
        <div className="pf-layout">
          <nav className="pf-panel pf-nav" aria-label="Profile and settings">
            <div className="pf-device">{mobile ? <Smartphone/> : <Monitor/>}{mobile ? "Mobile" : "Desktop"} settings</div>
            {sections.map(section=>(
              <button key={section.id} type="button" aria-current={active === section ? "page" : undefined}
                onClick={()=>goTo(section.id)}><section.icon/>{section.label}<ChevronRight/></button>
            ))}
            <button className="pf-back" onClick={()=>navigate("/timeline")}><ArrowLeft/>Back to timeline</button>
          </nav>
          <div className="pf-content">
            <section className="pf-section" key={active.id} id={active.id} aria-label={active.label} tabIndex={-1}>
              {active.id === "profile" && <ProfileOverview notify={notify}/>}
              {preferences && (
                <fieldset disabled={saving} className="pf-stack">
                  {active.id === "appearance" && <Appearance {...controls}/>}
                  {active.id === "timeline" && <TimelinePreferences {...controls}/>}
                  {active.id === "notifications" && <Notifications {...controls} notify={notify}/>}
                </fieldset>
              )}
              {active.id === "security" && <Security device={device} settings={saved} notify={notify} attempts={attempts} setAttempts={setAttempts}/>}
              {active.id === "data" && <ProfileData device={device} settings={settings} apply={apply}
                notify={notify} disabled={saving} dirty={dirty}/>}
            </section>

            {(preferences || dirty || saving) && (
              <div className="pf-panel pf-save" data-dirty={dirty}>
                <button className="pf-button pf-quiet" disabled={saving} onClick={()=>setReset(true)}>
                  <RotateCcw/>Reset
                </button>
                {dirty && <button className="pf-button" disabled={saving} onClick={()=>setDraft({})}>Discard</button>}
                <button className="pf-button pf-primary" disabled={saving || !dirty} onClick={()=>apply(settings, "saved")}>
                  <Check/>{saving ? "Saving…" : "Save settings"}
                </button>
              </div>
            )}
          </div>
        </div>
        {reset && <ProfileDialog title="Reset settings?" confirm="Reset settings" onClose={()=>setReset(false)}
          onConfirm={()=>apply(defaultSettings, "reset")}>
          <p>This restores the default {device} preferences and reminder timing. Your memories, password and PIN stay the same.</p>
        </ProfileDialog>}
        {message && <div className="toast" role="status">{message}</div>}
      </JournalPage>
    </PageTransition>
  );
}

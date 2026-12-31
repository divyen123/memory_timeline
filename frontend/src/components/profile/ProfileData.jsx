import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Download, Trash2, Upload, UserRoundX } from "lucide-react";
import { clearAllMemories, deleteAccount } from "../../services/api";
import { clearAuthenticatedUser } from "../../auth";
import { preferencesOnly, readBackup } from "../../profilePreferences";
import { ProfileDialog, SecretField } from "./ProfileDialog";

export default function ProfileData({device, settings, apply, notify, disabled, dirty}){
  const navigate = useNavigate();
  const [dialog, setDialog] = useState("");
  const [backup, setBackup] = useState(null);
  const focus = useRef(null);
  const file = useRef(null);
  const close = ()=>{ setDialog(""); setBackup(null); };

  const download = ()=>{
    const reminderState = Object.fromEntries(Object.keys(localStorage)
      .filter(key=>key.startsWith("memory-reminder-")).map(key=>[key, localStorage.getItem(key)]));
    const data = {version:1, exportedAt:new Date().toISOString(), deviceProfile:device, settings:preferencesOnly(settings), reminderState};
    const blob = new Blob([JSON.stringify(data,null,2)], {type:"application/json"});
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "memory-app-settings-backup.json";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href), 1000);
    notify("Backup downloaded");
  };
  const choose = async event=>{
    const source = event.target.files?.[0];
    event.target.value = "";
    if(!source){ return; }
    try{
      setBackup(readBackup(JSON.parse(await source.text())));
      setDialog("restore");
    }catch{ notify("Choose a valid Memory Timeline settings backup."); }
  };
  const restore = async ()=>{
    await apply(backup.settings, "restored");
    for(const [key,value] of backup.reminders){ localStorage.setItem(key,value); }
    close();
  };
  const clear = async ()=>{
    const {data} = await clearAllMemories();
    notify(data.message || (data.moved ? "All memories moved to trash" : "No memories found"));
    close();
  };
  const remove = async form=>{
    const {data} = await deleteAccount(form.get("accountDeletePassword"));
    sessionStorage.setItem("memory-account-delete-message", data.message || "Account deleted successfully");
    clearAuthenticatedUser();
    navigate("/", {replace:true});
  };

  return (
    <div className="pf-stack">
      <div className="pf-panel pf-stack">
        <h2>Settings backup</h2>
        <p>Save your {device} preferences and reminder history as a JSON file. Photos, memories and your PIN stay out of the backup.</p>
        <div className="pf-actions">
          <button className="pf-button" disabled={disabled} onClick={download}><Download/>Back up settings</button>
          <button className="pf-button" disabled={disabled} onClick={()=>file.current.click()}><Upload/>Restore settings</button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={choose}/>
        </div>
      </div>
      <div className="pf-panel pf-stack">
        <h2>Account actions</h2>
        <div className="pf-row">
          <div><h3><Trash2/>Clear all memories</h3><p>Move all memories, including hidden ones, to Trash.</p></div>
          <button className="pf-button pf-warning" onClick={()=>setDialog("clear")}>Clear all memories</button>
        </div>
        <div className="pf-row">
          <div><h3><UserRoundX/>Delete account</h3><p>Permanently delete your profile, memories, images and sessions.</p></div>
          <button className="pf-button pf-warning" onClick={()=>setDialog("delete")}>Delete account</button>
        </div>
      </div>
      {dialog === "restore" && (
        <ProfileDialog title="Restore settings?" confirm="Restore settings" onConfirm={restore} onClose={close}>
          <p>This will replace your {device} preferences{dirty ? ", including your unsaved changes," : ""} with the backup.
            Reminder timing syncs across devices.</p>
        </ProfileDialog>
      )}
      {dialog === "clear" && (
        <ProfileDialog title="Move all memories to trash?" confirm="Move to trash" danger onClose={close} onConfirm={clear}>
          <p>All memories, including hidden ones, will move to Trash. You can restore them before they expire.</p>
        </ProfileDialog>
      )}
      {dialog === "delete" && (
        <ProfileDialog title="Delete account permanently?" confirm="Continue" danger onClose={close} onConfirm={()=>setDialog("verify")}>
          <p>Your account, memories, images and profile information will be permanently deleted. This cannot be undone.</p>
        </ProfileDialog>
      )}
      {dialog === "verify" && (
        <ProfileDialog title="Enter password to confirm" confirm="Delete account" danger inputRef={focus} onClose={close} onConfirm={remove}>
          <p>Enter your application password to permanently delete your account and all your memories.</p>
          <SecretField inputRef={focus} name="accountDeletePassword" label="Application password" autoComplete="current-password"/>
        </ProfileDialog>
      )}
    </div>
  );
}

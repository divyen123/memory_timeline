import { useRef, useState } from "react";
import { Check, Copy, Link2, Share2 } from "lucide-react";
import { AlbumDialog } from "./AlbumDialog";
import { createMemoryShare, deleteMemory } from "../services/api";
import { getApiErrorMessage } from "../services/apiError";
import "./MemoryActionDialogs.css";

export function ShareMemory({memory, onClose}){
  const [link, setLink] = useState(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const input = useRef(null);
  const create = async ()=>{
    setBusy(true);
    setError("");
    try{
      const {data} = await createMemoryShare(memory._id);
      setLink({url:window.location.origin + "/share/" + data.token, expiresAt:data.expiresAt});
    }catch(err){ setError(getApiErrorMessage(err, "Couldn’t create a link. Please try again.")); }
    finally{ setBusy(false); }
  };
  const share = async native=>{
    setError("");
    try{
      if(native){
        await navigator.share({title:memory.title, text:memory.title || "Memory Timeline", url:link.url});
      }else{
        await navigator.clipboard.writeText(link.url);
        setCopied(true);
      }
    }catch(err){
      if(err.name === "AbortError"){ return; }
      input.current?.select();
      setError("Select and copy the link above to share it.");
    }
  };
  return (
    <AlbumDialog className="memory-action-dialog" title={link ? "Share link" : "Share this memory?"} onClose={onClose} saving={busy}>
      {link ? <>
        <p>Anyone with this link can view the story and photos{link.expiresAt
          ? " until " + new Date(link.expiresAt).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"})
          : " until it expires"}.</p>
        <input type="text" ref={input} aria-label="Public share link" readOnly value={link.url} onFocus={e=>e.target.select()}/>
      </> : (
        <p>Anyone with the link can view “{memory.title}” and its photos until the link expires. A new link replaces any previous link for this memory.</p>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="album-dialog-actions">
        <button type="button" disabled={busy} onClick={onClose}>{link ? "Done" : "Cancel"}</button>
        {link ? <>
          {navigator.share && <button type="button" onClick={()=>share(true)}><Share2/>Share</button>}
          <button type="button" className="album-save-button" onClick={()=>share(false)} aria-live="polite">
            {copied ? <><Check/>Copied</> : <><Copy/>Copy link</>}
          </button>
        </> : (
          <button type="button" className="album-save-button" disabled={busy} onClick={create}>
            <Link2/>{busy ? "Creating…" : "Create link"}
          </button>
        )}
      </div>
    </AlbumDialog>
  );
}

export function MoveToTrash({memory, onClose, onDeleted}){
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const remove = async ()=>{
    setBusy(true);
    try{
      await deleteMemory(memory._id);
      onDeleted();
    }catch(err){
      setError(getApiErrorMessage(err, "Couldn’t move this memory to Trash."));
      setBusy(false);
    }
  };
  return (
    <AlbumDialog className="memory-action-dialog" title="Move to Trash?" onClose={onClose} saving={busy}>
      <p>You can restore “{memory.title}” and its photos from Trash for 30 days. After that, they’ll be permanently deleted.</p>
      {error && <p role="alert">{error}</p>}
      <div className="album-dialog-actions">
        <button type="button" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="button" className="album-delete-button" disabled={busy} onClick={remove}>
          {busy ? "Moving…" : "Move to Trash"}
        </button>
      </div>
    </AlbumDialog>
  );
}

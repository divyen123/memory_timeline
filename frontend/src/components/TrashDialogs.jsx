import { useState } from "react";
import { LockKeyhole, RotateCcw, Trash2 } from "lucide-react";
import {
  emptyTrash, permanentlyDeleteMemories,
  permanentlyDeleteMemory, restoreMemories, restoreMemory
} from "../services/api";
import { AlbumDialog } from "./AlbumDialog";
import { JournalPhotoDialog, JournalStack } from "./JournalPhotoDialog";

const timestamp = new Intl.DateTimeFormat(undefined, {dateStyle:"medium", timeStyle:"short"});

function storyText(description){
  if(!description){ return ""; }
  const html = description.replace(/<br\s*\/?\s*>|<\/(p|li|div)>/gi, "\n");
  return new DOMParser().parseFromString(html, "text/html").body.textContent.trim();
}

export function TrashPreview({item, onRequest, onClose}){
  const description = storyText(item.description);
  const deleted = item.deletedAt && new Date(item.deletedAt);
  return (
    <JournalPhotoDialog item={item} onClose={onClose}>
      {item.private && <p className="trash-private"><LockKeyhole />This memory stays hidden when restored.</p>}
      {description && <p className="trash-story">{description}</p>}
      <dl className="trash-dates">
        {deleted && Number.isFinite(+deleted) && <div><dt>Moved to Trash</dt><dd>{timestamp.format(deleted)}</dd></div>}
        {item.expiresAt != null && <div><dt>Permanent deletion</dt><dd>{timestamp.format(item.expiresAt)}</dd></div>}
      </dl>
      <div className="album-dialog-actions">
        <button type="button" className="trash-remove" onClick={()=>onRequest("delete", [item])}>
          <Trash2 />Delete
        </button>
        <button type="button" className="album-save-button" onClick={()=>onRequest("restore", [item])}>
          <RotateCcw />Restore
        </button>
      </div>
    </JournalPhotoDialog>
  );
}

async function applyAction({type, targets}){
  const ids = targets.map(item=>item._id);
  // An explicit Empty Trash is the only action that applies beyond the confirmed IDs.
  if(type === "empty"){ return (await emptyTrash()).data.deleted; }
  if(ids.length === 1){
    if(type === "restore"){ await restoreMemory(ids[0]); }
    else{ await permanentlyDeleteMemory(ids[0]); }
    return 1;
  }
  if(type === "restore"){ return (await restoreMemories(ids)).data.restored; }
  return (await permanentlyDeleteMemories(ids)).data.deleted;
}

export function TrashConfirmation({action, onClose, onCompleted}){
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const {type, targets, all} = action;
  const restore = type === "restore";
  const empty = type === "empty";
  const count = targets.length;
  const label = count === 1 ? "memory" : count + " memories";
  const title = empty ? "Empty Trash?" : restore ? (all ? "Restore all memories?" : "Restore " + label + "?")
    : "Permanently delete " + label + "?";
  const subject = count === 1 && !all ? "“" + (targets[0].title || "Untitled memory") + "”"
    : count === 1 ? "One memory" : count + " memories";
  const privateCount = targets.filter(item=>item.private).length;
  const submit = async ()=>{
    if(busy){ return; }
    setBusy(true);
    setError("");
    try{
      const affected = await applyAction(action);
      onCompleted(affected ?? count);
    }catch(err){
      setBusy(false);
      setError(err.response?.data?.message || "Couldn’t complete this action. Please try again.");
    }
  };

  return (
    <AlbumDialog className="trash-confirm" title={title} saving={busy} onClose={onClose}>
      <JournalStack targets={targets} />
      {restore ? (
        <p>{privateCount === 0 ? subject + " will return to your timeline."
          : subject + " will be restored. Hidden memories will stay hidden."}</p>
      ) : (
        <p>{empty ? "All memories in Trash and their photos will be permanently deleted."
          : subject + (count === 1 ? " and its photos" : " and their photos") + " will be permanently deleted."}
          {" "}This can’t be undone.</p>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="album-dialog-actions">
        <button type="button" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="button" className={restore ? "album-save-button" : "album-delete-button"}
          onClick={submit} disabled={busy}>
          {restore ? <RotateCcw /> : <Trash2 />}
          {busy ? (restore ? "Restoring…" : "Deleting…") : restore ? "Restore" : empty ? "Empty Trash" : "Delete forever"}
        </button>
      </div>
    </AlbumDialog>
  );
}

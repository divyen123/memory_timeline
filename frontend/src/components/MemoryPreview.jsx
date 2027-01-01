import { useState } from "react";
import { AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import {
  Download, EyeOff, FolderPlus, Heart, Info, LoaderCircle, PencilLine, Pin, Share2, Trash2
} from "lucide-react";
import { downloadMemoryImage, hideMemory } from "../services/api";
import { getApiErrorMessage } from "../services/apiError";
import { AlbumDialog, MemoryAlbumsDialog } from "./AlbumDialog";
import { MoveToTrash, ShareMemory } from "./MemoryActionDialogs";
import MemoryViewer from "./MemoryViewer";

function HideMemory({memory, onClose, onHidden}){
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const hide = async ()=>{
    setBusy(true);
    try{
      await hideMemory(memory._id);
      onHidden();
    }catch(err){
      setError(getApiErrorMessage(err, "Couldn’t hide this memory."));
      setBusy(false);
    }
  };
  return (
    <AlbumDialog title="Hide this memory?" onClose={onClose} saving={busy} className="memory-action-dialog">
      <p>“{memory.title}” will leave your timeline. Search for <strong>app/hide-image/</strong> on the timeline to open Hidden images.</p>
      {error && <p role="alert">{error}</p>}
      <div className="album-dialog-actions">
        <button type="button" onClick={onClose} disabled={busy}>Cancel</button>
        <button type="button" className="album-save-button" onClick={hide} disabled={busy}>
          <EyeOff/>{busy ? "Hiding…" : "Hide memory"}
        </button>
      </div>
    </AlbumDialog>
  );
}

async function downloadPhoto(memory, index){
  const {data, headers} = await downloadMemoryImage(memory._id, index);
  const slug = (memory.title || "").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "memory";
  const extension = {"image/webp":"webp", "image/png":"png"}[data.type] || "jpg";
  const link = document.createElement("a");
  link.href = URL.createObjectURL(data);
  link.download = headers["content-disposition"]?.match(/filename="([^"]+)"/)?.[1] || `${slug}-${index + 1}.${extension}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);
}

function MemoryView({preview, handleFavorite, handlePin, pinningMemoryIds, onCollectionChange, onHidden}){
  const {previewMemory:memory, previewPath, closePreview, setPreviewMemory, setMemories,
    disablePreviewSharedLayout, setMemoryToDelete} = preview;
  const navigate = useNavigate();
  const [dialog, setDialog] = useState("");
  const [favoriting, setFavoriting] = useState(false);
  const [download, setDownload] = useState("");
  const closeDialog = ()=>setDialog("");
  const id = memory._id;
  const pin = memory.pinned ? "Unpin memory" : "Pin memory";
  const favorite = memory.favorite ? "Remove from favorites" : "Add to favorites";
  const back = previewPath === "/timeline" ? "Back to all memories" : "Back to album";
  const edit = ()=>navigate("/add", {replace:true, state:{...memory, returnTo:previewPath, returnToPreview:true}});
  const toggleFavorite = async ()=>{
    setFavoriting(true);
    try{ await handleFavorite(id); }finally{ setFavoriting(false); }
  };
  const savePhoto = async index=>{
    setDownload("busy");
    try{
      await downloadPhoto(memory, index);
      setDownload("");
    }catch{ setDownload("error"); }
  };
  const updateAlbums = albumIds=>{
    setMemories(current=>current.map(item=>item._id === id ? {...item, albumIds} : item));
    setPreviewMemory(current=>current?._id === id ? {...current, albumIds} : current);
    onCollectionChange?.();
  };

  return (
    <MemoryViewer memory={memory} backLabel={back} onClose={closePreview} sharedLayout={!disablePreviewSharedLayout}
      headerActions={<>
        <button type="button" className="mv-icon mv-pin" title={pin} aria-label={pin}
          aria-pressed={Boolean(memory.pinned)} disabled={pinningMemoryIds.includes(id)}
          onClick={()=>handlePin(memory)}><Pin/></button>
        <button type="button" className="mv-icon mv-heart" title={favorite} aria-label={favorite}
          aria-pressed={Boolean(memory.favorite)} disabled={favoriting} onClick={toggleFavorite}><Heart/></button>
      </>}
      story={memory.description?.trim() ? null : (
        <button type="button" className="mv-write" onClick={edit}><PencilLine/>Add a story</button>
      )}
      renderFooter={({index, hasOriginals, openInfo})=><>
        {download === "error" && <p role="alert">Couldn’t download the photo. Please try again.</p>}
        <div className="mv-primary">
          <button type="button" onClick={edit}><PencilLine/>Edit memory</button>
          <button type="button" onClick={()=>setDialog("albums")}><FolderPlus/>Add to albums</button>
        </div>
        <div className="mv-tools" role="group" aria-label="Memory actions">
          <button type="button" onClick={openInfo}><Info/>Details</button>
          <button type="button" onClick={()=>setDialog("share")}><Share2/>Share</button>
          {hasOriginals && (
            <button type="button" onClick={()=>savePhoto(index)} disabled={download === "busy"}>
              {download === "busy" ? <LoaderCircle className="mv-spin"/> : <Download/>}Download
            </button>
          )}
          <button type="button" onClick={()=>setDialog("hide")}><EyeOff/>Hide</button>
          <button type="button" onClick={()=>setMemoryToDelete(memory)} className="mv-trash"><Trash2/>Trash</button>
        </div>
      </>}>
      {dialog === "albums" && <MemoryAlbumsDialog memoryId={id} onClose={closeDialog} onChanged={updateAlbums}/>}
      {dialog === "share" && <ShareMemory memory={memory} onClose={closeDialog}/>}
      {dialog === "hide" && <HideMemory memory={memory} onClose={closeDialog}
        onHidden={()=>{ closeDialog(); onHidden(memory); }}/>}
    </MemoryViewer>
  );
}

export default function MemoryPreview({preview, setMessage, onCollectionChange, ...actions}){
  const {previewMemory, memoryToDelete, setMemoryToDelete, setMemories, closePreview} = preview;
  const remove = (memory, message)=>{
    setMemories(list=>list.filter(item=>item._id !== memory._id));
    setMemoryToDelete(null);
    if(memory._id === previewMemory?._id){ closePreview(); }
    onCollectionChange?.();
    setMessage(message);
  };
  return (
    <>
      <AnimatePresence>
        {previewMemory && <MemoryView key={previewMemory._id} preview={preview} {...actions}
          onCollectionChange={onCollectionChange} onHidden={memory=>remove(memory, "Memory hidden")}/>}
      </AnimatePresence>
      {memoryToDelete && <MoveToTrash memory={memoryToDelete} onClose={()=>setMemoryToDelete(null)}
        onDeleted={()=>remove(memoryToDelete, "Memory moved to Trash")}/>}
    </>
  );
}

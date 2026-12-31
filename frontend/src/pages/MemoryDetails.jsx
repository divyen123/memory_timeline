import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  Bell, CalendarDays, Check, Copy, Feather, FolderPlus, Heart, Link2, LockKeyhole,
  PencilLine, Pin, PinOff, Share2, Tag, Trash2
} from "lucide-react";
import { AlbumDialog, MemoryAlbumsDialog } from "../components/AlbumDialog";
import { JournalBackHeader, JournalPage, JournalTitle } from "../components/JournalPage";
import MemoryGallery from "../components/MemoryGallery";
import PageTransition from "../components/PageTransition";
import useAutoDismissMessage from "../components/useAutoDismissMessage";
import {
  createMemoryShare, deleteMemory, getMemory, getMemoryImageList, toggleFavorite, togglePin
} from "../services/api";
import { getApiErrorMessage } from "../services/apiError";
import "./MemoryDetails.css";

function formatDate(value){
  const date = new Date(value);
  return value && Number.isFinite(date.getTime()) ? date.toLocaleDateString("en-GB", {
    day:"numeric", month:"long", year:"numeric", timeZone:"UTC"
  }) : "";
}

function MemoryTitle({title}){
  const split = title.lastIndexOf(" ");
  return (
    <JournalTitle>
      {split > 0 && title.slice(0, split + 1)}<em>{title.slice(split + 1)}</em>
    </JournalTitle>
  );
}

function ShareMemory({memory, onClose}){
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
    <AlbumDialog title={link ? "Share link" : "Share this memory?"} onClose={onClose} saving={busy}>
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

function MoveToTrash({memory, onClose, onDeleted}){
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
    <AlbumDialog title="Move to Trash?" onClose={onClose} saving={busy}>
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

function MemoryStoryPanel({memory, hasPhotos, date, update, notify, onBack}){
  const navigate = useNavigate();
  const [dialog, setDialog] = useState("");
  const [busy, setBusy] = useState("");
  const close = ()=>setDialog("");
  const favoriteLabel = memory.favorite ? "Remove from favorites" : "Add to favorites";
  const pinLabel = memory.pinned ? "Unpin memory" : "Pin memory";
  const reminder = formatDate(memory.reminderDate);
  const edit = ()=>navigate("/add", {state:{...memory, returnToDetails:true}});
  const toggle = async field=>{
    if(busy){ return; }
    setBusy(field);
    const pin = field === "pinned";
    try{
      const {data} = pin ? await togglePin(memory._id, !memory.pinned) : await toggleFavorite(memory._id);
      update({[field]:Boolean(data[field])});
      notify(pin ? (data.pinned ? "Memory pinned to the top" : "Memory unpinned")
        : (data.favorite ? "Added to favorites" : "Removed from favorites"));
    }catch(err){
      notify(getApiErrorMessage(err, pin ? "Couldn’t update the pin." : "Couldn’t update favorites."));
    }finally{ setBusy(""); }
  };

  return (
    <>
      <article className="md-story" aria-labelledby="md-story-title">
        <header>
          <h2 id="md-story-title"><Feather aria-hidden="true"/>The story</h2>
          <button type="button" className="md-pin" title={pinLabel} aria-label={pinLabel}
            disabled={Boolean(busy)} aria-pressed={Boolean(memory.pinned)} onClick={()=>toggle("pinned")}>
            {memory.pinned ? <PinOff/> : <Pin/>}
          </button>
          <button type="button" className="md-heart" title={favoriteLabel} aria-label={favoriteLabel}
            disabled={Boolean(busy)} aria-pressed={Boolean(memory.favorite)} onClick={()=>toggle("favorite")}>
            <Heart/>
          </button>
        </header>
        {memory.description?.trim() ? (
          <div className="md-copy" dangerouslySetInnerHTML={{__html:memory.description}}/>
        ) : (
          <p className="md-blank">No story yet. <button type="button" onClick={edit}>Write one</button></p>
        )}
        <div className="md-meta">
          {!hasPhotos && date && <time dateTime={memory.date}><CalendarDays/>{date}</time>}
          <span><Tag/>{memory.category || "Personal"}</span>
          {reminder && <time dateTime={memory.reminderDate}><Bell/>Reminder · {reminder}</time>}
        </div>
        <footer>
          <button type="button" className="journal-new" onClick={edit} disabled={Boolean(busy)}>
            <PencilLine/>Edit memory
          </button>
          <button type="button" onClick={()=>setDialog("albums")} title="Add to albums" aria-label="Add to albums"><FolderPlus/></button>
          <button type="button" onClick={()=>setDialog("share")} title="Share" aria-label="Share"><Share2/></button>
          <button type="button" className="md-delete" disabled={Boolean(busy)} onClick={()=>setDialog("delete")}
            title="Move to Trash" aria-label="Move to Trash"><Trash2/></button>
        </footer>
      </article>
      {dialog === "albums" && <MemoryAlbumsDialog memoryId={memory._id} onClose={close}
        onChanged={albumIds=>update({albumIds})}/>}
      {dialog === "share" && <ShareMemory memory={memory} onClose={close}/>}
      {dialog === "delete" && <MoveToTrash memory={memory} onClose={close} onDeleted={onBack}/>}
    </>
  );
}

function DetailContent({id, onBack, notify}){
  const navigate = useNavigate();
  const [memory, setMemory] = useState(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(()=>{
    let live = true;
    window.scrollTo(0,0);
    getMemory(id).then(({data})=>{
      if(!data?._id){ throw new Error("Memory unavailable"); }
      if(live){ setMemory(data); }
    }).catch(err=>{
      if(live){ setError(err.response?.status === 404 ? "This memory is no longer available." : "We couldn’t load this memory."); }
    });
    return ()=>{ live = false; };
  }, [id, retry]);

  if(!memory){
    return (
      <section className="journal-empty">
        {error ? <>
          <h1 aria-live="polite">{error}</h1>
          <button className="journal-new" type="button" onClick={()=>{ setError(""); setRetry(retry + 1); }}>Try again</button>
        </> : <p role="status">Loading memory…</p>}
      </section>
    );
  }
  if(memory.hiddenAt){
    return (
      <section className="journal-empty">
        <LockKeyhole/><h1>This memory is hidden</h1>
        <button className="journal-new" type="button" onClick={()=>navigate("/hide-image", {replace:true})}>Open Hidden Images</button>
      </section>
    );
  }
  const hasPhotos = Boolean(getMemoryImageList(memory).length || getMemoryImageList(memory, "thumbnails").length);
  const date = formatDate(memory.date);
  const title = memory.title?.trim() || "Untitled memory";
  return (
    <div className="md-entry" data-long={title.length > 32}>
      <MemoryTitle title={title}/>
      <div className="md-spread" data-photos={hasPhotos}>
        {hasPhotos && <MemoryGallery memory={memory} date={date}/>}
        <MemoryStoryPanel memory={memory} hasPhotos={hasPhotos} date={date} onBack={onBack} notify={notify}
          update={changes=>setMemory(old=>({...old, ...changes}))}/>
      </div>
    </div>
  );
}

export default function MemoryDetails({settings, darkMode, onToggleTheme}){
  const {id} = useParams();
  const navigate = useNavigate();
  const {state} = useLocation();
  const [message, notify] = useState("");
  useAutoDismissMessage(message, notify);
  const origin = state?.returnTo;
  const album = /^\/albums\/[a-f0-9]{24}$/i.test(origin || "");
  const returnTo = origin === "/profile" || album ? origin : "/timeline";
  const label = album ? "Back to album" : returnTo === "/profile" ? "Back to profile" : "Back to timeline";
  const back = ()=>navigate(returnTo, {replace:true});

  return (
    <PageTransition>
      <JournalPage settings={settings} darkMode={darkMode} className="memory-detail">
        <JournalBackHeader darkMode={darkMode} onToggleTheme={onToggleTheme} label={label} onBack={back}/>
        <DetailContent key={id} id={id} onBack={back} notify={notify}/>
        {message && <div className="toast" role="status">{message}</div>}
      </JournalPage>
    </PageTransition>
  );
}

import { useCallback, useEffect, useRef, useState } from "react";
import { LayoutGroup } from "framer-motion";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlbumCoverDialog, AlbumDialog, AlbumMemoriesDialog } from "../components/AlbumDialog";
import { FolderPreview } from "../components/AlbumArtwork";
import { AlbumMenu, AlbumMenuTrigger } from "../components/AlbumMenu";
import MemoryCard from "../components/MemoryCard";
import MemoryTile from "../components/MemoryTile";
import MemoryPreview from "../components/MemoryPreview";
import useMemoryPreview from "../components/useMemoryPreview";
import { loadSettings } from "../settings";
import { defaultColor, pickDefaultColor } from "../components/albumAppearance";
import AlbumFolders from "../components/AlbumFolders";
import { AlbumColorField } from "../components/AlbumColorPicker";
import useAutoDismissMessage from "../components/useAutoDismissMessage";
import PageTransition from "../components/PageTransition";
import { createAlbum, deleteAlbum, getAlbum, getAlbumMemories, getAlbums, setAlbumMemory, toggleFavorite, togglePin, updateAlbum } from "../services/api";
import "./Albums.css";

function albumLoadMessage(error) {
  const response = error.response;
  if(!response){ return "Cannot reach the server. Check your connection and retry."; }
  if(response.status === 404 && typeof response.data !== "object"){
    return "The Albums API is unavailable. Update or restart the backend, then retry.";
  }
  return response.data?.message || "Unable to load albums. Please retry.";
}

function usePages(fetchPage, field) {
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const version = useRef(0);
  const load = useCallback(async (nextPage, replace)=>{
    const request = ++version.current;
    setBusy(true);
    try{
      const {data} = await fetchPage(nextPage);
      if(request !== version.current){ return; }
      setItems(current=>replace ? data[field] : [...current, ...data[field]]);
      setPage(nextPage);
      setHasMore(data.hasMore);
      setError("");
    }catch(err){ if(request === version.current){ setError(albumLoadMessage(err)); } }
    finally{ if(request === version.current){ setBusy(false); } }
  }, [fetchPage, field]);
  useEffect(()=>{
    const requests = version;
    load(1, true);
    return ()=>{ requests.current++; };
  }, [load]);
  return {items, setItems, hasMore, busy, error, reload:()=>load(1, true), more:()=>load(page+1, false)};
}

function AlbumEditorDialog({album, onClose, onSaved}) {
  const nameInput = useRef(null);
  const [name, setName] = useState(album?.name || "");
  const initialColor = album?.color ?? null;
  const [color, setColor] = useState(initialColor);
  const [baseColor] = useState(()=>album ? defaultColor(album) : pickDefaultColor());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const trimmedName = name.trim();
  const changes = {};
  if(trimmedName !== album?.name){ changes.name = trimmedName; }
  if(color !== initialColor){ changes.color = color; }
  const canSave = !busy && trimmedName && Object.keys(changes).length > 0;
  const save = async (event)=>{
    event.preventDefault();
    if(!canSave){ return; }
    setBusy(true);
    setError("");
    try{
      const {data} = album
        ? await updateAlbum(album._id, changes)
        : await createAlbum(trimmedName, color, baseColor);
      onSaved(data.album);
      onClose();
    }catch(err){ setError(err.response?.data?.message || "Unable to save album"); }
    finally{ setBusy(false); }
  };
  return (
    <AlbumDialog className="album-glass-dialog" title={album ? "Edit album" : "Create album"} onClose={onClose} nameInput={nameInput}>
      <form className="album-name-form" onSubmit={save}>
        <FolderPreview album={album ? {...album, name:trimmedName || album.name} : {name, imageCount:0}}
          color={color ?? baseColor} />
        <label>Album name<input ref={nameInput} maxLength={80} value={name} disabled={busy} onChange={event=>setName(event.target.value)} /></label>
        <AlbumColorField color={color} onChange={setColor} busy={busy} />
        <button className="album-save-button" disabled={!canSave}>{busy ? "Saving…" : "Save"}</button>
      </form>
      {error && <p role="alert">{error}</p>}
    </AlbumDialog>
  );
}

function AlbumDeleteDialog({album, onClose, onDeleted}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const remove = async ()=>{
    setBusy(true);
    try{
      await deleteAlbum(album._id);
      onDeleted();
      onClose();
    }catch(err){
      setError(err.response?.data?.message || "Unable to delete album");
      setBusy(false);
    }
  };
  return (
    <AlbumDialog title="Delete album?" onClose={onClose}>
      <p>Delete <strong>“{album.name}”</strong>? Its memories will stay on your timeline.</p>
      {error && <p role="alert">{error}</p>}
      <div className="album-dialog-actions">
        <button type="button" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="button" className="album-delete-button" disabled={busy} onClick={remove}>
          {busy ? "Deleting…" : "Delete"}
        </button>
      </div>
    </AlbumDialog>
  );
}

function AlbumsHeader({title, subtitle, back, action, onAction, children}) {
  return (
    <header className="albums-header">
      <div className="albums-title-wrap">
        <Link className="bare-page-back-btn" to={back} aria-label={back === "/timeline" ? "Back to timeline" : "Back to albums"}>←</Link>
        <div>
          <h1 title={title}>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
        </div>
      </div>
      {children}
      {action && (
        <button className="album-primary-button" type="button" aria-label={action} title={action} onClick={onAction}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M2 8h12M8 2v12"/></svg>
          <span>{action}</span>
        </button>
      )}
    </header>
  );
}

function AlbumList() {
  const fetchPage = useCallback(page=>getAlbums({page, limit:24}), []);
  const {items, setItems, hasMore, busy, error, reload, more} = usePages(fetchPage, "albums");
  const [dialog, setDialog] = useState(null);
  const [message, setMessage] = useState("");
  useAutoDismissMessage(message, setMessage);
  const saved = album=>{
    if(dialog.type === "create"){ reload(); return; }
    setItems(current=>current.map(item=>item._id === album._id ? album : item));
  };
  const deleted = ()=>{
    setMessage("Album deleted. Memories kept on the timeline.");
    reload();
  };
  return (
    <>
      <AlbumsHeader title="Albums" back="/timeline" action="Create album" onAction={()=>setDialog({type:"create"})} />
      {error && <div className="album-status" role="alert"><p>{error}</p><button type="button" onClick={reload}>Retry</button></div>}
      {message && <p className="album-status" role="status">{message}</p>}
      {!busy && !items.length && !error && <div className="album-empty"><h2>No albums yet</h2><p>Create an album to start collecting related memories.</p></div>}
      {items.length > 0 && <AlbumFolders albums={items} onAction={setDialog} />}
      {busy && <p role="status">Loading…</p>}
      {hasMore && <button type="button" disabled={busy} onClick={more}>Load more albums</button>}
      {dialog?.type === "delete" && <AlbumDeleteDialog album={dialog.album} onClose={()=>setDialog(null)} onDeleted={deleted} />}
      {(dialog?.type === "create" || dialog?.type === "edit") && (
        <AlbumEditorDialog album={dialog.album} onClose={()=>setDialog(null)} onSaved={saved} />
      )}
    </>
  );
}

function AlbumViewSwitch({view, onChange}) {
  return (
    <div className="album-view-switch" role="group" aria-label="Album view">
      <button type="button" title="Timeline view" aria-label="Timeline view" aria-pressed={view === "timeline"}
        onClick={()=>onChange("timeline")}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M2 5h20"/><circle cx="6.5" cy="5" r="1.5"/><circle cx="17.5" cy="5" r="1.5"/>
          <rect x="2" y="10" width="9" height="10" rx="2"/><rect x="13" y="10" width="9" height="10" rx="2"/>
        </svg>
      </button>
      <button type="button" title="Tile view" aria-label="Tile view" aria-pressed={view === "compact"}
        onClick={()=>onChange("compact")}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/>
          <rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>
        </svg>
      </button>
    </div>
  );
}

function AlbumContents({id}) {
  const navigate = useNavigate();
  const [album, setAlbum] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [menu, setMenu] = useState(null);
  const [view, setView] = useState(()=>{
    const saved = sessionStorage.getItem("album-memory-view") || loadSettings().defaultMemoryView;
    return saved === "compact" ? "compact" : "timeline";
  });
  const [pinningMemoryIds, setPinningMemoryIds] = useState([]);
  const [message, setMessage] = useState("");
  const fetchPage = useCallback(page=>getAlbumMemories(id, {page, limit:24}), [id]);
  const {items, setItems, hasMore, busy, error, reload, more} = usePages(fetchPage, "memories");
  const preview = useMemoryPreview(setItems);
  const refreshAlbum = useCallback(()=>{
    getAlbum(id).then(({data})=>setAlbum(data.album))
      .catch(err=>setMessage(err.response?.data?.message || "Unable to load album"));
  }, [id]);
  useEffect(()=>{ refreshAlbum(); }, [refreshAlbum]);
  const remove = async (memory)=>{
    try{
      await setAlbumMemory(id, memory._id, false);
      setMessage("Removed from album. The memory remains on the timeline.");
      reload();
      refreshAlbum();
    }catch(err){ setMessage(err.response?.data?.message || "Unable to remove memory"); }
  };
  const added = ()=>{ reload(); refreshAlbum(); };
  const changeView = next=>{
    setView(next);
    sessionStorage.setItem("album-memory-view", next);
  };
  const act = ({type, memory})=>{
    if(type === "remove"){ remove(memory); }
    if(type === "cover"){ setDialog({type, memory}); }
    if(type === "edit"){
      navigate("/add", {state:{...memory, returnTo:`/albums/${id}`, returnToPreview:false}});
    }
  };
  const updateMemory = (memoryId, changes)=>{
    const patch = item=>item?._id === memoryId ? {...item, ...changes} : item;
    setItems(current=>current.map(patch));
    preview.setPreviewMemory(patch);
  };
  const favorite = async memoryId=>{
    try{
      const {data} = await toggleFavorite(memoryId);
      updateMemory(memoryId, {favorite:Boolean(data.favorite)});
    }catch{ setMessage("Unable to update favorite"); }
  };
  const pin = async memory=>{
    setPinningMemoryIds([memory._id]);
    try{
      const {data} = await togglePin(memory._id, !memory.pinned);
      updateMemory(memory._id, {pinned:Boolean(data.pinned)});
      setMessage(data.pinned ? "Memory pinned" : "Memory unpinned");
    }catch{ setMessage("Unable to update pin"); }
    finally{ setPinningMemoryIds([]); }
  };
  return (
    <LayoutGroup id="album-memory-preview">
      <AlbumsHeader title={album?.name || "Album"} back="/albums"
        subtitle={album && [
          `${album.count}\u00a0${album.count === 1 ? "memory" : "memories"}`,
          album.imageCount != null && `${album.imageCount}\u00a0${album.imageCount === 1 ? "image" : "images"}`
        ].filter(Boolean).join(" · ")}
        action={album && "Add memories"} onAction={()=>setDialog({type:"add"})}>
        <AlbumViewSwitch view={view} onChange={changeView} />
      </AlbumsHeader>
      {error && <div className="album-status" role="alert"><p>{error}</p><button type="button" onClick={reload}>Retry</button></div>}
      {message && <div className="toast" role="status">{message}</div>}
      {!busy && !items.length && album && !error && <div className="album-empty"><h2>This album is empty</h2><p>Add memories to get started.</p></div>}
      <div className={`album-memories ${view === "timeline" ? "timeline" : "small-cards-view"}`}>
        {items.map((memory,index)=>(
          <AlbumMenuTrigger key={memory._id} memory={memory} expanded={menu?.memory._id === memory._id} setMenu={setMenu}>
            {controls=>view === "timeline" ? (
              <MemoryCard memory={memory} index={index} menu={controls} onPreview={preview.openPreviewMemory}
                isTransitionDimmed={Boolean(preview.previewMemory) && preview.previewMemory._id !== memory._id}
                isTransitionSource={!preview.disablePreviewSharedLayout && preview.previewMemory?._id === memory._id} />
            ) : (
              <MemoryTile memory={memory} menu={controls} onPreview={preview.openPreviewMemory} />
            )}
          </AlbumMenuTrigger>
        ))}
      </div>
      {menu && <AlbumMenu menu={menu} onClose={setMenu} onAction={act} />}
      {busy && <p role="status">Loading…</p>}
      {hasMore && <button type="button" disabled={busy} onClick={more}>Load more memories</button>}
      {dialog?.type === "add" && <AlbumMemoriesDialog albumId={id} onClose={()=>setDialog(null)} onAdded={added} />}
      {dialog?.type === "cover" && <AlbumCoverDialog albumId={id} memory={dialog.memory}
        onClose={()=>setDialog(null)} onUpdated={setAlbum} />}
      <MemoryPreview preview={preview} setMessage={setMessage} handleFavorite={favorite}
        handlePin={pin} pinningMemoryIds={pinningMemoryIds} onCollectionChange={added} />
    </LayoutGroup>
  );
}

export default function Albums() {
  const {id} = useParams();
  return <PageTransition><main className="albums-page">{id ? <AlbumContents key={id} id={id} /> : <AlbumList />}</main></PageTransition>;
}

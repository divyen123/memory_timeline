import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlbumCoverDialog, AlbumDialog, AlbumMemoriesDialog } from "../components/AlbumDialog";
import { FolderPreview, MemoryCover } from "../components/AlbumArtwork";
import { defaultColor, pickDefaultColor } from "../components/albumAppearance";
import AlbumFolders from "../components/AlbumFolders";
import { AlbumColorField } from "../components/AlbumColorPicker";
import useAutoDismissMessage from "../components/useAutoDismissMessage";
import PageTransition from "../components/PageTransition";
import { createAlbum, deleteAlbum, getAlbum, getAlbumMemories, getAlbums, setAlbumMemory, updateAlbum } from "../services/api";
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
    <AlbumDialog title={album ? "Edit album" : "Create album"} onClose={onClose} nameInput={nameInput}>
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

function AlbumsHeader({title, subtitle, back, action, onAction}) {
  return (
    <header className="albums-header">
      <div className="albums-title-wrap">
        <Link className="bare-page-back-btn" to={back} aria-label={back === "/timeline" ? "Back to timeline" : "Back to albums"}>←</Link>
        <div>
          <h1>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
        </div>
      </div>
      {action && (
        <button className="album-primary-button" type="button" onClick={onAction}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M2 8h12M8 2v12"/></svg>
          {action}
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

function AlbumContents({id}) {
  const [album, setAlbum] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [message, setMessage] = useState("");
  const fetchPage = useCallback(page=>getAlbumMemories(id, {page, limit:24}), [id]);
  const {items, hasMore, busy, error, reload, more} = usePages(fetchPage, "memories");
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
  return (
    <>
      <AlbumsHeader title={album?.name || "Album"} back="/albums"
        subtitle={album && [
          `${album.count}\u00a0${album.count === 1 ? "memory" : "memories"}`,
          album.imageCount != null && `${album.imageCount}\u00a0${album.imageCount === 1 ? "image" : "images"}`
        ].filter(Boolean).join(" · ")}
        action={album && "Add memories"} onAction={()=>setDialog({type:"add"})} />
      {error && <div className="album-status" role="alert"><p>{error}</p><button type="button" onClick={reload}>Retry</button></div>}
      {message && <p className="album-status" role="status">{message}</p>}
      {!busy && !items.length && album && !error && <div className="album-empty"><h2>This album is empty</h2><p>Add memories to get started.</p></div>}
      <div className="albums-grid">
        {items.map(memory=>(
          <article className="album-tile" key={memory._id}>
            <Link to={`/memory/${memory._id}`} state={{returnTo:`/albums/${id}`}}>
              <div className="album-cover"><MemoryCover memory={memory} /></div>
              <h2>{memory.title}</h2><span>{new Date(memory.date).toLocaleDateString()}</span>
            </Link>
            <div className="album-tile-actions">
              {(memory.images?.length > 0 || memory.image) && (
                <button type="button" onClick={()=>setDialog({type:"cover", memory})}>Set cover</button>
              )}
              <button type="button" onClick={()=>remove(memory)}>Remove</button>
            </div>
          </article>
        ))}
      </div>
      {busy && <p role="status">Loading…</p>}
      {hasMore && <button type="button" disabled={busy} onClick={more}>Load more memories</button>}
      {dialog?.type === "add" && <AlbumMemoriesDialog albumId={id} onClose={()=>setDialog(null)} onAdded={added} />}
      {dialog?.type === "cover" && <AlbumCoverDialog albumId={id} memory={dialog.memory}
        onClose={()=>setDialog(null)} onUpdated={setAlbum} />}
    </>
  );
}

export default function Albums() {
  const {id} = useParams();
  return <PageTransition><main className="albums-page">{id ? <AlbumContents key={id} id={id} /> : <AlbumList />}</main></PageTransition>;
}

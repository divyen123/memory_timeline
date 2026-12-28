import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlbumCoverDialog, AlbumDialog, AlbumMemoriesDialog, MemoryCover } from "../components/AlbumDialog";
import PageTransition from "../components/PageTransition";
import { createAlbum, deleteAlbum, getAlbum, getAlbumMemories, getAlbums, setAlbumMemory, updateAlbum } from "../services/api";
import "./Albums.css";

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
    }catch(err){ if(request === version.current){ setError(err.response?.data?.message || "Unable to load albums"); } }
    finally{ if(request === version.current){ setBusy(false); } }
  }, [fetchPage, field]);
  useEffect(()=>{
    const requests = version;
    load(1, true);
    return ()=>{ requests.current++; };
  }, [load]);
  return {items, hasMore, busy, error, reload:()=>load(1, true), more:()=>load(page+1, false)};
}

function AlbumNameDialog({album, onClose, onSaved}) {
  const [name, setName] = useState(album?.name || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (event)=>{
    event.preventDefault();
    if(!name.trim()){ return; }
    setBusy(true);
    try{
      const {data} = album ? await updateAlbum(album._id, {name:name.trim()}) : await createAlbum(name.trim());
      onSaved(data.album);
      onClose();
    }catch(err){ setError(err.response?.data?.message || "Unable to save album"); }
    finally{ setBusy(false); }
  };
  return (
    <AlbumDialog title={album ? "Rename album" : "Create album"} onClose={onClose}>
      <form className="album-inline-form" onSubmit={save}>
        <label>Album name<input autoFocus maxLength={80} value={name} onChange={event=>setName(event.target.value)} /></label>
        <button disabled={busy || !name.trim()}>{busy ? "Saving…" : "Save"}</button>
      </form>
      {error && <p role="alert">{error}</p>}
    </AlbumDialog>
  );
}

function AlbumList() {
  const fetchPage = useCallback(page=>getAlbums({page, limit:24}), []);
  const {items, hasMore, busy, error, reload, more} = usePages(fetchPage, "albums");
  const [editing, setEditing] = useState(null);
  const [message, setMessage] = useState("");
  const remove = async (album)=>{
    if(!window.confirm(`Delete “${album.name}”? Its memories will remain on the timeline.`)){ return; }
    try{
      await deleteAlbum(album._id);
      setMessage("Album deleted. Memories kept on the timeline.");
      reload();
    }catch(err){ setMessage(err.response?.data?.message || "Unable to delete album"); }
  };
  return (
    <>
      <header className="albums-header">
        <div><Link to="/timeline">← Timeline</Link><h1>Albums</h1><p>Organize related memories into collections.</p></div>
        <button type="button" onClick={()=>setEditing({})}>Create album</button>
      </header>
      {(error || message) && <p role="status">{error || message}</p>}
      {!busy && !items.length && !error && <p>No albums yet. Create one to start collecting memories.</p>}
      <div className="albums-grid">
        {items.map(album=>(
          <article className="album-tile" key={album._id}>
            <Link to={`/albums/${album._id}`}>
              <div className="album-cover"><MemoryCover memory={album.cover} index={album.coverImageIndex} /></div>
              <h2>{album.name}</h2><span>{album.count} {album.count === 1 ? "memory" : "memories"}</span>
            </Link>
            <div className="album-tile-actions">
              <button type="button" onClick={()=>setEditing(album)}>Rename</button>
              <button type="button" onClick={()=>remove(album)}>Delete</button>
            </div>
          </article>
        ))}
      </div>
      {busy && <p role="status">Loading…</p>}
      {hasMore && <button type="button" disabled={busy} onClick={more}>Load more albums</button>}
      {editing && <AlbumNameDialog album={editing._id ? editing : null} onClose={()=>setEditing(null)} onSaved={reload} />}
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
      <header className="albums-header">
        <div><Link to="/albums">← Albums</Link><h1>{album?.name || "Album"}</h1>
          {album && <p>{album.count} {album.count === 1 ? "memory" : "memories"}</p>}
        </div>
        {album && <button type="button" onClick={()=>setDialog({type:"add"})}>Add memories</button>}
      </header>
      {(error || message) && <p role="status">{error || message}</p>}
      {!busy && !items.length && album && <p>This album is empty. Add memories to get started.</p>}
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

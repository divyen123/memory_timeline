import { useCallback, useEffect, useRef, useState } from "react";
import { createAlbum, getAlbums, getMemories, getMemory, setAlbumMemory, updateAlbum } from "../services/api";
import { FolderPreview, MemoryCover } from "./AlbumArtwork";
import { pickDefaultColor } from "./albumAppearance";
import { NewAlbumColorField } from "./AlbumColorPicker";

export function AlbumDialog({title, onClose, children, nameInput}) {
  const ref = useRef(null);
  useEffect(()=>{
    const dialog = ref.current;
    dialog.showModal();
    nameInput?.current?.focus();
    nameInput?.current?.select();
    return ()=>dialog.close();
  }, [nameInput]);
  return (
    <dialog ref={ref} className="album-dialog" aria-label={title} onCancel={onClose}
      onClick={(event)=>{ if(event.target === event.currentTarget){ onClose(); } }}>
      <div className="album-dialog-content">
        <header><h2>{title}</h2><button className="album-dialog-close" type="button" onClick={onClose} aria-label="Close dialog">×</button></header>
        {children}
      </div>
    </dialog>
  );
}

export function MemoryAlbumsDialog({memoryId, onClose, onChanged}) {
  const [albums, setAlbums] = useState([]);
  const [included, setIncluded] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [busy, setBusy] = useState(true);
  const [name, setName] = useState("");
  const [color, setColor] = useState(null);
  const [defaultColor, setDefaultColor] = useState(pickDefaultColor);
  const [cover, setCover] = useState(null);
  const imageCount = cover?.images?.length || (cover?.image ? 1 : 0);
  const [error, setError] = useState("");
  const load = useCallback(async (nextPage, replace)=>{
    setBusy(true);
    try{
      const {data} = await getAlbums({page:nextPage, limit:24, view:"choices"});
      setAlbums(current=>replace ? data.albums : [
        ...current, ...data.albums.filter(album=>!current.some(item=>item._id === album._id))
      ]);
      setPage(nextPage);
      setHasMore(data.hasMore);
    }catch(err){ setError(err.response?.data?.message || "Unable to load albums"); }
    finally{ setBusy(false); }
  }, []);
  useEffect(()=>{
    let active = true;
    Promise.all([getMemory(memoryId), getAlbums({page:1, limit:24, view:"choices"})]).then(([memory, list])=>{
      if(!active){ return; }
      setCover(memory.data);
      setIncluded(memory.data.albumIds || []);
      setAlbums(list.data.albums);
      setHasMore(list.data.hasMore);
    }).catch((err)=>{ if(active){ setError(err.response?.data?.message || "Unable to load albums"); } })
      .finally(()=>{ if(active){ setBusy(false); } });
    return ()=>{ active = false; };
  }, [memoryId]);

  const toggle = async (id, add)=>{
    setBusy(true);
    setError("");
    try{
      const {data} = await setAlbumMemory(id, memoryId, add);
      setIncluded(data.albumIds || []);
      onChanged?.(data.albumIds || []);
    }catch(err){ setError(err.response?.data?.message || "Unable to update album"); }
    finally{ setBusy(false); }
  };
  const create = async (event)=>{
    event.preventDefault();
    if(!name.trim()){ return; }
    setBusy(true);
    setError("");
    try{
      const {data} = await createAlbum(name.trim(), color, defaultColor);
      setAlbums(current=>[data.album, ...current]);
      setName("");
      setColor(null);
      setDefaultColor(pickDefaultColor);
      const result = await setAlbumMemory(data.album._id, memoryId, true);
      setIncluded(result.data.albumIds || []);
      onChanged?.(result.data.albumIds || []);
    }catch(err){ setError(err.response?.data?.message || "Unable to create or add to album"); }
    finally{ setBusy(false); }
  };
  return (
    <AlbumDialog title="Add to albums" onClose={onClose}>
      <p>Choose any albums for this memory.</p>
      {error && <p role="alert">{error}</p>}
      <div className="album-dialog-list">
        {albums.map(album=>(
          <label className="album-choice" key={album._id}>
            <input type="checkbox" checked={included.includes(album._id)} disabled={busy}
              onChange={event=>toggle(album._id, event.target.checked)} />
            <span>{album.name}</span>
          </label>
        ))}
      </div>
      {hasMore && <button type="button" disabled={busy} onClick={()=>load(page+1, false)}>Load more albums</button>}
      <form className="album-inline-form" onSubmit={create}>
        <div className="album-quick-preview">
          <FolderPreview compact album={{name, imageCount, cover:imageCount ? cover : null}} color={color ?? defaultColor} />
          <input aria-label="New album name" placeholder="New album name" maxLength={80}
            value={name} onChange={event=>setName(event.target.value)} />
        </div>
        <NewAlbumColorField compact color={color} onChange={setColor} busy={busy} />
        <div className="album-dialog-actions">
          <button type="button" onClick={onClose}>Done</button>
          <button className="album-save-button" disabled={busy || !name.trim()}>Create and add</button>
        </div>
      </form>
    </AlbumDialog>
  );
}

export function AlbumMemoriesDialog({albumId, onClose, onAdded}) {
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const version = useRef(0);
  useEffect(()=>{
    const timer = window.setTimeout(()=>setQuery(search.trim()), 300);
    return ()=>window.clearTimeout(timer);
  }, [search]);
  const load = useCallback(async (nextPage, replace)=>{
    const request = ++version.current;
    setBusy(true);
    try{
      const {data} = await getMemories({page:nextPage, limit:24, search:query || undefined});
      if(request !== version.current){ return; }
      setItems(current=>replace ? data.memories : [...current, ...data.memories]);
      setPage(nextPage);
      setHasMore(data.hasMore);
      setError("");
    }catch(err){ if(request === version.current){ setError(err.response?.data?.message || "Unable to load memories"); } }
    finally{ if(request === version.current){ setBusy(false); } }
  }, [query]);
  useEffect(()=>{
    const requests = version;
    load(1, true);
    return ()=>{ requests.current++; };
  }, [load]);
  const toggle = async (memory)=>{
    const add = !(memory.albumIds || []).includes(albumId);
    setBusy(true);
    try{
      const {data} = await setAlbumMemory(albumId, memory._id, add);
      setItems(current=>current.map(item=>item._id === memory._id ? {...item, albumIds:data.albumIds} : item));
      onAdded();
      setError("");
    }catch(err){ setError(err.response?.data?.message || "Unable to update album"); }
    finally{ setBusy(false); }
  };
  return (
    <AlbumDialog title="Choose memories" onClose={onClose}>
      <input type="search" placeholder="Search memories" aria-label="Search memories"
        value={search} onChange={event=>setSearch(event.target.value)} />
      {error && <p role="alert">{error}</p>}
      <div className="album-dialog-list">
        {items.map(memory=>(
          <div className="album-memory-choice" key={memory._id}>
            <MemoryCover memory={memory} />
            <span>{memory.title}</span>
            <button type="button" disabled={busy} onClick={()=>toggle(memory)}>
              {(memory.albumIds || []).includes(albumId) ? "Remove" : "Add"}
            </button>
          </div>
        ))}
      </div>
      {busy && <p role="status">Loading…</p>}
      {hasMore && <button type="button" disabled={busy} onClick={()=>load(page+1, false)}>Load more memories</button>}
      <button type="button" onClick={onClose}>Done</button>
    </AlbumDialog>
  );
}

export function AlbumCoverDialog({albumId, memory, onClose, onUpdated}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const count = memory.images?.length || (memory.image ? 1 : 0);
  const choose = async (index)=>{
    setBusy(true);
    try{
      const {data} = await updateAlbum(albumId, {coverMemoryId:memory._id, coverImageIndex:index});
      onUpdated(data.album);
      onClose();
    }catch(err){ setError(err.response?.data?.message || "Unable to set cover"); }
    finally{ setBusy(false); }
  };
  return (
    <AlbumDialog title="Choose cover photo" onClose={onClose}>
      {error && <p role="alert">{error}</p>}
      <div className="album-cover-options">
        {Array.from({length:count}, (_, index)=>(
          <button key={index} type="button" disabled={busy} onClick={()=>choose(index)} aria-label={`Use photo ${index+1} as cover`}>
            <MemoryCover memory={memory} index={index} />
          </button>
        ))}
      </div>
    </AlbumDialog>
  );
}

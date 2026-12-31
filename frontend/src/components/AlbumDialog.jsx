import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check } from "lucide-react";
import { addAlbumMemories, createAlbum, getAlbums, getMemories, getMemory, setAlbumMemory, updateAlbum } from "../services/api";
import { AlbumJacket, FolderPreview, MemoryCover } from "./AlbumArtwork";
import { defaultColor as albumDefaultColor, pickDefaultColor } from "./albumAppearance";
import { AlbumColorField } from "./AlbumColorPicker";

export function AlbumDialog({title, onClose, children, nameInput, saving = false, className = "", onKeyDown}) {
  const ref = useRef(null);
  useEffect(()=>{
    const dialog = ref.current;
    dialog.showModal();
    nameInput?.current?.focus();
    nameInput?.current?.select();
    return ()=>dialog.close();
  }, [nameInput]);
  return (
    <dialog ref={ref} className={`album-dialog ${className}`.trim()} aria-label={title} data-modal-busy={saving || undefined}
      onKeyDown={onKeyDown}
      onCancel={event=>{ event.preventDefault(); if(!saving){ onClose(); } }}
      onClick={(event)=>{ if(!saving && event.target === event.currentTarget){ onClose(); } }}>
      <div className="album-dialog-content">
        <header><h2>{title}</h2><button className="album-dialog-close" type="button" disabled={saving} onClick={onClose} aria-label="Close dialog">×</button></header>
        {children}
      </div>
    </dialog>
  );
}

export function AlbumEditorDialog({album, onClose, onSaved, folderMode = false}) {
  const nameInput = useRef(null);
  const [name, setName] = useState(album?.name || "");
  const initialColor = album?.color ?? null;
  const [color, setColor] = useState(initialColor);
  const [baseColor] = useState(()=>album ? albumDefaultColor(album) : pickDefaultColor());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const trimmedName = name.trim();
  const preview = album
    ? {...album, name:trimmedName || album.name}
    : {name:trimmedName || (folderMode ? "New folder" : "New album"), imageCount:0};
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
    }catch(err){
      setError(folderMode && err.response?.status === 409
        ? "A folder with that name already exists."
        : err.response?.data?.message || (folderMode ? "Unable to create folder." : "Unable to save album."));
    }finally{ setBusy(false); }
  };
  return (
    <AlbumDialog className="album-glass-dialog" title={folderMode ? "Create folder" : album ? "Edit album" : "Create album"}
      onClose={onClose} nameInput={nameInput} saving={busy}>
      <form className="album-name-form" onSubmit={save}>
        {folderMode ? <FolderPreview album={preview} color={color ?? baseColor} /> : (
          <div className="album-editor-preview" aria-hidden="true">
            <AlbumJacket album={{count:0, ...preview}} color={color ?? baseColor} />
          </div>
        )}
        <label>
          {folderMode ? "Folder name" : "Album name"}
          <input ref={nameInput} maxLength={80} value={name} disabled={busy}
            onChange={event=>{ setName(event.target.value); setError(""); }} />
        </label>
        <AlbumColorField color={color} onChange={setColor} busy={busy} />
        <button className="album-save-button" disabled={!canSave}>{busy ? "Saving…" : folderMode ? "Create folder" : "Save"}</button>
      </form>
      {error && <p role="alert">{error}</p>}
    </AlbumDialog>
  );
}

export function MemoryAlbumsDialog({memoryId, selection, onClose, onChanged, onAdded, folderMode = false}) {
  const bulk = Boolean(selection);
  const [albums, setAlbums] = useState([]);
  const [included, setIncluded] = useState([]);
  const [target, setTarget] = useState(null);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const busy = loading || saving;
  const [name, setName] = useState("");
  const [color, setColor] = useState(null);
  const [defaultColor, setDefaultColor] = useState(pickDefaultColor);
  const [singleMemory, setSingleMemory] = useState(null);
  const creating = !bulk || target === "new" || !albums.length;
  const preview = useMemo(()=>{
    let imageCount = 0;
    let cover = null;
    for(const memory of selection?.values() ?? [singleMemory]){
      const count = memory?.images?.length || (memory?.image ? 1 : 0);
      imageCount += count;
      if(count && (!cover || memory.date > cover.date)){ cover = memory; }
    }
    return {imageCount, cover};
  }, [selection, singleMemory]);
  const [error, setError] = useState("");
  const version = useRef(0);
  const load = useCallback(async nextPage=>{
    const request = ++version.current;
    setLoading(true);
    setError("");
    try{
      const [{data}, memory] = await Promise.all([
        getAlbums({page:nextPage, limit:24, view:"choices"}),
        memoryId && nextPage === 1 ? getMemory(memoryId) : null
      ]);
      if(request !== version.current){ return; }
      if(memory){
        setSingleMemory(memory.data);
        setIncluded(memory.data.albumIds || []);
      }
      setAlbums(current=>nextPage === 1 ? data.albums : [
        ...current, ...data.albums.filter(album=>!current.some(item=>item._id === album._id))
      ]);
      setPage(nextPage);
      setHasMore(data.hasMore);
    }catch(err){
      if(request === version.current){ setError(err.response?.data?.message || "Unable to load albums"); }
    }finally{ if(request === version.current){ setLoading(false); } }
  }, [memoryId]);
  useEffect(()=>{
    const requests = version;
    load(1);
    return ()=>{ requests.current++; };
  }, [load]);

  const save = async (album, add = true)=>{
    if(busy){ return; }
    setSaving(true);
    setError("");
    try{
      if(!album){
        const {data} = await createAlbum(name.trim(), color, defaultColor);
        album = data.album;
        // If assignment fails, retry against the new album without creating it twice.
        setAlbums(current=>[data.album, ...current]);
        setTarget(album._id);
        setName("");
        setColor(null);
        setDefaultColor(pickDefaultColor);
      }
      if(bulk){
        const result = await addAlbumMemories(album._id, [...selection.keys()]);
        onAdded(album, result);
      }else{
        const {data} = await setAlbumMemory(album._id, memoryId, add);
        setIncluded(data.albumIds || []);
        onChanged?.(data.albumIds || []);
      }
    }catch(err){
      setError(err.response?.data?.message || (album ? "Unable to update the album. Please retry." : "Unable to create album."));
    }finally{ setSaving(false); }
  };
  const destination = albums.find(album=>album._id === target);
  const canSubmit = !busy && page > 0 && (creating ? name.trim() : destination);
  return (
    <AlbumDialog title={folderMode ? "Add to folder" : bulk ? "Add to album" : "Add to albums"} onClose={onClose} saving={saving}>
      <p>{bulk
        ? `${selection.size} ${selection.size === 1 ? "memory" : "memories"} selected. Existing entries will be skipped.`
        : "Choose any albums for this memory."}</p>
      {error && <p role="alert">{error}</p>}
      {loading && <p role="status">Loading albums…</p>}
      {!loading && !page && <button type="button" onClick={()=>load(1)}>Retry</button>}
      {albums.length > 0 && <div className="album-dialog-list">
        {albums.map(album=>(
          <label className="album-choice" key={album._id}>
            {bulk ? (
              <input type="radio" name="destination" checked={target === album._id} disabled={busy}
                onChange={()=>setTarget(album._id)} />
            ) : (
              <input type="checkbox" checked={included.includes(album._id)} disabled={busy}
                onChange={event=>save(album, event.target.checked)} />
            )}
            <svg width="22" height="20" viewBox="0 0 22 20" fill={album.color ?? albumDefaultColor(album)} aria-hidden="true">
              <path d="M1 4a2 2 0 0 1 2-2h5l2 2h9a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2Z"/>
              <path d="M1 7h20v9a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2Z" fill="white" opacity=".18"/>
            </svg>
            <span>{album.name}</span>
          </label>
        ))}
      </div>}
      {hasMore && <button type="button" disabled={busy} onClick={()=>load(page+1)}>Load more albums</button>}
      {bulk && albums.length > 0 && (
        <label className="album-choice">
          <input type="radio" name="destination" checked={creating} disabled={busy} onChange={()=>setTarget("new")} />
          <span>{folderMode ? "Create a new folder" : "Create a new album"}</span>
        </label>
      )}
      {page > 0 && <form className="album-inline-form" onSubmit={event=>{
        event.preventDefault();
        if(canSubmit){ save(creating ? null : destination); }
      }}>
        {creating && <>
          <div className="album-quick-preview">
            <FolderPreview compact album={{name, ...preview}} color={color ?? defaultColor} />
            <input aria-label={folderMode ? "New folder name" : "New album name"}
              placeholder={folderMode ? "New folder name" : "New album name"} maxLength={80} disabled={busy}
              value={name} onChange={event=>setName(event.target.value)} />
          </div>
          <AlbumColorField compact color={color} onChange={setColor} busy={busy} />
        </>}
        <div className="album-dialog-actions">
          <button type="button" disabled={saving} onClick={onClose}>{bulk ? "Cancel" : "Done"}</button>
          <button className="album-save-button" disabled={!canSubmit}>
            {saving ? "Saving…" : creating ? "Create and add" : folderMode ? "Add to folder" : "Add to album"}
          </button>
        </div>
      </form>}
    </AlbumDialog>
  );
}

export function AlbumMemoriesDialog({albumId, onClose, onAdded}) {
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const busy = loading || saving;
  const [error, setError] = useState("");
  const version = useRef(0);
  useEffect(()=>{
    const timer = window.setTimeout(()=>setQuery(search.trim()), 300);
    return ()=>window.clearTimeout(timer);
  }, [search]);
  const load = useCallback(async (nextPage, replace)=>{
    const request = ++version.current;
    setLoading(true);
    try{
      const {data} = await getMemories({page:nextPage, limit:24, search:query || undefined});
      if(request !== version.current){ return; }
      setItems(current=>replace ? data.memories : [...current, ...data.memories]);
      setPage(nextPage);
      setHasMore(data.hasMore);
      setError("");
    }catch(err){ if(request === version.current){ setError(err.response?.data?.message || "Unable to load memories"); } }
    finally{ if(request === version.current){ setLoading(false); } }
  }, [query]);
  useEffect(()=>{
    const requests = version;
    load(1, true);
    return ()=>{ requests.current++; };
  }, [load]);
  const toggle = async (memory)=>{
    const add = !(memory.albumIds || []).includes(albumId);
    setSaving(true);
    try{
      const {data} = await setAlbumMemory(albumId, memory._id, add);
      setItems(current=>current.map(item=>item._id === memory._id ? {...item, albumIds:data.albumIds} : item));
      onAdded();
      setError("");
    }catch(err){ setError(err.response?.data?.message || "Unable to update album"); }
    finally{ setSaving(false); }
  };
  return (
    <AlbumDialog className="album-glass-dialog album-memory-picker" title="Choose memories" onClose={onClose} saving={saving}>
      <input type="search" placeholder="Search memories" aria-label="Search memories"
        readOnly={saving} value={search} onChange={event=>setSearch(event.target.value)} />
      {error && <p role="alert">{error}</p>}
      <div className="album-dialog-list">
        {!items.length && !error && !busy && (
          <p role="status">{query ? "No matching memories." : "Your timeline is empty."}</p>
        )}
        {items.map(memory=>{
          const member = memory.albumIds?.includes(albumId) ?? false;
          const title = memory.title || "Untitled memory";
          return (
            <div className="album-memory-choice" key={memory._id}>
              <MemoryCover memory={memory} />
              <span>{title}</span>
              <button type="button" disabled={busy} onClick={()=>toggle(memory)} data-member={member}
                aria-label={member ? "Remove " + title + " from album" : "Add " + title + " to album"}>
                {member ? "Remove" : "Add"}
              </button>
            </div>
          );
        })}
      </div>
      {loading && <p role="status">Loading…</p>}
      <div className="album-dialog-actions">
        {hasMore && <button type="button" disabled={busy} onClick={()=>load(page+1, false)}>Load more memories</button>}
        <button className="album-save-button" type="button" disabled={saving} onClick={onClose}>{saving ? "Saving…" : "Done"}</button>
      </div>
    </AlbumDialog>
  );
}

export function AlbumCoverDialog({album, memory, onClose, onUpdated}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const count = memory.images?.length || (memory.image ? 1 : 0);
  const choose = async (index)=>{
    setBusy(true);
    try{
      const {data} = await updateAlbum(album._id, {coverMemoryId:memory._id, coverImageIndex:index});
      onUpdated(data.album);
      onClose();
    }catch(err){ setError(err.response?.data?.message || "Unable to set cover"); }
    finally{ setBusy(false); }
  };
  return (
    <AlbumDialog title="Choose cover photo" onClose={onClose} saving={busy}>
      {error && <p role="alert">{error}</p>}
      <div className="album-cover-options">
        {Array.from({length:count}, (_, index)=>{
          const current = album.cover?._id === memory._id && album.coverImageIndex === index;
          return (
            <button key={index} type="button" disabled={busy} onClick={()=>choose(index)}
              aria-current={current} aria-label={`Use photo ${index+1} as cover`}>
              <MemoryCover memory={memory} index={index} />
              {current && <Check aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </AlbumDialog>
  );
}

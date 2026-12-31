import { useCallback, useEffect, useRef, useState } from "react";
import { LayoutGroup } from "framer-motion";
import { useNavigate, useParams } from "react-router-dom";
import { AlbumCoverDialog, AlbumDialog, AlbumEditorDialog, AlbumMemoriesDialog } from "../components/AlbumDialog";
import { AlbumMenu, AlbumMenuTrigger } from "../components/AlbumMenu";
import { ArrowLeft, FolderOpen, Images, LayoutGrid, List, Pencil, Plus, RefreshCw, Search, X } from "lucide-react";
import { JournalPage, JournalTitle, LibraryHeader, LibrarySort } from "../components/JournalPage";
import JournalPrint from "../components/JournalPrint";
import { AlbumCounts } from "../components/AlbumArtwork";
import { defaultColor } from "../components/albumAppearance";
import useKeyboardShortcuts from "../components/useKeyboardShortcuts";
import MemoryTile from "../components/MemoryTile";
import MemoryPreview from "../components/MemoryPreview";
import useMemoryPreview from "../components/useMemoryPreview";
import { loadSettings } from "../settings";
import AlbumFolders from "../components/AlbumFolders";
import useAutoDismissMessage from "../components/useAutoDismissMessage";
import PageTransition from "../components/PageTransition";
import { deleteAlbum, getAlbum, getAlbumMemories, getAlbums, setAlbumMemory, toggleFavorite, togglePin } from "../services/api";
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
    }catch(err){
      if(request === version.current){
        if(replace){ setItems([]); setHasMore(false); }
        setError(albumLoadMessage(err));
      }
    }
    finally{ if(request === version.current){ setBusy(false); } }
  }, [fetchPage, field]);
  useEffect(()=>{
    const requests = version;
    load(1, true);
    return ()=>{ requests.current++; };
  }, [load]);
  return {items, setItems, hasMore, busy, error, reload:()=>load(1, true), more:()=>load(page+1, false)};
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
    <AlbumDialog title="Delete album?" onClose={onClose} saving={busy}>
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

function AlbumViews({view, onChange, choices, label}){
  return (
    <div className="journal-views" role="group" aria-label={label}>
      {choices.map(({id, name, icon})=>(
        <button key={id} type="button" title={name} aria-label={name}
          aria-pressed={view === id} onClick={()=>onChange(id)}>
          {icon}
        </button>
      ))}
    </div>
  );
}

const libraryViews = [
  {id:"grid", name:"Grid view", icon:<LayoutGrid />},
  {id:"list", name:"List view", icon:<List />}
];
const memoryViews = [
  {id:"timeline", name:"Timeline view", icon:<Images />},
  {id:"compact", name:"Tile view", icon:<LayoutGrid />}
];

function AlbumNotice({error, onRetry, onAction, filtered, detail}){
  const title = error ? "Couldn’t load " + (detail ? "this album" : "your albums")
    : filtered ? "No matching albums" : detail ? "This album is empty" : "Your first album";
  const hint = error || (filtered ? "Try another album name." : detail
    ? "Choose memories from your timeline to add here."
    : "Create an album to keep related memories together.");
  const label = error ? "Retry" : filtered ? "Show all albums" : detail ? "Add memories" : "Create album";
  return (
    <section className="journal-empty album-notice" role={error ? "alert" : "status"}>
      <div className="journal-keepsake" aria-hidden="true">
        <i /><i /><span>{error ? <RefreshCw /> : filtered ? <Search /> : <FolderOpen />}</span>
      </div>
      <h2>{title}</h2>
      <p>{hint}</p>
      <button type="button" className="journal-new" onClick={error ? onRetry : onAction}>
        {error ? <RefreshCw /> : filtered ? <X /> : <Plus />}{label}
      </button>
    </section>
  );
}

function AlbumPaging({busy, hasMore, error, onMore, label}){
  if(!busy && !hasMore){ return null; }
  return (
    <div className="load-more-sentinel">
      {busy ? <p role="status">Loading {label}…</p> : (
        <>
          {error && <p role="alert">{error}</p>}
          <button type="button" onClick={onMore}>{error ? "Retry" : "Load more " + label}</button>
        </>
      )}
    </div>
  );
}

function AlbumList({search, setSearch, sort, setSort}) {
  const [view, setView] = useState(()=>sessionStorage.getItem("album-library-view") === "list" ? "list" : "grid");
  const [query, setQuery] = useState(()=>search.trim());
  const input = useRef(null);
  const fetchPage = useCallback(page=>getAlbums({page, limit:24, search:query || undefined, sort}), [query, sort]);
  const {items, setItems, hasMore, busy, error, reload, more} = usePages(fetchPage, "albums");
  const [dialog, setDialog] = useState(null);
  const [message, setMessage] = useState("");
  useAutoDismissMessage(message, setMessage);

  useEffect(()=>{
    const timer = window.setTimeout(()=>setQuery(search.trim()), 220);
    return ()=>window.clearTimeout(timer);
  }, [search]);

  const focusSearch = ()=>{
    window.scrollTo(0, 0);
    input.current?.focus({preventScroll:true});
  };
  useKeyboardShortcuts(event=>{
    if(event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey){
      event.preventDefault();
      focusSearch();
    }
  });

  const clearSearch = ()=>{
    setSearch("");
    setQuery("");
    focusSearch();
  };
  const create = ()=>setDialog({type:"create"});
  const saved = album=>{
    if(dialog.type === "create"){
      if(!query && sort === "newest"){ reload(); }
      setSort("newest");
      setSearch("");
      setQuery("");
      setMessage("Album created");
    }else if(query || sort === "alphabetical"){
      reload();
    }else{
      setItems(current=>current.map(item=>item._id === album._id ? album : item));
    }
  };
  const deleted = ()=>{
    setMessage("Album deleted. Memories kept on the timeline.");
    reload();
  };
  const empty = !busy && !error && !items.length && !query && !search;
  return (
    <>
      <JournalTitle>My <em>albums</em></JournalTitle>
      {!empty && (
        <div className="journal-toolbar album-tools">
          <div className="journal-find">
            <Search aria-hidden="true" />
            <input type="search" ref={input} placeholder="Search albums…" aria-label="Search albums"
              maxLength={80} value={search} onChange={event=>setSearch(event.target.value)}
              onKeyDown={event=>{
                if(event.key === "Escape"){ clearSearch(); event.target.blur(); }
                if(event.key === "Enter"){ setQuery(search.trim()); }
              }} />
            {search ? <button type="button" aria-label="Clear search" onClick={clearSearch}><X /></button>
              : <kbd aria-hidden="true">/</kbd>}
          </div>
          <LibrarySort label="Sort albums" value={sort} onChange={setSort}>
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="alphabetical">Name A–Z</option>
          </LibrarySort>
          <AlbumViews view={view} label="Album layout" choices={libraryViews}
            onChange={next=>{ setView(next); sessionStorage.setItem("album-library-view",next); }} />
          <button type="button" className="journal-new" onClick={create}><Plus />Create album</button>
        </div>
      )}
      {message && <div className="toast" role="status">{message}</div>}
      {!busy && !items.length && (
        <AlbumNotice error={error} onRetry={reload} filtered={!!query} onAction={query ? clearSearch : create} />
      )}
      {items.length > 0 && <AlbumFolders albums={items} view={view} onAction={setDialog} />}
      <AlbumPaging busy={busy} error={error} hasMore={hasMore} onMore={more} label="albums" />
      {dialog?.type === "delete" && <AlbumDeleteDialog album={dialog.album} onClose={()=>setDialog(null)} onDeleted={deleted} />}
      {(dialog?.type === "create" || dialog?.type === "edit") && (
        <AlbumEditorDialog album={dialog.album} onClose={()=>setDialog(null)} onSaved={saved} />
      )}
    </>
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
  const [albumError, setAlbumError] = useState("");
  const albumRequest = useRef(0);
  const refreshAlbum = useCallback(async ()=>{
    const request = ++albumRequest.current;
    setAlbumError("");
    try{
      const {data} = await getAlbum(id);
      if(request === albumRequest.current){ setAlbum(data.album); }
    }catch(err){
      if(request === albumRequest.current){ setAlbum(null); setAlbumError(albumLoadMessage(err)); }
    }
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
    if(type === "details"){ navigate("/memory/" + memory._id, {state:{returnTo:"/albums/" + id}}); }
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
    setPinningMemoryIds(ids=>[...ids,memory._id]);
    try{
      const {data} = await togglePin(memory._id, !memory.pinned);
      updateMemory(memory._id, {pinned:Boolean(data.pinned)});
      setMessage(data.pinned ? "Memory pinned" : "Memory unpinned");
    }catch{ setMessage("Unable to update pin"); }
    finally{ setPinningMemoryIds(ids=>ids.filter(id=>id !== memory._id)); }
  };
  useAutoDismissMessage(message, setMessage);
  const addMemories = ()=>setDialog({type:"add"});
  const showControls = Boolean(album && items.length);
  const loadError = albumError || error;
  return (
    <LayoutGroup id="album-memory-preview">
      <div className="album-heading">
        <JournalTitle><em>{album?.name || "Album"}</em></JournalTitle>
      </div>
      <div className="journal-toolbar album-detail-tools">
        <button type="button" className="journal-tool album-return" onClick={()=>navigate("/albums")}
          aria-label="All albums" title="Back to albums">
          <ArrowLeft /><span>All albums</span>
        </button>
        {album && (
          <div className="album-summary">
            <span className="album-color-dot" style={{backgroundColor:album.color ?? defaultColor(album)}} />
            <AlbumCounts album={album} />
            <button type="button" className="album-pencil" aria-label="Edit album"
              title="Edit album" onClick={()=>setDialog({type:"edit"})}><Pencil /></button>
          </div>
        )}
        {showControls && (
          <>
            <AlbumViews view={view} label="Album view" choices={memoryViews} onChange={changeView} />
            <button type="button" className="journal-new" onClick={addMemories}><Plus />Add memories</button>
          </>
        )}
      </div>
      {message && <div className="toast" role="status">{message}</div>}
      {!busy && (!items.length || albumError) && (album || loadError) && (
        <AlbumNotice detail error={loadError} onRetry={added} onAction={addMemories} />
      )}
      {showControls && (
        <div className={view === "timeline" ? "album-memories timeline" : "album-memories small-cards-view"}>
          {items.map(memory=>(
            <AlbumMenuTrigger key={memory._id} memory={memory} expanded={menu?.memory._id === memory._id} setMenu={setMenu}>
              {controls=>view === "timeline" ? (
                <JournalPrint memory={memory} menu={controls} onPreview={preview.openPreviewMemory}
                  onFavorite={favorite} onPin={pin} pinning={pinningMemoryIds.includes(memory._id)}
                  isTransitionDimmed={Boolean(preview.previewMemory) && preview.previewMemory._id !== memory._id}
                  isTransitionSource={!preview.disablePreviewSharedLayout && preview.previewMemory?._id === memory._id} />
              ) : (
                <MemoryTile memory={memory} menu={controls} onPreview={preview.openPreviewMemory} />
              )}
            </AlbumMenuTrigger>
          ))}
        </div>
      )}
      {menu && <AlbumMenu menu={menu} onClose={setMenu} onAction={act} />}
      <AlbumPaging busy={busy} error={error} hasMore={hasMore && !!album} onMore={more} label="memories" />
      {dialog?.type === "edit" && <AlbumEditorDialog album={album} onClose={()=>setDialog(null)} onSaved={setAlbum} />}
      {dialog?.type === "add" && <AlbumMemoriesDialog albumId={id} onClose={()=>setDialog(null)} onAdded={added} />}
      {dialog?.type === "cover" && <AlbumCoverDialog album={album} memory={dialog.memory}
        onClose={()=>setDialog(null)} onUpdated={updated=>{ setAlbum(updated); setMessage("Album cover updated"); }} />}
      <MemoryPreview preview={preview} setMessage={setMessage} handleFavorite={favorite}
        handlePin={pin} pinningMemoryIds={pinningMemoryIds} onCollectionChange={added} />
    </LayoutGroup>
  );
}

export default function Albums({settings, darkMode, onToggleTheme, onLogout}) {
  const {id} = useParams();
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("newest");
  useEffect(()=>{ window.scrollTo(0,0); },[id]);
  return (
    <PageTransition>
      <JournalPage settings={settings} darkMode={darkMode} className="albums-page">
        <LibraryHeader active="albums" darkMode={darkMode} onToggleTheme={onToggleTheme} onLogout={onLogout} />
        {id ? <AlbumContents key={id} id={id} /> : (
          <AlbumList search={search} setSearch={setSearch} sort={sort} setSort={setSort} />
        )}
      </JournalPage>
    </PageTransition>
  );
}

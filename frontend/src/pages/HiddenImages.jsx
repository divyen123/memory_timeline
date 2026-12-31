import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft, CalendarDays, Check, Ellipsis, Eye, EyeOff, Images, Info,
  LayoutGrid, LockKeyhole, RefreshCw, Search, SquareCheckBig, Trash2, X
} from "lucide-react";
import { AlbumDialog } from "../components/AlbumDialog";
import HiddenAccess from "../components/HiddenAccess";
import { JournalPage, LibraryHeader } from "../components/JournalPage";
import { JournalPhotoDialog, JournalStack } from "../components/JournalPhotoDialog";
import JournalPrint from "../components/JournalPrint";
import MemoryTile from "../components/MemoryTile";
import PageTransition from "../components/PageTransition";
import { TimelineMemoryDialog, TimelineMemoryMenu } from "../components/TimelineMemoryActions";
import useAutoDismissMessage from "../components/useAutoDismissMessage";
import useKeyboardShortcuts, { focusedMemory } from "../components/useKeyboardShortcuts";
import { getHiddenMemories, permanentlyDeleteHiddenMemory, unhideMemory } from "../services/api";
import "./HiddenImages.css";

const views = [
  {id:"timeline", label:"Timeline view", icon:<Images />},
  {id:"calendar", label:"Calendar view", icon:<CalendarDays />},
  {id:"compact", label:"Tile view", icon:<LayoutGrid />}
];
const month = new Intl.DateTimeFormat("en-GB", {month:"long", year:"numeric", timeZone:"UTC"});
const longDate = new Intl.DateTimeFormat("en-GB", {dateStyle:"long", timeZone:"UTC"});

function HiddenNotice({error, filtered, onRetry, onClear, settingsError}){
  const navigate = useNavigate();
  return (
    <section className="journal-empty private-notice" role={error ? "alert" : "status"}>
      <div className="journal-keepsake" aria-hidden="true">
        <i /><i /><span>{error ? <RefreshCw /> : filtered ? <Search /> : <EyeOff />}</span>
      </div>
      <h2>{settingsError ? "Couldn’t load PIN settings" : error ? "Couldn’t load hidden images"
        : filtered ? "No matching memories" : "No hidden images"}</h2>
      <p>{error || (filtered ? "Try another title or category." : "Memories you hide from your timeline will appear here.")}</p>
      <button type="button" className="journal-new" onClick={error ? onRetry : filtered ? onClear : ()=>navigate("/timeline")}>
        {error ? <><RefreshCw />Retry</> : filtered ? <><X />Show all memories</> : <><ArrowLeft />Back to memories</>}
      </button>
    </section>
  );
}

function HiddenPreview({memory, close, request}){
  const date = new Date(memory.date);
  return (
    <JournalPhotoDialog item={memory} onClose={close}>
      <p className="private-date">
        {Number.isFinite(+date) && <time>{longDate.format(date)}</time>}
        {memory.category && <span>{memory.category}</span>}
      </p>
      {memory.description && <div className="private-story" dangerouslySetInnerHTML={{__html:memory.description}} />}
      <div className="album-dialog-actions">
        <button type="button" className="private-danger" aria-label="Delete permanently"
          onClick={()=>request("delete", [memory])}><Trash2 />Delete</button>
        <button type="button" className="album-save-button" onClick={()=>request("unhide", [memory])}>
          <Eye />Unhide
        </button>
      </div>
    </JournalPhotoDialog>
  );
}

function HiddenConfirmation({action, onClose, onComplete}){
  const [busy, setBusy] = useState(false);
  const [targets, setTargets] = useState(action.targets);
  const [error, setError] = useState("");
  const unhide = action.type === "unhide";
  const count = targets.length;
  const subject = count === 1 ? "“" + (targets[0].title || "Untitled memory") + "”" : count + " selected memories";
  const submit = async ()=>{
    if(busy){ return; }
    setBusy(true);
    setError("");
    const operation = unhide ? unhideMemory : permanentlyDeleteHiddenMemory;
    const results = await Promise.allSettled(targets.map(item=>operation(item._id)));
    const completed = new Set();
    const failed = targets.filter((item, index)=>{
      if(results[index].status === "rejected"){ return true; }
      completed.add(item._id);
      return false;
    });
    onComplete(completed, !failed.length);
    if(failed.length){
      setError((completed.size ? completed.size + " completed. " : "") + "Couldn’t " +
        (unhide ? "unhide" : "delete") + " the remaining " + (failed.length === 1 ? "memory." : "memories.") + " Please try again.");
      setTargets(failed);
      setBusy(false);
    }
  };
  return (
    <AlbumDialog className="private-confirm" saving={busy} onClose={onClose}
      title={unhide ? (count === 1 ? "Unhide memory?" : "Unhide memories?") : "Delete permanently?"}>
      <JournalStack targets={targets} />
      <p>{subject}{unhide ? " will return to your timeline with all attached photos."
        : " and all attached photos will be deleted permanently. You can’t recover them from Trash."}</p>
      {error && <p className="hidden-error" role="alert">{error}</p>}
      <div className="album-dialog-actions">
        <button type="button" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="button" className={unhide ? "album-save-button" : "album-delete-button"} disabled={busy} onClick={submit}>
          {unhide ? <Eye /> : <Trash2 />}
          {busy ? (unhide ? "Unhiding…" : "Deleting…") : unhide ? "Unhide" : "Delete forever"}
        </button>
      </div>
    </AlbumDialog>
  );
}

function HiddenGallery({initialView, onLock}){
  const [memories, setMemories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [view, setView] = useState(initialView);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const [preview, setPreview] = useState(null);
  const [action, setAction] = useState(null);
  const [menu, setMenu] = useState(null);
  const [info, setInfo] = useState(null);
  const [message, setMessage] = useState("");
  const input = useRef(null);
  const selectButton = useRef(null);
  useAutoDismissMessage(message, setMessage);

  useEffect(()=>{
    let active = true;
    getHiddenMemories().then(({data})=>{
      if(active){ setMemories(data.memories || []); }
    }).catch(()=>{
      if(active){ setError("Check your connection and try again."); }
    }).finally(()=>{ if(active){ setLoading(false); } });
    return ()=>{ active = false; };
  }, [retry]);

  const query = search.trim().toLowerCase();
  const matches = useMemo(()=>query ? memories.filter(item=>
    [item.title, item.category].some(value=>value?.toLowerCase().includes(query))
  ) : memories, [memories, query]);
  const months = useMemo(()=>{
    const groups = new Map();
    if(view === "calendar"){
      for(const item of matches){
        const date = new Date(item.date);
        const key = Number.isFinite(+date) ? month.format(date) : "Undated";
        if(!groups.has(key)){ groups.set(key, []); }
        groups.get(key).push(item);
      }
    }
    return groups;
  }, [matches, view]);

  const clear = ()=>{ setSearch(""); input.current?.focus(); };
  const toggle = memory=>setSelected(current=>{
    const next = new Set(current);
    if(!next.delete(memory._id)){ next.add(memory._id); }
    return next;
  });
  const selectAll = ()=>setSelected(new Set(matches.map(memory=>memory._id)));
  const toggleSelecting = ()=>{
    setSelected(selected ? null : new Set());
    selectButton.current?.focus({preventScroll:true});
  };
  const chosen = selected ? matches.filter(memory=>selected.has(memory._id)) : [];
  const request = (type, targets)=>{
    if(targets.length){ setAction({type, targets}); }
  };
  const complete = (completed, done)=>{
    setMemories(current=>current.filter(item=>!completed.has(item._id)));
    if(completed.has(preview?._id)){ setPreview(null); }
    if(selected){
      const remaining = new Set([...selected].filter(id=>!completed.has(id)));
      setSelected(done && !remaining.size ? null : remaining);
    }
    if(done){
      const count = action.targets.length;
      setMessage((count === 1 ? "Memory " : count + " memories ") +
        (action.type === "unhide" ? "unhidden" : "permanently deleted"));
      setAction(null);
    }
  };
  const openMenu = (memory, event)=>{
    event.preventDefault();
    event.stopPropagation();
    const trigger = event.currentTarget;
    const rect = trigger.getBoundingClientRect();
    const pointer = event.type === "contextmenu" && (event.clientX || event.clientY);
    setMenu({memory, trigger, x:pointer ? event.clientX : rect.left + rect.width / 2,
      y:pointer ? event.clientY : rect.bottom + 4});
  };
  const closeMenu = restore=>{
    if(restore){ (menu.trigger.querySelector(".journal-open") || menu.trigger).focus({preventScroll:true}); }
    setMenu(null);
  };
  const context = memory=>({
    onContextMenu:event=>openMenu(memory, event),
    onKeyDown:event=>{
      if(event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")){ openMenu(memory, event); }
    }
  });
  const options = memory=>(
    <button type="button" className="private-more" aria-label={"Actions for " + memory.title}
      aria-haspopup="menu" aria-expanded={menu?.memory === memory} onClick={event=>openMenu(memory, event)}>
      <Ellipsis />
    </button>
  );
  useKeyboardShortcuts(event=>{
    if(event.repeat || !memories.length){ return; }
    const key = event.key.toLowerCase();
    if((event.ctrlKey || event.metaKey) && !event.altKey && key === "a" && selected){
      event.preventDefault();
      selectAll();
      return;
    }
    if(event.ctrlKey || event.metaKey || event.altKey || event.shiftKey){ return; }
    const focused = focusedMemory(event.target, matches)?.memory;
    if(key === "/" && input.current){
      window.scrollTo(0,0);
      input.current.focus({preventScroll:true});
    }else if(key === "v"){
      setView(views[(views.findIndex(item=>item.id === view) + 1) % views.length].id);
    }else if((key === "s" && matches.length) || (key === "escape" && selected)){
      toggleSelecting();
    }else if(key === "i" && focused){
      setInfo(focused);
    }else if(key === "u" || key === "delete"){
      request(key === "u" ? "unhide" : "delete", selected ? chosen : focused ? [focused] : []);
    }else{ return; }
    event.preventDefault();
  });
  const tile = memory=>(
    <MemoryTile key={memory._id} memory={memory} isSelecting={!!selected} selected={selected?.has(memory._id)}
      className={"calendar-memory small-container-memory" + (view === "calendar" ? " calendar-image-memory" : "")}
      showDay={view === "calendar"} onPreview={item=>setPreview(item)} onSelect={toggle}
      menu={{...context(memory), button:!selected && options(memory)}} sharedPreview={false} />
  );

  return (
    <>
      {message && <div className="toast" role="status">{message}</div>}
      <div className="journal-toolbar private-tools">
        {!!memories.length && (
          <>
            <div className="journal-find">
              <Search />
              <input type="search" ref={input} aria-label="Search hidden images" placeholder="Search hidden images…"
                autoComplete="off" value={search} onChange={event=>setSearch(event.target.value)} disabled={!!selected}
                onKeyDown={event=>{ if(event.key === "Escape"){ clear(); event.currentTarget.blur(); } }} />
              {search ? <button type="button" aria-label="Clear search" onClick={clear} disabled={!!selected}><X /></button>
                : <kbd aria-hidden="true">/</kbd>}
            </div>
            <div className="journal-views" role="group" aria-label="Gallery view">
              {views.map(({id,label,icon})=>(
                <button type="button" key={id} aria-label={label} title={label} aria-pressed={view === id}
                  onClick={()=>setView(id)}>{icon}</button>
              ))}
            </div>
            <button type="button" className="journal-tool private-select" ref={selectButton}
              aria-label={selected ? "Done selecting" : "Select images"} disabled={!matches.length}
              aria-pressed={!!selected} onClick={toggleSelecting}>
              {selected ? <><Check />Done</> : <><SquareCheckBig />Select</>}
            </button>
          </>
        )}
        <button type="button" className="journal-tool private-info" aria-label="About permanent deletion"
          title="About permanent deletion" onClick={()=>setInfo("deletion")}><Info /></button>
        <button type="button" className="journal-new private-lock" onClick={onLock} title="Lock hidden images">
          <LockKeyhole />Lock
        </button>
      </div>
      {selected && (
        <div className="private-selection" role="group" aria-label="Selected hidden images">
          <span role="status">{selected.size} selected</span>
          <button type="button" onClick={selected.size === matches.length ? ()=>setSelected(new Set()) : selectAll}>
            {selected.size === matches.length ? "Clear all" : "Select all"}
          </button>
          <button type="button" className="private-danger" disabled={!selected.size} aria-label="Delete permanently"
            onClick={()=>request("delete", chosen)}><Trash2 />Delete</button>
          <button type="button" className="private-unhide" disabled={!selected.size}
            onClick={()=>request("unhide", chosen)}><Eye />Unhide</button>
        </div>
      )}
      {loading ? <p className="private-loading" role="status">Loading hidden images…</p>
        : error || !matches.length ? (
          <HiddenNotice error={error} filtered={!!query && !!memories.length} onClear={clear}
            onRetry={()=>{ setLoading(true); setError(""); setRetry(retry+1); }} />
        ) : view === "calendar" ? (
          <div className="calendar-view">
            {[...months].map(([label, items])=>(
              <section className="calendar-month" key={label}>
                <div className="calendar-month-heading">
                  <h2>{label}</h2>
                  <span className="calendar-month-count">{items.length} {items.length === 1 ? "memory" : "memories"}</span>
                </div>
                <div className="calendar-grid">{items.map(tile)}</div>
              </section>
            ))}
          </div>
        ) : view === "compact" ? (
          <div className="small-cards-view">{matches.map(tile)}</div>
        ) : (
          <section className="timeline" aria-label="Hidden memories">
            {matches.map(memory=>(
              <JournalPrint key={memory._id} memory={memory} sharedPreview={false} onPreview={item=>setPreview(item)}
                selectionMode={!!selected} selected={selected?.has(memory._id)} onSelect={()=>toggle(memory)}
                contextMenu={context(memory)}
                actions={
                  <div className="journal-actions">
                    <button type="button" className="private-reveal" title="Unhide"
                      aria-label={"Unhide " + memory.title} onClick={()=>request("unhide", [memory])}><Eye /></button>
                    {options(memory)}
                    <button type="button" className="private-delete" title="Delete permanently"
                      aria-label={"Permanently delete " + memory.title} onClick={()=>request("delete", [memory])}><Trash2 /></button>
                  </div>
                } />
            ))}
          </section>
        )}
      {menu && <TimelineMemoryMenu menu={menu} hidden onClose={closeMenu} onAction={(type,{memory})=>{
        if(type === "info"){ setInfo(memory); }else{ request(type, [memory]); }
      }} />}
      {info === "deletion" ? (
        <AlbumDialog title="Permanent deletion" onClose={()=>setInfo(null)}>
          <p>Deleting a hidden memory permanently removes all of its photos. It won’t go to Trash.</p>
          <div className="album-dialog-actions">
            <button type="button" className="album-save-button" onClick={()=>setInfo(null)}>Got it</button>
          </div>
        </AlbumDialog>
      ) : info && <TimelineMemoryDialog dialog={{type:"info", memory:info}} onClose={()=>setInfo(null)}
        onView={item=>{ setInfo(null); setPreview(item); }} />}
      {preview && <HiddenPreview memory={preview} close={()=>setPreview(null)} request={request} />}
      {action && <HiddenConfirmation action={action} onClose={()=>setAction(null)} onComplete={complete} />}
    </>
  );
}

export default function HiddenImages({settings, status, onRetry, deviceProfile, darkMode, onToggleTheme, onLogout}){
  const navigate = useNavigate();
  const [openedWith, setOpenedWith] = useState(null);
  const unlocked = status === "ready" && !!openedWith && openedWith === settings.hidePasswordValue;
  useEffect(()=>{
    const lock = ()=>setOpenedWith(null);
    window.addEventListener("pagehide", lock);
    window.addEventListener("popstate", lock);
    return ()=>{
      window.removeEventListener("pagehide", lock);
      window.removeEventListener("popstate", lock);
    };
  }, []);
  useEffect(()=>{ window.scrollTo(0,0); }, [unlocked]);
  return (
    <PageTransition>
      <JournalPage className="private-library" settings={settings} darkMode={darkMode}>
        <LibraryHeader heading={<>Hidden <em>images</em></>} darkMode={darkMode} onToggleTheme={onToggleTheme} onLogout={onLogout}>
          {(unlocked || status === "error") && (
            <button type="button" aria-label="Back to memories" title="Back to memories" onClick={()=>navigate("/timeline")}>
              <ArrowLeft />
            </button>
          )}
        </LibraryHeader>
        {status === "error" ? (
          <HiddenNotice settingsError error="Check your connection and try again." onRetry={onRetry} />
        ) : status === "loading" ? <p className="private-loading" role="status">Loading settings…</p> : unlocked ? (
          <HiddenGallery initialView={settings.defaultMemoryView} onLock={()=>setOpenedWith(null)} />
        ) : (
          <HiddenAccess settings={settings} deviceProfile={deviceProfile} onUnlock={setOpenedWith} />
        )}
      </JournalPage>
    </PageTransition>
  );
}

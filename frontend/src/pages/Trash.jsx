import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft, Check, Clock3, Hourglass, LockKeyhole, RefreshCw,
  RotateCcw, Search, SquareCheckBig, Trash2, X
} from "lucide-react";
import PageTransition from "../components/PageTransition";
import { JournalPage, JournalTitle, LibraryHeader, LibrarySort } from "../components/JournalPage";
import JournalPrint from "../components/JournalPrint";
import { TrashConfirmation, TrashPreview } from "../components/TrashDialogs";
import useAutoDismissMessage from "../components/useAutoDismissMessage";
import useKeyboardShortcuts from "../components/useKeyboardShortcuts";
import { getTrashMemories } from "../services/api";
import { matchTrash, timeLeft, trashItems } from "../trashMemories";
import "./Trash.css";

function TrashNotice({error, filtered, onRetry, onClear, retentionDays}){
  const navigate = useNavigate();
  const title = error ? "Couldn’t load Trash" : filtered ? "No matching memories" : "Trash is empty";
  return (
    <section className="journal-empty trash-notice" role={error ? "alert" : "status"}>
      <div className="journal-keepsake" aria-hidden="true">
        <i /><i /><span>{error ? <RefreshCw /> : filtered ? <Search /> : <Trash2 />}</span>
      </div>
      <h2>{title}</h2>
      <p>{error || (filtered ? "Try a different title or category."
        : `Memories you move to Trash stay here for ${retentionDays} days.`)}</p>
      <button className="journal-new" type="button"
        onClick={error ? onRetry : filtered ? onClear : ()=>navigate("/timeline")}>
        {error ? <><RefreshCw />Retry</> : filtered ? <><X />Show all memories</> : <><ArrowLeft />Back to memories</>}
      </button>
    </section>
  );
}

function Deadline({expiresAt, now}){
  const remaining = timeLeft(expiresAt, now);
  if(!remaining){ return null; }
  const date = new Date(expiresAt);
  return (
    <time className="trash-deadline" dateTime={date.toISOString()}
      title={"Permanent deletion on " + date.toLocaleString()} data-urgent={expiresAt - now <= 3 * 86400000}>
      <Hourglass aria-hidden="true" />{remaining}
    </time>
  );
}

function TrashSelection({items, selected, onSelect, onDone, onRequest, onKeyDown}){
  const all = items.length === selected.size;
  const count = selected.size;
  const selectAll = useRef(null);
  useEffect(()=>{ selectAll.current.focus({preventScroll:true}); }, []);
  useEffect(()=>{
    selectAll.current.indeterminate = count > 0 && !all;
  }, [all, count]);
  const request = type=>onRequest(type, items.filter(item=>selected.has(item._id)));
  return (
    <>
      <div className="journal-toolbar trash-selection">
        <label>
          <input type="checkbox" ref={selectAll} checked={all} onChange={onSelect} onKeyDown={onKeyDown} />
          Select all
        </label>
        <span role="status">{count} selected</span>
        <button type="button" className="journal-tool" onClick={onDone}><Check />Done</button>
      </div>
      <div className="journal-toolbar trash-dock" role="group" aria-label="Selected memory actions">
        <button type="button" className="journal-tool trash-remove" disabled={!count} onClick={()=>request("delete")}>
          <Trash2 />Delete
        </button>
        <button type="button" className="journal-new" disabled={!count} onClick={()=>request("restore")}>
          <RotateCcw />Restore{count > 0 && " (" + count + ")"}
        </button>
      </div>
    </>
  );
}

export default function Trash({settings, darkMode, onToggleTheme, onLogout}){
  const [items, setItems] = useState([]);
  const [retentionDays, setRetentionDays] = useState(30);
  const [now, setNow] = useState(Date.now);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("recent");
  const [selected, setSelected] = useState(null);
  const [preview, setPreview] = useState(null);
  const [action, setAction] = useState(null);
  const requestId = useRef(0);
  const searchInput = useRef(null);
  const selectButton = useRef(null);
  const filtered = Boolean(search.trim());
  const matches = useMemo(()=>matchTrash(items, search, sort), [items, search, sort]);
  useAutoDismissMessage(message, setMessage);

  const load = useCallback(async ()=>{
    const request = ++requestId.current;
    setLoading(true);
    setError("");
    try{
      const {data} = await getTrashMemories();
      if(request !== requestId.current){ return; }
      const days = data.retentionDays > 0 ? data.retentionDays : 30;
      setItems(trashItems(data.memories, days));
      setRetentionDays(days);
      setNow(Date.now());
    }catch{
      if(request === requestId.current){
        setError("Check your connection and try again.");
      }
    }finally{
      if(request === requestId.current){ setLoading(false); }
    }
  }, []);

  useEffect(()=>{
    const requests = requestId;
    load();
    const timer = window.setInterval(()=>setNow(Date.now()), 60000);
    return ()=>{ requests.current++; window.clearInterval(timer); };
  }, [load]);

  const clearSearch = ()=>{
    setSearch("");
    searchInput.current?.focus();
  };
  const toggle = id=>{
    setSelected(current=>{
      const next = new Set(current);
      if(next.has(id)){ next.delete(id); }else{ next.add(id); }
      return next;
    });
  };
  const toggleAll = ()=>setSelected(selected.size === matches.length ? new Set() : new Set(matches.map(item=>item._id)));
  const done = ()=>{
    setSelected(null);
    window.requestAnimationFrame(()=>selectButton.current?.focus({preventScroll:true}));
  };
  const selectionKeys = event=>{
    if(event.key === "Escape"){ event.preventDefault(); done(); }
    if((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a"){
      event.preventDefault();
      setSelected(new Set(matches.map(item=>item._id)));
    }
  };
  useKeyboardShortcuts(event=>{
    if(selected){ selectionKeys(event); }
    else if(event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey && searchInput.current){
      event.preventDefault();
      window.scrollTo(0,0);
      searchInput.current.focus({preventScroll:true});
    }
  });

  const request = (type, targets, all = false)=>setAction({type, targets, all});
  const completed = (count)=>{
    const {type, targets} = action;
    const ids = new Set(targets.map(item=>item._id));
    setPreview(null);
    setAction(null);
    setSelected(null);
    setItems(current=>current.filter(item=>!ids.has(item._id)));
    const verb = type === "restore" ? "restored" : "permanently deleted";
    setMessage(count === targets.length
      ? (count === 1 ? "Memory " : count + " memories ") + verb
      : `${count} ${count === 1 ? "memory" : "memories"} ${verb}. Refreshing Trash…`);
    load();
  };

  return (
    <PageTransition>
      <JournalPage settings={settings} darkMode={darkMode} className={"trash-page" + (selected ? " selecting" : "")}>
        <LibraryHeader active="trash" darkMode={darkMode} onToggleTheme={onToggleTheme} onLogout={onLogout} />
        <JournalTitle><em>Trash</em></JournalTitle>
        {message && <div className="toast" role="status">{message}</div>}
        {!!items.length && !error && (
          <>
            <p className="trash-retention">
              <Clock3 aria-hidden="true" />Memories are permanently deleted after {retentionDays} days.
            </p>
            {selected ? (
              <TrashSelection items={matches} selected={selected} onSelect={toggleAll} onDone={done}
                onRequest={request} onKeyDown={selectionKeys} />
            ) : (
              <div className="journal-toolbar trash-tools">
                <div className="journal-find">
                  <Search aria-hidden="true" />
                  <input type="search" ref={searchInput} placeholder="Search Trash…" aria-label="Search Trash"
                    value={search} onChange={event=>setSearch(event.target.value)}
                    onKeyDown={event=>{
                      if(event.key === "Escape"){ clearSearch(); event.currentTarget.blur(); }
                    }} />
                  {search ? <button type="button" aria-label="Clear search" onClick={clearSearch}><X /></button>
                    : <kbd aria-hidden="true">/</kbd>}
                </div>
                <LibrarySort label="Sort Trash" value={sort} onChange={setSort}>
                  <option value="recent">Newest first</option>
                  <option value="expiry">Expiring first</option>
                  <option value="name">Name A–Z</option>
                </LibrarySort>
                <button type="button" className="journal-tool trash-select" disabled={!matches.length}
                  ref={selectButton} onClick={()=>setSelected(new Set())}>
                  <SquareCheckBig />Select
                </button>
                {!filtered && (
                  <button type="button" className="journal-tool trash-remove" onClick={()=>request("empty", items, true)}>
                    <Trash2 />Empty Trash
                  </button>
                )}
                <button type="button" className="journal-new" disabled={!matches.length}
                  onClick={()=>request("restore", matches, !filtered)}>
                  <RotateCcw />{filtered ? "Restore results" : "Restore all"}
                </button>
              </div>
            )}
          </>
        )}
        {error || (!loading && !matches.length) ? (
          <TrashNotice error={error} filtered={filtered && items.length > 0} onRetry={load}
            onClear={clearSearch} retentionDays={retentionDays} />
        ) : loading && !items.length ? (
          <p className="trash-loading" role="status">Loading Trash…</p>
        ) : (
          <section className="timeline trash-grid" aria-label="Memories in Trash" aria-busy={loading}>
            {matches.map(item=>(
              <JournalPrint key={item._id} memory={item} sharedPreview={false} onPreview={memory=>setPreview(memory)}
                selectionMode={!!selected} selected={selected?.has(item._id)} onSelect={()=>toggle(item._id)}
                placeholder={item.private ? <LockKeyhole /> : undefined}
                badge={<Deadline expiresAt={item.expiresAt} now={now} />}
                actions={
                  <div className="trash-card-actions">
                    <button type="button" onClick={()=>request("restore", [item])}
                      aria-label={"Restore " + (item.title || "untitled memory")}>
                      <RotateCcw />Restore
                    </button>
                    <button type="button" className="trash-remove" onClick={()=>request("delete", [item])}
                      title="Delete permanently" aria-label={"Permanently delete " + (item.title || "untitled memory")}>
                      <Trash2 />
                    </button>
                  </div>
                } />
            ))}
          </section>
        )}
        {preview && <TrashPreview item={preview} onRequest={request} onClose={()=>setPreview(null)} />}
        {action && <TrashConfirmation action={action} onClose={()=>setAction(null)} onCompleted={completed} />}
      </JournalPage>
    </PageTransition>
  );
}

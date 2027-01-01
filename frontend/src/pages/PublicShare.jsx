import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import {
  ArrowLeft, ArrowRight, CalendarDays, Heart, Images, Layers, Link2Off, LoaderCircle,
  Moon, Play, RefreshCw, Sun, Tag, X
} from "lucide-react";
import PreviewGallery from "../components/PreviewGallery";
import TimelineSlideshow from "../components/TimelineSlideshow";
import { getPublicShare } from "../services/api";
import { publicMemories } from "../publicShare";
import "../components/MemoryPreview.css";
import "../components/PhotoPrint.css";
import "./PublicShare.css";

function dateLabel(value){
  const date = new Date(value);
  return value && Number.isFinite(+date)
    ? date.toLocaleDateString("en-GB", {day:"numeric", month:"long", year:"numeric", timeZone:"UTC"})
    : "";
}

function Owner({owner}){
  const [failed, setFailed] = useState(false);
  const name = owner?.name?.trim() || "Memory keeper";
  return (
    <div className="share-owner">
      <span className="share-avatar" aria-hidden="true">
        {owner?.profilePhoto && !failed
          ? <img src={owner.profilePhoto} alt="" referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>
          : Array.from(name)[0].toUpperCase()}
      </span>
      <span><small>Shared by</small><strong>{name}</strong></span>
    </div>
  );
}

function ShareHeader({theme, toggleTheme, onPlay}){
  const dark = theme === "dark";
  const label = dark ? "Use light theme" : "Use dark theme";
  return (
    <header className="share-header">
      <div className="share-logo"><Heart aria-hidden="true"/>Memory <em>Timeline</em></div>
      {onPlay && (
        <button type="button" className="share-play" onClick={onPlay} aria-label="Play slideshow">
          <Play aria-hidden="true"/><span>Play slideshow</span>
        </button>
      )}
      <button type="button" className="share-theme" title={label} aria-label={label} onClick={toggleTheme}>
        {dark ? <Sun/> : <Moon/>}
      </button>
    </header>
  );
}

function ShareState({status, retry}){
  const loading = status === "loading";
  const empty = status === "empty";
  const missing = status === "missing";
  return (
    <section className="share-state" role={loading || empty ? "status" : "alert"}>
      <div aria-hidden="true">{loading ? <LoaderCircle className="mv-spin"/> : empty ? <Images/> : <Link2Off/>}</div>
      <h1>{loading ? "Opening memories…" : empty ? "No memories yet" :
        missing ? "Memory unavailable" : "Couldn’t open this link"}</h1>
      {!loading && <>
        <p>{empty ? "There are no memories in this collection right now." : missing
          ? "This link may have expired or been turned off. Ask the sender for a new link."
          : "Check your connection and try again."}</p>
        <button type="button" onClick={retry}><RefreshCw/>Try again</button>
      </>}
    </section>
  );
}

function ShareCard({memory, onOpen}){
  const [failed, setFailed] = useState(false);
  const date = dateLabel(memory.date);
  return (
    <li>
      <button className="share-card" type="button" onClick={onOpen} aria-haspopup="dialog">
        <span className="share-card-art">
          {memory.images.length > 0 && !failed && (
            <img loading="lazy" decoding="async" alt="" src={memory.images[0]} onError={()=>setFailed(true)}/>
          )}
          {memory.images.length > 1 && (
            <span className="share-count"><Layers aria-hidden="true"/>{memory.images.length} photos</span>
          )}
        </span>
        <span className="photo-print-caption">{memory.title}</span>
        {date && <time dateTime={memory.date}>{date}</time>}
      </button>
    </li>
  );
}

function SharedEntry({memory, owner, index, setIndex, onClose, navigation}){
  const [large, setLarge] = useState(false);
  const date = dateLabel(memory.date);
  const Entry = onClose ? "div" : "article";
  const Heading = onClose ? "h2" : "h1";
  const hasStory = Boolean(memory.description?.trim());
  return (
    <Entry className="mv-dialog share-entry" role={onClose ? "dialog" : undefined}
      aria-modal={onClose ? true : undefined} aria-labelledby="share-title">
      {onClose && <button type="button" className="mv-icon mv-close" data-modal-close
        aria-label="Back to collection" title="Back to collection" onClick={onClose}><X/></button>}
      <div key={memory._id} className="mv-stage">
        {memory.images.length ? (
          <PreviewGallery title={memory.title} thumbnails={memory.images} src={memory.images[index]}
            index={index} setIndex={setIndex}/>
        ) : <div className="mv-cover" aria-hidden="true"/>}
      </div>
      <section className="mv-panel" aria-label="Memory story">
        <header>
          <span className="mv-category"><Tag/>{memory.category}</span>
          {hasStory && (
            <button type="button" className="mv-icon share-type" aria-pressed={large}
              aria-label="Large story text" title={large ? "Use standard text" : "Enlarge story text"}
              onClick={()=>setLarge(value=>!value)}>Aa</button>
          )}
        </header>
        <div key={memory._id} className="mv-story" role="region" aria-label="Memory description" tabIndex={0}>
          <Heading id="share-title" data-long={memory.title.length > 32}>{memory.title}</Heading>
          {date && <time dateTime={memory.date}><CalendarDays/>{date}</time>}
          <div className="mv-divider" aria-hidden="true"><span/></div>
          {hasStory && <div className="mv-copy" data-large={large}
            dangerouslySetInnerHTML={{__html:memory.description}}/>}
        </div>
        <footer>
          {navigation || <Owner owner={owner}/>}
        </footer>
      </section>
    </Entry>
  );
}

function SharedCollection({share, theme}){
  const {memories, owner, category} = share;
  const [selected, setSelected] = useState(null);
  const [photo, setPhoto] = useState(0);
  const count = memories.length;
  const show = position=>{
    setPhoto(0);
    setSelected(position);
  };
  const close = ()=>setSelected(null);
  return (
    <>
      <div className="share-collection-title">
        <div className="share-collection-name">
          <h1>{category || "Shared memories"}</h1>
          <p>{count} {count === 1 ? "memory" : "memories"}</p>
        </div>
        <Owner owner={owner}/>
      </div>
      <ul className="share-prints" aria-label="Shared memories">
        {memories.map((memory, position)=>(
          <ShareCard key={memory._id} memory={memory} onOpen={()=>show(position)}/>
        ))}
      </ul>
      {selected !== null && (
        <div className="preview-overlay mv-overlay share-overlay" data-theme={theme} data-modal-backdrop-close
          onClick={event=>{ if(event.currentTarget === event.target){ close(); } }}>
          <SharedEntry memory={memories[selected]} owner={owner} index={photo} setIndex={setPhoto}
            onClose={close} navigation={count > 1 && (
              <div className="share-nav">
                <button className="mv-icon" type="button" aria-label="Previous memory"
                  onClick={()=>show((selected + count - 1) % count)}><ArrowLeft/></button>
                <span role="status">Memory {selected + 1} of {count}</span>
                <button className="mv-icon" type="button" aria-label="Next memory"
                  onClick={()=>show((selected + 1) % count)}><ArrowRight/></button>
              </div>
            )}/>
        </div>
      )}
    </>
  );
}

function SharePage({token}){
  const [theme, setTheme] = useState("dark");
  const [share, setShare] = useState(null);
  const [status, setStatus] = useState("loading");
  const [attempt, setAttempt] = useState(0);
  const [photo, setPhoto] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(()=>{
    const controller = new AbortController();
    getPublicShare(token, controller.signal).then(({data})=>{
      if(controller.signal.aborted){ return; }
      const memories = publicMemories(data, token);
      if(!memories.length){
        setStatus(data.type === "category" ? "empty" : "missing");
        return;
      }
      setShare({type:data.type, owner:data.owner, category:data.category, memories});
    }).catch(error=>{
      if(controller.signal.aborted){ return; }
      setStatus([403,404,410].includes(error.response?.status) ? "missing" : "error");
    });
    return ()=>controller.abort();
  }, [token, attempt]);
  const retry = ()=>{
    setStatus("loading");
    setAttempt(value=>value + 1);
  };
  const collection = share?.type === "category";
  const photos = share?.memories.reduce((sum, item)=>sum + item.images.length, 0) || 0;
  return (
    <main className="public-share-page" data-theme={theme}>
      <ShareHeader theme={theme} toggleTheme={()=>setTheme(theme === "dark" ? "light" : "dark")}
        onPlay={photos > 1 ? ()=>setPlaying(true) : undefined}/>
      {!share ? <ShareState status={status} retry={retry}/> : collection ? (
        <SharedCollection share={share} theme={theme}/>
      ) : (
        <div className="share-single mv-overlay" data-theme={theme}>
          <SharedEntry memory={share.memories[0]} owner={share.owner} index={photo} setIndex={setPhoto}/>
        </div>
      )}
      {playing && <TimelineSlideshow memories={share.memories} initialIndex={photo}
        imageUrl={(memory, kind, index)=>memory.images[index]}
        onClose={last=>{ if(!collection){ setPhoto(last); } setPlaying(false); }}/>}
    </main>
  );
}

export default function PublicShare(){
  const {token} = useParams();
  return <SharePage key={token} token={token}/>;
}

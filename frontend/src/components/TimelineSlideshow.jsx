import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, X } from "lucide-react";
import { getMemoryImageList, getMemoryImageUrl } from "../services/api";
import SmartImage from "./SmartImage";
import usePhotoSwipe from "./usePhotoSwipe";

const SLIDE_DURATION_MS = 5000;
const CROSSFADE_MS = 1200;

function SlidePhoto({src, title, requested, active, outgoing, playing, onReady, onError}){
  const [loaded, setLoaded] = useState(false);

  // A preloaded photo may already be ready when it becomes the requested slide.
  useEffect(()=>{
    if(requested && loaded){ onReady(); }
  }, [requested, loaded, onReady]);

  return (
    <SmartImage src={src} alt={active ? title : ""}
      aria-hidden={!active} loading="eager" detectFaces={false}
      draggable={false} className={active ? "slide-ready" : outgoing ? "slide-outgoing" : ""}
      style={{animationPlayState:playing ? "running" : "paused"}}
      onLoad={()=>setLoaded(true)} onError={requested ? onError : undefined}/>
  );
}

export default function TimelineSlideshow({memories, hasMore, loading, onMore, onClose, initialIndex = 0,
  autoPlay = true, imageUrl = getMemoryImageUrl}){
  const dialog = useRef(null);
  const [index, setIndex] = useState(initialIndex);
  const [playing, setPlaying] = useState(autoPlay);
  const [display, setDisplay] = useState({active:null, outgoing:null});
  const [unavailable, setUnavailable] = useState(null);
  const slides = useMemo(()=>memories.flatMap(memory=>{
    const kind = getMemoryImageList(memory).length ? "images" : "thumbnails";
    return getMemoryImageList(memory, kind).map((_, image)=>({memory, image, kind}));
  }), [memories]);
  const current = slides[index];
  const visibleIndex = display.active ?? index;
  const memory = slides[visibleIndex]?.memory;
  const ready = display.active === index;
  const end = index >= slides.length - 1;
  const waiting = end && (hasMore || loading);
  const more = useEffectEvent(onMore);
  const close = useEffectEvent(()=>onClose(visibleIndex));
  const swipe = usePhotoSwipe(step);
  const preload = ready && !waiting && slides.length > 1 ? (index + 1) % slides.length : null;
  const layers = new Set([display.outgoing, display.active, index, preload]);
  layers.delete(null);
  const showPhoto = useCallback(()=>{
    setDisplay(previous=>({active:index, outgoing:previous.active}));
  }, [index]);

  useLayoutEffect(()=>{
    const panel = dialog.current;
    panel.showModal();
    panel.querySelector(".slideshow-toggle:enabled")?.focus();
    // A viewport-sized dialog also works on devices without the Fullscreen API.
    const root = document.documentElement;
    const owned = !document.fullscreenElement && document.fullscreenEnabled;
    let active = true;
    const exit = ()=>{
      if(owned && document.fullscreenElement === root){ document.exitFullscreen().catch(()=>{}); }
    };
    const changed = ()=>{ if(owned && !document.fullscreenElement){ close(); } };
    if(owned){
      root.requestFullscreen().then(()=>{ if(!active && !panel.open){ exit(); } }).catch(()=>{});
      document.addEventListener("fullscreenchange", changed);
    }
    return ()=>{
      active = false;
      document.removeEventListener("fullscreenchange", changed);
      panel.close();
      exit();
    };
  }, []);

  useEffect(()=>{
    if(hasMore && !loading && index >= slides.length - 2){ more(); }
  }, [hasMore, loading, index, slides.length]);

  useEffect(()=>{
    if(display.outgoing === null){ return; }
    const timeout = setTimeout(()=>setDisplay(previous=>({...previous, outgoing:null})), CROSSFADE_MS);
    return ()=>clearTimeout(timeout);
  }, [display.outgoing]);

  useEffect(()=>{
    if(!current || ready){ return; }
    const timeout = setTimeout(()=>setUnavailable(index), 9000);
    return ()=>clearTimeout(timeout);
  }, [current, index, ready]);

  function step(by){
    if(!slides.length || (by > 0 && waiting)){ return; }
    setIndex(i=>(i + by + slides.length) % slides.length);
  }
  const advance = useEffectEvent(()=>{ if(!document.hidden){ step(1); } });
  useEffect(()=>{
    if(!playing || waiting || slides.length <= 1){ return; }
    // An unavailable image should not stall the rest of the show.
    const timer = setInterval(advance, ready ? SLIDE_DURATION_MS : 10000);
    return ()=>clearInterval(timer);
  }, [index, playing, ready, waiting, slides.length]);

  function handleKey(event){
    if(event.key === "ArrowRight"){ step(1); }
    else if(event.key === "ArrowLeft"){ step(-1); }
    else if(event.key === " " && event.target.tagName !== "BUTTON"){ setPlaying(value=>!value); }
    else{ return; }
    event.preventDefault();
  }
  return (
    <dialog ref={dialog} className="timeline-slideshow" aria-label="Slideshow"
      onKeyDown={handleKey} onCancel={event=>{ event.preventDefault(); onClose(visibleIndex); }}>
      <button type="button" className="slideshow-close" onClick={()=>onClose(visibleIndex)} aria-label="Close slideshow"><X/></button>
      {memory ? <>
        {!ready && (display.active === null || unavailable === index) && <p className="slide-status" role="status">
          {unavailable === index ? "This photo couldn’t be loaded." : "Loading photo…"}
        </p>}
        <div className="slideshow-photos" {...swipe} style={{"--slide-duration":`${SLIDE_DURATION_MS}ms`, "--crossfade":`${CROSSFADE_MS}ms`}}>
          {[...layers].map(i=>{
            const slide = slides[i];
            return slide && <SlidePhoto key={`${slide.memory._id}-${slide.image}`} title={slide.memory.title}
              src={imageUrl(slide.memory, slide.kind, slide.image)}
              requested={i === index && !ready} active={i === display.active} outgoing={i === display.outgoing}
              playing={playing} onReady={showPhoto} onError={()=>setUnavailable(i)}/>;
          })}
        </div>
        <footer>
          <div>
            <strong>{memory.title}</strong>
            <small>{new Date(memory.date).toLocaleDateString("en-GB",{dateStyle:"medium", timeZone:"UTC"})}</small>
          </div>
          {(slides.length > 1 || hasMore) && <div className="slideshow-controls">
            <button type="button" disabled={slides.length < 2} aria-label="Previous photo" onClick={()=>step(-1)}><ChevronLeft/></button>
            <button type="button" className="slideshow-toggle" disabled={slides.length < 2} aria-label={playing ? "Pause slideshow" : "Play slideshow"}
              onClick={()=>setPlaying(value=>!value)}>{playing ? <Pause/> : <Play/>}</button>
            <button type="button" disabled={slides.length < 2 || waiting} aria-label="Next photo" onClick={()=>step(1)}><ChevronRight/></button>
          </div>}
          <small aria-live={playing ? "off" : "polite"}>{visibleIndex + 1} / {slides.length}{hasMore ? "+" : ""}</small>
        </footer>
      </> : <p>{loading || hasMore ? "Loading photos…" : "No photos in this view."}</p>}
    </dialog>
  );
}

import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, X } from "lucide-react";
import { getMemoryImageList, getMemoryImageUrl } from "../services/api";
import SmartImage from "./SmartImage";

export default function TimelineSlideshow({memories, hasMore, loading, onMore, onClose}){
  const dialog = useRef(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [loaded, setLoaded] = useState(null);
  const [unavailable, setUnavailable] = useState(null);
  const slides = useMemo(()=>memories.flatMap(memory=>
    getMemoryImageList(memory).map((_, image)=>({memory, image}))
  ), [memories]);
  const current = slides[index];
  const memory = current?.memory;
  const src = memory && getMemoryImageUrl(memory, "images", current.image);
  const ready = src && loaded === src;
  const end = index >= slides.length - 1;
  const waiting = end && (hasMore || loading);
  const more = useEffectEvent(onMore);
  const close = useEffectEvent(onClose);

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
    if(!src || ready){ return; }
    const timeout = setTimeout(()=>setUnavailable(src), 9000);
    return ()=>clearTimeout(timeout);
  }, [src, ready]);

  function step(by){
    if(!slides.length || (by > 0 && waiting)){ return; }
    setIndex(i=>(i + by + slides.length) % slides.length);
  }
  const advance = useEffectEvent(()=>{ if(!document.hidden){ step(1); } });
  useEffect(()=>{
    if(!playing || waiting || slides.length <= 1){ return; }
    // An unavailable image should not stall the rest of the show.
    const timer = setInterval(advance, ready ? 5000 : 10000);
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
      onKeyDown={handleKey} onCancel={event=>{ event.preventDefault(); onClose(); }}>
      <button type="button" className="slideshow-close" onClick={onClose} aria-label="Close slideshow"><X/></button>
      {memory ? <>
        {!ready && <p className="slide-status" role="status">
          {unavailable === src ? "This photo couldn’t be loaded." : "Loading photo…"}
        </p>}
        <SmartImage key={src} src={src} alt={memory.title} loading="eager" detectFaces={false}
          onLoad={()=>setLoaded(src)} onError={()=>setUnavailable(src)} className={ready ? "slide-ready" : ""}/>
        <footer>
          <div>
            <strong>{memory.title}</strong>
            <small>{new Date(memory.date).toLocaleDateString("en-GB",{dateStyle:"medium", timeZone:"UTC"})}</small>
          </div>
          <div className="slideshow-controls">
            <button type="button" disabled={slides.length < 2} aria-label="Previous photo" onClick={()=>step(-1)}><ChevronLeft/></button>
            <button type="button" className="slideshow-toggle" disabled={slides.length < 2} aria-label={playing ? "Pause slideshow" : "Play slideshow"}
              onClick={()=>setPlaying(value=>!value)}>{playing ? <Pause/> : <Play/>}</button>
            <button type="button" disabled={slides.length < 2 || waiting} aria-label="Next photo" onClick={()=>step(1)}><ChevronRight/></button>
          </div>
          <small>{index + 1} / {slides.length}{hasMore ? "+" : ""}</small>
        </footer>
      </> : <p>{loading || hasMore ? "Loading photos…" : "No photos in this view."}</p>}
    </dialog>
  );
}

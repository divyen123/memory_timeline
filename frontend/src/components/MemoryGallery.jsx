import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ImageOff, Maximize2, Play, Sparkles } from "lucide-react";
import { getMemoryImageList, getMemoryImageUrl } from "../services/api";
import SmartImage from "./SmartImage";
import TimelineSlideshow from "./TimelineSlideshow";
import useKeyboardShortcuts from "./useKeyboardShortcuts";
import usePhotoSwipe from "./usePhotoSwipe";
import "./PhotoPrint.css";

function MainPhoto({src, label, onExpand, step}){
  const [last, setLast] = useState(null);
  const status = last?.src === src ? last.status : "loading";
  const [retry, setRetry] = useState(0);
  const swipe = usePhotoSwipe(step);
  if(status === "error"){
    return (
      <div className="md-unavailable">
        <ImageOff/><span role="alert">This photo couldn’t load.</span>
        <button type="button" onClick={()=>{ setRetry(retry + 1); setLast(null); }}>Try again</button>
      </div>
    );
  }
  return (
    <button type="button" className="md-expand" onClick={onExpand} {...swipe}
      data-loaded={status === "ready"} aria-label={"Expand " + label} title="View full photo">
      <SmartImage key={src + retry} src={src} loading="eager" alt={label} draggable={false}
        data-portrait={last?.portrait} onError={()=>setLast({src, status:"error"})}
        onLoad={({currentTarget:img})=>{
          setLast({src, status:"ready", portrait:img.naturalWidth < img.naturalHeight * .9});
        }}/>
      <span className="md-zoom"><Maximize2/></span>
    </button>
  );
}

export default function MemoryGallery({memory, date}){
  const [index, setIndex] = useState(0);
  const [viewer, setViewer] = useState(null);
  const rail = useRef(null);
  const originals = getMemoryImageList(memory);
  const photos = originals.length ? originals : getMemoryImageList(memory, "thumbnails");
  const count = photos.length;
  const multiple = count > 1;
  const memories = useMemo(()=>[memory], [memory]);
  const current = getMemoryImageUrl(memory, originals.length ? "images" : "thumbnails", index);
  const step = by=>setIndex(i=>(i + by + count) % count);
  useKeyboardShortcuts(event=>{
    if(event.metaKey || event.ctrlKey || event.altKey || event.shiftKey){ return; }
    if(event.key === "ArrowLeft" || event.key === "ArrowRight"){
      event.preventDefault();
      step(event.key === "ArrowRight" ? 1 : -1);
    }
  }, multiple && !viewer);

  useEffect(()=>{
    const list = rail.current;
    const thumb = list?.children[index];
    if(!thumb){ return; }
    const left = thumb.offsetLeft;
    if(left < list.scrollLeft + 4 || left + thumb.offsetWidth > list.scrollLeft + list.clientWidth - 4){
      list.scrollLeft = left - (list.clientWidth - thumb.offsetWidth) / 2;
    }
  }, [index]);

  return (
    <section className="md-gallery" aria-label="Memory photos" aria-roledescription="carousel">
      <div className="md-stack" data-multiple={multiple}>
        <div className="md-paper">
          <div className="md-frame">
            <MainPhoto src={current} label={"photo " + (index + 1) + " of " + count}
              step={step} onExpand={()=>setViewer("photo")}/>
            {multiple && <>
              <span className="md-count" role="status">{index + 1} / {count}</span>
              <button type="button" className="md-arrow" onClick={()=>step(-1)} aria-label="Previous photo"><ChevronLeft/></button>
              <button type="button" className="md-arrow" onClick={()=>step(1)} aria-label="Next photo"><ChevronRight/></button>
            </>}
          </div>
          {date && <div className="md-caption"><time dateTime={memory.date}>{date}</time><Sparkles aria-hidden="true"/></div>}
        </div>
      </div>
      {multiple && (
        <div className="md-tray">
          <div className="md-thumbs" role="group" aria-label="Choose a photo" ref={rail}>
            {photos.map((_, position)=>(
              <button type="button" key={position} onClick={()=>setIndex(position)}
                aria-label={"Show photo " + (position + 1)} aria-pressed={position === index}>
                <SmartImage src={getMemoryImageUrl(memory, originals.length ? "cards" : "thumbnails", position)}
                  alt="" detectFaces={false} draggable={false}/>
              </button>
            ))}
          </div>
          <button type="button" className="md-play" onClick={()=>setViewer("play")} aria-label="Play slideshow" title="Play slideshow">
            <Play/>
          </button>
        </div>
      )}
      {viewer && <TimelineSlideshow memories={memories} initialIndex={index} autoPlay={viewer === "play"}
        onClose={last=>{ setIndex(last); setViewer(null); }}/>}
    </section>
  );
}

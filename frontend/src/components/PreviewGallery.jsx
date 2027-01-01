import { useEffect, useEffectEvent, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ImageOff, LoaderCircle, Maximize2, Minus, Plus, X } from "lucide-react";
import SmartImage from "./SmartImage";
import { usePreviewArrowKeys } from "./useKeyboardShortcuts";
import usePhotoSwipe from "./usePhotoSwipe";

function Arrows({step}){
  return <>
    <button type="button" className="mv-icon mv-prev" aria-label="Previous image" onClick={()=>step(-1)}><ChevronLeft/></button>
    <button type="button" className="mv-icon mv-next" aria-label="Next image" onClick={()=>step(1)}><ChevronRight/></button>
  </>;
}

function PhotoError({retry}){
  return (
    <div className="mv-failed">
      <ImageOff/><span role="alert">This photo couldn’t load.</span>
      <button type="button" onClick={retry}>Try again</button>
    </div>
  );
}

function Photo({src, title, step, onExpand, onDetails}){
  const [photo, setPhoto] = useState(null);
  const [failed, setFailed] = useState(false);
  const blobInfo = useRef({});
  const swipe = usePhotoSwipe(step);
  if(failed){ return <PhotoError retry={()=>setFailed(false)}/>; }
  return (
    <>
      {photo && <img className="mv-ambient" aria-hidden="true" alt="" src={photo.url}/>}
      <button type="button" className="mv-photo" onClick={onExpand} aria-label="Open image" title="View full photo"
        {...swipe} data-loaded={Boolean(photo)} disabled={!photo}>
        {!photo && <LoaderCircle className="mv-spin"/>}
        <SmartImage src={src} loading="eager" alt={title} draggable={false} detectFaces={false}
          style={{"--ratio":photo?.ratio}} onError={()=>setFailed(true)}
          onBlobReady={blob=>{ blobInfo.current = {size:blob.size, type:blob.type}; }}
          onLoad={({currentTarget:img})=>{
            const {naturalWidth:width, naturalHeight:height} = img;
            setPhoto({url:img.currentSrc, ratio:width / height});
            onDetails?.({src, width, height, ...blobInfo.current});
          }}/>
        <span className="mv-icon mv-expand"><Maximize2/></span>
      </button>
    </>
  );
}

const MAX_ZOOM = 3;
const clamp = (value, limit)=>Math.min(limit, Math.max(-limit, value));

function ZoomPhoto({src, title, step, onClose}){
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({x:0, y:0});
  const [ratio, setRatio] = useState(null);
  const [failed, setFailed] = useState(false);
  const drag = useRef(null);
  const swipe = usePhotoSwipe(step);
  const zoomed = zoom > 1;
  const scale = amount=>{
    setZoom(amount);
    if(amount <= zoom){ setPan({x:0, y:0}); }
  };
  const toggleZoom = ()=>scale(zoomed ? 1 : 1.5);
  const gestures = {
    onPointerDown(event){
      if(!event.isPrimary || event.button !== 0){ return; }
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = {x:event.clientX - pan.x, y:event.clientY - pan.y};
    },
    onPointerMove(event){
      if(!drag.current || !event.isPrimary){ return; }
      const area = event.currentTarget;
      const img = area.querySelector("img");
      // Keep the photo within reach even for very tall or panoramic images.
      setPan({
        x:clamp(event.clientX - drag.current.x, Math.max(0, (img.offsetWidth * zoom - area.clientWidth) / 2)),
        y:clamp(event.clientY - drag.current.y, Math.max(0, (img.offsetHeight * zoom - area.clientHeight) / 2))
      });
    },
    onLostPointerCapture(){ drag.current = null; }
  };
  const shortcut = useEffectEvent(event=>{
    if(event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented){ return; }
    if(event.key === "ArrowLeft" || event.key === "ArrowRight"){
      event.preventDefault();
      step(event.key === "ArrowLeft" ? -1 : 1);
    }else if(event.key.toLowerCase() === "z"){ toggleZoom(); }
    else if(event.key === "+" || event.key === "="){ scale(Math.min(MAX_ZOOM, zoom + .25)); }
    else if(event.key === "-"){ scale(Math.max(1, zoom - .25)); }
  });
  useEffect(()=>{
    const key = event=>shortcut(event);
    window.addEventListener("keydown", key);
    return ()=>window.removeEventListener("keydown", key);
  }, []);
  const closeOutside = event=>{
    if(zoomed || !ratio){ return; }
    const bounds = event.currentTarget.querySelector("img").getBoundingClientRect();
    if(event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom){ onClose(); }
  };
  if(failed){ return <PhotoError retry={()=>setFailed(false)}/>; }
  return (
    <>
      <div className="mv-focus" data-zoomed={zoomed} {...(zoomed ? gestures : swipe)}
        onDoubleClick={toggleZoom} onClick={closeOutside}>
        {!ratio && <LoaderCircle className="mv-spin"/>}
        <SmartImage src={src} alt={title} loading="eager" detectFaces={false} draggable={false}
          onError={()=>setFailed(true)}
          onLoad={({currentTarget:img})=>setRatio(img.naturalWidth / img.naturalHeight)}
          style={{"--ratio":ratio, transform:`translate3d(${pan.x}px,${pan.y}px,0) scale(${zoom})`}}/>
      </div>
      <div className="mv-zoom" role="group" aria-label="Photo zoom">
        <button type="button" disabled={!zoomed} onClick={()=>scale(zoom - .25)} aria-label="Zoom out"><Minus/></button>
        <button type="button" onClick={toggleZoom} title="Toggle zoom (Z)" aria-live="polite">{zoom * 100}%</button>
        <button type="button" disabled={zoom === MAX_ZOOM} onClick={()=>scale(zoom + .25)} aria-label="Zoom in"><Plus/></button>
      </div>
    </>
  );
}

function ExpandedPhoto({src, title, step, count, index, onClose}){
  const modal = useRef(null);
  useEffect(()=>{
    const dialog = modal.current;
    dialog.showModal();
    return ()=>dialog.close();
  }, []);
  return (
    <dialog className="mv-full" ref={modal} aria-label={title + " image viewer"}
      onCancel={event=>{ event.preventDefault(); onClose(); }}>
      <button type="button" className="mv-icon mv-close" data-modal-close aria-label="Close image viewer" onClick={onClose}><X/></button>
      <ZoomPhoto key={src} src={src} title={title} step={step} onClose={onClose}/>
      {count > 1 && <>
        <span className="mv-count" role="status">{index + 1} / {count}</span>
        <Arrows step={step}/>
      </>}
    </dialog>
  );
}

export default function PreviewGallery({title, thumbnails, src, index, setIndex, onDetails}){
  const [expanded, setExpanded] = useState(false);
  const rail = useRef(null);
  const count = thumbnails.length;
  const step = by=>setIndex(current=>(current + by + count) % count);
  usePreviewArrowKeys(count > 1 && !expanded, ()=>step(-1), ()=>step(1));
  useEffect(()=>{
    const list = rail.current;
    const thumb = list?.children[index];
    if(thumb && (thumb.offsetLeft < list.scrollLeft || thumb.offsetLeft + thumb.offsetWidth > list.scrollLeft + list.clientWidth)){
      list.scrollLeft = thumb.offsetLeft - (list.clientWidth - thumb.offsetWidth) / 2;
    }
  }, [index]);
  return (
    <>
      <div className="mv-frame">
        <Photo key={src} src={src} title={title} step={step} onExpand={()=>setExpanded(true)} onDetails={onDetails}/>
        {count > 1 && <>
          <span className="mv-count" role="status">{index + 1} / {count}</span>
          <Arrows step={step}/>
        </>}
      </div>
      {count > 1 && (
        <div className="mv-rail" role="group" aria-label="Choose a photo" ref={rail}>
          {thumbnails.map((thumbnail, position)=>(
            <button type="button" key={position} aria-label={"Show photo " + (position + 1)}
              aria-pressed={position === index} onClick={()=>setIndex(position)}>
              <SmartImage src={thumbnail} alt="" draggable={false} detectFaces={false}/>
            </button>
          ))}
        </div>
      )}
      {expanded && <ExpandedPhoto src={src} title={title} count={count} index={index}
        step={step} onClose={()=>setExpanded(false)}/>}
    </>
  );
}

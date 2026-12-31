import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, LockKeyhole } from "lucide-react";
import { getMemoryImageList, getMemoryImageUrl } from "../services/api";
import { AlbumDialog } from "./AlbumDialog";
import SmartImage from "./SmartImage";
import "./JournalPhotoDialog.css";

function Photo({item, index = 0, small = false}){
  const kind = getMemoryImageList(item).length ? (small ? "cards" : "images") : "thumbnails";
  const src = getMemoryImageUrl(item, kind, index);
  if(src){ return <SmartImage src={src} loading="eager" alt={small ? "" : `Photo ${index + 1} of ${item.title || "this memory"}`} detectFaces={false} />; }
  return (
    <span className="journal-monogram" aria-hidden="true">
      {item.private ? <LockKeyhole /> : Array.from(item.title || "M")[0]}
    </span>
  );
}

export function JournalStack({targets}){
  return (
    <div className="journal-stack" aria-hidden="true">
      {targets.slice(0,3).map(item=>(
        <span key={item._id}><Photo item={item} small /></span>
      ))}
    </div>
  );
}

export function JournalPhotoDialog({item, children, onClose}){
  const [index, setIndex] = useState(0);
  const touchStart = useRef(null);
  const count = getMemoryImageList(item).length || getMemoryImageList(item, "thumbnails").length;
  const step = direction=>setIndex(current=>(current + direction + count) % count);
  const handleKeys = event=>{
    if(count < 2 || event.altKey || event.ctrlKey || event.metaKey){ return; }
    if(event.key === "ArrowLeft" || event.key === "ArrowRight"){
      event.preventDefault();
      step(event.key === "ArrowLeft" ? -1 : 1);
    }
  };
  const swipe = event=>{
    const start = touchStart.current;
    touchStart.current = null;
    if(!start || count < 2){ return; }
    const touch = event.changedTouches[0];
    const dx = touch.clientX - start.clientX;
    if(Math.abs(dx) > Math.max(42, Math.abs(touch.clientY - start.clientY) * 1.5)){
      step(dx < 0 ? 1 : -1);
    }
  };

  return (
    <AlbumDialog className="journal-preview" title={item.title || "Untitled memory"} onClose={onClose} onKeyDown={handleKeys}>
      {count > 0 && (
        <div className="journal-viewer" role="group" aria-label="Memory photos"
          onTouchStart={event=>{ touchStart.current = event.touches.length === 1 ? event.touches[0] : null; }}
          onTouchEnd={swipe}>
          <Photo item={item} index={index} />
          {count > 1 && (
            <>
              <button type="button" aria-label="Previous photo" onClick={()=>step(-1)}><ChevronLeft /></button>
              <span role="status">{index + 1} / {count}</span>
              <button type="button" aria-label="Next photo" onClick={()=>step(1)}><ChevronRight /></button>
            </>
          )}
        </div>
      )}
      {children}
    </AlbumDialog>
  );
}

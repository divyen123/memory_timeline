import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Heart, ImagePlus, Plus, X } from "lucide-react";
import SmartImage from "./SmartImage";
import "./PhotoPrint.css";

const shortDate = new Intl.DateTimeFormat("en-GB", {
  day:"numeric", month:"short", year:"numeric", timeZone:"UTC"
});

export default function MemoryPhotos({
  title, date, category, photos, onAdd, onRemove, onClear, limit, maxSize, error, disabled, chooseRef
}){
  const inputRef = useRef(null);
  const [selected, setSelected] = useState("");
  const [dragging, setDragging] = useState(false);
  const active = Math.max(0, photos.findIndex(photo=>photo.src === selected));
  const current = photos[active];
  const full = photos.length >= limit;
  const time = new Date(date);
  const hasDate = Number.isFinite(time.getTime());
  const canClear = photos.some(photo=>photo.file);
  const accept = files=>{
    if(!disabled && files.length){
      const added = onAdd(Array.from(files));
      if(added){ setSelected(added[0].src); }
    }
  };
  const step = amount=>{
    setSelected(photos[(active + amount + photos.length) % photos.length].src);
  };
  const choose = ()=>inputRef.current?.click();

  return (
    <section className="memory-photos" aria-label="Memory photos" data-dragging={dragging}
      data-filled={Boolean(current)}
      onDragOver={event=>{
        if(!event.dataTransfer.types.includes("Files")){ return; }
        event.preventDefault();
        if(!disabled){ setDragging(true); }
      }}
      onDragLeave={event=>{
        if(!event.currentTarget.contains(event.relatedTarget)){ setDragging(false); }
      }}
      onDrop={event=>{
        event.preventDefault();
        setDragging(false);
        accept(event.dataTransfer.files);
      }}>
      <input ref={inputRef} hidden type="file" aria-label="Upload photos" disabled={disabled}
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" multiple
        onChange={event=>{
          accept(event.target.files);
          event.target.value = "";
        }} />
      <div className="memory-stack">
        <div className="memory-proof">
          <div className="proof-frame">
            {current ? (
              <>
                <SmartImage key={current.src} className="proof-photo" detectFaces={false}
                  alt={current.file?.name || "Saved photo " + (active + 1)} src={current.src} />
                <span className="proof-index" aria-live="polite">{active + 1} / {photos.length}</span>
                <button type="button" className="proof-remove" aria-label={"Remove photo " + (active + 1)}
                  title="Remove photo" onClick={()=>{
                    onRemove(current);
                    setSelected((photos[active + 1] || photos[active - 1])?.src || "");
                  }}><X /></button>
                {photos.length > 1 && (
                  <>
                    <button type="button" className="proof-prev" onClick={()=>step(-1)}
                      aria-label="Previous photo"><ChevronLeft /></button>
                    <button type="button" className="proof-next" onClick={()=>step(1)}
                      aria-label="Next photo"><ChevronRight /></button>
                  </>
                )}
              </>
            ) : (
              <button type="button" className="proof-choose" ref={chooseRef}
                aria-describedby="photo-help" aria-invalid={Boolean(error)} onClick={choose}>
                <span className="proof-icon"><ImagePlus /></span>
                <strong>Add photos</strong>
                <span className="proof-hint"><span>Drag and drop or </span><u>browse files</u></span>
              </button>
            )}
            {dragging && <span className="proof-drop">{full ? "Photo limit reached" : "Drop to add photos"}</span>}
          </div>
          <div className="proof-caption">
            <div><span>{title.trim() || "Your title here"}</span><Heart /></div>
            {hasDate && <small>{shortDate.format(time)} · {category}</small>}
          </div>
        </div>
      </div>

      {current && (
        <div className="proof-tray">
          <div className="proof-thumbs" role="group" aria-label="Selected photos">
            {photos.map((photo, index)=>(
              <button type="button" key={photo.src} aria-label={"Show photo " + (index + 1)}
                aria-pressed={active === index} title={photo.file?.name || "Photo " + (index + 1)}
                onClick={()=>setSelected(photo.src)}>
                <SmartImage src={photo.thumb || photo.src} alt="" detectFaces={false} />
              </button>
            ))}
            {!full && <button type="button" className="proof-add" aria-label="Add more photos"
              title="Add more photos" onClick={choose}><Plus /></button>}
          </div>
          <div className="proof-status">
            <span>{photos.length} of {limit} photos</span>
            {canClear && <button type="button" onClick={onClear}>Clear new photos</button>}
          </div>
        </div>
      )}
      <p className="proof-notes" id="photo-help">
        {!current && !error && <>Up to {limit} photos · JPG, PNG or WebP · {maxSize} MB each</>}
        {error && <span role="alert">{error}</span>}
      </p>
    </section>
  );
}

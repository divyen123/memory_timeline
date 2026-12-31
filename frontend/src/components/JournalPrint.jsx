import { motion, useReducedMotion } from "framer-motion";
import { Check, Ellipsis, Heart, Layers, Pin, PinOff } from "lucide-react";
import { getMemoryImageList, getMemoryImageUrl } from "../services/api";
import SmartImage from "./SmartImage";
import { memorySharedLayoutTransition, timelineItemPresenceVariants } from "./memoryTransition/transitions";
import "./PhotoPrint.css";
import "./JournalPrint.css";

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day:"numeric", month:"short", year:"numeric", timeZone:"UTC"
});

export default function JournalPrint({
  memory, onPreview, onPin, onFavorite, pinning, contextMenu, onOptions, menu,
  selectionMode, selected, onSelect, isTransitionDimmed, isTransitionSource,
  badge, actions, placeholder, sharedPreview = true
}){
  const reduced = useReducedMotion();
  const shared = sharedPreview && !reduced;
  const {title, date, category, pinned, favorite, _id} = memory;
  const originals = getMemoryImageList(memory);
  const images = originals.length ? originals : getMemoryImageList(memory, "thumbnails");
  const label = title || "Untitled memory";
  const action = selectionMode ? selected ? "Deselect" : "Select" : "Open";
  const pinLabel = pinned ? "Unpin memory" : "Pin memory";
  const favoriteLabel = favorite ? "Remove from favorites" : "Add to favorites";
  const PinIcon = pinned ? PinOff : Pin;
  const time = new Date(date);

  return (
    <motion.article data-memory-id={_id} className={`timeline-item journal-item ${isTransitionSource ? "shared-transition-source" : ""}`}
      animate={isTransitionDimmed ? "dimmed" : "visible"} variants={timelineItemPresenceVariants}
      layout={!sharedPreview && !reduced ? "position" : false}
      initial={false} transition={reduced ? {duration:0} : {layout:{duration:.26, ease:"easeOut"}}}>
      <div className="timeline-card journal-print" data-selected={selected} {...contextMenu}>
        <button type="button" className="journal-open memory-photo-wrap" tabIndex={0}
          aria-pressed={selectionMode ? selected : undefined}
          onKeyDown={menu?.onKeyDown} onContextMenu={menu?.onContextMenu}
          onClick={event=>selectionMode ? onSelect() : onPreview(memory, event.currentTarget)}>
          <motion.span className={`journal-picture collage-${Math.min(images.length || 1, 4)}`}
            layoutId={shared ? "memory-image-" + _id : undefined} transition={memorySharedLayoutTransition}>
            {images.length ? images.slice(0,4).map((image, i)=>(
              <span className="journal-cell" key={image + i}>
                <SmartImage src={getMemoryImageUrl(memory, originals.length ? "cards" : "thumbnails", i)} alt=""
                  className="memory-thumbnail-image" detectFaces={false} />
              </span>
            )) : (
              <span className="journal-monogram" aria-hidden="true">{placeholder ?? Array.from(label)[0]}</span>
            )}
            {images.length > 1 && <span aria-hidden="true" className="journal-count"><Layers size={14} />{images.length}</span>}
            {badge}
          </motion.span>
          <span className="journal-caption">
            <span className="visually-hidden">{action} </span>
            <motion.span className="journal-name" layoutId={shared ? "memory-title-" + _id : undefined}
              transition={memorySharedLayoutTransition}>{label}</motion.span>
            <span className="journal-meta">
              {Number.isFinite(time.getTime()) && <time dateTime={time.toISOString()}>{dateFormat.format(time)}</time>}
              {category && <span>{category}</span>}
            </span>
            {images.length > 1 && <span className="visually-hidden">{images.length} photos</span>}
          </span>
        </button>
        {selectionMode ? (
          <span aria-hidden="true" className="journal-check">{selected && <Check size={18} />}</span>
        ) : actions ?? (
          <div className="journal-actions">
            <button type="button" className="journal-pin" aria-label={pinLabel} title={pinLabel}
              aria-pressed={Boolean(pinned)} disabled={pinning} onClick={()=>onPin(memory)}>
              <PinIcon />
            </button>
            <button type="button" className="journal-heart" aria-label={favoriteLabel} title={favoriteLabel}
              aria-pressed={Boolean(favorite)} onClick={()=>onFavorite(_id)}>
              <Heart />
            </button>
            {menu?.button ?? (
              <button type="button" className="journal-options" aria-label={"More actions for " + label}
                title="More actions" aria-haspopup="menu" onClick={onOptions}>
                <Ellipsis />
              </button>
            )}
          </div>
        )}
      </div>
    </motion.article>
  );
}

import { motion, useReducedMotion } from "framer-motion";
import { getMemoryImageList, getMemoryImageUrl } from "../services/api";
import { memorySharedLayoutTransition } from "./memoryTransition/transitions";
import SmartImage from "./SmartImage";
import PinIcon from "./PinIcon";

export default function MemoryTile({
  memory, className = "calendar-memory small-container-memory", isSelecting, selected,
  onSelect, onPreview, onPin, pinning, menu, contextMenu
}) {
  const reducedMotion = useReducedMotion();
  const kind = getMemoryImageList(memory, "thumbnails").length ? "thumbnails" : "cards";
  const src = getMemoryImageUrl(memory, kind, 0);
  const label = memory.title || "memory";
  return (
    <div data-memory-id={memory._id} className={`${className} small-memory-card-shell ${selected ? "selected" : ""} ${memory.pinned ? "pinned-memory" : ""}`}>
      <button type="button" className="small-memory-open-btn"
        aria-label={isSelecting ? `${selected ? "Deselect" : "Select"} ${label}` : `Open ${label}`}
        aria-pressed={isSelecting ? selected : undefined}
        onContextMenu={menu?.onContextMenu || contextMenu?.onContextMenu}
        onKeyDown={menu?.onKeyDown || contextMenu?.onKeyDown}
        onClick={event=>isSelecting ? onSelect(memory) : onPreview(memory, event.currentTarget)}>
        {isSelecting && <i aria-hidden="true">{selected ? "✓" : ""}</i>}
        <motion.span className={`calendar-memory-thumbnail ${src ? "" : "empty"}`}
          layoutId={reducedMotion ? undefined : `memory-image-${memory._id}`}
          transition={memorySharedLayoutTransition}>
          {src ? <SmartImage src={src} alt="" detectFaces={false} /> : <strong>{label.slice(0,1)}</strong>}
        </motion.span>
      </button>
      {menu?.button}
      {!isSelecting && onPin && (
        <button type="button" className={`small-memory-pin-btn ${memory.pinned ? "active" : ""}`}
          title={memory.pinned ? "Unpin memory" : "Pin memory"}
          aria-label={memory.pinned ? "Unpin memory" : "Pin memory"}
          aria-pressed={Boolean(memory.pinned)} disabled={pinning} onClick={()=>onPin(memory)}>
          <PinIcon filled={Boolean(memory.pinned)} />
        </button>
      )}
    </div>
  );
}

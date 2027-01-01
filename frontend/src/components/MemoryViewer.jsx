import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Bell, CalendarDays, Info, LockKeyhole, Tag, X } from "lucide-react";
import { getMemoryImageList, getMemoryImageUrl } from "../services/api";
import { AlbumDialog } from "./AlbumDialog";
import PreviewGallery from "./PreviewGallery";
import {
  memorySharedLayoutTransition, previewDialogVariants, previewOverlayVariants
} from "./memoryTransition/transitions";
import "./MemoryPreview.css";

const formatImageBytes = (bytes) => {
  if(!Number.isFinite(bytes) || bytes <= 0){
    return "Unknown";
  }

  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / (1024 ** index);

  return `${value >= 10 || index === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`;
};

const getImageTypeLabel = (type, imagePath = "") => {
  const normalizedType = String(type || "").toLowerCase();

  if(normalizedType.includes("webp")){
    return "WebP";
  }

  if(normalizedType.includes("png")){
    return "PNG";
  }

  if(normalizedType.includes("jpeg") || normalizedType.includes("jpg")){
    return "JPEG";
  }

  const extension = String(imagePath).split("?")[0].split(".").pop()?.toLowerCase();

  if(extension === "webp"){
    return "WebP";
  }

  if(extension === "png"){
    return "PNG";
  }

  if(extension === "jpg" || extension === "jpeg"){
    return "JPEG";
  }

  return "Unknown";
};

function formatDate(value, memoryDate = true){
  const date = new Date(value);
  return value && Number.isFinite(date.getTime()) ? date.toLocaleDateString("en-GB", {
    day:"numeric", month:"long", year:"numeric", timeZone:memoryDate ? "UTC" : undefined
  }) : "";
}

function MemoryInfo({memory, date, image, details, onClose}){
  const added = formatDate(memory.createdAt || memory.updatedAt || memory.date, false);
  const rows = [
    ["Category", memory.category || "Personal"], ["Memory date", date], ["Date added", added]
  ];
  if(image){
    rows.push(["Image type", getImageTypeLabel(details?.type, image)],
      ["Size", formatImageBytes(details?.size)],
      ["Resolution", details?.width ? `${details.width} × ${details.height} px` : "Unknown"]);
  }
  return (
    <AlbumDialog title="Memory details" onClose={onClose} className="memory-action-dialog">
      <dl className="mv-info">
        {rows.map(([label, value])=>value && <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
    </AlbumDialog>
  );
}

export default function MemoryViewer({
  memory, onClose, backLabel = "Close dialog", sharedLayout = false, badge, headerActions,
  story, renderFooter, children
}){
  const reduced = useReducedMotion();
  const shared = !reduced && sharedLayout;
  const [index, setIndex] = useState(0);
  const [details, setDetails] = useState(null);
  const [showInfo, setShowInfo] = useState(false);
  const openInfo = ()=>setShowInfo(true);
  // A hidden entry in Trash only exposes its retention dates and recovery actions.
  const locked = memory.private;
  const originals = locked ? [] : getMemoryImageList(memory);
  const photos = locked || originals.length ? originals : getMemoryImageList(memory, "thumbnails");
  const src = photos.length ? getMemoryImageUrl(memory, originals.length ? "images" : "thumbnails", index) : "";
  const date = !locked && formatDate(memory.date);
  const reminder = !locked && formatDate(memory.reminderDate);
  const title = locked ? "Hidden memory" : memory.title?.trim() || "Untitled memory";
  const category = !locked && (memory.category || "Personal");

  return (
    <motion.div className="preview-overlay mv-overlay" data-modal-backdrop-close
      variants={previewOverlayVariants} initial="hidden" animate="visible" exit="exit"
      onClick={event=>{ if(event.target === event.currentTarget){ onClose(); } }}>
      <motion.div className="mv-dialog" role="dialog" aria-modal="true" aria-label={title}
        variants={reduced ? previewOverlayVariants : previewDialogVariants}>
        <button type="button" className="mv-icon mv-close" data-modal-close
          title={backLabel} aria-label={backLabel} onClick={onClose}><X/></button>
        <motion.div className="mv-stage" layoutId={shared ? "memory-image-" + memory._id : undefined}
          transition={memorySharedLayoutTransition}>
          {src ? (
            <PreviewGallery title={title} src={src} index={index} setIndex={setIndex} onDetails={setDetails}
              thumbnails={photos.map((_, i)=>getMemoryImageUrl(memory, originals.length ? "cards" : "thumbnails", i))}/>
          ) : (
            <div className="mv-cover" aria-hidden="true">
              {locked && <span className="mv-locked"><LockKeyhole/></span>}
            </div>
          )}
        </motion.div>
        <section className="mv-panel" aria-label="Memory story">
          <header>
            <span className="mv-category">{badge || <><Tag/>{category}</>}</span>
            {!locked && (headerActions || (
              <button type="button" className="mv-icon" title="Memory details" aria-label="Memory details"
                onClick={openInfo}><Info/></button>
            ))}
          </header>
          <div className="mv-story" tabIndex={0} role="region" aria-label="Memory description">
            <motion.h2 layoutId={shared ? "memory-title-" + memory._id : undefined}
              transition={memorySharedLayoutTransition} data-long={title.length > 32}>{title}</motion.h2>
            <div className="mv-meta">
              {date && <time dateTime={memory.date}><CalendarDays/>{date}</time>}
              {badge && category && <span><Tag/>{category}</span>}
            </div>
            {reminder && <time dateTime={memory.reminderDate}><Bell/>Reminder · {reminder}</time>}
            <div className="mv-divider" aria-hidden="true"><span/></div>
            {locked ? (
              <p className="mv-copy">This memory stays hidden when restored.</p>
            ) : story ?? (
              <div className="mv-copy" dangerouslySetInnerHTML={{__html:memory.description}}/>
            )}
          </div>
          <footer>{renderFooter({index, hasOriginals:Boolean(originals.length), openInfo})}</footer>
        </section>
      </motion.div>
      {showInfo && !locked && <MemoryInfo memory={memory} date={date} image={photos[index]}
        details={details?.src === src ? details : null} onClose={()=>setShowInfo(false)}/>}
      {children}
    </motion.div>
  );
}

import { useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { AlbumDialog } from "./AlbumDialog";

const icons = {
  details:<path d="M12 6C9 4 6 4 2 5v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1v14"/>,
  delete:<><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></>,
  edit:<><path d="m4 16-1 5 5-1L21 7a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L4 16Zm11-11 4 4"/></>,
  folder:<><path d="M3 7V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/><path d="M12 10v7m-3.5-3.5h7"/></>,
  info:<><circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/></>,
  hide:<><path d="m3 3 18 18M10.5 5.2A12 12 0 0 1 21 12a15 15 0 0 1-3 4M6 7a16 16 0 0 0-3 5s3.3 7 9 7a10 10 0 0 0 4-.9M10 10a3 3 0 0 0 4 4"/></>,
  unhide:<><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></>,
  favorite:<><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/></>
};

export function TimelineMemoryMenu({menu, onClose, onAction, hidden = false}) {
  const ref = useRef(null);
  const {memory, trigger, x, y} = menu;
  const actions = hidden ? [["unhide", "Unhide"], ["delete", "Delete permanently"], ["info", "Info"]] : [
    ["details", "View details"], ["edit", "Edit"], ["folder", "Add to folder"],
    ["favorite", memory.favorite ? "Unfavorite" : "Favorite"],
    ["info", "Info"], ["hide", "Hide"], ["delete", "Delete"]
  ];

  useLayoutEffect(()=>{
    const panel = ref.current;
    const {width, height} = panel.getBoundingClientRect();
    panel.style.left = `${Math.max(8, Math.min(x, document.documentElement.clientWidth - width - 8))}px`;
    panel.style.top = `${Math.max(8, Math.min(y, window.innerHeight - height - 8))}px`;
    panel.firstElementChild.focus({preventScroll:true});
  }, [x, y]);

  useEffect(()=>{
    const outside = event=>{
      if(ref.current && !ref.current.contains(event.target) && !trigger.contains(event.target)){ onClose(false); }
    };
    const dismiss = event=>{
      if(!ref.current?.contains(event.target)){ onClose(false); }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    window.addEventListener("wheel", dismiss, {passive:true});
    window.addEventListener("touchmove", dismiss, {passive:true});
    window.addEventListener("resize", dismiss);
    return ()=>{
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      window.removeEventListener("wheel", dismiss);
      window.removeEventListener("touchmove", dismiss);
      window.removeEventListener("resize", dismiss);
    };
  }, [onClose, trigger]);

  const onKeyDown = event=>{
    const current = event.target;
    switch(event.key){
      case "ArrowDown": (current.nextElementSibling || ref.current.firstElementChild).focus(); break;
      case "ArrowUp": (current.previousElementSibling || ref.current.lastElementChild).focus(); break;
      case "Home": ref.current.firstElementChild.focus(); break;
      case "End": ref.current.lastElementChild.focus(); break;
      case "Escape": onClose(true); break;
      case "Tab": onClose(true); return;
      default: return;
    }
    event.preventDefault();
  };

  return createPortal(
    <div ref={ref} role="menu" aria-label={`Actions for ${memory.title}`}
      className="album-context-menu timeline-memory-context-menu" onKeyDown={onKeyDown}
      onContextMenu={event=>event.preventDefault()}>
      {actions.map(([type, label])=>(
        <button key={type} type="button" role="menuitem" tabIndex={-1}
          className={type === "delete" ? "album-delete" : ""}
          onClick={()=>{ onClose(true); onAction(type, menu); }}>
          <svg viewBox="0 0 24 24" aria-hidden="true">{icons[type]}</svg>
          {label}
        </button>
      ))}
    </div>, document.body
  );
}

const formatDate = value=>{
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString("en-GB", {day:"2-digit", month:"short", year:"numeric"})
    : null;
};

const descriptionText = value=>{
  if(!value){ return ""; }
  const html = String(value).replace(/<br\s*\/?\s*>|<\/p>/gi, " ");
  return new DOMParser().parseFromString(html, "text/html").body.textContent.trim();
};

export function TimelineMemoryDialog({dialog, onClose, onView, onConfirm, busy, error}) {
  const {type, memory} = dialog;
  if(type === "info"){
    const count = memory.images?.length || (memory.image ? 1 : 0);
    const rows = [
      ["Date", formatDate(memory.date)], ["Category", memory.category || "Personal"],
      ["Images", count], ["Reminder", formatDate(memory.reminderDate)],
      ["Added", formatDate(memory.createdAt)],
      ["Favorite", memory.favorite ? "Yes" : "No"], ["Pinned", memory.pinned ? "Yes" : "No"]
    ];
    const description = descriptionText(memory.description);
    return (
      <AlbumDialog className="album-glass-dialog timeline-memory-dialog" title="Memory info" onClose={onClose}>
        <h3 className="timeline-info-title">{memory.title || "Untitled memory"}</h3>
        <dl className="timeline-info-list">
          {rows.filter(([, value])=>value !== null).map(([label, value])=>(
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
          ))}
        </dl>
        {description && <p className="timeline-info-description">{description}</p>}
        <div className="album-dialog-actions">
          <button type="button" data-modal-close onClick={onClose}>Done</button>
          <button type="button" className="album-save-button" data-modal-close onClick={()=>onView(memory)}>
            View memory
          </button>
        </div>
      </AlbumDialog>
    );
  }
  const deleting = type === "delete";
  return (
    <AlbumDialog className="album-glass-dialog timeline-memory-dialog" title={deleting ? "Move to bin?" : "Hide memory?"}
      onClose={onClose} saving={busy}>
      <p>{deleting
        ? `“${memory.title}” will be moved to the bin for 30 days.`
        : `“${memory.title}” will be removed from the timeline and can be restored from hidden images.`}</p>
      {error && <p role="alert">{error}</p>}
      <div className="album-dialog-actions">
        <button type="button" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="button" className={deleting ? "album-delete-button" : "album-save-button"}
          disabled={busy} onClick={onConfirm}>
          {busy ? "Working…" : deleting ? "Move to bin" : "Hide"}
        </button>
      </div>
    </AlbumDialog>
  );
}

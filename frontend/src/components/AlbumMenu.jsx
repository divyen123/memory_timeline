import { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";

export function AlbumMenuTrigger({album, memory, expanded, setMenu, children}) {
  const name = album ? album.name : memory.title;
  const showMenu = event=>{
    event.preventDefault();
    const trigger = event.currentTarget;
    const rect = trigger.getBoundingClientRect();
    const atPointer = event.type === "contextmenu" && (event.clientX || event.clientY);
    setMenu({
      album, memory, trigger,
      x:atPointer ? event.clientX : rect.left + rect.width / 2,
      y:atPointer ? event.clientY : rect.bottom + 4
    });
  };
  const menuKey = event=>{
    if(event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")){ showMenu(event); }
  };
  const button = (
    <button type="button" className={album ? "album-folder-more" : "album-memory-more"} aria-label={`Actions for ${name}`}
      aria-haspopup="menu" aria-expanded={expanded} onContextMenu={showMenu} onKeyDown={menuKey}
      onClick={event=>{ event.stopPropagation(); if(expanded){ setMenu(null); }else{ showMenu(event); } }}>
      <svg width="20" height="16" viewBox="0 0 20 16" fill="currentColor" aria-hidden="true">
        <circle cx="3" cy="8" r="1.7"/><circle cx="10" cy="8" r="1.7"/><circle cx="17" cy="8" r="1.7"/>
      </svg>
    </button>
  );
  return children({button, onContextMenu:showMenu, onKeyDown:menuKey});
}

export function AlbumMenu({menu, onClose, onAction}) {
  const ref = useRef(null);
  const {album, memory, trigger, x, y} = menu;
  useLayoutEffect(()=>{
    const panel = ref.current;
    const {width, height} = panel.getBoundingClientRect();
    panel.style.left = `${Math.max(8, Math.min(x, document.documentElement.clientWidth - width - 8))}px`;
    panel.style.top = `${Math.max(8, Math.min(y, window.innerHeight - height - 8))}px`;
    panel.firstElementChild.focus({preventScroll:true});
  }, [menu, x, y]);

  useLayoutEffect(()=>{
    const dismiss = ()=>onClose(null);
    const {scrollX, scrollY} = window;
    const onScroll = event=>{
      // Focus can queue a scroll event before the menu opens.
      if(event.target !== document || window.scrollX !== scrollX || window.scrollY !== scrollY){ dismiss(); }
    };
    const outside = event=>{
      if(ref.current && !ref.current.contains(event.target) && !trigger.contains(event.target)){ dismiss(); }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", dismiss);
    return ()=>{
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", dismiss);
    };
  }, [onClose, trigger]);

  const close = ()=>{
    trigger.focus({preventScroll:true});
    onClose(null);
  };
  const choose = type=>{
    close();
    onAction(album ? {type, album} : {type, memory});
  };
  const keyDown = event=>{
    switch(event.key){
      case "ArrowUp":
        (event.target.previousElementSibling || ref.current.lastElementChild).focus();
        break;
      case "ArrowDown":
        (event.target.nextElementSibling || ref.current.firstElementChild).focus();
        break;
      case "Home": ref.current.firstElementChild.focus(); break;
      case "End": ref.current.lastElementChild.focus(); break;
      case "Escape": close(); break;
      case "Tab": close(); return;
      default: return;
    }
    event.preventDefault();
  };

  return createPortal(
    <div ref={ref} role="menu" aria-label={`Actions for ${album ? album.name : memory.title}`} className="album-context-menu"
      onKeyDown={keyDown} onContextMenu={event=>event.preventDefault()}>
      {memory && (
        <button type="button" role="menuitem" tabIndex={-1} onClick={()=>choose("details")}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6C9 4 6 4 2 5v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1v14"/></svg>
          View details
        </button>
      )}
      {memory && (memory.images?.length > 0 || memory.image) && (
        <button type="button" role="menuitem" tabIndex={-1} onClick={()=>choose("cover")}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="m4 17 5-5 4 4 3-3 5 5"/><circle cx="15" cy="9" r="1.5"/></svg>
          Set cover
        </button>
      )}
      <button type="button" role="menuitem" tabIndex={-1} onClick={()=>choose("edit")}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16-1 5 5-1L21 7a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L4 16Zm11-11 4 4"/></svg>
        {album ? "Edit album" : "Edit"}
      </button>
      {album ? (
        <button type="button" role="menuitem" tabIndex={-1} className="album-delete" onClick={()=>choose("delete")}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg>
          Delete
        </button>
      ) : (
        <button type="button" role="menuitem" tabIndex={-1} className="album-delete" onClick={()=>choose("remove")}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M7 12h10"/></svg>
          Remove
        </button>
      )}
    </div>, document.body
  );
}

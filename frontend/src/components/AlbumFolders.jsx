import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { updateAlbum } from "../services/api";
import { AlbumDialog } from "./AlbumDialog";
import { FolderArtwork, FolderPreview } from "./AlbumArtwork";
import { AlbumColorPicker } from "./AlbumColorPicker";
import { defaultColor, folderInk, imageLabel } from "./albumAppearance";

function FolderMenu({menu, onClose, onAction}) {
  const ref = useRef(null);
  const {album, trigger, x, y} = menu;
  useLayoutEffect(()=>{
    const panel = ref.current;
    const {width, height} = panel.getBoundingClientRect();
    panel.style.left = `${Math.max(8, Math.min(x, document.documentElement.clientWidth - width - 8))}px`;
    panel.style.top = `${Math.max(8, Math.min(y, window.innerHeight - height - 8))}px`;
    panel.firstElementChild.focus({preventScroll:true});
  }, [menu, x, y]);

  useEffect(()=>{
    const dismiss = ()=>onClose(null);
    const outside = event=>{
      if(!ref.current.contains(event.target) && !trigger.contains(event.target)){ dismiss(); }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("resize", dismiss);
    return ()=>{
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", dismiss);
    };
  }, [onClose, trigger]);

  const close = ()=>{
    trigger.focus({preventScroll:true});
    onClose(null);
  };
  const choose = type=>{
    close();
    onAction({type, album});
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
    <div ref={ref} role="menu" aria-label={`Actions for ${album.name}`} className="album-context-menu"
      onKeyDown={keyDown} onContextMenu={event=>event.preventDefault()}>
      <button type="button" role="menuitem" tabIndex={-1} onClick={()=>choose("rename")}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16-1 5 5-1L21 7a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L4 16Zm11-11 4 4"/></svg>
        Rename
      </button>
      <button type="button" role="menuitem" tabIndex={-1} onClick={()=>choose("color")}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3a9 9 0 1 0 0 18c2 0 2.5-1.6 1.6-3.1-.9-1.6.2-3.4 2-3.4H18c2 0 3-1.7 3-3.6C21 6.7 17 3 12 3Z"/>
          <path d="M6.5 12h.1M9 8h.1M13.5 7h.1M17 10h.1" strokeWidth="2.5"/>
        </svg>
        Change color
      </button>
      <button type="button" role="menuitem" tabIndex={-1} className="album-delete" onClick={()=>choose("delete")}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg>
        Delete
      </button>
    </div>, document.body
  );
}

export function AlbumColorDialog({album, onClose, onSaved}) {
  const initial = album.color ?? null;
  const [selected, setSelected] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const color = selected ?? defaultColor(album);
  const save = async ()=>{
    setBusy(true);
    setError("");
    try{
      const {data} = await updateAlbum(album._id, {color:selected});
      if(data.album.color !== selected){
        setError("The server did not save this color. Update the server and try again.");
        return;
      }
      onSaved(data.album);
      onClose();
    }catch(err){
      setError(err.response?.data?.message || "Unable to save this folder color. Please retry.");
    }finally{ setBusy(false); }
  };
  return (
    <AlbumDialog title="Change folder color" onClose={onClose}>
      <FolderPreview album={album} color={color} />
      <AlbumColorPicker color={color} onChange={setSelected} busy={busy} />
      {error && <p role="alert">{error}</p>}
      <div className="album-dialog-actions album-color-actions">
        <button type="button" onClick={()=>setSelected(null)} disabled={busy || selected === null}>Reset to default</button>
        <button type="button" className="album-save-button" onClick={save} disabled={busy || selected === initial}>
          {busy ? "Saving…" : "Save"}
        </button>
      </div>
    </AlbumDialog>
  );
}

const AlbumFolder = memo(function AlbumFolder({album, scale, expanded, setMenu}) {
  const {name, imageCount, _id} = album;
  const color = album.color ?? defaultColor(album);
  const showMenu = event=>{
    event.preventDefault();
    const trigger = event.currentTarget;
    const rect = trigger.getBoundingClientRect();
    const atPointer = event.type === "contextmenu" && (event.clientX || event.clientY);
    setMenu({
      album, trigger,
      x:atPointer ? event.clientX : rect.left + rect.width / 2,
      y:atPointer ? event.clientY : rect.bottom + 4
    });
  };
  const menuKey = event=>{
    if(event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")){ showMenu(event); }
  };
  return (
    <article className="album-folder" style={{"--album-ink":folderInk(color)}}>
      <Link to={`/albums/${_id}`} className="album-folder-link" draggable={false} title={name}
        aria-label={imageCount == null ? name : `${name}, ${imageLabel(imageCount)}`} onContextMenu={showMenu} onKeyDown={menuKey}>
        <FolderArtwork album={album} color={color} scale={scale} />
      </Link>
      <button type="button" className="album-folder-more" aria-label={`Actions for ${name}`}
        aria-haspopup="menu" aria-expanded={expanded} onContextMenu={showMenu} onKeyDown={menuKey}
        onClick={event=>expanded ? setMenu(null) : showMenu(event)}>
        <svg width="20" height="16" viewBox="0 0 20 16" fill="currentColor" aria-hidden="true">
          <circle cx="3" cy="8" r="1.7"/><circle cx="10" cy="8" r="1.7"/><circle cx="17" cy="8" r="1.7"/>
        </svg>
      </button>
    </article>
  );
});

export default function AlbumFolders({albums, onAction}) {
  const grid = useRef(null);
  const [scale, setScale] = useState(0.8);
  const [menu, setMenu] = useState(null);
  const firstId = albums[0]?._id;
  useLayoutEffect(()=>{
    // The grid has equal columns. Only one folder needs to be measured.
    const first = grid.current.firstElementChild;
    if(!first){ return; }
    const measure = ()=>setScale(first.getBoundingClientRect().width / 224);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(first);
    return ()=>observer.disconnect();
  }, [firstId]);
  return (
    <div ref={grid} className="album-folders">
      {albums.map(album=>(
        <AlbumFolder key={album._id} album={album} scale={scale}
          expanded={menu?.album._id === album._id} setMenu={setMenu} />
      ))}
      {menu && <FolderMenu menu={menu} onClose={setMenu} onAction={onAction} />}
    </div>
  );
}

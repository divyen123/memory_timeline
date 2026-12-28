import { useState } from "react";
import { folderInk, swatches } from "./albumAppearance";

export function AlbumColorPicker({color, onChange, busy}) {
  return (
    <>
      <div className="album-swatches" role="group" aria-label="Folder colors">
        {Object.entries(swatches).map(([name, value])=>(
          <button key={value} type="button" title={name} aria-label={name} aria-pressed={color === value}
            disabled={busy} style={{backgroundColor:value, color:folderInk(value)}} onClick={()=>onChange(value)}>
            {color === value && (
              <svg aria-hidden="true" viewBox="0 0 20 20" width="20" height="20" stroke="currentColor" fill="none"
                strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"><path d="m4 10 4 4 8-8"/></svg>
            )}
          </button>
        ))}
      </div>
      <label className="album-custom-color">
        Custom color
        <span>{color?.toUpperCase()}</span>
        <span className="album-custom-sample" data-empty={color == null}>
          <input aria-label="Custom color" type="color" value={color ?? "#5148b5"} disabled={busy}
            onChange={event=>onChange(event.target.value)} />
        </span>
      </label>
    </>
  );
}

export function NewAlbumColorField({color, onChange, busy, compact = false}) {
  const [expanded, setExpanded] = useState(!compact);
  return (
    <div className="new-album-color">
      <div className="new-album-color-heading">
        {compact ? (
          <button type="button" className="album-color-toggle" aria-expanded={expanded}
            onClick={()=>setExpanded(open=>!open)}>
            {color && <span className="album-color-dot" style={{backgroundColor:color}} />}
            Folder color
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
              <path d="m3 6 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        ) : <span>Folder color</span>}
        <button type="button" className="album-default-color" aria-pressed={color === null}
          disabled={busy} onClick={()=>onChange(null)}>
          {color === null && <span aria-hidden="true">✓ </span>}Default
        </button>
      </div>
      {expanded && <AlbumColorPicker color={color} onChange={onChange} busy={busy} />}
    </div>
  );
}

import { useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Copy, Share2 } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { AlbumDialog } from "./AlbumDialog";
import { shareUrl } from "../share";

const months = Array.from({length:12}, (_, i)=>
  new Date(2000, i, 1).toLocaleDateString("en", {month:"long"})
);

export function JumpToDateDialog({period, onJump, onClose}){
  const [year, setYear] = useState(period?.slice(0,4) || String(new Date().getFullYear()));
  const [month, setMonth] = useState(period?.slice(5,7) || "");
  const valid = /^[1-9]\d{3}$/.test(year);

  return (
    <AlbumDialog title="Jump to date" onClose={onClose} className="album-glass-dialog timeline-tool-dialog">
      <form className="timeline-date-form" onSubmit={event=>{
        event.preventDefault();
        if(valid){ onJump(year + (month ? "-" + month : "")); }
      }}>
        <div className="timeline-year">
          <button type="button" aria-label="Previous year" disabled={!valid || year <= 1000}
            onClick={()=>setYear(String(Number(year) - 1))}><ChevronLeft size={18}/></button>
          <input aria-label="Year" inputMode="numeric" maxLength={4} value={year}
            onChange={event=>setYear(event.target.value.replace(/\D/g, ""))}/>
          <button type="button" aria-label="Next year" disabled={!valid || year >= 9999}
            onClick={()=>setYear(String(Number(year) + 1))}><ChevronRight size={18}/></button>
        </div>
        <div className="timeline-months" role="group" aria-label="Month">
          {months.map((name,index)=>{
            const value = String(index + 1).padStart(2, "0");
            return <button type="button" key={name} aria-label={name}
              aria-pressed={month === value} onClick={()=>setMonth(value)}>{name.slice(0,3)}</button>;
          })}
          <button type="button" aria-pressed={!month} onClick={()=>setMonth("")}>Whole year</button>
        </div>
        <div className="album-dialog-actions">
          <button type="button" onClick={onClose}>Cancel</button>
          <button type="submit" className="album-save-button" disabled={!valid}>Show memories</button>
        </div>
      </form>
    </AlbumDialog>
  );
}

export function InviteDialog({onClose}){
  const url = new URL("/", window.location.origin).href;
  const link = useRef(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  async function copy(){
    setError("");
    try{
      await navigator.clipboard.writeText(url);
      setCopied(true);
    }catch{
      link.current?.select();
      setError("Copy the selected link to share it.");
    }
  }
  async function share(){
    setError("");
    try{
      await shareUrl({title:"Memory Timeline", text:"Join me on Memory Timeline", url});
    }catch{
      setError("Sharing is unavailable. You can copy the link instead.");
    }
  }

  return (
    <AlbumDialog title="Invite" onClose={onClose} className="album-glass-dialog timeline-tool-dialog timeline-invite">
      <QRCodeSVG value={url} size={156} level="M" marginSize={4} fgColor="#121627"
        className="timeline-invite-code" title="Scan to open Memory Timeline"/>
      <p>Invite a friend to Memory Timeline. Your memories and albums stay private.</p>
      <input aria-label="Invitation link" readOnly ref={link} value={url} onFocus={event=>event.target.select()}/>
      {error && <p role="status">{error}</p>}
      <div className="album-dialog-actions">
        {navigator.share && <button type="button" onClick={share}><Share2 size={16}/>Share</button>}
        <button type="button" className="album-save-button" onClick={copy} aria-live="polite">
          {copied ? <><Check size={16}/>Copied</> : <><Copy size={16}/>Copy link</>}
        </button>
      </div>
    </AlbumDialog>
  );
}

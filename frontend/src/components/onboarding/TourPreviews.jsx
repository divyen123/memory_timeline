import { useState } from "react";
import {
  Archive, Bell, CalendarDays, Check, ChevronLeft, ChevronRight, Columns2, Heart, LayoutGrid, Pencil, UserRound
} from "lucide-react";
import PhotoPrint from "../PhotoPrint";
import { sampleMemories as samples } from "../../sampleMemories";
import "./Previews.css";

function Scene({children, label = "Interactive sample"}){
  return (
    <div className="demo-scene" role="group" aria-label={label}>
      <i aria-hidden="true" /><i aria-hidden="true" /><i aria-hidden="true" />
      {children}
    </div>
  );
}

function Welcome(){
  const [active, setActive] = useState(2);
  const [open, setOpen] = useState(false);

  return (
    <div className="demo-fan">
      {samples.map((moment, i)=>{
        const pos = (i - active + samples.length + 2) % samples.length - 2;
        const reading = open && !pos;
        return (
          <button key={moment.year} className="demo-print" type="button"
            style={{"--pos":pos}} data-front={!pos} hidden={Math.abs(pos) > 1}
            aria-label={reading ? undefined : "View " + moment.title}
            aria-expanded={reading} onClick={()=>{
              setActive(i);
              setOpen(pos ? false : !open);
            }}>
            {reading ? (
              <span className="demo-story" aria-live="polite">
                <strong>{moment.title}</strong>
                <small>{moment.date}, {moment.year}</small>
                <span>{moment.story}</span>
                <small>Show photo</small>
              </span>
            ) : <PhotoPrint moment={moment} />}
          </button>
        );
      })}
    </div>
  );
}

function Create(){
  const moment = samples[0];
  const [title, setTitle] = useState(moment.title);
  return (
    <div className="demo-print demo-edit">
      <img src={moment.image} alt={moment.alt} />
      <label>
        <input aria-label="Sample memory title" maxLength={24} value={title} placeholder="Add a title"
          onChange={event=>setTitle(event.target.value)} onFocus={event=>event.target.select()} />
        <Pencil aria-hidden="true" size={19} />
      </label>
    </div>
  );
}

function Reminder(){
  const [enabled, setEnabled] = useState(true);
  return (
    <div className="demo-layer">
      <div className="demo-print demo-tilt"><PhotoPrint moment={samples[3]} /></div>
      <button type="button" className="demo-glass demo-reminder" role="switch"
        aria-checked={enabled} aria-label="Milo’s homecoming reminder" onClick={()=>setEnabled(value=>!value)}>
        <Bell size={26} aria-hidden="true" />
        <span><b>Milo’s homecoming</b><small>April 6 · Reminder {enabled ? "on" : "off"}</small></span>
        <i aria-hidden="true" />
      </button>
    </div>
  );
}

function Calendar(){
  const [index, setIndex] = useState(1);
  const {date, year, title, image} = samples[index];
  const [month, day] = date.split(" ");
  const start = new Date(month + " 1, " + year);
  const count = new Date(year, start.getMonth() + 1, 0).getDate();
  const change = step=>setIndex(i=>(i + samples.length + step) % samples.length);

  return (
    <div className="demo-glass demo-calendar">
      <div>
        <button type="button" onClick={()=>change(-1)} aria-label="Previous month with a memory"><ChevronLeft /></button>
        <strong aria-live="polite">{month} {year}</strong>
        <button type="button" onClick={()=>change(1)} aria-label="Next month with a memory"><ChevronRight /></button>
      </div>
      <div className="demo-days" aria-hidden="true">
        {["Su","Mo","Tu","We","Th","Fr","Sa"].map(label=><b key={label}>{label}</b>)}
        {Array.from({length:count}, (_, i)=>(
          <span key={i} style={i ? undefined : {gridColumnStart:start.getDay()+1}} data-day={i + 1 === Number(day)}>
            {i+1}
          </span>
        ))}
      </div>
      <p key={year}><img src={image} alt="" /><span>{title}</span><time>{date}</time></p>
    </div>
  );
}

const exportSamples = [samples[0],samples[2],samples[4]];

function ExportSelection(){
  const [items, setItems] = useState([true, true, false]);
  return (
    <div className="demo-export">
      <div className="demo-folder" />
      {exportSamples.map((moment, i)=>(
        <button type="button" className="demo-print" key={moment.year} style={{"--pos":i-1}}
          aria-label={"Include " + moment.title} aria-pressed={items[i]}
          onClick={()=>setItems(items.map((item, n)=>n === i ? !item : item))}>
          <img src={moment.image} alt="" />
          <span>{items[i] && <Check size={18} aria-hidden="true" />}</span>
        </button>
      ))}
      <div className="demo-pocket" aria-live="polite">
        <Archive size={24} aria-hidden="true" />
        {items.filter(Boolean).length} of {items.length} selected
      </div>
    </div>
  );
}

function Timeline(){
  const [favorites, setFavorites] = useState([false, false, true]);
  return (
    <div className="demo-timeline">
      {samples.slice(2).reverse().map(({image, year, title, date}, i)=>(
        <button type="button" key={year} className="demo-glass" aria-pressed={favorites[i]}
          onClick={()=>setFavorites(favorites.map((item, n)=>n === i ? !item : item))}>
          <span className="visually-hidden">Favorite </span>
          <img src={image} alt="" />
          <span><small>{date}, {year}</small> <b>{title}</b></span>
          <Heart aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}

const previews = {welcome:Welcome, create:Create, reminders:Reminder, calendar:Calendar, export:ExportSelection, timeline:Timeline};

export function TourPreview({id}){
  const Preview = previews[id];
  return <Scene><Preview /></Scene>;
}

export function ProfilePrint({name, photo}){
  return (
    <Scene label="Your profile preview">
      <div className="demo-print demo-portrait">
        {photo ? <img src={photo} alt="Profile preview" /> : (
          <div aria-hidden="true">{Array.from(name.trim())[0]?.toUpperCase() || <UserRound strokeWidth={1.1} />}</div>
        )}
        <span className="photo-print-caption"><b>{name.trim() || "Your name"}</b><Heart /></span>
      </div>
    </Scene>
  );
}

function Tiles(){
  return (
    <div className="demo-tiles">
      {samples.slice(1).map(moment=><img key={moment.year} src={moment.image} alt={moment.alt} />)}
    </div>
  );
}

const layouts = [
  {label:"Timeline", icon:Columns2, preview:Timeline},
  {label:"Calendar", icon:CalendarDays, preview:Calendar},
  {label:"Tiles", icon:LayoutGrid, preview:Tiles}
];

export function ViewPreview(){
  const [view, setView] = useState(0);
  const Preview = layouts[view].preview;
  return (
    <div className="layout-preview">
      <Scene label="Memory view preview"><Preview /></Scene>
      <div className="layout-switch" role="group" aria-label="Preview layout">
        {layouts.map((layout, index)=>(
          <button type="button" key={layout.label} aria-pressed={view === index} onClick={()=>setView(index)}>
            <layout.icon size={16} aria-hidden="true" />{layout.label}
          </button>
        ))}
      </div>
    </div>
  );
}

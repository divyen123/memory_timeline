import { useEffect, useLayoutEffect, useState } from "react";
import { motion } from "framer-motion";
import { Link, useLocation } from "react-router-dom";
import {
  ArrowLeft, ArrowUpRight, BellRing, ChevronLeft, ChevronRight, Folders,
  Images, Info, Palette, Pause, Play, ShieldCheck, X
} from "lucide-react";
import { usePreviewArrowKeys } from "../components/useKeyboardShortcuts";
import { sampleMemories as moments } from "../sampleMemories";
import PhotoTimeline from "../components/PhotoTimeline";
import "./About.css";

const features = [
  {
    title:"Visual timeline", icon:Images, color:"#c6adff",
    summary:"Pair your photos with dates and stories.",
    details:"Give a memory a title, add one or more photos, and write down what happened. Set the date to the day you took the photos, even if it was years ago."
  },
  {
    title:"Organization", icon:Folders, color:"#95caff",
    summary:"Find favorites and group photos into albums.",
    details:"Search by title, filter by category, or keep your favorite memories together. You can edit a story, export your photos, or recover a deleted memory from Trash."
  },
  {
    title:"Personalization", icon:Palette, color:"#ffaccf",
    summary:"Choose your layout, fonts, and colors.",
    details:"Switch between timeline, calendar, and tile views. In Appearance settings, choose a background, change the font size, and adjust the shape and size of your photo cards."
  },
  {
    title:"Reminders", icon:BellRing, color:"#ffce92",
    summary:"Get a reminder before a special date.",
    details:"Set a reminder when you save a memory. Choose how far ahead you want a heads-up and turn on browser notifications if you want alerts while the app is closed."
  },
  {
    title:"Privacy controls", icon:ShieldCheck, color:"#90e2d0",
    summary:"Keep selected photos behind a PIN.",
    details:"Your timeline requires a signed-in account. You can hide photos behind a four-digit PIN or share selected memories with a public link. Anyone with that link can view what you share."
  }
];

function swipe(offset, move){
  if(Math.abs(offset.x) > 42 && Math.abs(offset.x) > Math.abs(offset.y)){
    move(offset.x < 0 ? 1 : -1);
  }
}

function AboutPreview({type, start, autoplay = false, onClose}){
  const isStory = type === "memory";
  const items = isStory ? moments : features;
  const [index, setIndex] = useState(start);
  const [playing, setPlaying] = useState(autoplay);
  const item = items[index];
  const Icon = item.icon;
  const move = step=>{
    setPlaying(false);
    setIndex(previous=>(previous + step + items.length) % items.length);
  };

  usePreviewArrowKeys(true, ()=>move(-1), ()=>move(1));
  useEffect(()=>{
    if(!playing){ return; }
    const timer = window.setInterval(()=>setIndex(previous=>(previous + 1) % items.length), 5500);
    return ()=>window.clearInterval(timer);
  }, [playing, items.length]);

  return (
    <div className="about-modal-overlay" data-modal-backdrop-close
      onClick={event=>{ if(event.target === event.currentTarget){ onClose(); } }}>
      <section className="about-preview" role="dialog" aria-modal="true" aria-labelledby="about-preview-title">
        <header>
          <span>{isStory ? "Sample memory" : "Feature"} · {index + 1} / {items.length}</span>
          <button type="button" data-modal-close aria-label="Close" onClick={onClose}>
            <X size={20} />
          </button>
        </header>
        <motion.div className="about-preview-content" onPanEnd={(_, {offset})=>swipe(offset, move)}
          aria-live={playing ? "off" : "polite"} aria-atomic="true">
          {isStory ? (
            <>
              <img key={item.year} src={item.image} alt={item.alt} draggable="false" />
              <span>{item.date}, {item.year}</span>
            </>
          ) : (
            <Icon size={44} color={item.color} strokeWidth={1.5} aria-hidden="true" />
          )}
          <h2 id="about-preview-title">{item.title}</h2>
          <p>{isStory ? item.story : item.details}</p>
        </motion.div>
        <footer>
          <button type="button" onClick={()=>move(-1)} aria-label={`Previous ${type}`}><ChevronLeft /></button>
          {isStory && (
            <button type="button" onClick={()=>setPlaying(value=>!value)}
              aria-label={playing ? "Pause slideshow" : "Play slideshow"}>
              {playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
            </button>
          )}
          <button type="button" onClick={()=>move(1)} aria-label={`Next ${type}`}><ChevronRight /></button>
        </footer>
      </section>
    </div>
  );
}

export default function About(){
  const {state} = useLocation();
  const [preview, setPreview] = useState(null);
  const openMemory = (start, autoplay = false)=>setPreview({type:"memory", start, autoplay});

  useLayoutEffect(()=>{ window.scrollTo(0, 0); }, []);

  return (
    <main className="about-page" aria-labelledby="about-title">
      <div className="about-sky">
        <nav className="about-actions" aria-label="About">
          <Link to={state?.fromStartup ? "/welcome" : "/timeline"} replace>
            <ArrowLeft size={18} aria-hidden="true" />
            {state?.fromStartup ? "Back to welcome" : "Back to timeline"}
          </Link>
          <button type="button" aria-haspopup="dialog" onClick={()=>openMemory(0, true)}>
            <Play size={14} fill="currentColor" aria-hidden="true" />
            Play slideshow
          </button>
        </nav>
        <header className="about-intro">
          <p className="about-kicker"><span>About</span></p>
          <h1 id="about-title">Memory <em>Timeline</em></h1>
          <p>A personal space to save your photos, tell their stories, and revisit the moments that matter.</p>
        </header>
        <PhotoTimeline onOpen={openMemory} />
      </div>
      <section className="about-features" aria-labelledby="about-features-title">
        <h2 id="about-features-title" className="about-kicker"><span>Explore features</span></h2>
        <div className="about-feature-list">
          {features.map((feature, index)=>(
            <button key={feature.title} type="button" className="about-feature" aria-haspopup="dialog"
              style={{"--accent":feature.color}} onClick={()=>setPreview({type:"feature", start:index})}>
              <feature.icon className="about-feature-icon" size={29} strokeWidth={1.65} aria-hidden="true" />
              <strong>{feature.title}</strong>
              <span>{feature.summary}</span>
              <ArrowUpRight className="about-feature-arrow" size={18} aria-hidden="true" />
            </button>
          ))}
        </div>
        <p className="about-note">
          <Info size={16} aria-hidden="true" />
          Only upload sensitive documents if you’re comfortable storing them online.
        </p>
      </section>
      {preview && <AboutPreview {...preview} onClose={()=>setPreview(null)} />}
    </main>
  );
}

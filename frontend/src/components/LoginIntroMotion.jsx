import { useEffect, useRef, useState } from "react";
import { Player } from "@remotion/player";
import { ArrowRight, Pause, Play } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { memoryTheme } from "../animationTheme";
import { sampleMemories } from "../sampleMemories";
import MemoryTimelineIntro from "../remotion/Intro";
import useKeyboardShortcuts from "./useKeyboardShortcuts";
import "./LoginIntroMotion.css";

const viewport = ()=>({width:window.innerWidth, height:window.innerHeight});

export default function LoginIntroMotion({paused, onStatusChange, onComplete}){
  const player = useRef(null);
  const progressRing = useRef(null);
  const reducedMotion = useReducedMotion();
  const [size, setSize] = useState(viewport);
  const [selected, setSelected] = useState(Math.floor(sampleMemories.length / 2));
  const {fps, durationInFrames, reducedMotionFrames} = memoryTheme.remotion;
  const frames = reducedMotion ? reducedMotionFrames : durationInFrames;

  useEffect(()=>{
    const resize = ()=>setSize(viewport());
    window.addEventListener("resize", resize);
    return ()=>window.removeEventListener("resize", resize);
  }, []);

  useEffect(()=>{
    const current = player.current;
    const resume = ()=>onStatusChange("playing");
    const pause = ()=>onStatusChange("paused");
    const updateProgress = ({detail})=>{
      progressRing.current?.setAttribute("stroke-dashoffset", 1 - detail.frame / (frames - 1));
    };
    current.addEventListener("play", resume);
    current.addEventListener("pause", pause);
    current.addEventListener("frameupdate", updateProgress);
    current.addEventListener("ended", onComplete);
    current.addEventListener("error", onComplete);
    return ()=>{
      current.removeEventListener("play", resume);
      current.removeEventListener("pause", pause);
      current.removeEventListener("frameupdate", updateProgress);
      current.removeEventListener("ended", onComplete);
      current.removeEventListener("error", onComplete);
    };
  }, [frames, onComplete, onStatusChange]);

  function selectPhoto(index){
    const current = player.current;
    current.pause();
    // Show the fully opened album, even when a photo is picked during the reveal.
    const openFrame = Math.floor(frames * .78);
    if(current.getCurrentFrame() < openFrame){ current.seekTo(openFrame); }
    setSelected((index + sampleMemories.length) % sampleMemories.length);
  }

  useKeyboardShortcuts(event=>{
    if(event.ctrlKey || event.metaKey || event.altKey){ return; }
    if(event.key === "Escape"){
      onComplete();
    }else if(event.key === "ArrowLeft" || event.key === "ArrowRight"){
      event.preventDefault();
      selectPhoto(selected + (event.key === "ArrowLeft" ? -1 : 1));
    }else if(event.key === " " && !event.target.closest("button")){
      event.preventDefault();
      player.current.toggle();
    }
  });

  return (
    <motion.section className="login-intro-overlay" aria-label="Memory Timeline intro"
      onPanEnd={(_, {offset})=>{
        if(Math.abs(offset.x) > 44 && Math.abs(offset.x) > Math.abs(offset.y)){
          selectPhoto(selected + (offset.x < 0 ? 1 : -1));
        }
      }}>
      <div className="intro-controls">
        <button type="button" className="intro-playback" autoFocus
          aria-label={paused ? "Resume intro" : "Pause intro"}
          onClick={event=>player.current.toggle(event)}>
          <svg className="intro-progress" viewBox="0 0 48 48" aria-hidden="true">
            <circle ref={progressRing} cx="24" cy="24" r="22" pathLength="1"
              fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"
              strokeDasharray="1" strokeDashoffset="1" />
          </svg>
          {paused ? <Play size={16} fill="currentColor" /> : <Pause size={16} fill="currentColor" />}
        </button>
        <button type="button" className="intro-skip" onClick={onComplete} aria-keyshortcuts="Escape">
          Skip intro <ArrowRight size={17} aria-hidden="true" />
        </button>
      </div>
      <Player
        ref={player}
        component={MemoryTimelineIntro}
        inputProps={{reducedMotion, selected, onSelect:selectPhoto, paused}}
        durationInFrames={frames}
        fps={fps}
        compositionWidth={size.width}
        compositionHeight={size.height}
        autoPlay
        initiallyMuted
        numberOfSharedAudioTags={0}
        moveToBeginningWhenEnded={false}
        clickToPlay={false}
        spaceKeyToPlayOrPause={false}
        style={{width:"100%", height:"100%"}}
      />
    </motion.section>
  );
}

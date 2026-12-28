import { useEffect, useLayoutEffect, useMemo, useState } from "react";

function storedMode(key){
  try{
    const mode = localStorage.getItem(key);
    if(["high", "medium", "low"].includes(mode)){ return mode; }
  }catch{ /* The current tab can still use the controls without storage. */ }
  return "auto";
}

function initialLevel(){
  if(window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
    navigator.deviceMemory <= 2 || navigator.hardwareConcurrency <= 2){ return "low"; }
  if(navigator.deviceMemory <= 4 || navigator.hardwareConcurrency <= 4){ return "medium"; }
  return "high";
}

export default function useGpuLoad(userId, deviceProfile){
  const key = "timeline:gpu:" + userId + ":" + deviceProfile;
  const [choices, setChoices] = useState({});
  const mode = useMemo(()=>choices[key] ?? storedMode(key), [choices, key]);
  const [auto, setAuto] = useState(initialLevel);
  const level = userId ? (mode === "auto" ? auto : mode) : "high";

  useLayoutEffect(()=>{
    document.body.dataset.gpuLoad = level;
    return ()=>{ delete document.body.dataset.gpuLoad; };
  }, [level]);

  useEffect(()=>{
    if(!userId || mode !== "auto" || level === "low"){ return; }
    // Sample briefly after startup and during scrolling. Avoid an idle animation loop.
    let frame, last = 0, frames = 0, slow = 0, nextSample = 0;
    function measure(now){
      if(document.hidden){ frame = null; return; }
      if(last && now - last > 34){ slow++; }
      last = now;
      if(++frames < 36){
        frame = requestAnimationFrame(measure);
      }else{
        frame = null;
        if(slow >= 12){ setAuto(level === "high" ? "medium" : "low"); }
      }
    }
    function sample(){
      if(frame || document.hidden || performance.now() < nextSample){ return; }
      nextSample = performance.now() + 15000;
      last = frames = slow = 0;
      frame = requestAnimationFrame(measure);
    }
    const timer = setTimeout(sample, 1500);
    window.addEventListener("scroll", sample, {passive:true});
    return ()=>{
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", sample);
    };
  }, [userId, level, mode]);

  function change(value){
    if(value === "auto"){ setAuto(initialLevel()); }
    setChoices(previous=>({...previous, [key]:value}));
    try{ localStorage.setItem(key, value); }catch{ /* In-memory selection only. */ }
  }
  return {mode, level, change};
}

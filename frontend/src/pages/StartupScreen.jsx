import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import "./StartupScreen.css";

export default function StartupScreen({onViewMemories}){
  const navigate = useNavigate();
  const reducedMotion = useReducedMotion();
  const [opening, setOpening] = useState(false);

  return (
    <motion.main
      className="startup-screen"
      aria-labelledby="startup-title"
      initial={reducedMotion ? false : "enter"}
      animate={opening ? "leave" : "visible"}
      variants={{
        enter:{opacity:0, scale:reducedMotion ? 1 : 0.98},
        visible:{opacity:1, scale:1},
        leave:{opacity:0, scale:reducedMotion ? 1 : 1.045}
      }}
      transition={{duration:reducedMotion ? 0.12 : opening ? 0.9 : 0.7, ease:"easeInOut"}}
      onAnimationComplete={animation=>{ if(animation === "leave"){ onViewMemories(); } }}
    >
      <div className="startup-screen-content">
        <img src="/memory-timeline-icon.svg" alt="" width="76" height="76" />
        <h1 id="startup-title">Memory Timeline</h1>
        <div className="startup-screen-actions">
          <button type="button" className="startup-view-button" disabled={opening} onClick={()=>setOpening(true)}>
            View memories
          </button>
          <button type="button" disabled={opening} onClick={()=>navigate("/about", {state:{fromStartup:true}})}>
            About
          </button>
        </div>
      </div>
    </motion.main>
  );
}

import { useState } from "react";
import { motion, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { memoryTheme } from "../animationTheme";
import "./StartupScreen.css";

const rise = {
  enter:{opacity:0, y:20},
  visible:{opacity:1, y:0, transition:{duration:0.85, ease:memoryTheme.motion.easeOut}},
  leave:{opacity:0, y:-16, transition:{duration:0.48, ease:"easeIn"}}
};

const arc = "M0 100 Q500 -100 1000 100";
// The height of the quadratic arc below, as a percentage of its viewBox.
const arcHeight = position => (2 * position - 1) ** 2 * 100 + "%";

function StartupTimeline({position}){
  const left = useTransform(position, value=>value * 100 + "%");
  const top = useTransform(position, arcHeight);

  return (
    <motion.div className="startup-timeline" aria-hidden="true" variants={{
      enter:{opacity:0, y:36},
      visible:{opacity:1, y:0, transition:{duration:1.2, ease:memoryTheme.motion.easeSoft}},
      leave:{y:-48, scale:1.12, transition:{duration:0.85, ease:"easeInOut"}}
    }}>
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none">
        <defs>
          <linearGradient id="startup-arc">
            <stop stopColor="#79adff" />
            <stop offset=".5" stopColor="#e1d6ff" />
            <stop offset="1" stopColor="#ff91b9" />
          </linearGradient>
        </defs>
        <path d={arc + " V400 H0Z"} fill="#090b20" fillOpacity=".68" />
        <g fill="none" stroke="url(#startup-arc)">
          <path d={arc} vectorEffect="non-scaling-stroke" />
          <path d={arc} vectorEffect="non-scaling-stroke" strokeWidth="7" strokeDasharray="1 12" opacity=".36" />
        </g>
      </svg>
      {[0.06, 0.19, 0.34, 0.66, 0.81, 0.94].map(point=>(
        <span key={point} style={{left:point * 100 + "%", top:arcHeight(point)}} />
      ))}
      <motion.span className="startup-cursor" style={{left, top}} />
    </motion.div>
  );
}

export default function StartupScreen({onViewMemories}){
  const navigate = useNavigate();
  const reducedMotion = useReducedMotion();
  const [opening, setOpening] = useState(false);
  const position = useSpring(0.5, {stiffness:95, damping:20});

  function followPointer(event){
    if(reducedMotion || opening){ return; }
    const {left, width} = event.currentTarget.getBoundingClientRect();
    position.set(Math.min(1, Math.max(0, (event.clientX - left) / width)));
  }

  function viewMemories(){
    if(reducedMotion){ return onViewMemories(); }
    position.set(0.5);
    setOpening(true);
  }

  return (
    <motion.main
      className="startup-screen"
      aria-labelledby="startup-title"
      onPointerMove={followPointer}
      onPointerDown={followPointer}
      onPointerLeave={()=>position.set(0.5)}
      initial={reducedMotion ? false : "enter"}
      animate={opening ? "leave" : "visible"}
      variants={{
        visible:{opacity:1, transition:{staggerChildren:0.12}},
        leave:{opacity:0, transition:{duration:0.85, ease:"easeInOut"}}
      }}
      onAnimationComplete={animation=>{ if(animation === "leave"){ onViewMemories(); } }}
    >
      <StartupTimeline position={position} />
      <div className="startup-screen-content">
        <motion.h1 id="startup-title" variants={rise}>Memory <em>Timeline</em></motion.h1>
        <motion.div className="startup-screen-actions" variants={rise}>
          <button type="button" className="startup-view-button" disabled={opening} onClick={viewMemories}>
            View memories <ArrowRight size={19} aria-hidden="true" />
          </button>
          <button type="button" disabled={opening} onClick={()=>navigate("/about", {state:{fromStartup:true}})}>
            About
          </button>
        </motion.div>
      </div>
    </motion.main>
  );
}

import { useState } from "react";
import { motion, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { ArrowRight, Heart, RotateCw } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { memoryTheme } from "../animationTheme";
import { usePreviewArrowKeys } from "../components/useKeyboardShortcuts";
import usePhotoSwipe from "../components/usePhotoSwipe";
import { sampleMemories as moments } from "../sampleMemories";
import "../components/PhotoPrint.css";
import "./StartupScreen.css";

const rise = {
  enter:{opacity:0, y:20},
  visible:{opacity:1, y:0, transition:{duration:0.75, ease:memoryTheme.motion.easeOut}},
  leave:{opacity:0, y:-16, transition:{duration:0.34, ease:"easeIn"}}
};

const middle = Math.floor(moments.length / 2);
const yearPosition = index => (index + .5) / moments.length;
const arc = "M0 100 Q500 -100 1000 100";
// The height of the quadratic arc below, as a percentage of its viewBox.
const arcHeight = position => (2 * position - 1) ** 2 * 100 + "%";

function StartupPrints({current, select, flipped, flip, step}){
  const swipe = usePhotoSwipe(step);
  return (
    <motion.section className="startup-prints" aria-label="Sample memories" variants={rise}>
      {moments.map(({year, date, image, alt, title, favorite, story}, index)=>{
        const offset = (index - current + middle + moments.length) % moments.length - middle;
        const active = offset === 0;
        const reading = active && flipped;
        return (
          <button key={year} type="button" className="startup-print"
            data-selected={active} data-flipped={reading} data-distance={Math.abs(offset)}
            style={{"--offset":offset, "--distance":Math.abs(offset)}}
            tabIndex={active ? 0 : -1}
            aria-label={active
              ? reading ? `${date}, ${year}. ${story} Show photo` : `${title}, ${year}. ${alt}. Read story`
              : `Select ${title}, ${year}`}
            onClick={()=>active ? flip() : select(index)} {...swipe}>
            <span className="startup-paper" aria-hidden="true">
              <span className="startup-front">
                <span className="startup-photo" style={{backgroundImage:`url("${image}")`}}>
                  <RotateCw/>
                </span>
                <span className="photo-print-caption">{title}{favorite && <Heart/>}</span>
              </span>
              <span className="startup-back">
                <span>{date}, {year}</span>
                {story}
                <RotateCw size={15}/>
              </span>
            </span>
          </button>
        );
      })}
    </motion.section>
  );
}

function StartupTimeline({position, current, select}){
  const left = useTransform(position, value=>value * 100 + "%");
  const top = useTransform(position, arcHeight);

  return (
    <motion.div className="startup-timeline" role="group" aria-label="Choose a sample year" variants={{
      enter:{opacity:0, y:36},
      visible:{opacity:1, y:0, transition:{duration:1.2, ease:memoryTheme.motion.easeSoft}},
      leave:{y:-48, scale:1.12, transition:{duration:0.6, ease:"easeInOut"}}
    }}>
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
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
      {moments.map(({title, year}, index)=>(
        <button key={year} type="button" className="startup-year"
          style={{left:yearPosition(index) * 100 + "%", top:arcHeight(yearPosition(index))}}
          aria-label={`Select ${year}, ${title}`} aria-pressed={current === index}
          tabIndex={current === index ? 0 : -1} onClick={()=>select(index)}>
          {year}
        </button>
      ))}
      <motion.span className="startup-cursor" aria-hidden="true" style={{left, top}} />
    </motion.div>
  );
}

export default function StartupScreen({onViewMemories}){
  const navigate = useNavigate();
  const reducedMotion = useReducedMotion();
  const [opening, setOpening] = useState(false);
  const [current, setCurrent] = useState(middle);
  const [flipped, setFlipped] = useState(false);
  const position = useSpring(0.5, {stiffness:95, damping:20});

  function select(index){
    setCurrent(index);
    setFlipped(false);
    if(reducedMotion){ position.jump(yearPosition(index)); }
    else{ position.set(yearPosition(index)); }
  }

  function step(direction){
    const next = (current + direction + moments.length) % moments.length;
    select(next);
    const row = document.activeElement?.closest(".startup-prints, .startup-timeline");
    row?.querySelectorAll("button")[next]?.focus({preventScroll:true});
  }

  usePreviewArrowKeys(!opening, ()=>step(-1), ()=>step(1));

  function viewMemories(){
    if(reducedMotion){ return onViewMemories(); }
    position.set(0.5);
    setOpening(true);
  }

  return (
    <motion.main
      className="startup-screen"
      aria-labelledby="startup-title"
      initial={reducedMotion ? false : "enter"}
      animate={opening ? "leave" : "visible"}
      variants={{
        visible:{opacity:1, transition:{staggerChildren:0.09}},
        leave:{opacity:0, transition:{duration:0.6, ease:"easeInOut"}}
      }}
      onAnimationComplete={animation=>{ if(animation === "leave"){ onViewMemories(); } }}
    >
      <div className="startup-screen-content">
        <StartupPrints current={current} select={select} step={step}
          flipped={flipped} flip={()=>setFlipped(value=>!value)} />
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
      <StartupTimeline position={position} current={current} select={select} />
    </motion.main>
  );
}

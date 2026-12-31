import { useRef, useState } from "react";
import { motion } from "framer-motion";
import { sampleMemories as moments } from "../sampleMemories";
import PhotoPrint from "./PhotoPrint";
import "./PhotoTimeline.css";

const center = Math.floor(moments.length / 2);

export default function PhotoTimeline({onOpen}){
  const [current, setCurrent] = useState(center);
  const dragging = useRef(false);
  const move = step=>setCurrent(index=>(index + step + moments.length) % moments.length);

  function navigateRow(event){
    if(event.altKey || event.ctrlKey || event.metaKey){ return; }
    const buttons = Array.from(event.currentTarget.querySelectorAll("button"));
    const index = buttons.indexOf(event.target);
    const targets = {
      ArrowLeft:(index + buttons.length - 1) % buttons.length,
      ArrowRight:(index + 1) % buttons.length,
      Home:0, End:buttons.length - 1
    };
    const target = buttons[targets[event.key]];
    if(target){
      event.preventDefault();
      setCurrent(targets[event.key]);
      target.focus({preventScroll:true});
    }
  }

  return (
    <section className="sample-timeline" aria-label="Sample memories">
      <motion.div className="sample-prints" onKeyDown={navigateRow}
        onPointerDownCapture={()=>{ dragging.current = false; }}
        onPanStart={()=>{ dragging.current = true; }}
        onPanEnd={(_, {offset})=>{
          if(Math.abs(offset.x) > 42 && Math.abs(offset.x) > Math.abs(offset.y)){
            move(offset.x < 0 ? 1 : -1);
          }
        }}>
        {moments.map(({title, year}, index)=>{
          const distance = index - center;
          const position = (index - current + center + moments.length) % moments.length - center;
          return (
            <button key={year} type="button" className="sample-print"
              style={{"--distance":distance, "--position":position}}
              data-selected={index === current}
              aria-hidden={!onOpen && Math.abs(position) > 1 ? true : undefined}
              tabIndex={onOpen || index === current ? 0 : -1}
              aria-label={!onOpen && index === current ? `${title}, ${year}. Next memory` : `View ${title}, ${year}`}
              aria-haspopup={onOpen ? "dialog" : undefined}
              onFocus={onOpen ? ()=>setCurrent(index) : undefined}
              onClick={event=>{
                // A mouse drag ending on the same print also fires click. Keyboard clicks have no count.
                if(dragging.current && event.detail !== 0){ return; }
                if(onOpen){ onOpen(index); }
                else if(index !== current){ setCurrent(index); }
                else{
                  move(1);
                  if(event.detail === 0){
                    const prints = event.currentTarget.parentElement.children;
                    prints[(index + 1) % prints.length].focus({preventScroll:true});
                  }
                }
              }}>
              <PhotoPrint moment={moments[index]} />
            </button>
          );
        })}
      </motion.div>
      <div className="sample-years" onKeyDown={navigateRow}>
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="sample-arc">
              <stop stopColor="#a0c6ff" stopOpacity="0" />
              <stop offset=".18" stopColor="#adcdff" />
              <stop offset=".5" stopColor="#f5dcff" />
              <stop offset=".82" stopColor="#ffb8df" />
              <stop offset="1" stopColor="#ffb8df" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d="M0 100 Q500 -100 1000 100" stroke="url(#sample-arc)" fill="none" vectorEffect="non-scaling-stroke" />
        </svg>
        {moments.map(({year, title}, index)=>(
          <button type="button" key={year} className="sample-year"
            style={{"--distance":index - center}}
            tabIndex={onOpen || index === current ? 0 : -1}
            aria-label={`Select ${year}, ${title}`} aria-pressed={current === index}
            onFocus={()=>setCurrent(index)}
            onClick={()=>setCurrent(index)}>
            {year}
          </button>
        ))}
      </div>
    </section>
  );
}

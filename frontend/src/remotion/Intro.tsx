import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { memoryTheme } from "../animationTheme";
import PhotoPrint from "../components/PhotoPrint";
import { sampleMemories as moments } from "../sampleMemories";
import "./Intro.css";

const middle = Math.floor(moments.length / 2);
const easeOut = Easing.bezier(...memoryTheme.motion.easeSoft as [number, number, number, number]);
const easeInOut = Easing.bezier(.65, 0, .25, 1);
const unfold = Easing.bezier(.25, .85, .28, 1.06);

function progress(t:number, start:number, end:number, easing = easeOut){
  return interpolate(t, [start, end], [0, 1], {
    extrapolateLeft:"clamp", extrapolateRight:"clamp", easing
  });
}

// Fixed positions and frame-based timing keep the preview and exported film in sync.
const stars = [
  [6, 26, .65], [16, 12, 1], [21, 38, .75], [31, 7, .64], [39, 42, .6],
  [56, 6, .7], [70, 14, .56], [76, 36, .9], [89, 24, .72], [95, 9, .56],
  [11, 55, .74], [83, 51, .61], [68, 68, .8], [33, 70, .62]
];

function Sky({t, unit}:{t:number; unit:number}){
  return (
    <>
      <AbsoluteFill className="intro-sky" style={{
        transform:`scale(${1.055 - .055 * progress(t, 0, 4, Easing.out(Easing.quad))})`,
        opacity:.52 + .48 * progress(t, .1, 2.3)
      }}/>
      {stars.map(([left, top, size], i)=>{
        const pulse = (.5 + .5 * Math.sin(t * 3.4 + i * 7)) ** 3;
        return <i key={left} aria-hidden="true" className="intro-star" style={{
          left:left + "%", top:top + "%", width:unit * size * .014,
          opacity:.16 + pulse * .8, transform:`scale(${.5 + .6 * pulse})`
        }}/>;
      })}
    </>
  );
}

const heart = "M50 86 C42 78 8 57 8 32 C8 9 37 2 50 25 C63 2 92 9 92 32 C92 57 58 78 50 86Z";

function Emblem({t, height, unit}:{t:number; height:number; unit:number}){
  const draw = progress(t, 0, .68, Easing.out(Easing.quad));
  const rise = progress(t, .36, 1.16, easeInOut);
  const rays = progress(t, .8, 1.47);
  const size = unit * (.151 - .085 * rise);
  return (
    <div className="intro-emblem" style={{
      top:height * (.46 - .35 * rise), width:unit * .35,
      opacity:progress(t, 0, .15)
    }}>
      <i style={{transform:`scaleX(${rays})`}}/>
      <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
        <defs>
          <linearGradient id="intro-heart-ink">
            <stop stopColor="#c2c6ff"/>
            <stop offset=".5" stopColor="#fff7fa"/>
            <stop offset="1" stopColor="#ffa4cc"/>
          </linearGradient>
        </defs>
        <path d={heart} pathLength="1" stroke="url(#intro-heart-ink)" fill="#fbc1ff"
          fillOpacity={.22 * progress(t, .42, .9)} strokeWidth={2 + 2 * rise}
          strokeDasharray="1" strokeDashoffset={1 - draw}/>
        <path d={heart} pathLength="1" stroke="white" fill="none" strokeWidth="5.5"
          strokeDasharray=".002 1" strokeDashoffset={-draw} opacity={1 - draw ** 6}/>
      </svg>
      <i style={{transform:`scaleX(${rays})`}}/>
    </div>
  );
}

type IntroProps = {
  reducedMotion?: boolean;
  paused?: boolean;
  selected?: number;
  onSelect?: (index:number)=>void;
};

export default function MemoryTimelineIntro({reducedMotion = false, paused, selected = middle, onSelect}:IntroProps){
  const frame = useCurrentFrame();
  const {width, height, durationInFrames} = useVideoConfig();
  const t = reducedMotion ? 4 : 4 * frame / (durationInFrames - 1);
  const portrait = width < height * .92;
  const unit = Math.min(width * 1.48, height);
  const span = Math.min(width * .92, height * 1.57);
  const printWidth = portrait ? Math.min(width * .45, height * .24) : span * .164;
  const titleSize = portrait ? Math.min(width * .21, height * .093) : Math.min(width * .093, height * .136);
  const titleIn = progress(t, .86, 1.62);
  const taglineIn = progress(t, 1.22, 1.99);
  const lift = progress(t, .72, 1.58);
  const arcWidth = portrait ? width : span;
  const bow = Math.min(arcWidth * .095, height * .11);
  const sweep = progress(t, 1.24, 3.18, Easing.inOut(Easing.quad));
  const arcY = (x:number)=>bow * (2 * x - 1) ** 2;
  const arc = `M0 ${bow} Q${arcWidth / 2} ${-bow} ${arcWidth} ${bow}`;

  return (
    <AbsoluteFill className="intro-film" data-browsing={paused && t > 3} style={{fontSize:unit}}>
      <Sky t={t} unit={unit}/>
      <Emblem t={t} unit={unit} height={height}/>
      <h1 style={{
        top:portrait ? "24%" : "23.4%", fontSize:titleSize, opacity:titleIn,
        transform:`translate(-50%, -50%) translateY(${(1 - titleIn) * .42}em) scale(${.92 + .08 * titleIn})`
      }}>
        Memory{portrait ? <br/> : " "}<em>Timeline</em>
      </h1>
      <p style={{
        top:portrait ? "37%" : "34.6%", fontSize:Math.min(width * .043, height * .028),
        opacity:taglineIn, transform:`translateY(${-50 + (1 - taglineIn) * 70}%)`
      }}>{memoryTheme.tagline}</p>

      {moments.map((moment, index)=>{
        // On narrow screens the adjoining prints tuck behind the selected one.
        const slot = portrait
          ? (index - selected + middle + moments.length) % moments.length - middle
          : index - middle;
        const distance = Math.abs(slot);
        const fan = progress(t, 1.02 + .08 * distance, 2.38 + .13 * distance, unfold);
        const active = index === selected;
        const x = slot * fan * (portrait ? printWidth * .89 : span / moments.length);
        const y = height * (.145 * (1 - lift) + .016 * slot ** 2 * fan);
        const tilt = slot * (4 + fan * (portrait ? 8 : 2));
        const depth = portrait ? 1 - distance * .17 : 1 - distance * .026;
        const scale = (.61 + .39 * lift) * depth;
        const develop = distance === 0 ? progress(t, .72, 1.06) : progress(t, 1.05, 1.16);
        const perspective = fan === 1 ? "" : `perspective(${printWidth * 5}px)
          rotateX(${(1 - lift) * 38}deg) rotateY(${slot * (1 - fan) * 12}deg)`;
        const shine = progress(t, 1.55 + index * .23, 2.28 + index * .23, easeInOut);
        const visible = !portrait || distance <= 1;
        return (
          <div className="intro-print-slot" key={moment.year} style={{
            width:printWidth, fontSize:printWidth, top:portrait ? "58.5%" : "56%",
            zIndex:active ? 5 : 3 - distance, opacity:visible ? develop : 0,
            transform:`translate(-50%, -50%) translate(${x}px,${y}px) rotateZ(${tilt}deg) ${perspective} scale(${scale})`
          }}>
            <button type="button" className="intro-print" aria-label={`${moment.title}, ${moment.year}`}
              aria-pressed={active} disabled={!onSelect || !visible || t < 1.22} onClick={()=>onSelect?.(index)}>
              <PhotoPrint moment={moment} />
              <i aria-hidden="true" style={{transform:`translateX(${-100 + shine * 200}%)`}}/>
            </button>
          </div>
        );
      })}

      <div className="intro-arc" style={{
        width:arcWidth, height:bow, top:portrait ? "79%" : "78%",
        fontSize:Math.min(width * .037, height * .0225), opacity:progress(t, 1.1, 1.65)
      }}>
        <svg width={arcWidth} height={bow} aria-hidden="true">
          <defs>
            <linearGradient id="intro-light">
              <stop stopColor="#a6ccff" stopOpacity="0"/>
              <stop offset=".15" stopColor="#a6ccff"/>
              <stop offset=".5" stopColor="#f8ebff"/>
              <stop offset=".85" stopColor="#ffb7de"/>
              <stop offset="1" stopColor="#ffb7de" stopOpacity="0"/>
            </linearGradient>
          </defs>
          <path d={arc} stroke="url(#intro-light)" fill="none" opacity=".26"/>
          <path d={arc} stroke="url(#intro-light)" fill="none" strokeWidth={Math.max(1, unit * .0015)}
            pathLength="1" strokeDasharray="1" strokeDashoffset={1 - sweep}/>
        </svg>
        <i className="intro-comet" aria-hidden="true" style={{
          left:sweep * arcWidth, top:arcY(sweep), opacity:Math.min(1, sweep * 12, (1 - sweep) * 10)
        }}/>
        {moments.map(({year, title}, index)=>{
          const x = (index + .5) / moments.length;
          const light = progress(sweep, x - .04, x + .08);
          return (
            <button type="button" key={year} className="intro-year"
              style={{left:x * arcWidth, top:arcY(x), opacity:light}}
              disabled={!onSelect || light < .4} aria-label={`Select ${year}, ${title}`}
              aria-pressed={selected === index} onClick={()=>onSelect?.(index)}>
              {year}
            </button>
          );
        })}
      </div>
    </AbsoluteFill>
  );
}

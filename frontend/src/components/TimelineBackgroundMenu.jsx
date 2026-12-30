import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDownAZ, ArrowDownWideNarrow, ArrowUpWideNarrow, CalendarDays, CalendarSearch,
  Check, ChevronLeft, ChevronRight, Cpu, Download, EyeOff, FileDown, History, Images,
  Info, Keyboard, LayoutGrid, ListFilter, MonitorPlay, PanelsTopLeft, Palette, SquareCheckBig,
  UserPlus, WandSparkles, Zap, Gauge, Leaf, Settings2, DoorOpen
} from "lucide-react";
import { ANIMATED_BACKGROUND_OPTIONS } from "../constants/animatedBackgroundOptions";
import "./TimelineBackgroundMenu.css";

const excluded = [
  ".timeline-card", ".small-memory-card-shell", ".album-context-menu", ".timeline-filter-popover",
  ".reminder-popover", ".mobile-popover-backdrop", "[role=dialog]", "dialog", "input", "textarea",
  "select", "[contenteditable=true]", "a", ".logout-confirm-overlay", ".logout-overlay"
].join(",");

function isBackground(event){
  return !event.defaultPrevented && event.target instanceof Element &&
    !event.target.closest(excluded) && !document.querySelector('dialog[open], [aria-modal="true"]');
}

// Listen at the document so that the gutters outside the centered timeline work too.
export default function TimelineBackgroundMenu({onOpen, ...props}){
  const [origin, setOrigin] = useState(null);
  const open = useEffectEvent((x, y, keyboard = false)=>{
    onOpen();
    setOrigin({x, y, keyboard, returnTo:document.activeElement});
  });

  useEffect(()=>{
    let hold;
    let start;
    function cancel(){
      clearTimeout(hold);
      start = null;
    }
    function context(event){
      if(!isBackground(event)){ return; }
      event.preventDefault();
      cancel();
      open(event.clientX, event.clientY);
    }
    function key(event){
      if((event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) ||
        !isBackground(event)){ return; }
      event.preventDefault();
      const box = event.target.getBoundingClientRect();
      const body = event.target === document.body;
      open(body ? window.innerWidth / 2 : box.left, body ? 80 : box.bottom, true);
    }
    function press(event){
      cancel();
      if(event.pointerType !== "touch" || !event.isPrimary || !isBackground(event) ||
        event.target.closest("button, [role=button]")){ return; }
      start = {x:event.clientX, y:event.clientY};
      hold = setTimeout(()=>{
        if(isBackground(event)){ open(start.x, start.y); }
        cancel();
      }, 520);
    }
    function move(event){
      if(start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10){ cancel(); }
    }
    const events = {contextmenu:context, keydown:key, pointerdown:press, pointermove:move,
      pointerup:cancel, pointercancel:cancel, scroll:cancel};
    for(const [name, fn] of Object.entries(events)){ document.addEventListener(name, fn); }
    return ()=>{
      cancel();
      for(const [name, fn] of Object.entries(events)){ document.removeEventListener(name, fn); }
    };
  }, []);

  if(!origin){ return null; }
  function close(restore = false){
    setOrigin(null);
    if(restore){ origin.returnTo?.focus({preventScroll:true}); }
  }
  return createPortal(<TimelineMenu origin={origin} close={close} {...props} />, document.body);
}

function getActions({onAction, view, sort, gpu, privacy, startupScreenEnabled, background, onThisDay, canPlay, exporting, selectedCount}){
  const option = (label, icon, value, checked) => ({label, icon, checked, run:()=>onAction(value)});
  return [
    {label:"Export", icon:Download, disabled:exporting, items:[
      option("Export all", FileDown, "export-all"),
      {...option("Export selected", SquareCheckBig, "export-selected"), detail:selectedCount || null},
      option("Export by filter", ListFilter, "export-filter")
    ]},
    {label:"View", icon:PanelsTopLeft, divider:true, items:[
      option("Timeline", Images, "timeline", view === "timeline"),
      option("Calendar", CalendarDays, "calendar", view === "calendar"),
      option("Tile", LayoutGrid, "compact", view === "compact")
    ]},
    {label:"Sort by", icon:ArrowDownWideNarrow, items:[
      option("Newest first", ArrowDownWideNarrow, "newest", sort === "newest"),
      option("Oldest first", ArrowUpWideNarrow, "oldest", sort === "oldest"),
      option("Alphabetical", ArrowDownAZ, "alphabetical", sort === "alphabetical")
    ]},
    option("Jump to date", CalendarSearch, "date"),
    option("On this day", History, "today", onThisDay),
    {...option("Slideshow", MonitorPlay, "slideshow"), disabled:!canPlay || privacy,
      title:privacy ? "Turn off privacy mode to start a slideshow" : undefined},
    {label:"GPU Load", icon:Cpu, divider:true, detail:gpu.mode, items:[
      option("Auto", WandSparkles, "gpu-auto", gpu.mode === "auto"),
      option("High", Zap, "gpu-high", gpu.mode === "high"),
      option("Medium", Gauge, "gpu-medium", gpu.mode === "medium"),
      option("Low", Leaf, "gpu-low", gpu.mode === "low")
    ]},
    {label:"Appearance", icon:Palette, items:[
      ...ANIMATED_BACKGROUND_OPTIONS.map(({value, label})=>
        option(label, Palette, `background-${value}`, background === value)),
      {...option("Advanced settings", Settings2, "appearance"), divider:true}
    ]},
    option("Privacy mode", EyeOff, "privacy", privacy),
    option("Startup screen", DoorOpen, "startup-screen", startupScreenEnabled),
    {...option("Keyboard shortcuts", Keyboard, "shortcuts"), divider:true, detail:"?"},
    {...option("About", Info, "about"), divider:true},
    option("Invite", UserPlus, "invite")
  ];
}

function place(panel, x, y){
  const room = document.documentElement.clientWidth;
  panel.style.left = Math.max(8, Math.min(x, room - panel.offsetWidth - 8)) + "px";
  panel.style.top = Math.max(8, Math.min(y, window.innerHeight - panel.offsetHeight - 8)) + "px";
}

function TimelineMenu({origin, close, ...props}){
  const items = getActions(props);
  const [branch, setBranch] = useState(null);
  const main = useRef(null);
  const sub = useRef(null);
  const returnFocus = useRef(null);
  const timer = useRef();
  const active = branch && items[branch.index];
  const stacked = active && branch.stacked;

  useLayoutEffect(()=>{
    const panel = main.current;
    place(panel, origin.x, origin.y);
    (origin.keyboard ? panel.querySelector("button:enabled") : panel).focus({preventScroll:true});
  }, [origin]);

  useLayoutEffect(()=>{
    if(!branch){
      returnFocus.current?.focus({preventScroll:true});
      returnFocus.current = null;
      return;
    }
    const panel = sub.current;
    const parent = main.current.getBoundingClientRect();
    const anchor = branch.button.getBoundingClientRect();
    const flip = parent.right + panel.offsetWidth + 12 > document.documentElement.clientWidth;
    const x = flip ? parent.left - panel.offsetWidth - 4 : parent.right + 4;
    place(panel, branch.stacked ? parent.left : x, branch.stacked ? parent.top : anchor.top - 6);
    if(branch.focus){ panel.querySelector("button:enabled").focus({preventScroll:true}); }
  }, [branch]);

  const dismiss = useEffectEvent(()=>close());
  useEffect(()=>{
    const outside = event=>{
      if(main.current && !main.current.contains(event.target) && !sub.current?.contains(event.target)){ dismiss(); }
    };
    const hide = ()=>dismiss();
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside);
    document.addEventListener("scroll", outside, true);
    window.addEventListener("resize", hide);
    window.addEventListener("blur", hide);
    return ()=>{
      clearTimeout(timer.current);
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("scroll", outside, true);
      window.removeEventListener("resize", hide);
      window.removeEventListener("blur", hide);
    };
  }, []);

  function showBranch(index, button, focus){
    clearTimeout(timer.current);
    const rect = main.current.getBoundingClientRect();
    const space = Math.max(rect.left, document.documentElement.clientWidth - rect.right);
    const stacked = space < rect.width + 12;
    if(!focus && stacked){ return; }
    setBranch({index, button, focus, stacked});
  }
  function back(){
    clearTimeout(timer.current);
    returnFocus.current = branch.button;
    setBranch(null);
  }
  function hover(event, item, index){
    if(event.pointerType !== "mouse"){ return; }
    clearTimeout(timer.current);
    if(index === branch?.index){ return; }
    const button = event.currentTarget;
    timer.current = setTimeout(()=>{
      if(item.items && !item.disabled){
        showBranch(index, button, false);
      }else{
        setBranch(null);
      }
    }, 140);
  }
  function keyDown(event){
    clearTimeout(timer.current);
    const panel = event.currentTarget;
    const buttons = [...panel.querySelectorAll("button:enabled")];
    const index = buttons.indexOf(event.target);
    const last = buttons.length - 1;
    let next;
    switch(event.key){
      case "ArrowDown": next = index === last ? 0 : index + 1; break;
      case "ArrowUp": next = index <= 0 ? last : index - 1; break;
      case "Home": next = 0; break;
      case "End": next = last; break;
      case "ArrowRight":
        if(event.target.hasAttribute("aria-haspopup")){ event.target.click(); }
        break;
      case "ArrowLeft": if(branch){ back(); } break;
      case "Escape": if(branch){ back(); }else{ close(true); } break;
      case "Tab": close(true); return;
      default: return;
    }
    event.preventDefault();
    if(next !== undefined){
      if(panel === main.current){ setBranch(null); }
      buttons[next].focus();
    }
  }
  function entry(item, index, nested = false){
    const expanded = item.items ? active === item : undefined;
    const role = item.checked === undefined ? "menuitem" : nested ? "menuitemradio" : "menuitemcheckbox";
    return (
      <button key={item.label} type="button" role={role} tabIndex={-1} title={item.title}
        className={item.divider ? "timeline-menu-divider" : undefined}
        aria-label={item.label} aria-checked={item.checked} disabled={item.disabled}
        aria-haspopup={item.items ? "menu" : undefined} aria-expanded={expanded}
        onPointerEnter={nested ? undefined : event=>hover(event, item, index)}
        onClick={event=>{
          if(item.items){ showBranch(index, event.currentTarget, true); }
          else{ close(true); item.run(); }
        }}>
        <item.icon aria-hidden="true"/>
        <span>{item.label}</span>
        {item.detail && <small>{item.detail}</small>}
        {item.items && <ChevronRight aria-hidden="true" className="timeline-menu-arrow"/>}
        {item.checked && <Check aria-hidden="true" className="timeline-menu-check"/>}
      </button>
    );
  }
  const common = {
    role:"menu", tabIndex:-1, onKeyDown:keyDown,
    className:"album-context-menu timeline-memory-context-menu timeline-background-menu",
    onContextMenu:event=>event.preventDefault()
  };
  return <>
    <div {...common} ref={main} aria-label="Timeline actions" style={{visibility:stacked ? "hidden" : undefined}}>
      {items.map((item,index)=>entry(item,index))}
    </div>
    {active && <div {...common} key={active.label} ref={sub} aria-label={active.label}
      onPointerEnter={()=>clearTimeout(timer.current)}>
      {stacked && <button type="button" role="menuitem" tabIndex={-1} onClick={back} aria-label="Back">
        <ChevronLeft aria-hidden="true"/>{active.label}
      </button>}
      {active.items.map((item,index)=>entry(item,index,true))}
    </div>}
  </>;
}

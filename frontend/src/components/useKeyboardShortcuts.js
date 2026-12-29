import { useEffect, useEffectEvent } from "react";
import { modalLayers } from "./useModalInteractionLock";

export function isTypingTarget(target){
  return target instanceof Element && Boolean(target.closest(
    'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]'
  ));
}

export default function useKeyboardShortcuts(handler, enabled = true, capture = false){
  const handle = useEffectEvent(event=>{
    if(!enabled || event.defaultPrevented || event.isComposing || isTypingTarget(event.target) ||
      document.querySelector(modalLayers)){ return; }
    handler(event);
  });

  useEffect(()=>{
    const listener = event=>handle(event);
    window.addEventListener("keydown", listener, capture);
    return ()=>window.removeEventListener("keydown", listener, capture);
  }, [capture]);
}

export function focusedMemory(target, memories){
  const card = target instanceof Element ? target.closest("[data-memory-id]") : null;
  const memory = card && memories.find(item=>item._id === card.dataset.memoryId);
  if(!memory){ return null; }
  const trigger = target instanceof HTMLElement ? target : card;
  return {memory, trigger};
}

export function usePreviewArrowKeys(enabled, previous, next){
  const handle = useEffectEvent(event=>{
    if(!enabled || event.defaultPrevented || event.isComposing || isTypingTarget(event.target) ||
      event.ctrlKey || event.metaKey || event.altKey || event.shiftKey ||
      document.querySelector("dialog[open], .preview-confirm, .confirm-overlay, .carousel-overlay")){ return; }
    if(event.key === "ArrowLeft" || event.key === "ArrowRight"){
      event.preventDefault();
      if(event.key === "ArrowLeft"){ previous(); }else{ next(); }
    }
  });
  useEffect(()=>{
    const listener = event=>handle(event);
    window.addEventListener("keydown", listener);
    return ()=>window.removeEventListener("keydown", listener);
  }, []);
}

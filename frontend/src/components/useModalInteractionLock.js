import { useEffect } from "react";
import "./modalInteractionLock.css";

// Native dialogs and the app's custom modal layers share the same page lock.
export const modalLayers = [
  "dialog[open]", ".logout-confirm-overlay", ".logout-overlay", ".confirm-overlay",
  ".preview-overlay", ".preview-confirm", ".carousel-overlay", ".about-modal-overlay",
  ".reminder-alert-overlay", ".first-profile-overlay", ".mt-onboarding-overlay",
  ".reminder-popover", ".timeline-filter-popover", ".trash-actions-menu", ".album-context-menu"
].join(",");

const popupScope = element=>element.closest(".reminder-menu, .timeline-filter-menu, .trash-menu-wrap") || element;

const focusable = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const closeControl = '[data-modal-close], .cancel-delete-btn, .confirm-cancel-btn, .logout-cancel-btn, .about-modal-close, .preview-back-btn, .carousel-close, .album-dialog-close, .slideshow-close, .reminder-ignore-btn';
const confirmControl = '.confirm-actions button, .logout-confirm-btn, .reminder-tomorrow-btn';
const motionDuration = 160;
const getFocusable = layer=>[...layer.querySelectorAll(focusable)].filter(element=>
  element.tabIndex >= 0 && !element.closest("[inert], [hidden]") && element.getClientRects().length &&
  getComputedStyle(element).visibility !== "hidden");

export default function useModalInteractionLock(){
  useEffect(()=>{
    let layers = [];
    let active = null;
    const madeInert = new Set();
    const openers = new WeakMap();
    const focusHistory = [];
    let allowed = [];
    let dismissTimer;
    let resetTimer;
    let replaying = false;
    const root = document.documentElement;

    const rememberFocus = event=>{
      if(event.target instanceof HTMLElement){
        focusHistory.push(event.target);
        if(focusHistory.length > 30){ focusHistory.shift(); }
      }
    };

    const clearInert = ()=>{
      madeInert.forEach(element=>{ element.inert = false; });
      madeInert.clear();
    };

    const update = ()=>{
      const present = new Set([...document.querySelectorAll(modalLayers)].map(popupScope));
      layers = layers.filter(layer=>present.has(layer));
      present.forEach(layer=>{ if(!layers.includes(layer)){ layers.push(layer); } });
      const next = layers.at(-1) || null;
      if(next === active){ return; }

      const previous = active;
      const closing = previous && !present.has(previous);
      if(next && !openers.has(next)){
        openers.set(next, [...focusHistory].reverse().find(element=>
          element.isConnected && !next.contains(element) && (!previous || previous.contains(element))));
      }
      clearInert();
      active = next;
      // Timeline submenus are separate portals and remain usable together.
      allowed = active?.matches(".timeline-background-menu")
        ? [...document.querySelectorAll(".timeline-background-menu")] : active ? [active] : [];
      root.classList.toggle("modal-interaction-locked", Boolean(active));

      if(closing){
        const opener = openers.get(previous);
        openers.delete(previous);
        if(opener?.isConnected && (!active || active.contains(opener)) &&
          (document.activeElement === document.body || (active && !active.contains(document.activeElement)))){
          opener.focus({preventScroll:true});
        }
      }
      if(!active){ return; }

      const panel = active.matches(".confirm-overlay, .preview-confirm, .reminder-alert-overlay")
        ? active.querySelector(".confirm-dialog, .preview-confirm-dialog, .reminder-alert-card") : null;
      if(panel){
        panel.setAttribute("role", "dialog");
        panel.setAttribute("aria-modal", "true");
        const title = panel.querySelector("h2, h3");
        if(title && !panel.hasAttribute("aria-label") && !panel.hasAttribute("aria-labelledby")){
          panel.setAttribute("aria-label", title.textContent.trim());
        }
      }

      // Inert each branch outside the active layer, including content in its ancestors.
      for(let branch = active; branch && branch !== document.body; branch = branch.parentElement){
        for(const sibling of branch.parentElement?.children || []){
          if(sibling !== branch && !allowed.some(layer=>sibling.contains(layer)) && !sibling.inert){
            sibling.inert = true;
            madeInert.add(sibling);
          }
        }
      }

      if(!allowed.some(layer=>layer.contains(document.activeElement))){
        getFocusable(active)[0]?.focus({preventScroll:true});
      }
    };

    const relevant = node=>node.nodeType === Node.ELEMENT_NODE &&
      (node.matches(modalLayers) || node.querySelector(modalLayers));
    const observer = new MutationObserver(records=>{
      if(records.some(record=>record.type === "attributes" ||
        [...record.addedNodes, ...record.removedNodes].some(relevant))){
        update();
      }
      // Background branches can also be mounted while a popup is open.
      if(active){
        for(const record of records){
          if(!allowed.some(layer=>record.target !== layer && record.target.contains(layer))){ continue; }
          for(const node of record.addedNodes){
            if(node instanceof HTMLElement && !node.inert && !allowed.some(layer=>node.contains(layer))){
              node.inert = true;
              madeInert.add(node);
            }
          }
        }
      }
    });

    const guardScroll = event=>{
      if(active && !allowed.some(layer=>layer.contains(event.target))){ event.preventDefault(); }
    };
    const dismissWithMotion = action=>{
      if(!active || replaying || window.matchMedia("(prefers-reduced-motion: reduce)").matches){ return false; }
      if(dismissTimer){ return true; }
      const layer = active.querySelector(":scope > :is(.reminder-popover, .timeline-filter-popover, .trash-actions-menu)") || active;
      layer.setAttribute("data-modal-closing", "");
      dismissTimer = window.setTimeout(()=>{
        dismissTimer = undefined;
        if(!layer.isConnected){ return; }
        replaying = true;
        try{ action(); }finally{
          replaying = false;
          resetTimer = window.setTimeout(()=>layer.removeAttribute("data-modal-closing"), 400);
        }
      }, motionDuration);
      return true;
    };
    const handleBackdropClick = event=>{
      if(active && event.target instanceof Element && event.target.matches(".mobile-popover-backdrop") &&
        active.contains(event.target)){
        event.preventDefault();
        event.stopPropagation();
        active.querySelector(":scope > button")?.click();
        return;
      }
      if(!active || replaying || !(event.target instanceof Element)){ return; }
      if(active.hasAttribute("data-modal-closing") || active.querySelector("[data-modal-closing]")){
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      const control = event.target.closest(`${closeControl}, ${confirmControl}`);
      const toggle = active.matches(".reminder-menu, .timeline-filter-menu, .trash-menu-wrap")
        && event.target.closest("button") === active.querySelector(":scope > button")
        ? active.querySelector(":scope > button") : null;
      const backdrop = event.target === active && active.hasAttribute("data-modal-backdrop-close");
      const nativeBackdrop = event.target === active && active.matches(".album-dialog[open]");
      if(nativeBackdrop && active.hasAttribute("data-modal-busy")){
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      const target = backdrop || nativeBackdrop ? active : toggle || control;
      if(target && active.contains(target) && !target.matches(":disabled") &&
        dismissWithMotion(()=>target.click())){
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    const handleCancel = event=>{
      if(replaying || event.target !== active || !active.matches("dialog[open]")){ return; }
      if(active.hasAttribute("data-modal-busy")){
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      const dialog = active;
      if(dismissWithMotion(()=>{
        if(dialog.dispatchEvent(new Event("cancel", {cancelable:true}))){ dialog.close(); }
      })){
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    const handleKeyDown = event=>{
      if(replaying){ return; }
      if(active?.matches(".reminder-menu, .timeline-filter-menu, .trash-menu-wrap") && event.key === "Escape"){
        const trigger = active.querySelector(":scope > button");
        if(trigger){
          event.preventDefault();
          event.stopPropagation();
          trigger.click();
          trigger.focus({preventScroll:true});
        }
        return;
      }
      if(active?.matches(".album-context-menu") && event.key === "Escape"){
        const target = event.target;
        if(dismissWithMotion(()=>target.dispatchEvent(new KeyboardEvent("keydown", {
          key:"Escape", bubbles:true, cancelable:true
        })))){
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if(active && event.key === "Escape" && !active.matches("dialog[open], .album-context-menu")){
        const close = active.querySelector(closeControl);
        if(close){
          event.preventDefault();
          event.stopPropagation();
          if(!close.disabled){ close.click(); }
          return;
        }
      }
      if(!active || event.key !== "Tab"){ return; }
      // Context menus handle Tab themselves and return focus to their trigger.
      if(active.matches(".album-context-menu")){ return; }
      const items = getFocusable(active);
      if(!items.length){ event.preventDefault(); return; }
      const index = items.indexOf(document.activeElement);
      if(event.shiftKey && index <= 0){ event.preventDefault(); items.at(-1).focus(); }
      else if(!event.shiftKey && (index < 0 || index === items.length - 1)){
        event.preventDefault(); items[0].focus();
      }
    };

    update();
    observer.observe(document.body, {childList:true, subtree:true, attributes:true, attributeFilter:["open"]});
    document.addEventListener("focusin", rememberFocus, true);
    document.addEventListener("wheel", guardScroll, {capture:true, passive:false});
    document.addEventListener("touchmove", guardScroll, {capture:true, passive:false});
    document.addEventListener("click", handleBackdropClick, true);
    document.addEventListener("cancel", handleCancel, true);
    document.addEventListener("keydown", handleKeyDown, true);
    return ()=>{
      observer.disconnect();
      document.removeEventListener("focusin", rememberFocus, true);
      document.removeEventListener("wheel", guardScroll, true);
      document.removeEventListener("touchmove", guardScroll, true);
      document.removeEventListener("click", handleBackdropClick, true);
      document.removeEventListener("cancel", handleCancel, true);
      document.removeEventListener("keydown", handleKeyDown, true);
      window.clearTimeout(dismissTimer);
      window.clearTimeout(resetTimer);
      active?.removeAttribute("data-modal-closing");
      clearInert();
      root.classList.remove("modal-interaction-locked");
    };
  }, []);
}

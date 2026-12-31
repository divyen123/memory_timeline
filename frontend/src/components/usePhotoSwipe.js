import { useRef } from "react";

// Keep vertical scrolling and pinch zoom native, including on touch laptops.
export default function usePhotoSwipe(step){
  const start = useRef(null);
  const swiped = useRef(false);
  return {
    onPointerDown(event){
      swiped.current = false;
      if(!event.isPrimary || event.button !== 0){
        start.current = null;
        return;
      }
      event.currentTarget.setPointerCapture(event.pointerId);
      start.current = {x:event.clientX, y:event.clientY};
    },
    onPointerUp(event){
      const origin = start.current;
      start.current = null;
      if(!origin){ return; }
      const dx = event.clientX - origin.x;
      const dy = event.clientY - origin.y;
      if(Math.abs(dx) > Math.max(42, Math.abs(dy) * 1.2)){
        swiped.current = true;
        step(dx > 0 ? -1 : 1);
      }
    },
    onPointerCancel(){ start.current = null; },
    onClickCapture(event){
      if(swiped.current && event.detail){
        event.stopPropagation();
        swiped.current = false;
      }
    }
  };
}

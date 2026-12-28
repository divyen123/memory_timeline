import { useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useReducedMotion } from "framer-motion";

export default function useMemoryPreview(setMemories) {
  const navigate = useNavigate();
  const {pathname:previewPath, state} = useLocation();
  const prefersReducedMotion = useReducedMotion();
  const [current, setPreviewMemory] = useState(()=>state?.previewMemory ?? null);
  const [deletion, setDeletion] = useState(null);
  const source = useRef(null);

  // The preview owns one entry so browser Back closes it without leaving the collection.
  const previewId = state?.memoryPreviewId || state?.previewMemory?._id;
  const previewMemory = previewId && previewId === current?._id ? current : null;
  const memoryToDelete = deletion?.previewId === previewId ? deletion?.memory : null;
  const setMemoryToDelete = memory=>setDeletion(memory ? {memory, previewId} : null);
  const openPreviewMemory = (memory, sourceNode = null) => {
    source.current = sourceNode || document.activeElement;
    setDeletion(null);
    setPreviewMemory(memory);
    navigate(previewPath, {state:{memoryPreviewId:memory._id}});
  };

  const closePreview = () => {
    setMemoryToDelete(null);
    navigate(-1);
    const node = source.current;
    window.setTimeout(()=>node?.focus?.({preventScroll:true}), prefersReducedMotion ? 180 : 720);
  };

  return {
    previewMemory, setPreviewMemory, openPreviewMemory, closePreview,
    disablePreviewSharedLayout:Boolean(state?.previewMemory),
    memoryToDelete, setMemoryToDelete, setMemories, previewPath
  };
}

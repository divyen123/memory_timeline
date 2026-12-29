import React, { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import PinIcon from "./PinIcon";
import { getMemoryImageList, getMemoryImageUrl } from "../services/api";
import SmartImage from "./SmartImage";
import {
  memorySharedLayoutTransition,
  timelineItemPresenceVariants
} from "./memoryTransition/transitions";

function MemoryCard({
  memory,
  index,
  onDelete,
  onFavorite,
  onUnhide,
  onPreview,
  onPin,
  menu,
  contextMenu,
  hiddenMode = false,
  selectionMode = false,
  selected = false,
  onSelect,
  isTransitionDimmed = false,
  isTransitionSource = false,
  pinning = false
}) {

  const formattedDate = new Date(memory.date).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });

  const cardRef = useRef(null);
  const [isVisible, setIsVisible] = useState(false);
  const prefersReducedMotion = useReducedMotion();
  const navigate = useNavigate();
  const displayImages = getMemoryImageList(memory);

  useEffect(() => {

    const observer = new IntersectionObserver(
      ([entry]) => {
        if(entry.isIntersecting){
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { threshold:0.2 }
    );

    if(cardRef.current){
      observer.observe(cardRef.current);
    }

    return () => observer.disconnect();

  }, []);

  const handleDetails = (event) => {
    if(selectionMode){
      onSelect?.(memory._id);
      return;
    }

    if(hiddenMode){
      onPreview?.(memory, event.currentTarget?.matches("[tabindex]") ? event.currentTarget : cardRef.current);
      return;
    }

    if(onPreview){
      onPreview(memory, menu ? event.currentTarget : cardRef.current);
      return;
    }

    navigate(`/memory/${memory._id}`);
  };

  const handleDelete = () => {
    onDelete(memory);
  };

  const handlePin = (e) => {
    e.stopPropagation();
    onPin?.(memory);
  };

  const handleFavorite = (e) => {
    e.stopPropagation();
    onFavorite(memory._id);
  };

  const handleUnhide = () => {
    onUnhide?.(memory);
  };

  const handleActionClick = (e, action) => {
    e.stopPropagation();
    action();
  };

  return (

    <motion.div
      ref={cardRef}
      data-memory-id={memory._id}
      className={`timeline-item hidden ${isVisible ? "show" : ""} ${index % 2 === 0 ? "left" : "right"} ${selectionMode ? "selection-mode" : ""} ${selected ? "selected-memory" : ""} ${hiddenMode ? "hidden-memory-item" : ""} ${isTransitionSource ? "shared-transition-source" : ""}`}
      animate={isTransitionDimmed ? "dimmed" : "visible"}
      variants={timelineItemPresenceVariants}
      initial={false}
    >

      <div
        className={`timeline-card ${displayImages[0] ? "" : "no-photo"}`}
        onClick={menu ? undefined : handleDetails}
        onContextMenu={contextMenu?.onContextMenu}
        onKeyDown={contextMenu?.onKeyDown}
      >
        {selectionMode && (
          <button
            type="button"
            className={`memory-select-check ${selected ? "selected" : ""}`}
            aria-label={selected ? `Deselect ${memory.title}` : `Select ${memory.title}`}
            aria-pressed={selected}
            onClick={(event)=>{
              event.stopPropagation();
              onSelect?.(memory._id);
            }}
          >
            {selected ? "\u2713" : ""}
          </button>
        )}

        <motion.div
          className={`memory-photo-wrap collage-${Math.min(displayImages.length || 1, 4)}`}
          {...(menu && {
            role:"button", tabIndex:0, "aria-label":`Open ${memory.title}`, onClick:handleDetails,
            onContextMenu:menu.onContextMenu,
            onKeyDown:event=>{
              if(event.key === "Enter" || event.key === " "){
                event.preventDefault();
                handleDetails(event);
              }else{ menu.onKeyDown(event); }
            }
          })}
          {...(!menu && contextMenu && {
            role:"button", tabIndex:0, "aria-label":`Open ${memory.title}`,
            onKeyDown:event=>{
              if(event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")){
                event.preventDefault();
                event.stopPropagation();
                handleDetails(event);
              }
            }
          })}
          layoutId={prefersReducedMotion ? undefined : `memory-image-${memory._id}`}
          transition={memorySharedLayoutTransition}
        >
          {displayImages[0] ? (
            displayImages.slice(0,4).map((image, imageIndex)=>(
              <div className="memory-image-cell" key={`${image}-${imageIndex}`}>
                <SmartImage
                  src={getMemoryImageUrl(memory, "cards", imageIndex)}
                  alt={memory.title || "memory"}
                  className="memory-thumbnail-image"
                  detectFaces={false}
                />
              </div>
            ))
          ) : (
            <div className="memory-photo-placeholder">
              {memory.title?.slice(0,1) || "M"}
            </div>
          )}

          {!menu && <div className={`memory-actions ${hiddenMode ? "hidden-memory-actions" : ""}`}>
            {hiddenMode ? (
              <>
                <button
                  type="button"
                  className="memory-unhide-btn"
                  title="Unhide"
                  aria-label="Unhide"
                  onClick={(e)=>handleActionClick(e, handleUnhide)}
                >
                  <span className="hide-eye-emoji" aria-hidden="true">&#128065;</span>
                </button>

                <button
                  type="button"
                  className="memory-delete-btn"
                  title="Delete permanently"
                  aria-label="Delete permanently"
                  onClick={(e)=>handleActionClick(e, handleDelete)}
                >
                  <span aria-hidden="true">🗑️</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className={`memory-pin-btn ${memory.pinned ? "active" : ""}`}
                  title={memory.pinned ? "Unpin memory" : "Pin memory"}
                  aria-label={memory.pinned ? "Unpin memory" : "Pin memory"}
                  aria-pressed={Boolean(memory.pinned)}
                  disabled={pinning}
                  onClick={handlePin}
                >
                  <PinIcon filled={Boolean(memory.pinned)} />
                </button>

                <button
                  type="button"
                  className={`favorite-btn ${memory.favorite ? "active" : ""}`}
                  title={memory.favorite ? "Remove from favorites" : "Add to favorites"}
                  aria-label={memory.favorite ? "Remove from favorites" : "Add to favorites"}
                  aria-pressed={Boolean(memory.favorite)}
                  onClick={handleFavorite}
                >
                  {memory.favorite ? "\u2605" : "\u2606"}
                </button>

                <button
                  type="button"
                  className="memory-delete-btn"
                  title="Delete"
                  aria-label="Delete"
                  onClick={(e)=>handleActionClick(e, handleDelete)}
                >
                  <span aria-hidden="true">🗑️</span>
                </button>
              </>
            )}
          </div>}

          <small className="memory-date-badge">{formattedDate}</small>

          <div className="memory-card-overlay">
            <motion.h3
              layoutId={prefersReducedMotion ? undefined : `memory-title-${memory._id}`}
              transition={memorySharedLayoutTransition}
            >
              {memory.title}
            </motion.h3>
          </div>
        </motion.div>
        {menu?.button}

      </div>

    </motion.div>
  );
}

export default MemoryCard;

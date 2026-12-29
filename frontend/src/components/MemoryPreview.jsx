import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { createMemoryShare, deleteMemory, downloadMemoryImage, getMemoryImageList, getMemoryImageUrl, hideMemory } from "../services/api";
import { shareUrl } from "../share";
import SmartImage from "./SmartImage";
import PinIcon from "./PinIcon";
import Dock from "./Dock";
import { MemoryAlbumsDialog } from "./AlbumDialog";
import { usePreviewArrowKeys } from "./useKeyboardShortcuts";
import {
  memorySharedLayoutTransition,
  previewContentChildVariants,
  previewDialogVariants,
  previewOverlayVariants
} from "./memoryTransition/transitions";

const PREVIEW_IMAGE_MIN_ZOOM = 1;
const PREVIEW_IMAGE_MAX_ZOOM = 2.25;
const PREVIEW_IMAGE_ZOOM_STEP = 0.25;

const formatImageBytes = (bytes) => {
  if(!Number.isFinite(bytes) || bytes <= 0){
    return "Unknown";
  }

  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / (1024 ** index);

  return `${value >= 10 || index === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`;
};

const getImageTypeLabel = (type, imagePath = "") => {
  const normalizedType = String(type || "").toLowerCase();

  if(normalizedType.includes("webp")){
    return "WebP";
  }

  if(normalizedType.includes("png")){
    return "PNG";
  }

  if(normalizedType.includes("jpeg") || normalizedType.includes("jpg")){
    return "JPEG";
  }

  const extension = String(imagePath).split("?")[0].split(".").pop()?.toLowerCase();

  if(extension === "webp"){
    return "WebP";
  }

  if(extension === "png"){
    return "PNG";
  }

  if(extension === "jpg" || extension === "jpeg"){
    return "JPEG";
  }

  return "Unknown";
};

const formatImageAddedDate = (value) => {
  const date = value ? new Date(value) : null;

  if(!date || Number.isNaN(date.getTime())){
    return "Unknown";
  }

  return date.toLocaleDateString("en-GB", {
    day:"2-digit",
    month:"short",
    year:"numeric"
  });
};

export default function MemoryPreview({preview, setMessage, handleFavorite, handlePin, pinningMemoryIds, onCollectionChange}) {
  const {previewMemory, setPreviewMemory, closePreview, disablePreviewSharedLayout, memoryToDelete,
    setMemoryToDelete, setMemories, previewPath} = preview;
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();
  const [memoryToHide, setMemoryToHide] = useState(null);
  const [albumMemoryId, setAlbumMemoryId] = useState(null);
  const [previewImageIndex, setPreviewImageIndex] = useState(0);
  const [previewImageDetails, setPreviewImageDetails] = useState({});
  const [showPreviewImageDetails, setShowPreviewImageDetails] = useState(false);
  const [showPreviewImageViewer, setShowPreviewImageViewer] = useState(false);
  const [previewImageZoom, setPreviewImageZoom] = useState(PREVIEW_IMAGE_MIN_ZOOM);
  const [previewImagePan, setPreviewImagePan] = useState({x:0, y:0});
  const previewDragRef = useRef(null);
  const previewPanRef = useRef(null);
  const previewHeadingRef = useRef(null);
  const isPreviewImageZoomed = previewImageZoom > PREVIEW_IMAGE_MIN_ZOOM;

  const closeDeleteDialog = () => {
    setMemoryToDelete(null);
  };

  const confirmDelete = async () => {

    if(!memoryToDelete){
      return;
    }

    const deletingPreviewMemory = previewMemory?._id === memoryToDelete._id;

    try {

      await deleteMemory(memoryToDelete._id);

      setMemories(prevMemories => {
        const updated = prevMemories.filter(memory => memory._id !== memoryToDelete._id);
        return [...updated];
      });

      setMemoryToDelete(null);
      if(deletingPreviewMemory){
        closePreview();
      }
      onCollectionChange?.();
      setMessage("Memory moved to bin");

    } catch (error) {

      console.error(error);
      setMemoryToDelete(null);
      setMessage("Failed to delete memory");

    }

  };

  const closeHideDialog = () => {
    setMemoryToHide(null);
  };

  const confirmHide = async () => {
    if(!memoryToHide){
      return;
    }

    try{
      await hideMemory(memoryToHide._id);
      setMemories(prevMemories => prevMemories.filter(memory => memory._id !== memoryToHide._id));
      if(previewMemory?._id === memoryToHide._id){
        closePreview();
      }
      setMemoryToHide(null);
      onCollectionChange?.();
      setMessage("Image hidden");
    }catch(err){
      setMessage(err.response?.data?.message || "Unable to hide image");
    }
  };

  const shareMemory = async (memory) => {
    if(!window.confirm("Public share warning: anyone with this link can view this memory until the link expires. Continue?")){
      return;
    }

    try{
      const res = await createMemoryShare(memory._id);
      const url = `${window.location.origin}/share/${res.data.token}`;
      const result = await shareUrl({
        title:memory.title || "Memory Timeline",
        text:`Sharing "${memory.title || "this memory"}" from Memory Timeline`,
        url
      });

      if(result === "shared"){
        setMessage("Memory share opened");
      }
      else if(result === "copied"){
        setMessage("Native sharing is unavailable. Link copied instead");
      }
      else if(result === "manual"){
        setMessage("Copy the share link from the dialog");
      }
    }catch{
      setMessage("Memory sharing failed");
    }
  };

  const downloadPreviewImage = async () => {
    if(!previewMemory){
      return;
    }

    try{
      const response = await downloadMemoryImage(previewMemory._id, previewImageIndex);
      const blob = response.data;
      const objectUrl = URL.createObjectURL(blob);
      const safeTitle = previewMemory.title
        .replace(/[^a-z0-9]+/gi, "-")
        .replace(/^-|-$/g, "")
        .toLowerCase() || "memory";
      const disposition = response.headers["content-disposition"] || "";
      const fileName = disposition.match(/filename="([^"]+)"/)?.[1] || `${safeTitle}-${previewImageIndex + 1}.jpg`;
      const link = document.createElement("a");

      link.href = objectUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
      setMessage("Image download started");
    }catch{
      setMessage("Image download failed");
    }
  };

  const showPreviousPreviewImage = useCallback(() => {
    const images = getMemoryImageList(previewMemory);

    if(!images.length){
      return;
    }

    setPreviewImageIndex(index => (index - 1 + images.length) % images.length);
  }, [previewMemory]);

  const showNextPreviewImage = useCallback(() => {
    const images = getMemoryImageList(previewMemory);

    if(!images.length){
      return;
    }

    setPreviewImageIndex(index => (index + 1) % images.length);
  }, [previewMemory]);
  const handlePreviewDragStart = (event) => {
    if(isPreviewImageZoomed || previewImages.length < 2){
      return;
    }

    previewDragRef.current = {
      x:event.clientX,
      y:event.clientY
    };
  };

  const handlePreviewDragEnd = (event) => {
    if(isPreviewImageZoomed || !previewDragRef.current || previewImages.length < 2){
      previewDragRef.current = null;
      return;
    }

    const deltaX = event.clientX - previewDragRef.current.x;
    const deltaY = event.clientY - previewDragRef.current.y;
    previewDragRef.current = null;

    if(Math.abs(deltaX) < 42 || Math.abs(deltaX) < Math.abs(deltaY) * 1.2){
      return;
    }

    if(deltaX > 0){
      showPreviousPreviewImage();
    }
    else{
      showNextPreviewImage();
    }
  };

  const zoomPreviewImageIn = () => {
    setPreviewImageZoom((current)=>Math.min(
      PREVIEW_IMAGE_MAX_ZOOM,
      Number((current + PREVIEW_IMAGE_ZOOM_STEP).toFixed(2))
    ));
  };

  const zoomPreviewImageOut = () => {
    setPreviewImageZoom((current)=>Math.max(
      PREVIEW_IMAGE_MIN_ZOOM,
      Number((current - PREVIEW_IMAGE_ZOOM_STEP).toFixed(2))
    ));
  };

  const handlePreviewImagePanStart = (event) => {
    if(!isPreviewImageZoomed){
      return;
    }

    event.stopPropagation();
    previewPanRef.current = {
      pointerId:event.pointerId,
      x:event.clientX,
      y:event.clientY,
      startX:previewImagePan.x,
      startY:previewImagePan.y
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handlePreviewImagePanMove = (event) => {
    if(!previewPanRef.current || previewPanRef.current.pointerId !== event.pointerId){
      return;
    }

    event.stopPropagation();
    setPreviewImagePan({
      x:previewPanRef.current.startX + event.clientX - previewPanRef.current.x,
      y:previewPanRef.current.startY + event.clientY - previewPanRef.current.y
    });
  };

  const handlePreviewImagePanEnd = (event) => {
    if(!previewPanRef.current || previewPanRef.current.pointerId !== event.pointerId){
      return;
    }

    event.stopPropagation();
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    previewPanRef.current = null;
  };

  const previewDeleteActive = Boolean(
    memoryToDelete && previewMemory && memoryToDelete._id === previewMemory._id
  );
  const previewImages = previewMemory ? getMemoryImageList(previewMemory) : [];
  const hasMultiplePreviewImages = previewImages.length > 1;
  usePreviewArrowKeys(Boolean(previewMemory) && hasMultiplePreviewImages && !showPreviewImageViewer,
    showPreviousPreviewImage, showNextPreviewImage);
  const currentPreviewImage = previewImages[previewImageIndex] || previewImages[0];
  const previewImageDetailsKey = previewMemory ? `${previewMemory._id}-${previewImageIndex}` : "";
  const currentPreviewImageDetails = previewImageDetails[previewImageDetailsKey] || {};
  const previewImageResolution = currentPreviewImageDetails.width && currentPreviewImageDetails.height
    ? `${currentPreviewImageDetails.width} x ${currentPreviewImageDetails.height}`
    : "Loading";
  const previewImageType = getImageTypeLabel(currentPreviewImageDetails.type, currentPreviewImage);
  const previewImageSize = currentPreviewImageDetails.loading
    ? "Loading"
    : formatImageBytes(currentPreviewImageDetails.size);
  const previewImageAddedDate = formatImageAddedDate(previewMemory?.createdAt || previewMemory?.updatedAt || previewMemory?.date);

  useEffect(()=>{
    if(!previewMemory){
      setMemoryToHide(null);
      setAlbumMemoryId(null);
    }
  }, [previewMemory]);

  useEffect(()=>{
    if(!previewMemory || albumMemoryId || showPreviewImageViewer){ return; }
    const escape = event=>{
      if(event.key !== "Escape"){ return; }
      if(memoryToDelete){ closeDeleteDialog(); }
      else if(memoryToHide){ closeHideDialog(); }
      else if(showPreviewImageDetails){ setShowPreviewImageDetails(false); }
      else{ closePreview(); }
    };
    window.addEventListener("keydown", escape);
    return ()=>window.removeEventListener("keydown", escape);
  });

  useEffect(() => {
    setPreviewImageIndex(0);
  }, [previewMemory?._id]);

  useEffect(() => {
    setShowPreviewImageDetails(false);
  }, [previewMemory?._id, previewImageIndex]);

  useEffect(() => {
    if(!previewMemory){
      setShowPreviewImageViewer(false);
    }
  }, [previewMemory]);

  useEffect(() => {
    setPreviewImageZoom(PREVIEW_IMAGE_MIN_ZOOM);
    setPreviewImagePan({x:0, y:0});
    previewPanRef.current = null;
  }, [showPreviewImageViewer, previewMemory?._id, previewImageIndex]);

  useEffect(() => {
    if(!isPreviewImageZoomed){
      setPreviewImagePan({x:0, y:0});
      previewPanRef.current = null;
    }
  }, [isPreviewImageZoomed]);

  useEffect(() => {
    if(!showPreviewImageViewer){
      return;
    }

    const handleViewerKeyDown = (event) => {
      if(event.key === "Escape"){
        setShowPreviewImageViewer(false);
      }

      if(event.key === "ArrowLeft" && hasMultiplePreviewImages){
        showPreviousPreviewImage();
      }

      if(event.key === "ArrowRight" && hasMultiplePreviewImages){
        showNextPreviewImage();
      }

      if(event.key.toLowerCase() === "z"){
        if(isPreviewImageZoomed){
          setPreviewImageZoom(PREVIEW_IMAGE_MIN_ZOOM);
        }
        else{
          setPreviewImageZoom(PREVIEW_IMAGE_MIN_ZOOM + (PREVIEW_IMAGE_ZOOM_STEP * 2));
        }
      }
    };

    window.addEventListener("keydown", handleViewerKeyDown);
    return () => window.removeEventListener("keydown", handleViewerKeyDown);
  }, [hasMultiplePreviewImages, isPreviewImageZoomed, showNextPreviewImage, showPreviousPreviewImage, showPreviewImageViewer]);

  useEffect(() => {
    if(!previewMemory){
      return;
    }

    const focusDelay = prefersReducedMotion ? 60 : 520;
    const focusTimer = window.setTimeout(() => {
      previewHeadingRef.current?.focus?.();
    }, focusDelay);

    return () => window.clearTimeout(focusTimer);
  }, [prefersReducedMotion, previewMemory]);

  const activePreviewOverlayVariants = prefersReducedMotion
    ? {
      hidden:{opacity:0},
      visible:{opacity:1, transition:{duration:0.15, ease:"easeOut"}},
      exit:{opacity:0, transition:{duration:0.15, ease:"easeOut"}}
    }
    : previewOverlayVariants;
  const activePreviewDialogVariants = prefersReducedMotion
    ? {
      hidden:{opacity:0},
      visible:{
        opacity:1,
        transition:{
          duration:0.15,
          ease:"easeOut",
          when:"beforeChildren",
          staggerChildren:0.02
        }
      },
      exit:{opacity:0, transition:{duration:0.15, ease:"easeOut"}}
    }
    : previewDialogVariants;
  const activePreviewContentChildVariants = prefersReducedMotion
    ? {
      hidden:{opacity:0},
      visible:{opacity:1, transition:{duration:0.15, ease:"easeOut"}}
    }
    : previewContentChildVariants;

  const loadPreviewImageDetails = async () => {
    if(!previewMemory || !currentPreviewImage || !previewImageDetailsKey){
      return;
    }

    const existingDetails = previewImageDetails[previewImageDetailsKey];

    if(existingDetails?.size && existingDetails?.type){
      return;
    }

    setPreviewImageDetails(current => ({
      ...current,
      [previewImageDetailsKey]:{
        ...current[previewImageDetailsKey],
        loading:true
      }
    }));

    try{
      const response = await fetch(getMemoryImageUrl(previewMemory, "images", previewImageIndex), {
        credentials:"include"
      });

      if(!response.ok){
        throw new Error("Image details failed");
      }

      const blob = await response.blob();

      setPreviewImageDetails(current => ({
        ...current,
        [previewImageDetailsKey]:{
          ...current[previewImageDetailsKey],
          loading:false,
          size:blob.size,
          type:blob.type
        }
      }));
    }catch{
      setPreviewImageDetails(current => ({
        ...current,
        [previewImageDetailsKey]:{
          ...current[previewImageDetailsKey],
          loading:false
        }
      }));
    }
  };

  const togglePreviewImageDetails = (event) => {
    event.stopPropagation();

    setShowPreviewImageDetails(current => {
      const next = !current;

      if(next){
        void loadPreviewImageDetails();
      }

      return next;
    });
  };

  return (
    <>
    {albumMemoryId && (
      <MemoryAlbumsDialog memoryId={albumMemoryId} onClose={()=>setAlbumMemoryId(null)}
        onChanged={albumIds=>{
          setMemories(current=>current.map(memory=>memory._id === albumMemoryId ? {...memory, albumIds} : memory));
          onCollectionChange?.();
          setPreviewMemory(current=>current?._id === albumMemoryId ? {...current, albumIds} : current);
        }} />
    )}
    <AnimatePresence>
    {previewMemory && (
      <motion.div
        key={previewMemory._id}
        className="preview-overlay"
        data-modal-backdrop-close
        variants={activePreviewOverlayVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
        onClick={()=>{
          if(!previewDeleteActive && !memoryToHide){
            closePreview();
          }
        }}
      >
        <motion.div
          className="preview-dialog"
          role="dialog" aria-modal="true" aria-label={previewMemory.title}
          layout={!prefersReducedMotion}
          variants={activePreviewDialogVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          onClick={(event)=>{
            event.stopPropagation();
            setShowPreviewImageDetails(false);
          }}
        >
          <button
            type="button"
            className="preview-back-btn"
            aria-label={previewPath === "/timeline" ? "Back to all memories" : "Back to album"}
            onClick={closePreview}
          >
            &#8592;
          </button>

          <motion.div
            className={`preview-media ${hasMultiplePreviewImages ? "multiple-images" : "single-image"}`}
            layoutId={prefersReducedMotion || disablePreviewSharedLayout ? undefined : `memory-image-${previewMemory._id}`}
            transition={memorySharedLayoutTransition}
            onPointerDown={hasMultiplePreviewImages ? handlePreviewDragStart : undefined}
            onPointerUp={hasMultiplePreviewImages ? handlePreviewDragEnd : undefined}
            onPointerCancel={hasMultiplePreviewImages ? ()=>{ previewDragRef.current = null; } : undefined}
          >
            {currentPreviewImage && (
              <SmartImage
                key={`${currentPreviewImage}-preview-${previewImageIndex}`}
                className="preview-carousel-image"
                src={getMemoryImageUrl(previewMemory, "images", previewImageIndex)}
                alt={previewMemory.title}
                draggable={false}
                onBlobReady={(blob)=>{
                  setPreviewImageDetails(current => ({
                    ...current,
                    [previewImageDetailsKey]:{
                      ...current[previewImageDetailsKey],
                      loading:false,
                      size:blob.size,
                      type:blob.type
                    }
                  }));
                }}
                onLoad={(event)=>{
                  const image = event.currentTarget;

                  setPreviewImageDetails(current => ({
                    ...current,
                    [previewImageDetailsKey]:{
                      ...current[previewImageDetailsKey],
                      width:image.naturalWidth,
                      height:image.naturalHeight
                    }
                  }));
                }}
              />
            )}

            {currentPreviewImage && (
              <button
                type="button"
                className="preview-image-expand-btn"
                title="Open image"
                aria-label="Open image"
                onClick={(event)=>{
                  event.stopPropagation();
                  setShowPreviewImageViewer(true);
                }}
              >
                <span aria-hidden="true">&#9974;</span>
              </button>
            )}

            {hasMultiplePreviewImages && (
              <>
                <button
                  type="button"
                  className="preview-image-nav left"
                  aria-label="Previous image"
                  onClick={showPreviousPreviewImage}
                >
                  &#8249;
                </button>
                <button
                  type="button"
                  className="preview-image-nav right"
                  aria-label="Next image"
                  onClick={showNextPreviewImage}
                >
                  &#8250;
                </button>
                <span className="preview-image-count">
                  {previewImageIndex + 1} / {previewImages.length}
                </span>
              </>
            )}
          </motion.div>

          <motion.div className="preview-content">
            <motion.h3
              ref={previewHeadingRef}
              tabIndex="-1"
              layoutId={prefersReducedMotion ? undefined : `memory-title-${previewMemory._id}`}
              transition={memorySharedLayoutTransition}
            >
              {previewMemory.title}
            </motion.h3>
            <motion.div
              className={`preview-description ${previewMemory.description ? "" : "empty"}`}
              variants={activePreviewContentChildVariants}
              dangerouslySetInnerHTML={{
                __html:previewMemory.description || "<p>No description added for this memory.</p>"
              }}
            />
            <motion.div
              className="preview-actions"
              variants={activePreviewContentChildVariants}
            >
              <Dock
                className="preview-actions-dock"
                ariaLabel="Memory actions"
                baseItemSize={34}
                magnification={46}
                distance={140}
              >
              {currentPreviewImage && (
                <span className="preview-image-info-wrap">
                  <button
                    type="button"
                    title="Image details"
                    aria-label="Image details"
                    className="preview-image-info-btn"
                    aria-expanded={showPreviewImageDetails}
                    onClick={togglePreviewImageDetails}
                  >
                    <span aria-hidden="true">i</span>
                  </button>
                  {showPreviewImageDetails && (
                    <span className="preview-image-info-popover">
                      <strong className="preview-image-info-title">Memory details</strong>
                      <span className="preview-image-info-row">
                        <span>Category</span>
                        <strong>{previewMemory.category || "Personal"}</strong>
                      </span>
                      <span className="preview-image-info-row">
                        <span>Memory date</span>
                        <strong>{new Date(previewMemory.date).toLocaleDateString("en-GB", {
                          day:"2-digit",
                          month:"short",
                          year:"numeric"
                        })}</strong>
                      </span>
                      <span className="preview-image-info-row">
                        <span>Image type</span>
                        <strong>{previewImageType}</strong>
                      </span>
                      <span className="preview-image-info-row">
                        <span>Date added</span>
                        <strong>{previewImageAddedDate}</strong>
                      </span>
                      <span className="preview-image-info-row">
                        <span>Size</span>
                        <strong>{previewImageSize}</strong>
                      </span>
                      <span className="preview-image-info-row">
                        <span>Resolution</span>
                        <strong>{previewImageResolution}</strong>
                      </span>
                    </span>
                  )}
                </span>
              )}
              <button
                type="button"
                title="Edit"
                aria-label="Edit"
                onClick={()=>navigate("/add", {replace:true, state:{...previewMemory, returnTo:previewPath, returnToPreview:true}})}
              >
                <span aria-hidden="true">✎</span>
              </button>
              <button type="button" title="Add to albums" aria-label="Add to albums"
                onClick={()=>setAlbumMemoryId(previewMemory._id)}><span aria-hidden="true">📁</span></button>
              <button
                type="button"
                title={previewMemory.pinned ? "Unpin memory" : "Pin memory"}
                aria-label={previewMemory.pinned ? "Unpin memory" : "Pin memory"}
                aria-pressed={Boolean(previewMemory.pinned)}
                className={`preview-pin-btn ${previewMemory.pinned ? "active" : ""}`}
                disabled={pinningMemoryIds.includes(previewMemory._id)}
                onClick={()=>handlePin(previewMemory)}
              >
                <PinIcon filled={Boolean(previewMemory.pinned)} />
              </button>
              <button
                type="button"
                title="Favorite"
                aria-label="Favorite"
                className={`preview-favorite-btn ${previewMemory.favorite ? "active" : ""}`}
                onClick={()=>handleFavorite(previewMemory._id)}
              >
                <span aria-hidden="true">{previewMemory.favorite ? "\u2605" : "\u2606"}</span>
              </button>
              <button
                type="button"
                title="Share"
                aria-label="Share"
                onClick={()=>shareMemory(previewMemory)}
              >
                <span aria-hidden="true">➤</span>
              </button>
              <button
                type="button"
                className="preview-export-btn"
                title="Download image"
                aria-label="Download image"
                onClick={downloadPreviewImage}
              >
                <span className="preview-download-icon" aria-hidden="true">&#128229;</span>
              </button>
              <button
                type="button"
                className="preview-hide-btn"
                title="Hide image"
                aria-label="Hide image"
                onClick={()=>setMemoryToHide(previewMemory)}
              >
                <span className="hide-eye-emoji" aria-hidden="true">&#128065;</span>
              </button>
              <button
                type="button"
                className="preview-delete-btn"
                title="Delete"
                aria-label="Delete"
                onClick={()=>setMemoryToDelete(previewMemory)}
              >
                <span aria-hidden="true">🗑️</span>
              </button>
              </Dock>
            </motion.div>
          </motion.div>

          {previewDeleteActive && (
            <div className="preview-confirm">
              <div className="preview-confirm-dialog">
                <h3>Move to bin?</h3>
                <p>
                  "{memoryToDelete.title}" will stay in trash for 30 days before it is permanently deleted.
                </p>
                <div className="confirm-actions">
                  <button
                    type="button"
                    className="cancel-delete-btn"
                    onClick={closeDeleteDialog}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="confirm-delete-btn"
                    onClick={confirmDelete}
                  >
                    Move to bin
                  </button>
                </div>
              </div>
            </div>
          )}

          {memoryToHide && previewMemory && memoryToHide._id === previewMemory._id && (
            <div className="preview-confirm">
              <div className="preview-confirm-dialog hide-confirm-dialog">
                <h3>Hide this image?</h3>
                <p>
                  "{memoryToHide.title}" will move out of your normal timeline. You can open hidden images with app/hide-image/.
                </p>
                <div className="confirm-actions">
                  <button
                    type="button"
                    className="cancel-delete-btn"
                    onClick={closeHideDialog}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="confirm-hide-btn"
                    onClick={confirmHide}
                  >
                    Hide
                  </button>
                </div>
              </div>
            </div>
          )}

          {showPreviewImageViewer && currentPreviewImage && (
            <div
              className={`carousel-overlay preview-image-viewer ${hasMultiplePreviewImages ? "multiple-images" : "single-image"} ${isPreviewImageZoomed ? "zoomed" : ""}`}
              role="dialog"
              aria-modal="true"
              aria-label={`${previewMemory.title} image viewer`}
              onClick={()=>setShowPreviewImageViewer(false)}
              onPointerDown={hasMultiplePreviewImages ? handlePreviewDragStart : undefined}
              onPointerUp={hasMultiplePreviewImages ? handlePreviewDragEnd : undefined}
              onPointerCancel={hasMultiplePreviewImages ? ()=>{ previewDragRef.current = null; } : undefined}
            >
              <button
                type="button"
                className="carousel-close"
                aria-label="Close image viewer"
                onClick={(event)=>{
                  event.stopPropagation();
                  setShowPreviewImageViewer(false);
                }}
              >
                &#215;
              </button>

              {hasMultiplePreviewImages && (
                <>
                  <button
                    type="button"
                    className="carousel-nav left"
                    aria-label="Previous image"
                    onClick={(event)=>{
                      event.stopPropagation();
                      showPreviousPreviewImage();
                    }}
                  >
                    &#8249;
                  </button>
                  <button
                    type="button"
                    className="carousel-nav right"
                    aria-label="Next image"
                    onClick={(event)=>{
                      event.stopPropagation();
                      showNextPreviewImage();
                    }}
                  >
                    &#8250;
                  </button>
                </>
              )}

              <div className="preview-image-zoom-controls" onClick={(event)=>event.stopPropagation()}>
                <button
                  type="button"
                  className="preview-image-zoom-btn"
                  title="Zoom in"
                  aria-label="Zoom in"
                  onClick={zoomPreviewImageIn}
                  disabled={previewImageZoom >= PREVIEW_IMAGE_MAX_ZOOM}
                >
                  <span className="preview-zoom-lens" aria-hidden="true">
                    <span className="preview-zoom-mark">+</span>
                  </span>
                </button>
                <button
                  type="button"
                  className="preview-image-zoom-btn"
                  title="Zoom out"
                  aria-label="Zoom out"
                  onClick={zoomPreviewImageOut}
                  disabled={previewImageZoom <= PREVIEW_IMAGE_MIN_ZOOM}
                >
                  <span className="preview-zoom-lens" aria-hidden="true">
                    <span className="preview-zoom-mark">-</span>
                  </span>
                </button>
              </div>

              <SmartImage
                key={`${currentPreviewImage}-viewer-${previewImageIndex}`}
                src={getMemoryImageUrl(previewMemory, "images", previewImageIndex)}
                alt={previewMemory.title}
                style={{transform:`translate3d(${previewImagePan.x}px, ${previewImagePan.y}px, 0) scale(${previewImageZoom})`}}
                draggable={false}
                detectFaces={false}
                onPointerDown={handlePreviewImagePanStart}
                onPointerMove={handlePreviewImagePanMove}
                onPointerUp={handlePreviewImagePanEnd}
                onPointerCancel={handlePreviewImagePanEnd}
                onClick={(event)=>event.stopPropagation()}
              />
            </div>
          )}
        </motion.div>
      </motion.div>
    )}
    </AnimatePresence>

    {memoryToDelete && !previewDeleteActive && (
      <div className="confirm-overlay">
        <div className="confirm-dialog">
          <h3>Move to bin?</h3>
          <p>
            "{memoryToDelete.title}" will stay in trash for 30 days before it is permanently deleted.
          </p>
          <div className="confirm-actions">
            <button
              type="button"
              className="cancel-delete-btn"
              onClick={closeDeleteDialog}
            >
              Cancel
            </button>
            <button
              type="button"
              className="confirm-delete-btn"
              onClick={confirmDelete}
            >
              Move to bin
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  );
}

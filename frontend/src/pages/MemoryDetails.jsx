import React, { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { MemoryAlbumsDialog } from "../components/AlbumDialog";
import { createMemoryShare, deleteMemory, getMemory, getMemoryImageUrl, toggleFavorite, togglePin } from "../services/api";
import PageTransition from "../components/PageTransition";
import SmartImage from "../components/SmartImage";
import PinIcon from "../components/PinIcon";
import useAutoDismissMessage from "../components/useAutoDismissMessage";
import { shareUrl } from "../share";

function MemoryDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const returnTo = /^\/albums\/[a-f0-9]{24}$/i.test(location.state?.returnTo || "") ? location.state.returnTo : "/timeline";
  const [showAlbums, setShowAlbums] = useState(false);
  const [memory,setMemory] = useState(null);
  const [message,setMessage] = useState("");
  const [pinning,setPinning] = useState(false);
  const [showDeleteConfirm,setShowDeleteConfirm] = useState(false);
  const [carouselIndex,setCarouselIndex] = useState(null);
  const backGuardRef = useRef(false);
  const carouselDragRef = useRef(null);

  useAutoDismissMessage(message, setMessage);

  useEffect(()=>{
    let active = true;

    getMemory(id).then((res)=>{
      if(active){
        setMemory(res.data);
      }
    });

    return ()=>{
      active = false;
    };
  },[id]);

  useEffect(()=>{
    if(!backGuardRef.current){
      backGuardRef.current = true;
      window.history.pushState({memoryDetailsBackGuard:true}, "", window.location.href);
    }

    const handleBrowserBack = () => {
      navigate(returnTo, {replace:true});
    };

    window.addEventListener("popstate", handleBrowserBack);

    return () => {
      window.removeEventListener("popstate", handleBrowserBack);
    };
  },[navigate, returnTo]);

  const handleFavorite = async () => {
    const res = await toggleFavorite(id);
    setMemory(current => current
      ? {...current, favorite:Boolean(res.data.favorite)}
      : res.data);
  };

  const handlePin = async () => {
    if(pinning){
      return;
    }

    setPinning(true);

    try{
      const res = await togglePin(id, !memory?.pinned);
      setMemory(current => current
        ? {...current, pinned:Boolean(res.data.pinned)}
        : res.data);
      setMessage(res.data.pinned ? "Memory pinned to top" : "Memory unpinned");
    }catch{
      setMessage("Failed to update pin");
    }finally{
      setPinning(false);
    }
  };

  const handleShare = async () => {
    if(!window.confirm("Public share warning: anyone with this link can view this memory until the link expires. Continue?")){
      return;
    }

    try{
      const res = await createMemoryShare(id);
      const url = `${window.location.origin}/share/${res.data.token}`;
      const result = await shareUrl({
        title:memory?.title || "Memory Timeline",
        text:`Sharing "${memory?.title || "this memory"}" from Memory Timeline`,
        url
      });

      if(result === "shared"){
        setMessage("Share opened");
      }
      else if(result === "copied"){
        setMessage("Native sharing is unavailable. Link copied instead");
      }
      else if(result === "manual"){
        setMessage("Copy the share link from the dialog");
      }
    }catch{
      setMessage("Sharing failed");
    }
  };

  const handleDeleteRequest = () => {
    setShowDeleteConfirm(true);
  };

  const closeDeleteDialog = () => {
    setShowDeleteConfirm(false);
  };

  const confirmDelete = async () => {
    try{
      await deleteMemory(id);
      navigate("/timeline");
    }catch(err){
      console.error(err);
      setShowDeleteConfirm(false);
      setMessage("Failed to delete memory");
    }
  };

  if(!memory){
    return (
      <PageTransition>
        <div className="empty-state">
          <h3>Loading Memory</h3>
        </div>
      </PageTransition>
    );
  }

  const images = memory.images?.length ? memory.images : (memory.image ? [memory.image] : []);
  const formattedDate = new Date(memory.date).toLocaleDateString("en-GB", {
    day:"2-digit",
    month:"short",
    year:"numeric"
  });
  const galleryImages = images.length > 1 ? images.slice(1) : images;

  const showPreviousImage = () => {
    setCarouselIndex((current)=> current === 0 ? images.length - 1 : current - 1);
  };

  const showNextImage = () => {
    setCarouselIndex((current)=> current === images.length - 1 ? 0 : current + 1);
  };

  const handleCarouselDragStart = (event) => {
    if(images.length < 2){
      return;
    }

    carouselDragRef.current = {
      x:event.clientX,
      y:event.clientY
    };
  };

  const handleCarouselDragEnd = (event) => {
    if(!carouselDragRef.current || images.length < 2){
      carouselDragRef.current = null;
      return;
    }

    const deltaX = event.clientX - carouselDragRef.current.x;
    const deltaY = event.clientY - carouselDragRef.current.y;
    carouselDragRef.current = null;

    if(Math.abs(deltaX) < 42 || Math.abs(deltaX) < Math.abs(deltaY) * 1.2){
      return;
    }

    if(deltaX > 0){
      showPreviousImage();
    }
    else{
      showNextImage();
    }
  };

  const goBackToTimeline = () => {
    navigate(returnTo, {replace:true});
  };

  return (
    <>
    <PageTransition>
      <div className="details-page">
        {message && (
          <div className="toast">{message}</div>
        )}

        <div className="details-panel story-panel">
          <button
            type="button"
            className="details-back-btn"
            aria-label={returnTo === "/timeline" ? "Back to all memories" : "Back to album"}
            onClick={goBackToTimeline}
          >
            &#8592;
          </button>

          <div className="story-hero">
            {images[0] ? (
              <SmartImage src={getMemoryImageUrl(memory, "images", 0)} alt={memory.title} />
            ) : (
              <div className="memory-photo-placeholder">{memory.title?.slice(0,1) || "M"}</div>
            )}

            <div className="details-hero-actions">
              <button
                type="button"
                className={`details-pin-btn ${memory.pinned ? "active" : ""}`}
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
                className={`favorite-btn details-favorite ${memory.favorite ? "active" : ""}`}
                title={memory.favorite ? "Remove from favorites" : "Add to favorites"}
                aria-label={memory.favorite ? "Remove from favorites" : "Add to favorites"}
                aria-pressed={Boolean(memory.favorite)}
                onClick={handleFavorite}
              >
                <span aria-hidden="true">{memory.favorite ? "\u2605" : "\u2606"}</span>
              </button>
            </div>

            <div className="story-hero-content">
              <div className="details-meta-row">
                <span>{formattedDate}</span>
                <span>{memory.category || "Personal"}</span>
                {memory.reminderDate && (
                  <span>Reminder: {new Date(memory.reminderDate).toLocaleDateString("en-GB")}</span>
                )}
              </div>

              <h2>{memory.title}</h2>
            </div>
          </div>

          <div className="story-body">
            <div
              className={`details-description ${memory.description ? "" : "empty"}`}
              dangerouslySetInnerHTML={{
                __html:memory.description || "<p>No description added for this memory.</p>"
              }}
            />
          </div>

          {galleryImages.length > 0 && (
            <div className="details-gallery">
              {galleryImages.map((image,index)=>{
                const imageIndex = images.length > 1 ? index + 1 : index;

                return (
                <button
                  className="gallery-image-button"
                  key={image}
                  onClick={()=>setCarouselIndex(imageIndex)}
                >
                  <SmartImage
                    src={getMemoryImageUrl(memory, "images", imageIndex)}
                    alt={memory.title}
                  />
                </button>
                );
              })}
            </div>
          )}

          <div className="details-actions">
            <button onClick={()=>setShowAlbums(true)}>Add to albums</button>
            <button onClick={()=>navigate("/add", {state:memory})}>
              Edit
            </button>
            <button onClick={handleDeleteRequest}>
              Delete
            </button>
            <button onClick={handleShare}>
              Share
            </button>
            <button className="timeline-btn" onClick={goBackToTimeline}>
              {returnTo === "/timeline" ? "Back to Timeline" : "Back to album"}
            </button>
          </div>
        </div>
      </div>
    </PageTransition>

    {showAlbums && <MemoryAlbumsDialog memoryId={id} onClose={()=>setShowAlbums(false)}
      onChanged={albumIds=>setMemory(current=>({...current, albumIds}))} />}

    {carouselIndex !== null && (
      <div
        className="carousel-overlay"
        role="dialog"
        aria-modal="true"
        aria-label="Memory image viewer"
        onPointerDown={handleCarouselDragStart}
        onPointerUp={handleCarouselDragEnd}
        onPointerCancel={()=>{ carouselDragRef.current = null; }}
      >
        <button className="carousel-close" onClick={()=>setCarouselIndex(null)}>
          Close
        </button>
        {images.length > 1 && (
          <button className="carousel-nav left" onClick={showPreviousImage}>
            &#8249;
          </button>
        )}
        <SmartImage
          src={getMemoryImageUrl(memory, "images", carouselIndex)}
          alt={memory.title}
          draggable={false}
        />
        {images.length > 1 && (
          <button className="carousel-nav right" onClick={showNextImage}>
            &#8250;
          </button>
        )}
      </div>
    )}

    {showDeleteConfirm && (
      <div className="confirm-overlay">
        <div className="confirm-dialog">
          <h3>Move to bin?</h3>
          <p>
            "{memory.title}" will stay in trash for 30 days before it is permanently deleted.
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

export default MemoryDetails;

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { SquareCheckBig } from "lucide-react";
import MemoryCard from "../components/MemoryCard";
import PageTransition from "../components/PageTransition";
import { getAppearanceSettings, getHiddenMemories, getMemoryImageUrl, permanentlyDeleteHiddenMemory, unhideMemory, updateAppearanceSettings } from "../services/api";
import { getDeviceProfile, loadSettings, saveSettings } from "../settings";
import useAutoDismissMessage from "../components/useAutoDismissMessage";
import useKeyboardShortcuts, { focusedMemory, usePreviewArrowKeys } from "../components/useKeyboardShortcuts";
import SmartImage from "../components/SmartImage";
import { TimelineMemoryDialog, TimelineMemoryMenu } from "../components/TimelineMemoryActions";
import { createHidePinValue, hasStoredHidePin, isFourDigitHidePin, verifyHidePinValue } from "../pinPrivacy";
import "./HiddenImages.css";
import {
  memorySharedLayoutTransition,
  previewContentChildVariants,
  previewDialogVariants,
  previewOverlayVariants
} from "../components/memoryTransition/transitions";

const VIEW_MODES = ["timeline", "calendar", "compact"];
const VIEW_MODE_LABELS = {
  timeline:"Timeline View",
  calendar:"Calendar View",
  compact:"Small Container Cards"
};
const VIEW_MODE_ICONS = {
  timeline:"⏰",
  calendar:"📅",
  compact:"▦"
};

const monthLabel = (value) => new Date(value).toLocaleDateString("en-GB", {
  month:"long",
  year:"numeric"
});

const getMemoryImages = (memory) => (
  memory?.images?.length ? memory.images : (memory?.image ? [memory.image] : [])
);

const PIN_ATTEMPT_LIMIT = 5;
const PIN_LOCK_MS = 5 * 60 * 1000;
const APP_PASSWORD_ATTEMPT_LIMIT = 3;
const APP_PASSWORD_LOCK_MS = 10 * 60 * 1000;
const getLockMinutes = (lockedUntil) => Math.max(1, Math.ceil((lockedUntil - Date.now()) / 60000));
function HiddenImages() {
  const navigate = useNavigate();
  const [memories, setMemories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const deviceProfile = getDeviceProfile();
  const [settings, setSettings] = useState(()=>loadSettings(deviceProfile));
  const [viewMode, setViewMode] = useState(()=>loadSettings(deviceProfile).defaultMemoryView);
  const [passwordInput, setPasswordInput] = useState("");
  const [confirmPinInput, setConfirmPinInput] = useState("");
  const [pendingHiddenPin, setPendingHiddenPin] = useState(null);
  const [pinAppPassword, setPinAppPassword] = useState("");
  const [isPinConfirming, setIsPinConfirming] = useState(false);
  const [pinAttempts, setPinAttempts] = useState({count:0, lockedUntil:0});
  const [appPasswordAttempts, setAppPasswordAttempts] = useState({count:0, lockedUntil:0});
  const [previewMemory, setPreviewMemory] = useState(null);
  const [previewImageIndex, setPreviewImageIndex] = useState(0);
  const [memoryToUnhide, setMemoryToUnhide] = useState(null);
  const [memoryToDelete, setMemoryToDelete] = useState(null);
  const [showDeleteInfo, setShowDeleteInfo] = useState(false);
  const [memoryMenu, setMemoryMenu] = useState(null);
  const [infoMemory, setInfoMemory] = useState(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState(()=>new Set());
  const [actionBusy, setActionBusy] = useState(false);
  const previewReturnFocusRef = useRef(null);
  const prefersReducedMotion = useReducedMotion();
  const hasSavedHidePin = hasStoredHidePin(settings.hidePasswordValue);
  const [unlocked, setUnlocked] = useState(false);
  const nextViewMode = VIEW_MODES[(VIEW_MODES.indexOf(viewMode) + 1) % VIEW_MODES.length];

  useAutoDismissMessage(message, setMessage);

  useEffect(() => {
    let active = true;

    getAppearanceSettings(deviceProfile)
      .then(({data})=>{
        if(!active){
          return;
        }

        const remoteSettings = data.settings || {};

        if(Object.keys(remoteSettings).length === 0){
          return;
        }

        const mergedSettings = saveSettings({
          ...loadSettings(deviceProfile),
          ...remoteSettings
        }, deviceProfile);

        setSettings(mergedSettings);
        setViewMode(mergedSettings.defaultMemoryView || "timeline");
      })
      .catch(()=>{});

    return () => {
      active = false;
    };
  }, [deviceProfile]);

  useEffect(() => {
    if(!unlocked){
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);

    getHiddenMemories()
      .then(({data})=>{
        if(active){
          setMemories(data.memories || []);
        }
      })
      .catch((error)=>setMessage(error.response?.data?.message || "Unable to load hidden images"))
      .finally(()=>active && setLoading(false));

    return () => {
      active = false;
    };
  }, [unlocked]);

  const memoriesByMonth = useMemo(() => memories.reduce((groups, memory) => {
    const key = monthLabel(memory.date);
    return {
      ...groups,
      [key]:[...(groups[key] || []), memory]
    };
  }, {}), [memories]);

  const persistHiddenPin = async (nextPin, currentPassword) => {
    const nextSettings = {
      ...settings,
      hidePasswordEnabled:true,
      hidePasswordType:"pin",
      hidePasswordValue:await createHidePinValue(nextPin)
    };

    const {data} = await updateAppearanceSettings(deviceProfile, nextSettings, currentPassword);
    const savedSettings = saveSettings({
      ...nextSettings,
      ...(data.settings || {}),
      hidePasswordEnabled:true,
      hidePasswordType:"pin",
      hidePasswordValue:hasStoredHidePin(data.settings?.hidePasswordValue || "")
        ? data.settings.hidePasswordValue
        : nextSettings.hidePasswordValue
    }, deviceProfile);
    setSettings(savedSettings);

    return savedSettings;
  };

  const handleUnlock = async (event) => {
    event.preventDefault();

    if(Date.now() < pinAttempts.lockedUntil){
      setMessage(`Too many PIN attempts. Try again in ${getLockMinutes(pinAttempts.lockedUntil)} minutes.`);
      return;
    }

    if(!isFourDigitHidePin(passwordInput)){
      setMessage("Use a 4-digit hiding PIN");
      return;
    }

    if(!hasSavedHidePin){
      if(passwordInput !== confirmPinInput){
        setMessage("Hiding PIN and confirm PIN do not match");
        return;
      }

      setPendingHiddenPin(passwordInput);
      setPinAppPassword("");
      return;
    }

    if(await verifyHidePinValue(passwordInput, settings.hidePasswordValue)){
      setUnlocked(true);
      setPasswordInput("");
      setConfirmPinInput("");
      setPinAttempts({count:0, lockedUntil:0});
      setMessage("Hidden images unlocked");
      return;
    }

    const nextCount = pinAttempts.count + 1;
    const shouldLock = nextCount >= PIN_ATTEMPT_LIMIT;
    setPinAttempts({count:shouldLock ? 0 : nextCount, lockedUntil:shouldLock ? Date.now() + PIN_LOCK_MS : 0});
    setMessage(shouldLock ? "Too many PIN attempts. Try again in 5 minutes." : "PIN does not match");
  };

  const closeHiddenPinPasswordConfirm = () => {
    if(isPinConfirming){
      return;
    }

    setPendingHiddenPin(null);
    setPinAppPassword("");
  };

  const handleHiddenPinPasswordConfirm = async (event) => {
    event.preventDefault();

    if(!pendingHiddenPin){
      return;
    }

    if(Date.now() < appPasswordAttempts.lockedUntil){
      setMessage(`Too many password attempts. Try again in ${getLockMinutes(appPasswordAttempts.lockedUntil)} minutes.`);
      return;
    }

    if(!pinAppPassword){
      setMessage("Enter your application password");
      return;
    }

    setIsPinConfirming(true);

    try{
      await persistHiddenPin(pendingHiddenPin, pinAppPassword);
      setUnlocked(true);
      setPasswordInput("");
      setConfirmPinInput("");
      setPendingHiddenPin(null);
      setPinAppPassword("");
      setPinAttempts({count:0, lockedUntil:0});
      setAppPasswordAttempts({count:0, lockedUntil:0});
      setMessage("Hiding PIN saved");
    }catch(error){
      const nextCount = appPasswordAttempts.count + 1;
      const shouldLock = error.response?.status === 429 || nextCount >= APP_PASSWORD_ATTEMPT_LIMIT;
      setAppPasswordAttempts({count:shouldLock ? 0 : nextCount, lockedUntil:shouldLock ? Date.now() + APP_PASSWORD_LOCK_MS : 0});
      setMessage(shouldLock
        ? "Too many password attempts. Try again in 10 minutes."
        : (error.response?.data?.message || "Application password is incorrect"));
    }finally{
      setIsPinConfirming(false);
    }
  };

  const requestUnhide = (memory) => setMemoryToUnhide(Array.isArray(memory) ? memory : [memory]);

  const cancelUnhide = () => {
    setMemoryToUnhide(null);
  };

  const runHiddenAction = async (items, type) => {
    if(!items?.length || actionBusy){ return; }
    setActionBusy(true);
    const operation = type === "unhide" ? unhideMemory : permanentlyDeleteHiddenMemory;
    const results = await Promise.allSettled(items.map(item=>operation(item._id)));
    const completed = new Set(items.filter((_, index)=>results[index].status === "fulfilled").map(item=>item._id));
    setMemories(current=>current.filter(item=>!completed.has(item._id)));
    setSelectedIds(current=>new Set([...current].filter(id=>!completed.has(id))));
    if(previewMemory && completed.has(previewMemory._id)){ setPreviewMemory(null); }
    setMemoryToUnhide(null);
    setMemoryToDelete(null);
    setActionBusy(false);
    if(completed.size === items.length){
      if([...selectedIds].every(id=>completed.has(id))){
        setSelectionMode(false);
        setSelectedIds(new Set());
      }
      setMessage(type === "unhide" ? "Images unhidden" : "Hidden images permanently deleted");
    }else{
      const failure = results.find(result=>result.status === "rejected");
      setMessage(`${completed.size} of ${items.length} completed. ${failure.reason?.response?.data?.message || "Unable to complete the remaining images."}`);
    }
  };

  const confirmUnhide = () => runHiddenAction(memoryToUnhide, "unhide");

  const requestPermanentDelete = (memory) => setMemoryToDelete(Array.isArray(memory) ? memory : [memory]);

  const cancelPermanentDelete = () => {
    setMemoryToDelete(null);
  };

  const confirmPermanentDelete = () => runHiddenAction(memoryToDelete, "delete");

  const openPreviewMemory = (memory, sourceNode = null) => {
    previewReturnFocusRef.current = sourceNode || document.activeElement;
    setPreviewMemory(memory);
    setPreviewImageIndex(0);
  };

  const closePreview = () => {
    setPreviewMemory(null);

    window.setTimeout(() => {
      previewReturnFocusRef.current?.focus?.();
    }, prefersReducedMotion ? 120 : 520);
  };

  const openMemoryMenu = (memory, event) => {
    event.preventDefault();
    event.stopPropagation();
    const trigger = event.currentTarget;
    const rect = trigger.getBoundingClientRect();
    const pointer = event.type === "contextmenu";
    setMemoryMenu({memory, trigger, x:pointer ? event.clientX : rect.left + rect.width / 2,
      y:pointer ? event.clientY : rect.bottom + 4});
  };
  const closeMemoryMenu = useCallback(restore => {
    if(restore && memoryMenu){
      const trigger = memoryMenu.trigger;
      (trigger.querySelector(".memory-photo-wrap[tabindex]") || trigger).focus({preventScroll:true});
    }
    setMemoryMenu(null);
  }, [memoryMenu]);
  const menuHandlers = memory => ({
    onContextMenu:event=>openMemoryMenu(memory, event),
    onKeyDown:event=>{
      if(event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")){ openMemoryMenu(memory, event); }
    }
  });
  const handleMenuAction = (type, menu) => {
    if(type === "unhide"){ requestUnhide(menu.memory); }
    else if(type === "delete"){ requestPermanentDelete(menu.memory); }
    else if(type === "info"){ setInfoMemory(menu); }
  };
  const toggleSelection = id => setSelectedIds(current=>{
    const next = new Set(current);
    if(next.has(id)){ next.delete(id); }else{ next.add(id); }
    return next;
  });
  const stopSelecting = () => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  };
  const selectedMemories = memories.filter(memory=>selectedIds.has(memory._id));

  useKeyboardShortcuts(event=>{
    if(!unlocked || event.repeat){ return; }
    const key = event.key.toLowerCase();
    const focused = focusedMemory(event.target, memories);
    if((event.ctrlKey || event.metaKey) && !event.altKey && key === "a" && selectionMode){
      event.preventDefault();
      setSelectedIds(new Set(memories.map(memory=>memory._id)));
      return;
    }
    if(event.ctrlKey || event.metaKey || event.altKey || event.shiftKey){ return; }
    if(key === "v"){
      event.preventDefault();
      setViewMode(nextViewMode);
    }else if(key === "s"){
      event.preventDefault();
      if(selectionMode){ stopSelecting(); }else{ setSelectionMode(true); }
    }else if(event.key === "Escape" && selectionMode){
      event.preventDefault();
      stopSelecting();
    }else if(key === "i" && focused){
      event.preventDefault();
      setInfoMemory(focused);
    }else if(key === "u" || event.key === "Delete"){
      const items = selectionMode ? selectedMemories : focused ? [focused.memory] : [];
      if(!items.length){ return; }
      event.preventDefault();
      if(key === "u"){ requestUnhide(items); }else{ requestPermanentDelete(items); }
    }
  });

  const showPreviousPreviewImage = (event) => {
    event?.stopPropagation?.();
    setPreviewImageIndex(current => {
      const images = getMemoryImages(previewMemory);
      return images.length ? (current - 1 + images.length) % images.length : 0;
    });
  };

  const showNextPreviewImage = (event) => {
    event?.stopPropagation?.();
    setPreviewImageIndex(current => {
      const images = getMemoryImages(previewMemory);
      return images.length ? (current + 1) % images.length : 0;
    });
  };

  const renderSmallMemoryCard = (memory, className = "calendar-memory") => {
    const images = memory.thumbnails?.length ? memory.thumbnails : (memory.images?.length ? memory.images : (memory.image ? [memory.image] : []));
    const kind = memory.thumbnails?.length ? "thumbnails" : "images";

    return (
      <button type="button" data-memory-id={memory._id} className={`${className} ${selectionMode ? "hidden-selectable" : ""} ${selectedIds.has(memory._id) ? "hidden-selected" : ""}`}
        key={memory._id} aria-pressed={selectionMode ? selectedIds.has(memory._id) : undefined}
        {...menuHandlers(memory)} onClick={(event)=>selectionMode ? toggleSelection(memory._id) : openPreviewMemory(memory, event.currentTarget)}>
        {selectionMode && <span className="hidden-selection-check" aria-hidden="true">{selectedIds.has(memory._id) ? "✓" : ""}</span>}
        <span className={`calendar-memory-thumbnail ${images[0] ? "" : "empty"}`}>
          {images[0] ? (
            <SmartImage src={getMemoryImageUrl(memory, kind, 0)} alt={memory.title} detectFaces={false} />
          ) : (
            memory.title?.slice(0, 1) || "M"
          )}
        </span>
        <span className="calendar-memory-copy">
          <strong>{memory.title}</strong>
          <span className="calendar-memory-meta">
            {new Date(memory.date).toLocaleDateString("en-GB", {day:"2-digit", month:"short", year:"numeric"})}
          </span>
        </span>
      </button>
    );
  };

  const previewImages = previewMemory ? getMemoryImages(previewMemory) : [];
  const hasMultiplePreviewImages = previewImages.length > 1;
  usePreviewArrowKeys(Boolean(previewMemory) && hasMultiplePreviewImages, showPreviousPreviewImage, showNextPreviewImage);
  const currentPreviewImage = previewImages[previewImageIndex] || previewImages[0];

  return (
    <PageTransition>
      <main className={`hidden-images-page ${selectionMode ? "hidden-selection-mode" : ""}`}>
        {message && <div className="toast">{message}</div>}
        <button
          type="button"
          className="bare-page-back-btn hidden-page-back-btn"
          aria-label="Back to timeline"
          onClick={()=>navigate("/timeline")}
        >
          &larr;
        </button>
        <h1 className="hidden-images-title">Hidden images</h1>
        <div className="hidden-images-heading">
          {unlocked && (
            <>
              <button
                type="button"
                className="hidden-delete-info-btn"
                aria-label="About permanent deletion"
                title="About permanent deletion"
                onClick={()=>setShowDeleteInfo(true)}
              >
                i
              </button>
              <button
                type="button"
                className="timeline-action-btn"
                title={`Switch to ${VIEW_MODE_LABELS[nextViewMode]}`}
                aria-label={`Switch to ${VIEW_MODE_LABELS[nextViewMode]}`}
                onClick={()=>setViewMode(nextViewMode)}
              >
                {VIEW_MODE_ICONS[nextViewMode]}
              </button>
              <button type="button" className="timeline-action-btn" title={selectionMode ? "Exit selection" : "Select images"}
                aria-label={selectionMode ? "Exit selection" : "Select images"} aria-pressed={selectionMode}
                onClick={()=>selectionMode ? stopSelecting() : setSelectionMode(true)}>
                <SquareCheckBig size={22} aria-hidden="true"/>
              </button>
            </>
          )}
        </div>

        {selectionMode && <div className="export-selection-bar hidden-selection-bar" role="group" aria-label="Selected hidden images">
          <div>
            <strong aria-live="polite">{selectedIds.size} selected</strong>
            <button type="button" onClick={()=>setSelectedIds(selectedIds.size === memories.length ? new Set() : new Set(memories.map(item=>item._id)))}>
              {selectedIds.size === memories.length ? "Clear all" : "Select all"}
            </button>
          </div>
          <div className="export-selection-actions">
            <button type="button" onClick={stopSelecting}>Cancel</button>
            <button type="button" disabled={!selectedMemories.length} onClick={()=>requestUnhide(selectedMemories)}>Unhide</button>
            <button type="button" className="selection-delete-btn" disabled={!selectedMemories.length}
              onClick={()=>requestPermanentDelete(selectedMemories)}>Delete permanently</button>
          </div>
        </div>}

        {!unlocked ? (
          <form className="hidden-unlock-panel" onSubmit={handleUnlock}>
            <h2>{hasSavedHidePin ? "Unlock hidden images" : "Set hidden images PIN"}</h2>
            <input
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="one-time-code"
              placeholder={hasSavedHidePin ? "4-digit PIN" : "Set 4-digit PIN"}
              value={passwordInput}
              maxLength={4}
              onChange={(event)=>setPasswordInput(event.target.value.replace(/\D/g, "").slice(0, 4))}
            />
            {!hasSavedHidePin && (
              <input
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="one-time-code"
                placeholder="Confirm 4-digit PIN"
                value={confirmPinInput}
                maxLength={4}
                onChange={(event)=>setConfirmPinInput(event.target.value.replace(/\D/g, "").slice(0, 4))}
              />
            )}
            <button type="submit" disabled={Date.now() < pinAttempts.lockedUntil}>{hasSavedHidePin ? "Open" : "Save PIN"}</button>
          </form>
        ) : loading ? (
          <div className="empty-state"><h3>Loading hidden images</h3></div>
        ) : memories.length === 0 ? (
          <div className="empty-state"><h3>No hidden images</h3><p>Images you hide will appear here.</p></div>
        ) : viewMode === "calendar" ? (
          <div className="calendar-view">
            {Object.entries(memoriesByMonth).map(([month, items])=>(
              <div className="calendar-month" key={month}>
                <div className="calendar-month-heading">
                  <div>
                    <span className="calendar-month-kicker">Hidden collection</span>
                    <h3>{month}</h3>
                  </div>
                  <span className="calendar-month-count">{items.length} {items.length === 1 ? "image" : "images"}</span>
                </div>
                <div className="calendar-grid">
                  {items.map((memory)=>renderSmallMemoryCard(memory, "calendar-memory small-container-memory calendar-image-memory"))}
                </div>
              </div>
            ))}
          </div>
        ) : viewMode === "compact" ? (
          <div className="small-cards-view">
            {memories.map((memory)=>renderSmallMemoryCard(memory, "calendar-memory small-container-memory"))}
          </div>
        ) : (
          <div className="timeline hidden-images-timeline">
            {memories.map((memory, index)=>(
              <MemoryCard
                key={memory._id}
                memory={memory}
                index={index}
                hiddenMode
                selectionMode={selectionMode}
                selected={selectedIds.has(memory._id)}
                onSelect={toggleSelection}
                contextMenu={menuHandlers(memory)}
                onDelete={requestPermanentDelete}
                onUnhide={requestUnhide}
                onPreview={openPreviewMemory}
                isTransitionDimmed={Boolean(previewMemory) && previewMemory._id !== memory._id}
                isTransitionSource={previewMemory?._id === memory._id}
              />
            ))}
          </div>
        )}


        {pendingHiddenPin && (
          <div className="confirm-overlay hide-pin-password-overlay" onClick={closeHiddenPinPasswordConfirm}>
            <form className="confirm-dialog hide-pin-password-dialog" onSubmit={handleHiddenPinPasswordConfirm} onClick={(event)=>event.stopPropagation()}>
              <h3>Confirm application password</h3>
              <p>Enter your application password to save the Hidden Images PIN.</p>
              <input
                type="password"
                className="hide-pin-password-input"
                autoFocus
                autoComplete="current-password"
                placeholder="Application password"
                value={pinAppPassword}
                disabled={isPinConfirming}
                onChange={(event)=>setPinAppPassword(event.target.value)}
              />
              <div className="confirm-actions hide-pin-password-actions">
                <button type="button" className="confirm-cancel-btn" disabled={isPinConfirming} onClick={closeHiddenPinPasswordConfirm}>
                  Cancel
                </button>
                <button type="submit" disabled={isPinConfirming || !pinAppPassword}>
                  {isPinConfirming ? "Checking..." : "Confirm"}
                </button>
              </div>
            </form>
          </div>
        )}
        <AnimatePresence>
          {previewMemory && (
            <motion.div
              key={previewMemory._id}
              className="preview-overlay hidden-preview-overlay"
              data-modal-backdrop-close
              variants={previewOverlayVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              onClick={closePreview}
            >
              <motion.div
                className="preview-dialog hidden-preview-dialog"
                role="dialog"
                aria-modal="true"
                aria-label={previewMemory.title}
                layout={!prefersReducedMotion}
                variants={previewDialogVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
                onClick={(event)=>event.stopPropagation()}
              >
                <button
                  type="button"
                  className="preview-back-btn"
                  aria-label="Back to hidden images"
                  onClick={closePreview}
                >
                  &#8592;
                </button>

                <motion.div
                  className={`preview-media ${hasMultiplePreviewImages ? "multiple-images" : "single-image"}`}
                  layoutId={prefersReducedMotion ? undefined : `memory-image-${previewMemory._id}`}
                  transition={memorySharedLayoutTransition}
                >
                  {currentPreviewImage && (
                    <SmartImage
                      key={`${currentPreviewImage}-hidden-preview-${previewImageIndex}`}
                      className="preview-carousel-image"
                      src={getMemoryImageUrl(previewMemory, "images", previewImageIndex)}
                      alt={previewMemory.title}
                      draggable={false}
                    />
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
                    layoutId={prefersReducedMotion ? undefined : `memory-title-${previewMemory._id}`}
                    transition={memorySharedLayoutTransition}
                  >
                    {previewMemory.title}
                  </motion.h3>
                  <motion.div
                    className={`preview-description ${previewMemory.description ? "" : "empty"}`}
                    variants={previewContentChildVariants}
                    dangerouslySetInnerHTML={{
                      __html:previewMemory.description || "<p>No description added for this hidden image.</p>"
                    }}
                  />
                  <motion.div
                    className="preview-actions hidden-preview-actions"
                    variants={previewContentChildVariants}
                  >
                    <button
                      type="button"
                      className="preview-unhide-btn"
                      title="Unhide"
                      aria-label="Unhide"
                      onClick={()=>requestUnhide(previewMemory)}
                    >
                      <span className="hidden-preview-emoji hide-eye-emoji" aria-hidden="true">&#128065;</span>
                    </button>
                    <button
                      type="button"
                      className="preview-delete-btn"
                      title="Delete permanently"
                      aria-label="Delete permanently"
                      onClick={()=>requestPermanentDelete(previewMemory)}
                    >
                      <span className="hidden-preview-emoji" aria-hidden="true">&#128465;&#65039;</span>
                    </button>
                  </motion.div>
                </motion.div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {memoryMenu && <TimelineMemoryMenu menu={memoryMenu} hidden onClose={closeMemoryMenu} onAction={handleMenuAction}/>}
        {infoMemory && <TimelineMemoryDialog dialog={{type:"info", memory:infoMemory.memory}}
          onClose={()=>setInfoMemory(null)} onView={memory=>{
            const trigger = infoMemory.trigger;
            setInfoMemory(null);
            openPreviewMemory(memory, trigger.querySelector(".memory-photo-wrap[tabindex]") || trigger);
          }}/>}

        {showDeleteInfo && (
          <div className="confirm-overlay hidden-delete-info-overlay">
            <div className="confirm-dialog hide-confirm-dialog hidden-delete-info-dialog">
              <h3>Permanent deletion</h3>
              <p>
                Images deleted from Hidden Images are permanently removed and cannot be recovered from Trash.
              </p>
              <button
                type="button"
                className="cancel-delete-btn hidden-delete-info-close"
                onClick={()=>setShowDeleteInfo(false)}
              >
                Got it
              </button>
            </div>
          </div>
        )}

        {memoryToUnhide && (
          <div className="confirm-overlay hidden-unhide-confirm-overlay">
            <div className="confirm-dialog hide-confirm-dialog">
              <h3>{memoryToUnhide.length === 1 ? "Unhide image?" : "Unhide images?"}</h3>
              <p>
                {memoryToUnhide.length === 1 ? `“${memoryToUnhide[0].title}”` : `${memoryToUnhide.length} selected images`} will return to your normal timeline.
              </p>
              <div className="confirm-actions">
                <button
                  type="button"
                  className="cancel-delete-btn"
                  disabled={actionBusy}
                  onClick={cancelUnhide}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="confirm-hide-btn"
                  disabled={actionBusy}
                  onClick={confirmUnhide}
                >
                  {actionBusy ? "Unhiding…" : "Unhide"}
                </button>
              </div>
            </div>
          </div>
        )}

        {memoryToDelete && (
          <div className="confirm-overlay hidden-delete-confirm-overlay">
            <div className="confirm-dialog hidden-delete-confirm-dialog">
              <h3>Delete permanently?</h3>
              <p>
                {memoryToDelete.length === 1 ? `“${memoryToDelete[0].title}”` : `${memoryToDelete.length} selected images`} will be deleted forever. This cannot be recovered from trash.
              </p>
              <div className="confirm-actions">
                <button
                  type="button"
                  className="cancel-delete-btn"
                  disabled={actionBusy}
                  onClick={cancelPermanentDelete}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="confirm-delete-btn"
                  disabled={actionBusy}
                  onClick={confirmPermanentDelete}
                >
                  {actionBusy ? "Deleting…" : "Delete forever"}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </PageTransition>
  );
}

export default HiddenImages;

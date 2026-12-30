import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { LayoutGroup } from "framer-motion";
import JSZip from "jszip";
import MemoryCard from "../components/MemoryCard";
import { AlbumDialog, MemoryAlbumsDialog } from "../components/AlbumDialog";
import { TimelineMemoryDialog, TimelineMemoryMenu } from "../components/TimelineMemoryActions";
import TimelineBackgroundMenu from "../components/TimelineBackgroundMenu";
import { InviteDialog, JumpToDateDialog } from "../components/TimelineDialogs";
import TimelineSlideshow from "../components/TimelineSlideshow";
import { CalendarDays, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { createCategoryShare, deleteMemory, downloadMemoryImage, getImageUrl, getMemories, getMemoryImageList, getMemoryImageUrl, hideMemory, moveMemoriesToTrash, toggleFavorite, togglePin, updateAppearanceSettings } from "../services/api";
import PageTransition from "../components/PageTransition";
import MemoryTile from "../components/MemoryTile";
import MemoryPreview from "../components/MemoryPreview";
import useMemoryPreview from "../components/useMemoryPreview";
import useKeyboardShortcuts, { focusedMemory } from "../components/useKeyboardShortcuts";
import useAutoDismissMessage from "../components/useAutoDismissMessage";
import { getDeviceProfile, loadSettings, saveSettings, SETTINGS_PREVIEW_EVENT, SETTINGS_UPDATED_EVENT } from "../settings";
import { clearPendingStartupSetting, setPendingStartupSetting } from "../startupPrivacy";
import { getAuthenticatedUserId } from "../auth";
import { playAppSound } from "../sound";
import { shareUrl } from "../share";

const VIEW_MODES = ["timeline", "calendar", "compact"];
const VIEW_MODE_LABELS = {
  timeline:"Timeline View",
  calendar:"Calendar View",
  compact:"Small Container Cards"
};
const VIEW_MODE_ICONS = {
  timeline:"\u23f0",
  calendar:"\ud83d\udcc5",
  compact:"\u25a6"
};
const MEMORY_BATCH_SIZE_BY_CARD_SIZE = {
  small:15,
  medium:8,
  large:6
};
const HEADER_FADE_DISTANCE = 200;
const HIDDEN_IMAGE_MEMORY_TITLE = "app/hide-image/";

const isHiddenReminderMemory = (memory) => (
  Boolean(memory?.hiddenAt) ||
  String(memory?.title || "").trim().toLowerCase() === HIDDEN_IMAGE_MEMORY_TITLE
);

const getMemoryListPayload = (data) => (
  Array.isArray(data?.memories) ? data.memories : []
);

const getMemoryTimestamp = (memory) => {
  const timestamp = new Date(memory?.date).getTime();

  return Number.isFinite(timestamp) ? timestamp : 0;
};

const titleOrder = new Intl.Collator("en", {numeric:true, sensitivity:"accent"});
const compareMemories = (a, b, sortOrder) => {
  const pinDifference = Number(Boolean(b?.pinned)) - Number(Boolean(a?.pinned));

  if(pinDifference){
    return pinDifference;
  }

  if(sortOrder === "alphabetical"){
    return titleOrder.compare(a.title, b.title) || String(a._id).localeCompare(String(b._id));
  }

  const requestedOrder = sortOrder === "oldest" ? 1 : -1;
  const dateDifference = getMemoryTimestamp(a) - getMemoryTimestamp(b);

  if(dateDifference){
    return dateDifference * requestedOrder;
  }

  const firstId = String(a?._id || "");
  const secondId = String(b?._id || "");
  const idDifference = firstId === secondId ? 0 : (firstId < secondId ? -1 : 1);

  return idDifference * requestedOrder;
};

const orderUniqueMemories = (items, sortOrder) => {
  const memoriesById = new Map();

  items.forEach((memory) => {
    if(memory?._id){
      memoriesById.set(memory._id, memory);
    }
  });

  return [...memoriesById.values()].sort((a, b)=>compareMemories(a, b, sortOrder));
};

function TrashSelectionDialog({selection, memories, onClose, onMoved}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const count = selection.size;
  const outsideList = count - memories.filter(memory=>selection.has(memory._id)).length;
  const confirm = async () => {
    if(saving || !count){ return; }
    setSaving(true);
    setError("");
    try{
      const {data} = await moveMemoriesToTrash([...selection.keys()]);
      onMoved(data.moved);
    }catch(err){
      setError(err.response?.data?.message || "Unable to move the selected memories to Trash. Please try again.");
      setSaving(false);
    }
  };

  return (
    <AlbumDialog className="album-glass-dialog selection-trash-dialog" saving={saving} onClose={onClose}
      title={`Move ${count} ${count === 1 ? "memory" : "memories"} to Trash?`}>
      {outsideList > 0 && <p>{outsideList} selected {outsideList === 1 ? "memory is" : "memories are"} outside the current list.</p>}
      <p>You can restore {count === 1 ? "it" : "them"} from Trash for 30 days before permanent deletion.</p>
      {error && <p role="alert">{error}</p>}
      <div className="album-dialog-actions">
        <button type="button" disabled={saving} onClick={onClose}>Cancel</button>
        <button type="button" className="album-delete-button" disabled={saving} onClick={confirm}>
          {saving ? "Moving…" : "Move to Trash"}
        </button>
      </div>
    </AlbumDialog>
  );
}

function MemoryTimeline({gpu, onShowShortcuts}) {

  const [memories, setMemories] = useState([]);
  const [message, setMessage] = useState("");
  const preview = useMemoryPreview(setMemories);
  const {previewMemory, setPreviewMemory, openPreviewMemory, disablePreviewSharedLayout} = preview;
  const [searchText, setSearchText] = useState("");
  const [sortOrder, setSortOrder] = useState("newest");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [showFavorites, setShowFavorites] = useState(false);
  const [viewMode, setViewMode] = useState(()=>loadSettings().defaultMemoryView);
  const [tool, setTool] = useState(null);
  const [privacy, setPrivacy] = useState(false);
  const [dateFilter, setDateFilter] = useState(null);
  const [page, setPage] = useState(1);
  const [moreForQuery, setMoreForQuery] = useState(null);
  const [loading, setLoading] = useState(false);
  const [pinningMemoryIds, setPinningMemoryIds] = useState([]);
  const [showReminderPanel, setShowReminderPanel] = useState(false);
  const [reminderPage, setReminderPage] = useState(0);
  const [showSearch, setShowSearch] = useState(false);
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [activeReminder, setActiveReminder] = useState(null);
  const [reminderActionVersion, setReminderActionVersion] = useState(0);
  const [exportPanel, setExportPanel] = useState(null);
  // Retain selected records across pagination, filtering and virtualized card unmounts.
  const [selection, setSelection] = useState(null);
  const [choosingAlbum, setChoosingAlbum] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [memoryMenu, setMemoryMenu] = useState(null);
  const [memoryActionDialog, setMemoryActionDialog] = useState(null);
  const [memoryActionBusy, setMemoryActionBusy] = useState(false);
  const [memoryActionError, setMemoryActionError] = useState("");
  const isSelecting = selection !== null;
  const allLoadedSelected = isSelecting && memories.length > 0 && memories.every(memory=>selection.has(memory._id));
  const [exportCategory, setExportCategory] = useState("All");
  const [exportFromDate, setExportFromDate] = useState("");
  const [exportToDate, setExportToDate] = useState("");
  const [exportFavoritesOnly, setExportFavoritesOnly] = useState(false);
  const invalidExportDates = Boolean(exportFromDate && exportToDate && exportFromDate > exportToDate);
  const [exporting, setExporting] = useState(false);
  const [settings, setSettings] = useState(()=>loadSettings());
  const [isMobileTimeline, setIsMobileTimeline] = useState(()=>window.matchMedia("(max-width: 760px)").matches);
  const [virtualRange, setVirtualRange] = useState({
    start:0,
    end:30,
    beforeHeight:0,
    afterHeight:0
  });
  const [virtualMetrics, setVirtualMetrics] = useState({
    columns:5,
    rowHeight:330
  });

  const loadMoreRef = useRef(null);
  const timelineRef = useRef(null);
  const searchInputRef = useRef(null);
  const lastSoundReminderRef = useRef("");
  const reminderMenuRef = useRef(null);
  const filterMenuRef = useRef(null);
  const memoriesRef = useRef([]);
  const pinReconcileVersionRef = useRef(0);
  const listRequestVersionRef = useRef(0);
  const listQueryKeyRef = useRef("");
  const navigate = useNavigate();
  const categories = ["All","Personal","Family","Friends","Travel","School","Work","Other"];
  const memoryBatchSize = MEMORY_BATCH_SIZE_BY_CARD_SIZE[settings.cardSize] || MEMORY_BATCH_SIZE_BY_CARD_SIZE.medium;
  const listQuery = useMemo(()=>({
    limit:memoryBatchSize,
    search:searchText || undefined,
    sort:sortOrder,
    category:categoryFilter,
    favorite:showFavorites ? "true" : undefined,
    ...dateFilter
  }), [memoryBatchSize, searchText, sortOrder, categoryFilter, showFavorites, dateFilter]);
  const listQueryKey = JSON.stringify(listQuery);
  listQueryKeyRef.current = listQueryKey;
  // A new card size or filter must load its own first page before scrolling can append more.
  const hasMore = moreForQuery === listQueryKey;
  const shouldVirtualizeTimeline = viewMode === "timeline" && memories.length > (isMobileTimeline ? 12 : 30);

  const loadMemories = useCallback(async (nextPage = 1, replace = false) => {
    if(listQueryKeyRef.current !== listQueryKey){ return; }
    const requestVersion = ++listRequestVersionRef.current;
    const requestQueryKey = listQueryKey;

    setLoading(true);

    try{
      const res = await getMemories({...listQuery, page:nextPage});

      if(
        listRequestVersionRef.current !== requestVersion ||
        listQueryKeyRef.current !== requestQueryKey
      ){
        return;
      }

      const nextMemories = getMemoryListPayload(res.data);

      setMemories(prevMemories => orderUniqueMemories(
        replace
          ? nextMemories
          : [...(Array.isArray(prevMemories) ? prevMemories : []), ...nextMemories],
        sortOrder
      ));
      setPage(Number(res.data?.page) || nextPage);
      setMoreForQuery(res.data?.hasMore ? requestQueryKey : null);
    }catch{
      if(
        listRequestVersionRef.current !== requestVersion ||
        listQueryKeyRef.current !== requestQueryKey
      ){
        return;
      }

      if(replace){
        setMemories([]);
      }
      setMessage("Unable to load memories right now. Please try again.");
      setMoreForQuery(null);
    }finally{
      if(
        listRequestVersionRef.current === requestVersion &&
        listQueryKeyRef.current === requestQueryKey
      ){
        setLoading(false);
      }
    }
  }, [listQuery, listQueryKey, sortOrder]);
  const fetchLoadedMemoryPages = useCallback(async (loadedPageCount) => {
    const pageNumbers = Array.from(
      {length:Math.max(1, loadedPageCount)},
      (_, index)=>index + 1
    );
    const responses = await Promise.all(pageNumbers.map(page=>getMemories({...listQuery, page})));
    const lastResponse = responses[responses.length - 1];

    return {
      memories:orderUniqueMemories(
        responses.flatMap((response)=>getMemoryListPayload(response.data)),
        sortOrder
      ),
      page:Number(lastResponse?.data?.page) || Math.max(1, loadedPageCount),
      hasMore:Boolean(lastResponse?.data?.hasMore)
    };
  }, [listQuery, sortOrder]);


  useEffect(() => {
    const query = window.matchMedia("(max-width: 760px)");
    const handleChange = (event) => setIsMobileTimeline(event.matches);

    query.addEventListener("change", handleChange);
    return () => query.removeEventListener("change", handleChange);
  }, []);

  useEffect(() => {
    loadMemories(1, true);
  }, [loadMemories]);

  useLayoutEffect(() => {
    // The theme and logout buttons live outside the timeline in App.
    const {style} = document.documentElement;
    let lastOpacity;
    const updateHeader = () => {
      const opacity = Math.max(0, 1 - Math.max(0, window.scrollY) / HEADER_FADE_DISTANCE);
      if(opacity === lastOpacity){ return; }

      lastOpacity = opacity;
      style.setProperty("--timeline-header-opacity", opacity);
      style.setProperty("--timeline-header-visibility", opacity === 0 ? "hidden" : "visible");
      if(opacity === 0){
        setShowReminderPanel(false);
        setShowFilterMenu(false);
      }
    };

    updateHeader();
    window.addEventListener("scroll", updateHeader, {passive:true});
    return () => {
      window.removeEventListener("scroll", updateHeader);
      style.removeProperty("--timeline-header-opacity");
      style.removeProperty("--timeline-header-visibility");
    };
  }, []);

  const measureTimeline = useCallback(() => {
    const timeline = timelineRef.current;

    if(!timeline){
      return;
    }

    const styles = window.getComputedStyle(timeline);
    const columns = styles.gridTemplateColumns
      .split(" ")
      .filter(Boolean)
      .length || 1;
    const rowGap = Number.parseFloat(styles.rowGap) || 0;
    const firstItem = timeline.querySelector(".timeline-item");
    const itemHeight = firstItem?.getBoundingClientRect().height || 300;

    const rowHeight = Math.max(160, itemHeight + rowGap);
    setVirtualMetrics(current => current.columns === columns && current.rowHeight === rowHeight
      ? current
      : {columns, rowHeight});
  }, []);

  const updateVirtualRange = useCallback(() => {
    if(!shouldVirtualizeTimeline || !timelineRef.current){
      const nextRange = {
        start:0,
        end:memories.length,
        beforeHeight:0,
        afterHeight:0
      };
      setVirtualRange(current => current.start === nextRange.start && current.end === nextRange.end &&
        current.beforeHeight === 0 && current.afterHeight === 0 ? current : nextRange);
      return;
    }

    const timelineTop = timelineRef.current.getBoundingClientRect().top + window.scrollY;
    const viewportTop = window.scrollY;
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 800;
    const bufferHeight = viewportHeight * (isMobileTimeline ? 0.55 : 1.2);
    const firstVisibleY = Math.max(0, viewportTop - timelineTop - bufferHeight);
    const lastVisibleY = Math.max(firstVisibleY, viewportTop - timelineTop + viewportHeight + bufferHeight);
    const totalRows = Math.ceil(memories.length / virtualMetrics.columns);
    const startRow = Math.min(totalRows, Math.max(0, Math.floor(firstVisibleY / virtualMetrics.rowHeight)));
    const endRow = Math.min(totalRows, Math.ceil(lastVisibleY / virtualMetrics.rowHeight) + 1);

    const nextRange = {
      start:startRow * virtualMetrics.columns,
      end:Math.min(memories.length, endRow * virtualMetrics.columns),
      beforeHeight:startRow * virtualMetrics.rowHeight,
      afterHeight:Math.max(0, (totalRows - endRow) * virtualMetrics.rowHeight)
    };
    setVirtualRange(current => current.start === nextRange.start && current.end === nextRange.end &&
      current.beforeHeight === nextRange.beforeHeight && current.afterHeight === nextRange.afterHeight
      ? current : nextRange);
  }, [isMobileTimeline, memories.length, shouldVirtualizeTimeline, virtualMetrics.columns, virtualMetrics.rowHeight]);

  useEffect(() => {
    measureTimeline();
    updateVirtualRange();

    const handleResize = () => {
      measureTimeline();
      updateVirtualRange();
    };

    window.addEventListener("resize", handleResize);
    window.addEventListener("orientationchange", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("orientationchange", handleResize);
    };
  }, [measureTimeline, updateVirtualRange, settings.cardSize]);

  useEffect(() => {
    if(!shouldVirtualizeTimeline){
      updateVirtualRange();
      return;
    }

    let frameId = 0;
    const handleScroll = () => {
      window.cancelAnimationFrame(frameId);
      frameId = window.requestAnimationFrame(updateVirtualRange);
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, {passive:true});

    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener("scroll", handleScroll);
    };
  }, [shouldVirtualizeTimeline, updateVirtualRange]);

  useEffect(() => {
    if(!showReminderPanel && !showFilterMenu){
      return;
    }

    const closeOpenPanels = (event) => {
      const target = event.target;

      if(showReminderPanel && reminderMenuRef.current && !reminderMenuRef.current.contains(target)){
        setShowReminderPanel(false);
      }

      if(showFilterMenu && filterMenuRef.current && !filterMenuRef.current.contains(target)){
        setShowFilterMenu(false);
      }

    };

    document.addEventListener("pointerdown", closeOpenPanels);

    return () => {
      document.removeEventListener("pointerdown", closeOpenPanels);
    };
  }, [showFilterMenu, showReminderPanel]);

  useEffect(() => {
    const target = loadMoreRef.current;

    if(!target || tool === "slideshow"){
      return;
    }

    const observer = new IntersectionObserver(([entry]) => {
      if(entry.isIntersecting && hasMore && !loading && pinningMemoryIds.length === 0){
        loadMemories(page + 1);
      }
    }, {threshold:0.4});

    observer.observe(target);

    return () => observer.disconnect();
  }, [hasMore, loading, loadMemories, page, pinningMemoryIds.length, tool]);

  const pinnedMemories = useMemo(
    ()=>memories.filter((memory)=>Boolean(memory.pinned)),
    [memories]
  );

  const memoriesByMonth = useMemo(() => {
    return memories.reduce((groups, memory) => {
      if(memory.pinned){
        return groups;
      }

      const month = new Date(memory.date).toLocaleDateString("en-GB", {
        month:"long",
        year:"numeric"
      });

      if(!groups[month]){
        groups[month] = [];
      }

      groups[month].push(memory);
      return groups;
    }, {});
  }, [memories]);

  const upcomingReminders = useMemo(() => {
    const today = new Date();
    const startToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const reminderWindowEnd = new Date();
    reminderWindowEnd.setDate(today.getDate() + Number(settings.reminderLeadDays || 2));

    return memories.filter((memory) => {
      if(!memory.reminderDate || isHiddenReminderMemory(memory)){
        return false;
      }

      const reminder = new Date(memory.reminderDate);
      const startReminder = new Date(reminder.getFullYear(), reminder.getMonth(), reminder.getDate());
      return startReminder >= startToday && startReminder <= reminderWindowEnd;
    });
  }, [memories, settings.reminderLeadDays]);

  const reminderPageSize = 5;
  const reminderPageCount = Math.max(1, Math.ceil(upcomingReminders.length / reminderPageSize));
  const pagedReminders = upcomingReminders.slice(
    reminderPage * reminderPageSize,
    reminderPage * reminderPageSize + reminderPageSize
  );

  const handleFavorite = async (id) => {
    const res = await toggleFavorite(id);
    const favorite = Boolean(res.data.favorite);

    setMemories(prevMemories => orderUniqueMemories(
      prevMemories.map(memory => memory._id === id
        ? {...memory, favorite}
        : memory),
      sortOrder
    ));
    setPreviewMemory(current => current?._id === id
      ? {...current, favorite}
      : current);
  };

  const openMemoryMenu = (memory, event) => {
    event.preventDefault();
    event.stopPropagation();
    const trigger = event.currentTarget;
    const rect = trigger.getBoundingClientRect();
    const pointer = event.type === "contextmenu";
    setMemoryMenu({
      memory, trigger,
      x:pointer ? event.clientX : rect.left + rect.width / 2,
      y:pointer ? event.clientY : rect.bottom + 4
    });
  };

  const memoryMenuHandlers = memory => ({
    onContextMenu:event=>openMemoryMenu(memory, event),
    onKeyDown:event=>{
      if(event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")){
        openMemoryMenu(memory, event);
      }
    }
  });

  const closeMemoryMenu = restoreFocus => {
    if(restoreFocus){
      const trigger = memoryMenu?.trigger;
      (trigger?.querySelector(".memory-photo-wrap[tabindex]") || trigger)?.focus({preventScroll:true});
    }
    setMemoryMenu(null);
  };

  const chooseMemoryAction = async (type, menu) => {
    const {memory} = menu;
    if(type === "edit"){
      navigate("/add", {state:{...memory, returnToPreview:false}});
    }else if(type === "favorite"){
      try{
        await handleFavorite(memory._id);
        setMessage(memory.favorite ? "Removed from favorites" : "Added to favorites");
      }catch(error){
        setMessage(error.response?.data?.message || "Unable to update favorite");
      }
    }else{
      setMemoryActionError("");
      setMemoryActionDialog({...menu, type, selection:new Map([[memory._id, memory]])});
    }
  };

  const closeMemoryAction = () => {
    if(memoryActionBusy){ return; }
    const trigger = memoryActionDialog?.trigger;
    (trigger?.querySelector(".memory-photo-wrap[tabindex]") || trigger)?.focus({preventScroll:true});
    setMemoryActionDialog(null);
    setMemoryActionError("");
  };

  const confirmMemoryAction = async () => {
    if(!memoryActionDialog || memoryActionBusy){ return; }
    const {type, memory} = memoryActionDialog;
    setMemoryActionBusy(true);
    setMemoryActionError("");
    try{
      if(type === "delete"){ await deleteMemory(memory._id); }
      else{ await hideMemory(memory._id); }
      const queryKey = listQueryKeyRef.current;
      const version = ++listRequestVersionRef.current;
      pinReconcileVersionRef.current++;
      setLoading(false);
      setMemories(current=>current.filter(item=>item._id !== memory._id));
      setSelection(current=>{
        if(!current?.has(memory._id)){ return current; }
        const next = new Map(current);
        next.delete(memory._id);
        return next;
      });
      setMemoryActionDialog(null);
      setMessage(type === "delete" ? "Memory moved to bin" : "Memory hidden");
      // Refresh loaded pages after removal so the next page keeps its boundary.
      try{
        const result = await fetchLoadedMemoryPages(page);
        if(listRequestVersionRef.current === version && listQueryKeyRef.current === queryKey){
          setMemories(result.memories);
          setPage(result.page);
          setMoreForQuery(result.hasMore ? queryKey : null);
        }
      }catch{
        // The action succeeded. A later page load can reconcile the list.
      }
    }catch(error){
      setMemoryActionError(error.response?.data?.message || "Unable to update this memory");
    }finally{
      setMemoryActionBusy(false);
    }
  };

  const handlePin = async (memory) => {
    const memoryId = memory?._id;

    if(!memoryId || pinningMemoryIds.includes(memoryId)){
      return;
    }

    const currentMemory = memoriesRef.current.find((item)=>item._id === memoryId) || memory;
    const wasPinned = Boolean(currentMemory.pinned);
    const targetPinned = !wasPinned;
    const mutationVersion = ++pinReconcileVersionRef.current;
    const pinQueryKey = listQueryKeyRef.current;
    const applyPinnedState = (pinned) => {
      setMemories(currentMemories => {
        const updatedMemories = currentMemories.map((item)=>(
          item._id === memoryId ? {...item, pinned} : item
        ));

        return listQueryKeyRef.current === pinQueryKey
          ? orderUniqueMemories(updatedMemories, sortOrder)
          : updatedMemories;
      });
      setPreviewMemory(current => current?._id === memoryId
        ? {...current, pinned}
        : current);
    };

    listRequestVersionRef.current += 1;
    setLoading(false);
    setPinningMemoryIds(current => current.includes(memoryId)
      ? current
      : [...current, memoryId]);
    applyPinnedState(targetPinned);

    try{
      const response = await togglePin(memoryId, targetPinned);
      const authoritativePinned = Boolean(response.data.pinned);

      applyPinnedState(authoritativePinned);
      setMessage(authoritativePinned ? "Memory pinned" : "Memory unpinned");

      if(
        pinReconcileVersionRef.current === mutationVersion &&
        listQueryKeyRef.current === pinQueryKey
      ){
        const reconciliationVersion = ++listRequestVersionRef.current;

        try{
          const reconciled = await fetchLoadedMemoryPages(page);

          if(
            listRequestVersionRef.current === reconciliationVersion &&
            listQueryKeyRef.current === pinQueryKey
          ){
            setMemories(reconciled.memories);
            setPage(reconciled.page);
            setMoreForQuery(reconciled.hasMore ? pinQueryKey : null);
          }
        }catch{
          // The pin succeeded; the next list load will reconcile pagination.
        }
      }
    }catch(error){
      applyPinnedState(wasPinned);
      setMessage(error.response?.data?.message || "Unable to update pin");
    }finally{
      setPinningMemoryIds(current => current.filter((id)=>id !== memoryId));
    }
  };

  const openHiddenImagesShortcut = () => {
    if(searchText.trim().toLowerCase() === "app/hide-image/"){
      setSearchText("");
      setShowSearch(false);
      navigate("/hide-image");
      return true;
    }

    return false;
  };

  const exportTimeline = () => {
    const rows = memories.map(memory => {
      const date = new Date(memory.date).toLocaleDateString("en-GB", {
        day:"2-digit",
        month:"short",
        year:"numeric"
      });
      const images = getMemoryImageList(memory);
      const imageMarkup = images.map((image, index) => `
        <img src="${getMemoryImageUrl(memory, "images", index) || getImageUrl(image)}" alt="${memory.title}" />
      `).join("");

      return `
        <section>
          <h2>${memory.title}</h2>
          <p><strong>${date}</strong> · ${memory.category || "Personal"}</p>
          <p>${memory.description}</p>
          <div class="images">${imageMarkup}</div>
        </section>
      `;
    }).join("");

    const printWindow = window.open("", "_blank");
    printWindow.document.write(`
      <html>
        <head>
          <title>Memory Timeline</title>
          <style>
            body{font-family:Arial,sans-serif;padding:32px;color:#222;}
            h1{margin-bottom:24px;}
            section{border-bottom:1px solid #ddd;padding:18px 0;}
            .images{display:grid;grid-template-columns:repeat(2,1fr);gap:12px;margin-top:12px;}
            img{width:100%;max-height:280px;object-fit:cover;border-radius:10px;}
          </style>
        </head>
        <body>
          <h1>Memory Timeline</h1>
          ${rows || "<p>No memories to export.</p>"}
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.print();
  };

  const shareCategory = async () => {
    if(categoryFilter === "All"){
      setMessage("Choose a category before sharing an album");
      return;
    }

    if(!window.confirm("Public share warning: anyone with this link can view these memories until the link expires. Continue?")){
      return;
    }

    try{
      const res = await createCategoryShare({category:categoryFilter});
      const url = `${window.location.origin}/share/${res.data.token}`;
      const result = await shareUrl({
        title:`${categoryFilter} Memories`,
        text:`Sharing my ${categoryFilter} memories from Memory Timeline`,
        url
      });

      if(result === "shared"){
        setMessage("Album share opened");
      }
      else if(result === "copied"){
        setMessage("Native sharing is unavailable. Album link copied instead");
      }
      else if(result === "manual"){
        setMessage("Copy the album link from the dialog");
      }
    }catch{
      setMessage("Album sharing failed");
    }
  };

  const escapeHtml = (value = "") => String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");

  const blobToDataUrl = (blob) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });

  const fetchAllMemories = async (filters = {}) => {
    const allMemories = [];
    let nextPage = 1;
    let more = true;

    while(more){
      const res = await getMemories({
        page:nextPage,
        limit:30,
        sort:"oldest",
        category:filters.category || "All",
        favorite:filters.favorite ? "true" : undefined
      });

      allMemories.push(...res.data.memories);
      more = res.data.hasMore;
      nextPage += 1;
    }

    return allMemories.filter((memory) => {
      const memoryDate = memory.date.slice(0,10);
      const fromMatches = !filters.fromDate || memoryDate >= filters.fromDate;
      const toMatches = !filters.toDate || memoryDate <= filters.toDate;
      return fromMatches && toMatches;
    });
  };

  const exportMemoriesAsHtml = async (items, label) => {
    if(!items.length){
      setMessage("No memories match this export");
      return;
    }

    setExporting(true);
    setMessage(`Preparing ${items.length} ${items.length === 1 ? "memory" : "memories"}...`);

    try{
      const rows = [];

      for(const memory of items){
        const images = getMemoryImageList(memory);
        const embeddedImages = [];

        for(let index = 0; index < images.length; index += 1){
          try{
            const response = await downloadMemoryImage(memory._id, index);
            embeddedImages.push(await blobToDataUrl(response.data));
          }catch{
            embeddedImages.push("");
          }
        }

        const date = new Date(memory.date).toLocaleDateString("en-GB", {
          day:"2-digit",
          month:"short",
          year:"numeric"
        });
        const imageMarkup = embeddedImages.map((image, index) => `
          <img src="${image}" alt="${escapeHtml(memory.title)} image ${index + 1}" />
        `).join("");

        rows.push(`
          <article class="memory">
            <div class="memory-heading">
              <div>
                <span class="category">${escapeHtml(memory.category || "Personal")}</span>
                <h2>${escapeHtml(memory.title || "Untitled memory")}</h2>
              </div>
              <time>${date}</time>
            </div>
            <div class="description">${memory.description || ""}</div>
            ${imageMarkup ? `<div class="images">${imageMarkup}</div>` : ""}
          </article>
        `);
      }

      const documentMarkup = `<!doctype html>
        <html lang="en">
          <head>
            <meta charset="utf-8" />
            <meta name="viewport" content="width=device-width,initial-scale=1" />
            <title>${escapeHtml(label)}</title>
            <style>
              *{box-sizing:border-box}
              body{margin:0;padding:40px;background:#f7f4ff;color:#202039;font-family:Inter,Arial,sans-serif}
              main{width:min(1080px,100%);margin:auto}
              header{padding:32px;border-radius:24px;background:linear-gradient(135deg,#ff4b7d,#7468ff);color:white;margin-bottom:28px}
              header h1{margin:0 0 8px;font-size:38px}
              header p{margin:0;opacity:.86}
              .memory{padding:28px;margin:0 0 24px;border:1px solid #e6def7;border-radius:24px;background:white;box-shadow:0 16px 40px rgba(44,35,83,.1);break-inside:avoid}
              .memory-heading{display:flex;justify-content:space-between;gap:24px;align-items:flex-start}
              h2{margin:10px 0 12px;font-size:28px}
              time{white-space:nowrap;color:#696580;font-weight:700}
              .category{display:inline-block;padding:6px 11px;border-radius:999px;background:#f2e9ff;color:#6a36b8;font-weight:800}
              .description{line-height:1.65;color:#4b4861}
              .images{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin-top:20px}
              img{display:block;width:100%;max-height:520px;object-fit:cover;border-radius:16px;background:#eee}
              @media(max-width:680px){body{padding:18px}.images{grid-template-columns:1fr}.memory-heading{display:block}time{display:block;margin-bottom:8px}}
              @media print{body{padding:0;background:white}.memory{box-shadow:none}}
            </style>
          </head>
          <body>
            <main>
              <header>
                <h1>${escapeHtml(label)}</h1>
                <p>${items.length} ${items.length === 1 ? "memory" : "memories"} exported from Memory Timeline</p>
              </header>
              ${rows.join("")}
            </main>
          </body>
        </html>`;
      const blob = new Blob([documentMarkup], {type:"text/html;charset=utf-8"});
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const safeLabel = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

      link.href = objectUrl;
      link.download = `${safeLabel || "memory-timeline"}-${new Date().toISOString().slice(0,10)}.html`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
      setMessage("Memory export downloaded");
      setExportPanel(null);
      setSelection(null);
    }catch(error){
      console.error(error);
      setMessage("Memory export failed");
    }finally{
      setExporting(false);
    }
  };

  const sanitizeFileName = (value) => (
    String(value || "")
      .split("")
      .filter((character) => character.charCodeAt(0) >= 32)
      .join("")
      .replace(/[<>:"/\\|?*]/g, "-")
  );

  const safeFilePart = (value, fallback = "memory") => (
    sanitizeFileName(value || fallback)
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase() || fallback
  );

  const getDownloadFileName = (response, memory, imageIndex) => {
    const disposition = response.headers["content-disposition"] || "";
    const utf8Name = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
    const quotedName = disposition.match(/filename="([^"]+)"/i)?.[1];
    const plainName = disposition.match(/filename=([^;]+)/i)?.[1]?.trim();
    const headerName = utf8Name ? decodeURIComponent(utf8Name) : quotedName || plainName;

    if(headerName){
      return sanitizeFileName(headerName);
    }

    const extension = response.data.type?.split("/")[1]?.replace("jpeg", "jpg") || "jpg";
    return `${safeFilePart(memory.title)}-${imageIndex + 1}.${extension}`;
  };

  const downloadBlob = (blob, fileName) => {
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = objectUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
  };

  const exportMemories = async (items, label) => {
    if(!items.length){
      setMessage("No memories match this export");
      return;
    }

    setExporting(true);
    setMessage(`Preparing images from ${items.length} ${items.length === 1 ? "memory" : "memories"}...`);

    try{
      const files = [];

      for(const memory of items){
        const images = getMemoryImageList(memory);

        for(let imageIndex = 0; imageIndex < images.length; imageIndex += 1){
          const response = await downloadMemoryImage(memory._id, imageIndex);
          files.push({
            blob:response.data,
            name:getDownloadFileName(response, memory, imageIndex)
          });
        }
      }

      if(!files.length){
        setMessage("The selected memories do not contain images");
        return;
      }

      if(files.length === 1){
        downloadBlob(files[0].blob, files[0].name);
        setMessage("Image download started");
      }else{
        const zip = new JSZip();
        const usedNames = new Map();

        files.forEach(({blob, name}) => {
          const dotIndex = name.lastIndexOf(".");
          const baseName = dotIndex > 0 ? name.slice(0, dotIndex) : name;
          const extension = dotIndex > 0 ? name.slice(dotIndex) : "";
          const duplicateNumber = usedNames.get(name) || 0;
          const uniqueName = duplicateNumber ? `${baseName}-${duplicateNumber + 1}${extension}` : name;

          usedNames.set(name, duplicateNumber + 1);
          zip.file(uniqueName, blob);
        });

        const zipBlob = await zip.generateAsync({type:"blob", compression:"DEFLATE"});
        const zipName = `${safeFilePart(label, "memory-images")}-${new Date().toISOString().slice(0,10)}.zip`;
        downloadBlob(zipBlob, zipName);
        setMessage(`${files.length} images exported as ZIP`);
      }

      setExportPanel(null);
      setSelection(null);
    }catch(error){
      console.error(error);
      setMessage("Memory export failed");
    }finally{
      setExporting(false);
    }
  };

  const exportMatching = async (filters, label) => {
    setShowFilterMenu(false);
    setExportPanel(null);
    setExporting(true);
    try{
      await exportMemories(await fetchAllMemories(filters), label);
    }catch{
      setMessage("Unable to load memories for export");
    }finally{
      setExporting(false);
    }
  };
  const handleExportAll = ()=>exportMatching({}, "All Memories");

  const startSelection = () => {
    setExportPanel(null);
    setSelection(current=>current ?? new Map());
  };

  useKeyboardShortcuts(event=>{
    if(event.repeat){ return; }
    const key = event.key.toLowerCase();
    const focused = focusedMemory(event.target, memories);
    if((event.ctrlKey || event.metaKey) && !event.altKey && key === "a" && isSelecting){
      event.preventDefault();
      setSelection(current=>{
        const next = new Map(current);
        memories.forEach(memory=>next.set(memory._id, memory));
        return next;
      });
      return;
    }
    if(event.ctrlKey || event.metaKey || event.altKey || event.shiftKey){ return; }
    if(key === "/"){
      event.preventDefault();
      setShowSearch(true);
      searchInputRef.current?.focus({preventScroll:true});
    }else if(key === "v"){
      event.preventDefault();
      setViewMode(current=>VIEW_MODES[(VIEW_MODES.indexOf(current) + 1) % VIEW_MODES.length]);
      window.scrollTo(0, 0);
    }else if(key === "p"){
      event.preventDefault();
      setPrivacy(current=>!current);
    }else if(key === "s" && !exporting){
      event.preventDefault();
      if(isSelecting){ setSelection(null); }else{ startSelection(); }
    }else if(event.key === "Escape" && isSelecting && !exporting){
      event.preventDefault();
      setSelection(null);
    }else if(event.key === "Delete" && isSelecting && selection.size && !exporting){
      event.preventDefault();
      setConfirmingDelete(true);
    }else if(focused && (key === "i" || (!isSelecting && event.key === "Delete"))){
      event.preventDefault();
      void chooseMemoryAction(key === "i" ? "info" : "delete", focused);
    }
  });

  const toggleMemorySelection = (memory) => {
    if(exporting){ return; }
    setSelection(current=>{
      const next = new Map(current);
      if(!next.delete(memory._id)){ next.set(memory._id, memory); }
      return next;
    });
  };

  const toggleLoadedSelection = () => {
    if(allLoadedSelected){ setSelection(new Map()); return; }
    const next = new Map(selection);
    memories.forEach(memory=>next.set(memory._id, memory));
    setSelection(next);
  };

  const handleAddedToAlbum = (album, {memoryIds, addedCount}) => {
    const members = new Set(memoryIds);
    setMemories(current=>current.map(memory=>{
      if(!members.has(memory._id) || memory.albumIds?.includes(album._id)){ return memory; }
      return {...memory, albumIds:[...(memory.albumIds || []), album._id]};
    }));
    const existing = addedCount === null ? 0 : members.size - addedCount;
    const skipped = selection.size - members.size;
    const status = [
      addedCount === null && members.size && `${members.size} ${members.size === 1 ? "memory" : "memories"} in ${album.name}`,
      addedCount && `Added ${addedCount} ${addedCount === 1 ? "memory" : "memories"} to ${album.name}`,
      existing && `${existing} already in ${album.name}`,
      skipped && `${skipped} unavailable`
    ];
    setMessage(status.filter(Boolean).join(" · "));
    setChoosingAlbum(false);
    setSelection(null);
  };

  const handleExportSelected = async () => {
    const selected = [...selection.values()].sort((a,b)=>compareMemories(a,b,sortOrder));
    await exportMemories(selected, "Selected Memories");
  };

  const handleMovedToTrash = (moved) => {
    const remaining = memories.filter(memory=>!selection.has(memory._id));
    const skipped = selection.size - moved;
    setMessage([
      moved && `Moved ${moved} ${moved === 1 ? "memory" : "memories"} to Trash`,
      skipped && `${skipped} unavailable`
    ].filter(Boolean).join(" · "));
    setConfirmingDelete(false);
    setSelection(null);
    pinReconcileVersionRef.current++;
    listRequestVersionRef.current++;
    setMemories(remaining);

    // Deleting shifts page boundaries. Refill only the first incomplete page.
    setPage(Math.max(1, Math.ceil(remaining.length / memoryBatchSize)));
    if(hasMore || loading){
      const nextPage = hasMore ? Math.floor(remaining.length / memoryBatchSize) + 1 : 1;
      loadMemories(nextPage, nextPage === 1);
    }
  };

  const handleFilteredExport = () => {
    const label = exportCategory === "All" ? "Filtered Memories" : `${exportCategory} Memories`;
    return exportMatching({
      category:exportCategory,
      fromDate:exportFromDate,
      toDate:exportToDate,
      favorite:exportFavoritesOnly
    }, label);
  };

  void exportTimeline;
  void shareCategory;
  void exportMemoriesAsHtml;

  useAutoDismissMessage(message, setMessage);

  useEffect(() => {
    if(reminderPage >= reminderPageCount){
      setReminderPage(reminderPageCount - 1);
    }
  }, [reminderPage, reminderPageCount]);

  useEffect(() => {
    if(showSearch){
      searchInputRef.current?.focus({preventScroll:true});
    }
  }, [showSearch]);

  useEffect(() => {
    const handleSettingsUpdated = (event) => {
      setSettings(event.detail || loadSettings());
    };

    window.addEventListener(SETTINGS_UPDATED_EVENT, handleSettingsUpdated);
    window.addEventListener(SETTINGS_PREVIEW_EVENT, handleSettingsUpdated);
    window.addEventListener("storage", handleSettingsUpdated);

    return () => {
      window.removeEventListener(SETTINGS_UPDATED_EVENT, handleSettingsUpdated);
      window.removeEventListener(SETTINGS_PREVIEW_EVENT, handleSettingsUpdated);
      window.removeEventListener("storage", handleSettingsUpdated);
    };
  }, []);

  useEffect(() => {
    memoriesRef.current = memories;
  }, [memories]);

  const visibleTimelineMemories = shouldVirtualizeTimeline
    ? memories.slice(virtualRange.start, virtualRange.end)
    : memories;
  const nextViewMode = VIEW_MODES[(VIEW_MODES.indexOf(viewMode) + 1) % VIEW_MODES.length];
  const renderSmallMemoryCard = (memory, className) => (
    <MemoryTile key={memory._id} memory={memory} className={className}
      isSelecting={isSelecting} selected={selection?.has(memory._id)} onSelect={toggleMemorySelection}
      onPreview={openPreviewMemory} onPin={handlePin} pinning={pinningMemoryIds.includes(memory._id)}
      contextMenu={memoryMenuHandlers(memory)} />
  );

  const getReminderKey = (memory) => (
    `memory-reminder-${memory._id}-${memory.reminderDate?.split("T")[0] || ""}`
  );

  const getTodayKey = (date = new Date()) => {
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${date.getFullYear()}-${month}-${day}`;
  };

  const applyDate = filter=>{
    setTool(null);
    setDateFilter(filter);
    window.scrollTo(0, 0);
  };
  const dateLabel = dateFilter?.onThisDay
    ? "On this day · " + new Date(dateFilter.onThisDay).toLocaleDateString("en-GB",{day:"numeric",month:"long",timeZone:"UTC"})
    : dateFilter?.period?.length === 7
      ? new Date(dateFilter.period).toLocaleDateString("en-GB",{month:"long",year:"numeric",timeZone:"UTC"})
      : dateFilter?.period;

  const changeBackground = async theme=>{
    const profile = getDeviceProfile();
    const nextSettings = saveSettings({
      ...loadSettings(profile),
      animationBackgroundTheme:theme,
      ...(theme !== "static" ? {defaultTheme:"dark"} : {})
    }, profile);
    if(getAuthenticatedUserId()){
      try{
        await updateAppearanceSettings(profile, nextSettings);
      }catch{
        setMessage("Background saved locally. Cloud sync is currently unavailable.");
      }
    }
  };

  const toggleStartupScreen = async()=>{
    const profile = getDeviceProfile();
    const current = loadSettings(profile);
    const enabled = !current.startupScreenEnabled;
    setPendingStartupSetting(profile, enabled);
    saveSettings({...current, startupScreenEnabled:enabled}, profile);
    try{
      const {data} = await updateAppearanceSettings(profile, {startupScreenEnabled:enabled});
      if(data.settings?.startupScreenEnabled === enabled){ clearPendingStartupSetting(profile, enabled); }
    }catch{
      setMessage("Startup screen saved on this device. Cloud sync is currently unavailable.");
    }
  };

  const runTimelineAction = action=>{
    if(VIEW_MODES.includes(action)){
      setViewMode(action);
      window.scrollTo(0, 0);
    }else if(["newest", "oldest", "alphabetical"].includes(action)){
      setSortOrder(action);
      window.scrollTo(0, 0);
    }else if(action.startsWith("gpu-")){
      gpu.change(action.slice(4));
    }else if(action === "export-all"){
      handleExportAll();
    }else if(action === "export-selected"){
      if(selection?.size){ handleExportSelected(); }
      else{ startSelection(); }
    }else if(action === "export-filter"){
      setExportPanel("filter");
    }else if(action === "today"){
      applyDate(dateFilter?.onThisDay ? null : {onThisDay:getTodayKey()});
    }else if(action === "privacy"){
      setPrivacy(value=>!value);
    }else if(action === "startup-screen"){
      void toggleStartupScreen();
    }else if(action.startsWith("background-")){
      changeBackground(action.slice("background-".length));
    }else if(action === "appearance"){
      navigate("/profile#appearance");
    }else if(action === "about"){
      navigate("/about");
    }else if(action === "shortcuts"){
      onShowShortcuts();
    }else{
      setTool(action);
    }
  };

  const getDaysUntilReminder = (reminderDate) => {
    const today = new Date();
    const startToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const reminder = new Date(reminderDate);
    const startReminder = new Date(reminder.getFullYear(), reminder.getMonth(), reminder.getDate());

    return Math.round((startReminder - startToday) / (1000 * 60 * 60 * 24));
  };

  useEffect(() => {
    const reminder = memories.find((memory) => {
      if(!memory.reminderDate || isHiddenReminderMemory(memory)){
        return false;
      }

      const reminderKey = getReminderKey(memory);
      const dismissedDate = localStorage.getItem(`${reminderKey}-dismissed-date`);

      if(dismissedDate === getTodayKey()){
        return false;
      }

      const daysUntilReminder = getDaysUntilReminder(memory.reminderDate);

      if(daysUntilReminder < 0){
        return false;
      }

      const snoozedUntil = localStorage.getItem(`${reminderKey}-snoozed-until`);
      const snoozeDue = snoozedUntil && snoozedUntil <= getTodayKey();

      return snoozeDue || (!snoozedUntil && daysUntilReminder <= Number(settings.reminderLeadDays || 2));
    });

    setActiveReminder(reminder || null);
  }, [memories, reminderActionVersion, settings.reminderLeadDays]);
  useEffect(() => {
    const refreshReminderState = () => {
      setReminderActionVersion(version => version + 1);
    };
    const intervalId = window.setInterval(refreshReminderState, 15 * 60 * 1000);

    window.addEventListener("focus", refreshReminderState);
    document.addEventListener("visibilitychange", refreshReminderState);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", refreshReminderState);
      document.removeEventListener("visibilitychange", refreshReminderState);
    };
  }, []);

  const dismissReminderToday = () => {
    if(!activeReminder){
      return;
    }

    localStorage.setItem(`${getReminderKey(activeReminder)}-dismissed-date`, getTodayKey());
    setActiveReminder(null);
    setReminderActionVersion(version => version + 1);
  };

  const remindTomorrow = () => {
    if(!activeReminder){
      return;
    }

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    localStorage.setItem(`${getReminderKey(activeReminder)}-snoozed-until`, getTodayKey(tomorrow));
    setActiveReminder(null);
    setReminderActionVersion(version => version + 1);
  };

  useEffect(() => {
    if(!activeReminder){
      return;
    }

    const reminderKey = getReminderKey(activeReminder);

    if(lastSoundReminderRef.current === reminderKey){
      return;
    }

    lastSoundReminderRef.current = reminderKey;
    playAppSound("reminder");
  }, [activeReminder]);

  return (

    <LayoutGroup id="memory-preview-shared-transition">

    <PageTransition>

      <div className={privacy ? "timeline-container timeline-private" : "timeline-container"}>

        {choosingAlbum && selection && (
          <MemoryAlbumsDialog selection={selection} onClose={()=>setChoosingAlbum(false)}
            onAdded={handleAddedToAlbum} />
        )}
        {confirmingDelete && selection && (
          <TrashSelectionDialog selection={selection} memories={memories}
            onClose={()=>setConfirmingDelete(false)} onMoved={handleMovedToTrash} />
        )}

        {message && (
          <div className="toast" role="status">
            {message}
          </div>
        )}

        <div className="reminder-menu" ref={reminderMenuRef}>
          <button
            type="button"
            className="reminder-icon-btn"
            aria-label="Show reminders"
            onClick={()=>{
              setShowReminderPanel(!showReminderPanel);
              setReminderPage(0);
            }}
          >
            🔔
            {upcomingReminders.length > 0 && (
              <span>{upcomingReminders.length}</span>
            )}
          </button>

          {showReminderPanel && (
            <>
            <div className="mobile-popover-backdrop" aria-hidden="true" />
            <div className="reminder-popover">
              <h3>Reminders</h3>
              {upcomingReminders.length > 0 ? (
                <>
                  {pagedReminders.map((memory)=>(
                    <button
                      type="button"
                      className={`reminder-popover-item ${getTodayKey(new Date(memory.reminderDate)) === getTodayKey() ? "due-today" : ""}`}
                      key={memory._id}
                      onClick={()=>{
                        openPreviewMemory(memory);
                        setShowReminderPanel(false);
                      }}
                    >
                      <strong>{memory.title}</strong>
                      <small>
                        {new Date(memory.reminderDate).toLocaleDateString("en-GB", {
                          day:"2-digit",
                          month:"short",
                          year:"numeric"
                        })}
                      </small>
                    </button>
                  ))}

                  {reminderPageCount > 1 && (
                    <div className="reminder-pagination">
                      <button
                        type="button"
                        aria-label="Previous reminders"
                        disabled={reminderPage === 0}
                        onClick={()=>setReminderPage(page => Math.max(0, page - 1))}
                      >
                        ‹
                      </button>
                      <span>{reminderPage + 1} / {reminderPageCount}</span>
                      <button
                        type="button"
                        aria-label="Next reminders"
                        disabled={reminderPage >= reminderPageCount - 1}
                        onClick={()=>setReminderPage(page => Math.min(reminderPageCount - 1, page + 1))}
                      >
                        ›
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <p>No reminders this week</p>
              )}
            </div>
            </>
          )}
        </div>

        <button
          type="button"
          className="timeline-title timeline-title-button"
          onClick={()=>navigate("/about")}
          aria-label="Open About Memory Timeline"
          title="About Memory Timeline"
        >
          Memory Timeline
        </button>

        <div className="timeline-controls-shell">
          <div className={`timeline-controls toolbar-icons-${settings.toolbarIconStyle || "box"} ${settings.toolbarIconSize >= 30 || settings.toolbarButtonStretch >= 1.35 ? "toolbar-wide" : ""}`}>
          <div className={`timeline-search-shell ${showSearch || searchText ? "open" : ""}`}>
            <button
              type="button"
              className="timeline-icon-control"
              title="Search memories"
              aria-label="Search memories"
              aria-expanded={showSearch || Boolean(searchText)}
              onClick={()=>{
                const shouldClose = showSearch || searchText;
                setShowSearch(!shouldClose);
                if(shouldClose){
                  searchInputRef.current?.blur();
                  setSearchText("");
                }
              }}
            >
              <span className="timeline-control-glyph" aria-hidden="true">&#128269;</span>
            </button>

            <input
              ref={searchInputRef}
              className="timeline-search"
              type="search"
              placeholder="Search"
              aria-label="Search memories"
              value={searchText}
              onChange={(e)=>setSearchText(e.target.value)}
              onKeyDown={(event)=>{
                if(event.key === "Enter"){
                  openHiddenImagesShortcut();
                }
              }}
              onFocus={()=>setShowSearch(true)}
              tabIndex={showSearch || searchText ? 0 : -1}
              aria-hidden={!showSearch && !searchText}
            />
            <button
              type="button"
              className="timeline-search-go"
              aria-label="Open typed location"
              title="Open typed location"
              disabled={!showSearch && !searchText}
              tabIndex={showSearch || searchText ? 0 : -1}
              aria-hidden={!showSearch && !searchText}
              onClick={openHiddenImagesShortcut}
            >
              &#8594;
            </button>
          </div>

          <div className="timeline-filter-menu" ref={filterMenuRef}>
            <button
              type="button"
              className={`timeline-icon-control filter-icon-control ${showFilterMenu || sortOrder !== "newest" || categoryFilter !== "All" ? "active" : ""}`}
              title="Filter memories"
              aria-label="Filter memories"
              aria-expanded={showFilterMenu}
              onClick={()=>setShowFilterMenu(!showFilterMenu)}
            >
              <span className="filter-funnel-icon" aria-hidden="true" />
            </button>

            {showFilterMenu && (
              <>
              <div className="mobile-popover-backdrop" aria-hidden="true" />
              <div className="timeline-filter-popover">
                <div className="timeline-filter-section">
                  <span>Sort</span>
                  <button
                    type="button"
                    className={sortOrder === "newest" ? "selected" : ""}
                    onClick={()=>setSortOrder("newest")}
                  >
                    New to old
                  </button>
                  <button
                    type="button"
                    className={sortOrder === "oldest" ? "selected" : ""}
                    onClick={()=>setSortOrder("oldest")}
                  >
                    Old to new
                  </button>
                  <button type="button" className={sortOrder === "alphabetical" ? "selected" : ""}
                    onClick={()=>setSortOrder("alphabetical")}>Alphabetical</button>
                </div>

                <div className="timeline-filter-section">
                  <span>Category</span>
                  {categories.map((category)=>(
                    <button
                      type="button"
                      key={category}
                      className={categoryFilter === category ? "selected" : ""}
                      onClick={()=>setCategoryFilter(category)}
                    >
                      {category}
                    </button>
                  ))}
                </div>
                <div className="timeline-filter-section">
                  <span>Export</span>
                  <button type="button" disabled={exporting} onClick={handleExportAll}>Export all</button>
                  <button type="button" disabled={exporting} onClick={()=>{
                    setShowFilterMenu(false);
                    setExportPanel("filter");
                  }}>Export by filter</button>
                </div>
              </div>
              </>
            )}
          </div>

          <button
            type="button"
            className={`filter-toggle ${showFavorites ? "active" : ""}`}
            title="Favorites"
            aria-label="Favorites"
            onClick={()=>setShowFavorites(!showFavorites)}
          >
            <span className="timeline-control-glyph" aria-hidden="true">⭐</span>
          </button>
        
          <button
            type="button"
            className="timeline-action-btn"
            title="Add New Memory"
            aria-label="Add New Memory"
            onClick={() => navigate("/add")}
          >
            <span className="timeline-control-glyph" aria-hidden="true">➕</span>
          </button>
            <button type="button"
              className={`timeline-action-btn ${isSelecting ? "active" : ""}`}
              title="Select memories" aria-label="Select memories" aria-pressed={isSelecting}
              disabled={exporting} onClick={isSelecting ? ()=>setSelection(null) : startSelection}>
              <svg aria-hidden="true" width="1.12em" height="1.12em" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="5" />
                <path d="m7.5 12 3 3 6-6" />
              </svg>
            </button>
          <div className="timeline-toolbar-secondary">
          <button type="button" className="timeline-action-btn" title="Albums" aria-label="Albums"
            onClick={()=>navigate("/albums")}><span className="timeline-control-glyph" aria-hidden="true">📁</span></button>
          <button
            type="button"
            className="timeline-action-btn"
            title={`Switch to ${VIEW_MODE_LABELS[nextViewMode]}`}
            aria-label={`Switch to ${VIEW_MODE_LABELS[nextViewMode]}`}
            onClick={()=>setViewMode(nextViewMode)}
          >
            <span className="timeline-control-glyph" aria-hidden="true">{VIEW_MODE_ICONS[nextViewMode]}</span>
          </button>
          <button
            type="button"
            className="timeline-action-btn trash-nav-btn"
            title="Trash"
            aria-label="Trash"
            onClick={() => navigate("/trash")}
          >
            <span className="timeline-control-glyph" aria-hidden="true">🗑️</span>
          </button>
          <button
            type="button"
            className="timeline-action-btn"
            title="Settings"
            aria-label="Settings"
            onClick={() => navigate("/profile")}
          >
            👤
          </button>
          </div>
          </div>

        </div>

        {dateFilter && (
          <div className="timeline-status-actions">
            <button type="button" onClick={()=>applyDate(null)} aria-label="Show all dates">
              <CalendarDays/>{dateLabel}<X/>
            </button>
          </div>
        )}

        {isSelecting && (
          <div className="export-selection-bar" role="group" aria-label="Selected memories">
            <div>
              <strong aria-live="polite">{selection.size} selected</strong>
              <button type="button" disabled={!memories.length || exporting} onClick={toggleLoadedSelection}>
                {allLoadedSelected ? "Clear all" : "Select loaded"}
              </button>
            </div>
            <div className="export-selection-actions">
              <button type="button" className="export-cancel-btn" disabled={exporting} onClick={()=>setSelection(null)}>
                Cancel
              </button>
              <button type="button" disabled={!selection.size || exporting} onClick={handleExportSelected}>
                {exporting ? "Preparing..." : "Export"}
              </button>
              <button type="button" className="selection-delete-btn" disabled={!selection.size || exporting}
                onClick={()=>setConfirmingDelete(true)}>
                Delete
              </button>
              <button type="button" className="export-confirm-btn" disabled={!selection.size || exporting}
                onClick={()=>setChoosingAlbum(true)}>
                Add to album
              </button>
            </div>
          </div>
        )}

        {memories.length === 0 && !loading && dateFilter ? (
          <div className="empty-state">
            <h3>{dateFilter.onThisDay ? "No memories from this day in past years" : "No memories in " + dateLabel}</h3>
            <button type="button" onClick={()=>applyDate(null)}>Show all dates</button>
          </div>
        ) : memories.length === 0 && !loading ? (
          <div className="empty-state">
            <h3>No Memories Yet</h3>
            <p>Start your timeline with a moment worth keeping.</p>
            <button onClick={() => navigate("/add")}>
              Add First Memory
            </button>
          </div>
        ) : viewMode === "calendar" ? (
          <div className="calendar-view">
            {pinnedMemories.length > 0 && (
              <section className="calendar-month calendar-pinned-group">
                <div className="calendar-month-heading">
                  <div>
                    <span className="calendar-month-kicker">First priority</span>
                    <h3>Pinned Memories</h3>
                  </div>
                  <span className="calendar-month-count">
                    {pinnedMemories.length} {pinnedMemories.length === 1 ? "memory" : "memories"}
                  </span>
                </div>
                <div className="calendar-grid">
                  {pinnedMemories.map((memory)=>renderSmallMemoryCard(memory, "calendar-memory small-container-memory calendar-image-memory"))}
                </div>
              </section>
            )}

            {Object.entries(memoriesByMonth).map(([month, items])=>(
              <div className="calendar-month" key={month}>
                <div className="calendar-month-heading">
                  <div>
                    <span className="calendar-month-kicker">Memory collection</span>
                    <h3>{month}</h3>
                  </div>
                  <span className="calendar-month-count">
                    {items.length} {items.length === 1 ? "memory" : "memories"}
                  </span>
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

          <div className="timeline" ref={timelineRef}>
            {shouldVirtualizeTimeline && virtualRange.beforeHeight > 0 && (
              <div
                className="timeline-virtual-spacer"
                style={{height:virtualRange.beforeHeight}}
                aria-hidden="true"
              />
            )}

            {visibleTimelineMemories.map((memory, index) => (
              <MemoryCard
                key={memory._id}
                memory={memory}
                index={virtualRange.start + index}
                onDelete={preview.setMemoryToDelete}
                onFavorite={handleFavorite}
                onPin={handlePin}
                pinning={pinningMemoryIds.includes(memory._id)}
                onPreview={openPreviewMemory}
                isTransitionDimmed={Boolean(previewMemory) && previewMemory._id !== memory._id}
                isTransitionSource={!disablePreviewSharedLayout && previewMemory?._id === memory._id}
                selectionMode={isSelecting}
                selected={selection?.has(memory._id)}
                onSelect={()=>toggleMemorySelection(memory)}
                contextMenu={memoryMenuHandlers(memory)}
              />
            ))}

            {shouldVirtualizeTimeline && virtualRange.afterHeight > 0 && (
              <div
                className="timeline-virtual-spacer"
                style={{height:virtualRange.afterHeight}}
                aria-hidden="true"
              />
            )}
          </div>

        )}

        <div ref={loadMoreRef} className="load-more-sentinel">
          {loading && "Loading memories..."}
          {!loading && hasMore && (
            <button
              type="button"
              disabled={pinningMemoryIds.length > 0}
              onClick={()=>loadMemories(page + 1)}
            >
              Load More
            </button>
          )}
        </div>

      </div>

    </PageTransition>

    {!tool && !previewMemory && !preview.memoryToDelete && !memoryActionDialog &&
      !choosingAlbum && !confirmingDelete && !exportPanel && !activeReminder && (
      <TimelineBackgroundMenu view={viewMode} sort={sortOrder} gpu={gpu} privacy={privacy}
        startupScreenEnabled={settings.startupScreenEnabled}
        background={settings.animationBackgroundTheme || "static"}
        canPlay={memories.length > 0 && !loading && !pinningMemoryIds.length}
        exporting={exporting} selectedCount={selection?.size} onThisDay={Boolean(dateFilter?.onThisDay)}
        onOpen={()=>{
          setMemoryMenu(null);
          setShowFilterMenu(false);
          setShowReminderPanel(false);
        }} onAction={runTimelineAction}/>
    )}
    {tool === "date" && <JumpToDateDialog period={dateFilter?.period} onClose={()=>setTool(null)}
      onJump={period=>applyDate({period})}/>}
    {tool === "invite" && <InviteDialog onClose={()=>setTool(null)}/>}
    {tool === "slideshow" && <TimelineSlideshow memories={memories} hasMore={hasMore} loading={loading}
      onMore={()=>loadMemories(page + 1)} onClose={()=>setTool(null)}/>}

    {exportPanel === "filter" && (
      <AlbumDialog title="Export by filter" className="album-glass-dialog export-filter-dialog"
        onClose={()=>setExportPanel(null)}>
          <label>
            Category
            <select value={exportCategory} onChange={(event)=>setExportCategory(event.target.value)}>
              {categories.map((category)=><option key={category} value={category}>{category}</option>)}
            </select>
          </label>

          <div className="export-date-fields">
            <label>
              From date
              <input type="date" value={exportFromDate} onChange={(event)=>setExportFromDate(event.target.value)} />
            </label>
            <label>
              To date
              <input type="date" value={exportToDate} onChange={(event)=>setExportToDate(event.target.value)} />
            </label>
          </div>

          <label className="export-favorite-option">
            <input
              type="checkbox"
              checked={exportFavoritesOnly}
              onChange={(event)=>setExportFavoritesOnly(event.target.checked)}
            />
            Favorites only
          </label>

          {invalidExportDates && <p role="alert">Choose an end date on or after the start date.</p>}
          <div className="album-dialog-actions">
            <button type="button" onClick={()=>setExportPanel(null)}>
              Cancel
            </button>
            <button type="button" className="album-save-button" disabled={exporting || invalidExportDates} onClick={handleFilteredExport}>
              {exporting ? "Preparing..." : "Export memories"}
            </button>
          </div>
      </AlbumDialog>
    )}

    {activeReminder && (
      <div className="reminder-alert-overlay">
        <div className="reminder-alert-card" role="dialog" aria-modal="true">
          <span className="reminder-alert-icon" aria-hidden="true">
            &#128276;
          </span>
          <p className="reminder-alert-kicker">Reminder coming up</p>
          <h3>{activeReminder.title}</h3>
          <p>
            This memory is scheduled for{" "}
            <strong>
              {new Date(activeReminder.reminderDate).toLocaleDateString("en-GB", {
                day:"2-digit",
                month:"short",
                year:"numeric"
              })}
            </strong>
            . In-app reminder popups start {settings.reminderLeadDays} day{Number(settings.reminderLeadDays) === 1 ? "" : "s"} before.
          </p>
          <div className="reminder-alert-actions">
            <button type="button" className="reminder-ignore-btn" onClick={dismissReminderToday}>
              Dismiss today
            </button>
            <button type="button" className="reminder-tomorrow-btn" onClick={remindTomorrow}>
              Remind me tomorrow
            </button>
          </div>
        </div>
      </div>
    )}

    {memoryMenu && <TimelineMemoryMenu menu={memoryMenu} onClose={closeMemoryMenu} onAction={chooseMemoryAction} />}
    {memoryActionDialog?.type === "folder" ? (
      <MemoryAlbumsDialog selection={memoryActionDialog.selection} onClose={closeMemoryAction} folderMode
        onAdded={(album, result)=>{
          const included = result.memoryIds.includes(memoryActionDialog.memory._id);
          if(included){
            setMemories(current=>current.map(memory=>memory._id === memoryActionDialog.memory._id &&
              !memory.albumIds?.includes(album._id)
              ? {...memory, albumIds:[...(memory.albumIds || []), album._id]} : memory));
          }
          setMemoryActionDialog(null);
          if(!included){ setMessage("Memory unavailable"); }
          else if(result.addedCount === null){ setMessage(`Saved in ${album.name}`); }
          else{ setMessage(result.addedCount ? `Added to ${album.name}` : `Already in ${album.name}`); }
        }} />
    ) : memoryActionDialog && (
      <TimelineMemoryDialog dialog={memoryActionDialog} onClose={closeMemoryAction}
        onView={memory=>{
          const trigger = memoryActionDialog.trigger;
          const source = trigger?.querySelector(".memory-photo-wrap[tabindex]") || trigger;
          setMemoryActionDialog(null);
          openPreviewMemory(memory, source);
        }}
        onConfirm={confirmMemoryAction} busy={memoryActionBusy} error={memoryActionError} />
    )}

    <MemoryPreview preview={preview} setMessage={setMessage} handlePin={handlePin}
      pinningMemoryIds={pinningMemoryIds} handleFavorite={handleFavorite} />

    </LayoutGroup>

  );
}

export default MemoryTimeline;

import { useState, useEffect, useRef } from "react";
import { Bell, CalendarDays, ChevronDown, FolderOpen, Tag, X } from "lucide-react";
import { JournalBackHeader, JournalPage, JournalTitle } from "../components/JournalPage";
import { MAX_IMAGE_MB, MAX_MEMORY_IMAGES, savedPhotos, validateImages } from "../memoryPhotos";
import MemoryPhotos from "../components/MemoryPhotos";
import MemoryStory from "../components/MemoryStory";
import { useReducedMotion } from "framer-motion";
import { addMemory, getAlbums, getMemoryImageUrl, updateMemory } from "../services/api";
import { AlbumEditorDialog } from "../components/AlbumDialog";
import { useNavigate, useLocation } from "react-router-dom";
import PageTransition from "../components/PageTransition";
import useAutoDismissMessage from "../components/useAutoDismissMessage";
import { playAppSound } from "../sound";
import SubmitButtonMorph from "../components/successAnimation/SubmitButtonMorph";
import SuccessCardAnimation from "../components/successAnimation/SuccessCardAnimation";
import "../components/successAnimation/success-animations.css";
import "./AddMemory.css";

const RESERVED_MEMORY_TITLE = "app/hide-image/";
const FULL_IMAGE_MAX_EDGE = 1200;
const FULL_IMAGE_QUALITY = 0.82;
const THUMBNAIL_MAX_EDGE = 640;
const THUMBNAIL_QUALITY = 0.58;

const isReservedMemoryTitle = (value = "") => (
  value.trim().toLowerCase() === RESERVED_MEMORY_TITLE
);

const getUploadErrorMessage = (err) => {
  if(err.response?.data?.message){
    return err.response.data.message;
  }

  if(err.response?.status === 413){
    return `Each image must be ${MAX_IMAGE_MB}MB or smaller`;
  }

  return "Operation failed";
};

const loadImageForOptimization = (file) => new Promise((resolve, reject) => {
  const objectUrl = URL.createObjectURL(file);
  const image = new Image();

  image.onload = () => {
    URL.revokeObjectURL(objectUrl);
    resolve(image);
  };
  image.onerror = () => {
    URL.revokeObjectURL(objectUrl);
    reject(new Error("Image optimization failed"));
  };
  image.src = objectUrl;
});

const canvasToBlob = (canvas, type, quality) => new Promise((resolve, reject) => {
  canvas.toBlob((blob) => {
    if(blob){
      resolve(blob);
      return;
    }

    reject(new Error("Image optimization failed"));
  }, type, quality);
});

const createOptimizedImageVariant = async (file, maxEdge, quality, suffix) => {
  try{
    const image = await loadImageForOptimization(file);
    const scale = Math.min(
      1,
      maxEdge / Math.max(image.naturalWidth || image.width, image.naturalHeight || image.height)
    );
    const width = Math.max(1, Math.round((image.naturalWidth || image.width) * scale));
    const height = Math.max(1, Math.round((image.naturalHeight || image.height) * scale));
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", {alpha:false});

    if(!context){
      return file;
    }

    canvas.width = width;
    canvas.height = height;
    context.drawImage(image, 0, 0, width, height);

    const blob = await canvasToBlob(canvas, "image/webp", quality);

    const optimizedName = file.name.replace(/\.[^.]+$/, "") || "memory-image";

    return new File([blob], `${optimizedName}-${suffix}.webp`, {
      type:"image/webp",
      lastModified:Date.now()
    });
  }catch{
    return file;
  }
};

const optimizeImageFile = async (file) => {
  const [full, thumbnail] = await Promise.all([
    createOptimizedImageVariant(file, FULL_IMAGE_MAX_EDGE, FULL_IMAGE_QUALITY, "full"),
    createOptimizedImageVariant(file, THUMBNAIL_MAX_EDGE, THUMBNAIL_QUALITY, "thumb")
  ]);

  return {full, thumbnail};
};

const optimizeImages = async (files) => Promise.all(files.map(optimizeImageFile));

function DateField({label, value, onChange, required = false}){
  const Icon = required ? CalendarDays : Bell;
  const id = required ? "memory-date" : "reminder-date";
  return (
    <div className="composer-field">
      <label htmlFor={id}>{label}{!required && <small>Optional</small>}</label>
      <div className="composer-control composer-date" data-empty={!value}>
        <Icon />
        <input id={id} type="date" name={required ? "date" : "reminderDate"} value={value}
          required={required} onChange={event=>onChange(event.target.value)} />
        {!value && <span aria-hidden="true">{required ? "Select date" : "Set reminder"}</span>}
        {!required && value && (
          <button type="button" onClick={()=>onChange("")} aria-label="Clear reminder" title="Clear reminder">
            <X size={16} />
          </button>
        )}
      </div>
    </div>
  );
}

// Browsers often wrap new lines in divs, which the memory API strips.
function readStory(editor){
  const copy = editor.cloneNode(true);
  for(const line of copy.querySelectorAll("div")){
    const paragraph = document.createElement("p");
    paragraph.append(...line.childNodes);
    line.replaceWith(paragraph);
  }
  return copy.innerHTML;
}

function AddMemory({settings, darkMode, onToggleTheme}) {

  const navigate = useNavigate();
  const location = useLocation();

  const editingMemory = location.state || null;
  const fromDetails = Boolean(editingMemory?.returnToDetails);
  const returnTo = /^\/albums\/[a-f0-9]{24}$/i.test(editingMemory?.returnTo || "") ? editingMemory.returnTo : "/timeline";
  const isEditing = Boolean(editingMemory);
  const editorRef = useRef(null);
  const chooseRef = useRef(null);
  const previewUrls = useRef(new Set());
  const prefersReducedMotion = useReducedMotion();

  const [title, setTitle] = useState(editingMemory?.title || "");
  const [date, setDate] = useState(editingMemory?.date?.split("T")[0] || "");
  const [category, setCategory] = useState(editingMemory?.category || "Personal");
  const [folders, setFolders] = useState([]);
  const [folderStatus, setFolderStatus] = useState(editingMemory?.hiddenAt ? "hidden" : "loading");
  const [folderId, setFolderId] = useState("");
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [reminderDate, setReminderDate] = useState(editingMemory?.reminderDate?.split("T")[0] || "");
  const [photos, setPhotos] = useState(()=>savedPhotos(editingMemory));
  const existing = photos.filter(photo=>!photo.file);
  const images = photos.filter(photo=>photo.file).map(photo=>photo.file);
  const [photoError, setPhotoError] = useState("");
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStage, setSubmitStage] = useState("idle");
  const [successImage, setSuccessImage] = useState("");
  const categories = ["Personal","Family","Friends","Travel","School","Work","Other"];
  const membership = new Set(editingMemory?.albumIds);
  const currentFolders = folders.filter(folder=>membership.has(folder._id));
  const availableFolders = folders.filter(folder=>!membership.has(folder._id));
  const folderPlaceholder = {
    loading:"Loading…",
    error:"Unavailable",
    hidden:"Hidden memory",
    ready:currentFolders.length > 1 ? `${currentFolders.length} folders` : currentFolders[0]?.name || "No folder"
  }[folderStatus];

  const addPhotos = files=>{
    const error = validateImages(files, photos.length);
    if(error){
      setPhotoError(error);
      return;
    }

    const added = files.map(file=>{
      const src = URL.createObjectURL(file);
      previewUrls.current.add(src);
      return {src, file};
    });
    setPhotoError("");
    setPhotos(current=>[...current, ...added]);
    return added;
  };

  const removePhoto = photo=>{
    if(previewUrls.current.delete(photo.src)){ URL.revokeObjectURL(photo.src); }
    setPhotos(current=>current.filter(item=>item !== photo));
    setPhotoError("");
  };

  const clearNewPhotos = ()=>{
    previewUrls.current.forEach(url=>URL.revokeObjectURL(url));
    previewUrls.current.clear();
    setPhotos(existing);
    setPhotoError("");
  };

  useEffect(()=>{
    const urls = previewUrls.current;
    return ()=>urls.forEach(url=>URL.revokeObjectURL(url));
  }, []);

  useEffect(()=>{
    if(folderStatus !== "loading"){ return; }
    let cancelled = false;
    const loadFolders = async () => {
      const options = [];
      try{
        for(let page = 1; ; page++){
          const {data} = await getAlbums({page, limit:30, view:"choices"});
          if(cancelled){ return; }
          options.push(...data.albums);
          if(!data.hasMore){ break; }
        }
        setFolders(options);
        setFolderStatus("ready");
      }catch{
        if(!cancelled){ setFolderStatus("error"); }
      }
    };
    loadFolders();
    return ()=>{ cancelled = true; };
  },[folderStatus]);

  useAutoDismissMessage(message, setMessage);

  const handleSubmit = async (e) => {

    e.preventDefault();

    if(isSubmitting || submitStage !== "idle"){
      return;
    }

    if(!photos.length && !isEditing){
      setPhotoError("Add a photo to save your memory.");
      chooseRef.current?.focus();
      return;
    }

    if(!title.trim() || isReservedMemoryTitle(title)){
      setMessage("Choose another title for your memory.");
      e.currentTarget.elements.namedItem("title").focus();
      return;
    }

    const description = readStory(editorRef.current);
    setIsSubmitting(true);
    setSubmitStage("loading");
    setSuccessImage(photos[0]?.src || "");
    setMessage(images.length ? "Optimizing images..." : "");

    try{

      const formData = new FormData();

      formData.append("title",title.trim());
      formData.append("description",description);
      formData.append("date",date);
      formData.append("category",category);
      if(folderId){ formData.append("albumId",folderId); }
      formData.append("reminderDate",reminderDate);

      if(isEditing){
        formData.append("retainedImages", JSON.stringify(existing.map(photo=>photo.image)));
        formData.append("retainedThumbnails", JSON.stringify(existing.map(photo=>photo.thumbnail).filter(Boolean)));
      }

      const optimizedImages = await optimizeImages(images);
      const fullImages = optimizedImages.map(({full})=>full);
      const thumbnailImages = optimizedImages.map(({thumbnail})=>thumbnail);
      const optimizedValidationMessage = validateImages(fullImages);

      if(optimizedValidationMessage){
        setMessage(optimizedValidationMessage);
        setSubmitStage("error");
        setTimeout(()=>setSubmitStage("idle"), 650);
        setIsSubmitting(false);
        return;
      }

      fullImages.forEach((image)=>{
        formData.append("images",image);
      });

      thumbnailImages.forEach((image)=>{
        formData.append("thumbnails",image);
      });

      if(isEditing){

        const res = await updateMemory(editingMemory._id,formData);
        const updatedMemory = {
          ...editingMemory,
          ...res.data,
          image:res.data.image || "",
          images:Array.isArray(res.data.images) ? res.data.images : (editingMemory.images || []),
          thumbnails:Array.isArray(res.data.thumbnails) ? res.data.thumbnails : (editingMemory.thumbnails || [])
        };

        if(existing.length){ setSuccessImage(getMemoryImageUrl(updatedMemory, "cards", 0)); }
        playAppSound("update");
        setSubmitStage("success");

        setTimeout(()=>{
          if(fromDetails){ navigate(-1); return; }
          navigate(returnTo, {
            replace:true,
            state: editingMemory.returnToPreview ? {previewMemory:updatedMemory} : null
          });
        }, prefersReducedMotion ? 450 : 1300);

        return;

      } else {

        const res = await addMemory(formData);

        playAppSound("create");
        setSubmitStage("success");

        setTimeout(()=>{
          navigate("/timeline", {
            state:res.data?._id ? {highlightMemoryId:res.data._id} : null
          });
        }, prefersReducedMotion ? 450 : 1500);

        return;

      }

    }
    catch(err){

      console.error(err);
      setMessage(getUploadErrorMessage(err));
      setSubmitStage("error");
      setTimeout(()=>setSubmitStage("idle"), 700);
      setIsSubmitting(false);

    }

  };

  const goBack = ()=>fromDetails ? navigate(-1) : navigate(returnTo, {replace:true});
  const backLabel = fromDetails ? "Back to memory" : returnTo === "/timeline" ? "Back to timeline" : "Back to album";
  const complete = submitStage === "success";

  return (
    <PageTransition>
      <JournalPage settings={settings} darkMode={darkMode} className="composer">
        <JournalBackHeader darkMode={darkMode} onToggleTheme={onToggleTheme}
          disabled={isSubmitting} onBack={goBack} label={backLabel} />

        <JournalTitle>{isEditing ? "Edit " : "Add a "}<em>memory</em></JournalTitle>

        <form aria-label={isEditing ? "Edit memory" : "Add a memory"} onSubmit={handleSubmit}
          aria-busy={isSubmitting} className="composer-form" data-stage={submitStage}>
          <fieldset className="composer-spread" disabled={isSubmitting}>
            <MemoryPhotos title={title} date={date} category={category} photos={photos}
              onAdd={addPhotos} onRemove={removePhoto} onClear={clearNewPhotos}
              limit={MAX_MEMORY_IMAGES} maxSize={MAX_IMAGE_MB} disabled={isSubmitting}
              error={photoError} chooseRef={chooseRef} />

            <div className="composer-panel">
              <label className="composer-field full-field">
                <span>Title</span>
                <input type="text" name="title" required value={title} placeholder="Give your memory a title"
                  onChange={event=>setTitle(event.target.value)} />
              </label>

              <MemoryStory editorRef={editorRef} initialContent={editingMemory?.description || ""}
                disabled={isSubmitting} />

              <DateField label="Memory date" value={date} onChange={setDate} required />
              <DateField label="Reminder" value={reminderDate} onChange={setReminderDate} />

              <label className="composer-field">
                <span>Category</span>
                <span className="composer-control">
                  <Tag />
                  <select value={category} name="category" required onChange={event=>setCategory(event.target.value)}>
                    {categories.map(item=><option key={item} value={item}>{item}</option>)}
                  </select>
                  <ChevronDown />
                </span>
              </label>
              <label className="composer-field">
                <span>Add to folder</span>
                <span className="composer-control">
                  <FolderOpen />
                  <select name="folder" value={folderId} disabled={folderStatus === "loading" || folderStatus === "hidden"}
                    onChange={event=>{
                      const value = event.target.value;
                      if(value === "new"){ setCreatingFolder(true); }
                      else if(value === "retry"){ setFolderStatus("loading"); }
                      else{ setFolderId(value); }
                    }}>
                    <option value="">{folderPlaceholder}</option>
                    {currentFolders.length > 1 && currentFolders.map(folder=>(
                      <option disabled key={folder._id} value={folder._id}>✓ {folder.name}</option>
                    ))}
                    {availableFolders.map(folder=>(
                      <option key={folder._id} value={folder._id}>{folder.name}</option>
                    ))}
                    {folderStatus === "error" && <option value="retry">Retry loading folders</option>}
                    <option value="new">+ New folder</option>
                  </select>
                  <ChevronDown />
                </span>
              </label>
              <SubmitButtonMorph label={isEditing ? "Save changes" : "Save memory"}
                state={submitStage} disabled={isSubmitting || submitStage !== "idle"} />
            </div>
          </fieldset>
        </form>

        {message && !complete && <div className="toast" role="status">{message}</div>}
        {complete && (
          <div className="composer-success" role="status">
            <SuccessCardAnimation mode={isEditing ? "update" : "create"}
              title={title.trim()} imageUrl={successImage} visible />
            <span className="sr-only">{isEditing ? "Memory updated!" : "Memory added!"}</span>
          </div>
        )}
      </JournalPage>

      {creatingFolder && (
        <AlbumEditorDialog folderMode onClose={()=>setCreatingFolder(false)}
          onSaved={folder=>{
            setFolders(current=>[folder, ...current]);
            setFolderId(folder._id);
          }} />
      )}
    </PageTransition>
  );
}

export default AddMemory;

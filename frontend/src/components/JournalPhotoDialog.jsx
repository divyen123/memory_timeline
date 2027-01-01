import { Eye, LockKeyhole, RotateCcw, Trash2 } from "lucide-react";
import { getMemoryImageUrl } from "../services/api";
import MemoryViewer from "./MemoryViewer";
import SmartImage from "./SmartImage";
import "./JournalPhotoDialog.css";

function StackPhoto({item}){
  const src = !item.private && (getMemoryImageUrl(item, "cards") || getMemoryImageUrl(item, "thumbnails"));
  if(src){ return <SmartImage src={src} loading="eager" alt="" detectFaces={false}/>; }
  return (
    <span className="journal-monogram" aria-hidden="true">
      {item.private ? <LockKeyhole /> : Array.from(item.title || "M")[0]}
    </span>
  );
}

export function JournalStack({targets}){
  return (
    <div className="journal-stack" aria-hidden="true">
      {targets.slice(0,3).map(item=>(
        <span key={item._id}><StackPhoto item={item} /></span>
      ))}
    </div>
  );
}

export function JournalPhotoDialog({item, recovery, badge, story, onClose, onRequest, children}){
  const restore = recovery === "restore";
  return (
    <MemoryViewer memory={item} onClose={onClose} badge={badge} story={story}
      renderFooter={()=><>
        {children}
        <div className="mv-primary mv-recovery">
          <button type="button" onClick={()=>onRequest(recovery, [item])}>
            {restore ? <><RotateCcw/>Restore</> : <><Eye/>Unhide</>}
          </button>
          <button type="button" className="mv-delete" title="Delete permanently"
            aria-label={restore ? "Delete" : "Delete permanently"} onClick={()=>onRequest("delete", [item])}>
            <Trash2/>Delete
          </button>
        </div>
      </>}/>
  );
}

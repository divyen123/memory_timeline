import { Images } from "lucide-react";
import { getMemoryImageUrl } from "../services/api";
import { defaultColor, folderInk, imageLabel } from "./albumAppearance";
import Folder from "./Folder";
import SmartImage from "./SmartImage";

export function MemoryCover({memory, index = 0}) {
  const src = memory && getMemoryImageUrl(memory, "cards", index);
  return src ? <SmartImage src={src} alt="" detectFaces={false} /> : <span className="album-cover-placeholder" aria-hidden="true"><Images /></span>;
}

export function FolderArtwork({album, color, scale}) {
  return (
    <Folder compact decorative color={color} size={scale} intro={false} tilt={0.25}
      draggable={false} zoomOnClick={false}
      frontContent={
        <span className="album-folder-caption">
          <strong>{album.name}</strong>
          {album.imageCount != null && <span>{imageLabel(album.imageCount)}</span>}
        </span>
      }>
      <div className="album-folder-photo">
        {album.cover && <MemoryCover memory={album.cover} index={album.coverImageIndex} />}
      </div>
      <div className="album-folder-paper" />
    </Folder>
  );
}

export function FolderPreview({album, color, compact = false}) {
  const scale = compact ? 0.52 : 0.8;
  const name = album.name.trim() || "New album";
  return (
    <div className="album-color-preview" style={{width:224 * scale, "--album-ink":folderInk(color)}}
      role="img" aria-label={`Folder preview, ${name}`}>
      <FolderArtwork album={{...album, name}} scale={scale} color={color} />
    </div>
  );
}

export function AlbumCounts({album}){
  return (
    <span className="album-counts">
      <span>{album.count} {album.count === 1 ? "memory" : "memories"}</span>
      {album.imageCount != null && <span>{imageLabel(album.imageCount)}</span>}
    </span>
  );
}

export function AlbumJacket({album, color = album.color ?? defaultColor(album)}){
  return (
    <span className="album-jacket" style={{"--cover-color":color, "--cover-ink":folderInk(color)}}>
      <span className="album-leaves" aria-hidden="true">
        <span className="album-pocket" />
        <span className="album-sheet" />
        <span className="album-print">
          <MemoryCover memory={album.cover} index={album.coverImageIndex} />
        </span>
      </span>
      <span className="album-flap">
        <span className="album-name">{album.name}</span>
        <AlbumCounts album={album} />
      </span>
    </span>
  );
}

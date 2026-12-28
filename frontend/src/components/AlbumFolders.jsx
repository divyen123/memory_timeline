import { memo, useLayoutEffect, useRef, useState } from "react";
import { AlbumMenu, AlbumMenuTrigger } from "./AlbumMenu";
import { Link } from "react-router-dom";
import { FolderArtwork } from "./AlbumArtwork";
import { defaultColor, folderInk, imageLabel } from "./albumAppearance";

const AlbumFolder = memo(function AlbumFolder({album, scale, expanded, setMenu}) {
  const {name, imageCount, _id} = album;
  const color = album.color ?? defaultColor(album);
  return (
    <article className="album-folder" style={{"--album-ink":folderInk(color)}}>
      <AlbumMenuTrigger album={album} expanded={expanded} setMenu={setMenu}>
        {({button, ...handlers})=>(
          <>
            <Link to={`/albums/${_id}`} className="album-folder-link" draggable={false} title={name}
              aria-label={imageCount == null ? name : `${name}, ${imageLabel(imageCount)}`} {...handlers}>
              <FolderArtwork album={album} color={color} scale={scale} />
            </Link>
            {button}
          </>
        )}
      </AlbumMenuTrigger>
    </article>
  );
});

export default function AlbumFolders({albums, onAction}) {
  const grid = useRef(null);
  const [scale, setScale] = useState(0.8);
  const [menu, setMenu] = useState(null);
  const firstId = albums[0]?._id;
  useLayoutEffect(()=>{
    // The grid has equal columns. Only one folder needs to be measured.
    const first = grid.current.firstElementChild;
    if(!first){ return; }
    const measure = ()=>setScale(first.getBoundingClientRect().width / 224);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(first);
    return ()=>observer.disconnect();
  }, [firstId]);
  return (
    <div ref={grid} className="album-folders">
      {albums.map(album=>(
        <AlbumFolder key={album._id} album={album} scale={scale}
          expanded={menu?.album._id === album._id} setMenu={setMenu} />
      ))}
      {menu && <AlbumMenu menu={menu} onClose={setMenu} onAction={onAction} />}
    </div>
  );
}

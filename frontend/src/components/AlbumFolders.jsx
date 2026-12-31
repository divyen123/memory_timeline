import { memo, useState } from "react";
import { Link } from "react-router-dom";
import { AlbumMenu, AlbumMenuTrigger } from "./AlbumMenu";
import { AlbumJacket } from "./AlbumArtwork";
import { defaultColor, folderInk } from "./albumAppearance";

const AlbumFolder = memo(function AlbumFolder({album, expanded, setMenu}) {
  const color = album.color ?? defaultColor(album);
  return (
    <article className="album-folder" style={{"--cover-ink":folderInk(color)}}>
      <AlbumMenuTrigger album={album} expanded={expanded} setMenu={setMenu}>
        {({button, ...handlers})=>(
          <>
            <Link to={"/albums/" + album._id} className="album-folder-link"
              draggable={false} title={album.name} {...handlers}>
              <AlbumJacket album={album} color={color} />
            </Link>
            {button}
          </>
        )}
      </AlbumMenuTrigger>
    </article>
  );
});

export default function AlbumFolders({albums, onAction, view}) {
  const [menu, setMenu] = useState(null);
  return (
    <div className="album-folders" data-view={view}>
      {albums.map(album=>(
        <AlbumFolder key={album._id} album={album}
          expanded={menu?.album._id === album._id} setMenu={setMenu} />
      ))}
      {menu && <AlbumMenu menu={menu} onClose={setMenu} onAction={onAction} />}
    </div>
  );
}

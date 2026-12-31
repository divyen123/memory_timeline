import { ArrowDownWideNarrow, ArrowLeft, ChevronDown, FolderOpen, Heart, Images, LogOut, Moon, Settings, Sun, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { defaultSettings } from "../settings";
import { folderInk as contrastInk } from "./albumAppearance";
import "../pages/MemoryTimeline.css";

export function JournalPage({settings, darkMode, className = "", children}){
  const palette = darkMode ? "dark" : "light";
  const defaultSky = settings.animationBackgroundTheme === "static" &&
    ["Start","Middle","End"].every(stop=>settings[palette + "Gradient" + stop] === defaultSettings[palette + "Gradient" + stop]);

  const accent = settings.buttonBackgroundColor || defaultSettings.buttonBackgroundColor;
  return (
    <main className={("journal-page " + className).trim()} data-sky={defaultSky}
      data-custom-accent={accent !== defaultSettings.buttonBackgroundColor}
      style={{"--journal-custom-ink":contrastInk(accent)}}>
      {children}
    </main>
  );
}

export function JournalLogo({disabled}){
  const navigate = useNavigate();
  return (
    <button className="journal-logo" type="button" onClick={()=>navigate("/about")}
      disabled={disabled} aria-label="Open About Memory Timeline" title="About Memory Timeline">
      <Heart aria-hidden="true" />Memory <em>Timeline</em>
    </button>
  );
}

export function ThemeButton({darkMode, onToggleTheme}){
  if(!onToggleTheme){ return null; }
  const label = darkMode ? "Use light theme" : "Use dark theme";
  return (
    <button type="button" onClick={onToggleTheme} title={label} aria-label={label}>
      {darkMode ? <Sun /> : <Moon />}
    </button>
  );
}

export function JournalBackHeader({darkMode, onToggleTheme, disabled, onBack, label}){
  return (
    <header className="journal-header journal-compact">
      <JournalLogo disabled={disabled} />
      <div className="journal-back-nav">
        <div className="journal-account">
          <ThemeButton darkMode={darkMode} onToggleTheme={onToggleTheme} />
        </div>
        <button type="button" className="journal-back" disabled={disabled}
          onClick={onBack} title={label} aria-label={label}>
          <ArrowLeft /><span>{label}</span>
        </button>
      </div>
    </header>
  );
}

export function JournalTitle({children}){
  return (
    <h1 className="journal-title">
      <i aria-hidden="true" />
      <span>{children}</span>
      <i aria-hidden="true" />
    </h1>
  );
}

export function LibrarySort({label, value, onChange, children}){
  return (
    <div className="journal-sort">
      <ArrowDownWideNarrow />
      <select value={value} aria-label={label} onChange={event=>onChange(event.target.value)}>
        {children}
      </select>
      <ChevronDown />
    </div>
  );
}

export function LibraryHeader({active, onMemories, onFavorites, onAlbums, darkMode, onToggleTheme, onLogout, children}){
  const navigate = useNavigate();
  return (
    <header className="journal-header">
      <JournalLogo />
      <nav className="journal-tabs" aria-label="Your library">
        <button type="button" aria-pressed={active === "memories"} title="Back to timeline"
          onClick={onMemories || (()=>navigate("/timeline"))}>
          <Images />Memories
        </button>
        <button type="button" aria-pressed={active === "favorites"}
          onClick={onFavorites || (()=>navigate("/timeline", {state:{favorites:true}}))}>
          <Heart />Favorites
        </button>
        <button type="button" aria-pressed={active === "albums"} onClick={onAlbums || (()=>navigate("/albums"))}>
          <FolderOpen />Albums
        </button>
        <button type="button" aria-pressed={active === "trash"} onClick={()=>navigate("/trash")}><Trash2 />Trash</button>
      </nav>
      <div className="journal-account">
        {children}
        <ThemeButton darkMode={darkMode} onToggleTheme={onToggleTheme} />
        <button type="button" title="Settings" aria-label="Settings"
          aria-current={active === "settings" ? "page" : undefined} onClick={()=>navigate("/profile")}>
          <Settings />
        </button>
        {onLogout && (
          <button type="button" onClick={onLogout} title="Log out" aria-label="Log out">
            <LogOut />
          </button>
        )}
      </div>
    </header>
  );
}

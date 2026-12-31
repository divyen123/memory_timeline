import { memoryTheme } from "../animationTheme";
import PhotoTimeline from "./PhotoTimeline";
import "./AuthStage.css";

export function AuthEmblem(){
  return (
    <div className="auth-emblem" aria-hidden="true">
      <i />
      <svg viewBox="0 0 100 100">
        <defs>
          <linearGradient id="auth-heart" x2="1" y2="1">
            <stop stopColor="#ddceff" />
            <stop offset="1" stopColor="#ffa4ce" />
          </linearGradient>
        </defs>
        <path d="M50 86 C42 78 8 57 8 32 C8 9 37 2 50 25 C63 2 92 9 92 32 C92 57 58 78 50 86Z"
          fill="#f2bbff12" stroke="url(#auth-heart)" strokeWidth="6" strokeLinejoin="round" />
      </svg>
      <i />
    </div>
  );
}

export default function AuthStage({children}){
  return (
    <main className="auth-stage">
      <div className="auth-brand">
        <header>
          <AuthEmblem />
          <h1>Memory <em>Timeline</em></h1>
          <p>{memoryTheme.tagline}</p>
        </header>
        <PhotoTimeline />
      </div>
      {children}
    </main>
  );
}

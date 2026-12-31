import React,{ useState,useEffect,useRef } from "react";
import { Routes,Route,useNavigate,useLocation } from "react-router-dom";

import Login from "./pages/Login";
import ForgotPassword from "./pages/ForgotPassword";
import AddMemory from "./pages/AddMemory";
import MemoryTimeline from "./pages/MemoryTimeline";
import Albums from "./pages/Albums";
import MemoryDetails from "./pages/MemoryDetails";
import Profile from "./pages/Profile";
import Trash from "./pages/Trash";
import HiddenImages from "./pages/HiddenImages";
import PublicShare from "./pages/PublicShare";
import About from "./pages/About";
import StartupScreen from "./pages/StartupScreen";
import ProtectedRoute from "./components/ProtectedRoute";
import StartupGate from "./components/StartupGate";
import ReminderWidget from "./components/ReminderWidget";
import AnimatedBackground from "./components/AnimatedBackground";
import ClickSpark from "./components/ClickSpark";
import useGpuLoad from "./components/useGpuLoad";
import useModalInteractionLock from "./components/useModalInteractionLock";
import useKeyboardShortcuts from "./components/useKeyboardShortcuts";
import KeyboardShortcutsDialog from "./components/KeyboardShortcutsDialog";
import { getAppearanceSettings, logoutUser, updateAppearanceSettings } from "./services/api";
import { reconcilePushSubscription, unsubscribeFromPushNotifications } from "./pushNotifications";
import {
  AUTH_UPDATED_EVENT,
  clearAuthenticatedUser,
  getAuthenticatedUserId
} from "./auth";
import {
  getDeviceProfile,
  loadSettings,
  saveSettings,
  SETTINGS_PREVIEW_EVENT,
  SETTINGS_UPDATED_EVENT
} from "./settings";
import { syncInstalledAppThemeColor } from "./installedAppTheme";
import {
  clearPendingStartupSetting,
  getPendingStartupSetting,
  resolveStartupSetting
} from "./startupPrivacy";

import "./App.css";
import "./components/timelineCardPhotos.css";
import "./components/modalPresentation.css";

const FONT_SIZE_MAP = {
  small:"14px",
  normal:"16px",
  large:"18px",
  extra:"20px"
};

const FONT_FAMILY_MAP = {
  normal:"'Segoe UI', Arial, sans-serif",
  modern:"Arial, Helvetica, sans-serif",
  rounded:"'Trebuchet MS', 'Segoe UI', sans-serif",
  classic:"Georgia, 'Times New Roman', serif",
  mono:"Consolas, 'Courier New', monospace",
  handwritten:"'Comic Sans MS', 'Segoe Print', cursive",
  italic:"'Segoe UI', Arial, sans-serif"
};

const isPureWhiteColor = (color) => String(color || "").trim().toLowerCase() === "#ffffff";

const hexToRgbString = (color, fallback = "22, 23, 42") => {
  const value = String(color || "").replace("#", "").trim();
  const normalized = /^[0-9a-f]{3}$/i.test(value)
    ? value.split("").map((character)=>character + character).join("")
    : value;

  if(!/^[0-9a-f]{6}$/i.test(normalized)){
    return fallback;
  }

  return [0, 2, 4]
    .map((start)=>parseInt(normalized.slice(start, start + 2), 16))
    .join(", ");
};

function App(){

  useModalInteractionLock();

  const [deviceProfile,setDeviceProfile] = useState(()=>getDeviceProfile());
  const [settings,setSettings] = useState(()=>loadSettings(deviceProfile));
  const [hiddenSettingsStatus,setHiddenSettingsStatus] = useState("loading");
  const [settingsRetry,setSettingsRetry] = useState(0);
  const [showLogoutConfirm,setShowLogoutConfirm] = useState(false);
  const [loggingOut,setLoggingOut] = useState(false);
  const [showShortcuts,setShowShortcuts] = useState(false);
  const navigationChordTime = useRef(0);
  const [authenticatedUserId,setAuthenticatedUserId] = useState(()=>getAuthenticatedUserId());
  const [startup,setStartup] = useState(null);
  const [revealingTimeline,setRevealingTimeline] = useState(false);
  const startupStatus = startup?.userId === authenticatedUserId ? startup.status : "checking";
  const gpu = useGpuLoad(authenticatedUserId, deviceProfile);
  const logoutCancelRef = useRef(null);
  const previousAuthenticatedUserIdRef = useRef(authenticatedUserId);
  const darkMode = settings.defaultTheme === "dark";
  const animationBackgroundTheme = settings.animationBackgroundTheme || "static";
  const isStaticBackgroundTheme = animationBackgroundTheme === "static";

  const navigate = useNavigate();
  const location = useLocation();
  const isAlbumsPage = location.pathname === "/albums" || location.pathname.startsWith("/albums/");
  const showTopButtons = (isAlbumsPage || ["/timeline", "/trash", "/hide-image", "/profile"].includes(location.pathname)) && startupStatus === "open";
  const showLogout = authenticatedUserId && showTopButtons;
  const authPages = ["/", "/forgot-password"];
  const isAuthPage = authPages.includes(location.pathname);
  const isPublicSharePage = location.pathname.startsWith("/share/");
  const isStartupPage = location.pathname === "/welcome" ||
    (location.pathname === "/about" && location.state?.fromStartup === true);
  const showSharedReminder = !isAuthPage && !isPublicSharePage && !isAlbumsPage &&
    !["/timeline", "/about", "/hide-image"].includes(location.pathname);
  const sparkColor = darkMode ? "#fff7fb" : (settings.buttonBackgroundColor || "#ff4b7d");

  useKeyboardShortcuts(event=>{
    if(event.ctrlKey || event.metaKey || event.altKey || event.repeat){ return; }
    const key = event.key.toLowerCase();
    if(key === "g" && !event.shiftKey){ navigationChordTime.current = Date.now(); return; }
    const isNavigationChord = !event.shiftKey && Date.now() - navigationChordTime.current < 1500;
    navigationChordTime.current = 0;
    if(isNavigationChord && (key === "h" || key === "i")){
      event.preventDefault();
      navigate(key === "h" ? "/timeline" : "/hide-image");
    }else if(event.key === "?"){
      event.preventDefault();
      setShowShortcuts(true);
    }else if(key === "n" && !event.shiftKey && location.pathname !== "/add"){
      event.preventDefault();
      navigate("/add");
    }
  }, Boolean(authenticatedUserId) && startupStatus === "open" && !isAuthPage && !isPublicSharePage && !isStartupPage, true);

  useEffect(()=>{

    if(darkMode){
      document.body.classList.add("dark");
      document.body.classList.remove("light");
    }
    else{
      document.body.classList.add("light");
      document.body.classList.remove("dark");
    }

    document.body.classList.remove("card-size-small", "card-size-medium", "card-size-large");
    document.body.classList.add(`card-size-${settings.cardSize || "medium"}`);
    document.body.classList.remove("tile-card-shape-square", "tile-card-shape-circle");
    document.body.classList.add(`tile-card-shape-${settings.tileCardShape || "square"}`);
    document.body.classList.toggle("glass-containers-off", !settings.containerGlass);
    document.body.classList.toggle("button-glass-on", Boolean(settings.buttonGlass));
    document.body.classList.toggle("memory-hover-off", !settings.hoverEnabled);
    document.body.classList.toggle("timeline-card-blur", Boolean(settings.timelineCardBlur));
    document.body.classList.toggle("pure-white-theme", isStaticBackgroundTheme && !darkMode && isPureWhiteColor(settings.lightGradientStart) && isPureWhiteColor(settings.lightGradientMiddle) && isPureWhiteColor(settings.lightGradientEnd));
    document.body.classList.toggle("animated-background-theme", !isStaticBackgroundTheme && !isAuthPage);
    document.body.classList.toggle("top-actions-left", settings.topButtonsPosition === "left");
    document.body.classList.remove("top-icons-box", "top-icons-circle", "top-icons-soft", "top-icons-minimal");
    document.body.classList.add(`top-icons-${settings.topButtonsIconStyle || "circle"}`);
    document.body.classList.remove("toolbar-icons-box", "toolbar-icons-circle", "toolbar-icons-separate", "toolbar-icons-pill", "toolbar-icons-soft", "toolbar-icons-minimal");
    document.body.classList.add(`toolbar-icons-${settings.toolbarIconStyle || "box"}`);
    document.documentElement.style.setProperty("--app-font-size", FONT_SIZE_MAP[settings.fontSize] || FONT_SIZE_MAP.normal);
    document.documentElement.style.setProperty("--app-font-delta", {
      small:"-2px",
      normal:"0px",
      large:"2px",
      extra:"4px"
    }[settings.fontSize] || "0px");
    document.documentElement.style.setProperty("--app-font-weight", settings.fontWeight || "normal");
    document.documentElement.style.setProperty("--app-font-family", FONT_FAMILY_MAP[settings.fontStyle] || FONT_FAMILY_MAP.normal);
    document.documentElement.style.setProperty("--app-font-style", settings.fontStyle === "italic" ? "italic" : "normal");
    document.documentElement.style.setProperty("--top-action-size", `${settings.topButtonsSize || 50}px`);
    const toolbarIconSize = settings.toolbarIconSize || 24;
    const toolbarButtonSize = Math.min(76, Math.max(38, Math.round(toolbarIconSize * 2.25)));
    const toolbarStretch = settings.toolbarButtonStretch ?? 1;
    const toolbarControlGap = Math.min(18, Math.max(8, Math.round(12 * toolbarStretch)));
    const toolbarWideControlGap = Math.min(22, Math.max(9, Math.round(14 * toolbarStretch)));
    document.documentElement.style.setProperty("--toolbar-icon-font-size", `${toolbarIconSize}px`);
    document.documentElement.style.setProperty("--toolbar-button-size", `${toolbarButtonSize}px`);
    document.documentElement.style.setProperty("--toolbar-button-stretch", toolbarStretch);
    document.documentElement.style.setProperty("--toolbar-control-gap", `${toolbarControlGap}px`);
    document.documentElement.style.setProperty("--toolbar-wide-control-gap", `${toolbarWideControlGap}px`);
    document.documentElement.style.setProperty("--memory-card-radius", `${settings.cardBorderRadius ?? 16}px`);
    document.documentElement.style.setProperty("--button-bg-color", settings.buttonBackgroundColor || "#ff4b7d");
    document.documentElement.style.setProperty("--container-glass-alpha", settings.containerGlassAlpha ?? 0.12);
    document.documentElement.style.setProperty("--button-glass-alpha", settings.buttonGlassAlpha ?? 0.18);
    document.documentElement.style.setProperty("--memory-hover-scale", settings.hoverScale ?? 1.05);
    document.documentElement.style.setProperty("--light-gradient-start", settings.lightGradientStart || "#ff7ac6");
    document.documentElement.style.setProperty("--light-gradient-middle", settings.lightGradientMiddle || "#c45cff");
    document.documentElement.style.setProperty("--light-gradient-end", settings.lightGradientEnd || "#7a8cff");
    document.documentElement.style.setProperty("--dark-gradient-start", settings.darkGradientStart || "#0f172a");
    document.documentElement.style.setProperty("--dark-gradient-middle", settings.darkGradientMiddle || "#1e1b4b");
    document.documentElement.style.setProperty("--dark-gradient-end", settings.darkGradientEnd || "#020617");
    const activeGradientMiddle = darkMode
      ? (settings.darkGradientMiddle || "#1e1b4b")
      : (settings.lightGradientMiddle || "#c45cff");
    const activeGradientEnd = darkMode
      ? (settings.darkGradientStart || "#0f172a")
      : (settings.lightGradientEnd || "#7a8cff");
    const containerGlassRgb = !isStaticBackgroundTheme && !isAuthPage
      ? "22, 23, 42"
      : hexToRgbString(activeGradientMiddle, darkMode ? "30, 27, 75" : "196, 92, 255");
    document.documentElement.style.setProperty("--container-glass-rgb", containerGlassRgb);
    document.documentElement.style.setProperty(
      "--scrollbar-thumb-color",
      darkMode
        ? `color-mix(in srgb, ${activeGradientMiddle} 74%, white)`
        : `color-mix(in srgb, ${activeGradientMiddle} 78%, #1a1a2e)`
    );
    document.documentElement.style.setProperty(
      "--scrollbar-thumb-hover-color",
      darkMode
        ? `color-mix(in srgb, ${activeGradientEnd} 68%, white)`
        : `color-mix(in srgb, ${activeGradientEnd} 82%, #1a1a2e)`
    );
    syncInstalledAppThemeColor(settings);

  },[darkMode, settings, isStaticBackgroundTheme, isAuthPage]);

  useEffect(()=>{
    const handleAuthUpdated = (event) => {
      setAuthenticatedUserId(event.detail?.userId || getAuthenticatedUserId());
      if(!event.detail?.userId){
        setStartup(null);
        setRevealingTimeline(false);
      }
    };

    window.addEventListener(AUTH_UPDATED_EVENT, handleAuthUpdated);

    return () => {
      window.removeEventListener(AUTH_UPDATED_EVENT, handleAuthUpdated);
    };
  },[]);

  useEffect(()=>{
    const previousUserId = previousAuthenticatedUserIdRef.current;
    previousAuthenticatedUserIdRef.current = authenticatedUserId;

    if(authenticatedUserId){
      void reconcilePushSubscription().catch(()=>{});
    }else if(previousUserId){
      void unsubscribeFromPushNotifications({notifyServer:false}).catch(()=>{});
    }
  },[authenticatedUserId]);


  useEffect(()=>{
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
  },[]);

  useEffect(()=>{
    const handleViewportChange = () => {
      const nextProfile = getDeviceProfile();

      if(nextProfile !== deviceProfile){
        setDeviceProfile(nextProfile);
        setSettings(loadSettings(nextProfile));
      }
    };

    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("orientationchange", handleViewportChange);

    return () => {
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("orientationchange", handleViewportChange);
    };
  },[deviceProfile]);

  useEffect(()=>{
    const localSettings = loadSettings(deviceProfile);

    if(!authenticatedUserId){
      return;
    }

    let active = true;

    getAppearanceSettings(deviceProfile)
      .then(async({data})=>{
        if(!active){
          return;
        }

        if(!data?.settings || typeof data.settings !== "object" || Array.isArray(data.settings)){
          throw new Error("Invalid settings response");
        }
        const remoteSettings = data.settings;
        const pending = getPendingStartupSetting(deviceProfile);
        const startupScreenEnabled = resolveStartupSetting(localSettings, remoteSettings, pending);
        setStartup(current=>current?.userId === authenticatedUserId ? current : {
          userId:authenticatedUserId,
          status:startupScreenEnabled ? "locked" : "open"
        });

        if(pending !== null){
          void updateAppearanceSettings(deviceProfile, {startupScreenEnabled:pending})
            .then(({data:updated})=>{
              if(updated.settings?.startupScreenEnabled === pending){
                clearPendingStartupSetting(deviceProfile, pending);
              }
            }).catch(()=>{});
        }

        if(Object.keys(remoteSettings).length === 0){
          const initialSettings = {...localSettings, startupScreenEnabled};
          await updateAppearanceSettings(deviceProfile, initialSettings);
          if(active){
            setSettings(saveSettings(initialSettings, deviceProfile));
          }
          return;
        }

        setSettings(saveSettings({
          ...localSettings,
          ...remoteSettings,
          startupScreenEnabled
        }, deviceProfile));
      })
      .then(()=>{
        if(active && location.pathname === "/hide-image"){ setHiddenSettingsStatus("ready"); }
      })
      .catch(()=>{
        // If settings cannot be verified, keep memory content behind the welcome screen.
        if(active){
          if(location.pathname === "/hide-image"){ setHiddenSettingsStatus("error"); }
          setStartup(current=>current?.userId === authenticatedUserId ? current : {
            userId:authenticatedUserId, status:"locked"
          });
        }
      });

    return ()=>{
      active = false;
      if(location.pathname === "/hide-image"){ setHiddenSettingsStatus("loading"); }
    };
  },[deviceProfile, location.pathname, authenticatedUserId, isAuthPage, settingsRetry]);

  useEffect(()=>{
    if(!revealingTimeline){ return undefined; }
    const timer = window.setTimeout(()=>setRevealingTimeline(false), 1600);
    return ()=>window.clearTimeout(timer);
  },[revealingTimeline]);

  const openStartupMemories = ()=>{
    setStartup({userId:authenticatedUserId, status:"open"});
    setRevealingTimeline(true);
    navigate("/timeline", {replace:true});
  };

  const toggleTheme = async() => {
    const nextSettings = saveSettings({
      ...settings,
      defaultTheme:darkMode ? "light" : "dark"
    }, deviceProfile);

    setSettings(nextSettings);

    if(authenticatedUserId){
      try{
        await updateAppearanceSettings(deviceProfile, nextSettings);
      }catch{
        // Keep the immediate local preference; authenticated navigation retries synchronization.
      }
    }
  };

  /* LOGOUT FUNCTION */

  const requestLogout = () => {
    if(loggingOut){
      return;
    }

    setShowLogoutConfirm(true);
  };

  const cancelLogout = () => {
    if(loggingOut){
      return;
    }

    setShowLogoutConfirm(false);
  };

  const handleLogout = () => {
    if(loggingOut){
      return;
    }

    setShowLogoutConfirm(false);
    setLoggingOut(true);

    window.setTimeout(async() => {
      try{
        await unsubscribeFromPushNotifications();
      }catch{
        // Logout must continue if browser subscription cleanup fails.
      }

      try{
        await logoutUser();
      }catch{
        // Local state is still cleared if the network is interrupted.
      }

      clearAuthenticatedUser();
      setSettings(loadSettings(deviceProfile));
      setLoggingOut(false);
      navigate("/");
    }, 900);

  };

  useEffect(()=>{
    if(!showLogoutConfirm){
      return undefined;
    }

    logoutCancelRef.current?.focus();

    const handleKeyDown = (event) => {
      if(event.key === "Escape"){
        setShowLogoutConfirm(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return ()=>{
      window.removeEventListener("keydown", handleKeyDown);
    };
  },[showLogoutConfirm]);

  return(

    <ClickSpark
      disabled={gpu.level !== "high"}
      sparkColor={sparkColor}
      sparkSize={12}
      sparkRadius={28}
      sparkCount={8}
      duration={360}
      easing="ease-out"
      extraScale={1.1}
    >
    <div className={`container ${isPublicSharePage ? "public-route-container" : ""} ${revealingTimeline ? "startup-revealing" : ""}`.trim()}>
      <div className="installed-app-titlebar" aria-hidden="true">
        {location.pathname !== "/welcome" && <img src="/memory-timeline-icon.svg" alt="" draggable="false" />}
        <span>Memory Timeline</span>
      </div>
      {!isAuthPage && <AnimatedBackground theme={animationBackgroundTheme} />}

      {showSharedReminder && !isStartupPage && startupStatus === "open" && <ReminderWidget showTrigger={false} />}
      {showLogoutConfirm && !loggingOut && (
        <div
          className="logout-confirm-overlay"
          data-modal-backdrop-close
          role="presentation"
          onClick={(event)=>{
            if(event.target === event.currentTarget){
              cancelLogout();
            }
          }}
        >
          <section
            className="logout-confirm-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-confirm-title"
            aria-describedby="logout-confirm-description"
          >
            <div className="logout-confirm-copy">
              <h2 id="logout-confirm-title">Log out of Memory Timeline?</h2>
              <span id="logout-confirm-description">
                You will return to the login page. Your memories and settings will remain safely stored.
              </span>
            </div>
            <div className="logout-confirm-actions">
              <button
                ref={logoutCancelRef}
                type="button"
                className="logout-cancel-btn"
                onClick={cancelLogout}
              >
                Cancel
              </button>
              <button
                type="button"
                className="logout-confirm-btn"
                onClick={handleLogout}
              >
                Logout
              </button>
            </div>
          </section>
        </div>
      )}
      {loggingOut && (
        <div className="logout-overlay" role="status" aria-live="polite">
          <div className="logout-card">
            <span className="logout-spinner" />
            <strong>Logging out...</strong>
          </div>
        </div>
      )}
      {showShortcuts && <KeyboardShortcutsDialog onClose={()=>setShowShortcuts(false)}/>}
      <Routes>

        <Route path="/" element={<Login />} />

        <Route path="/forgot-password" element={<ForgotPassword />} />

        <Route path="/share/:token" element={<PublicShare />} />

        <Route element={<ProtectedRoute><StartupGate status={startupStatus} /></ProtectedRoute>}>
          <Route path="/welcome" element={<StartupScreen onViewMemories={openStartupMemories} />} />
          <Route path="/add" element={<AddMemory settings={settings} darkMode={darkMode}
            onToggleTheme={isStaticBackgroundTheme ? toggleTheme : undefined} />} />
          <Route path="/timeline" element={<MemoryTimeline
            gpu={gpu} onShowShortcuts={()=>setShowShortcuts(true)} darkMode={darkMode}
            onToggleTheme={isStaticBackgroundTheme && showTopButtons ? toggleTheme : undefined}
            onLogout={showLogout ? requestLogout : undefined} />} />
          <Route path="/albums/:id?" element={<Albums settings={settings} darkMode={darkMode}
            onToggleTheme={isStaticBackgroundTheme && showTopButtons ? toggleTheme : undefined}
            onLogout={showLogout ? requestLogout : undefined} />} />
          <Route path="/about" element={<About />} />
          <Route path="/memory/:id" element={<MemoryDetails settings={settings} darkMode={darkMode}
            onToggleTheme={isStaticBackgroundTheme ? toggleTheme : undefined} />} />
          <Route path="/profile" element={<Profile key={authenticatedUserId + deviceProfile} device={deviceProfile}
            onLogout={showLogout ? requestLogout : undefined} />} />
          <Route path="/trash" element={<Trash settings={settings} darkMode={darkMode}
            onToggleTheme={isStaticBackgroundTheme && showTopButtons ? toggleTheme : undefined}
            onLogout={showLogout ? requestLogout : undefined} />} />
          <Route path="/hide-image" element={<HiddenImages key={authenticatedUserId + deviceProfile}
            settings={settings} status={hiddenSettingsStatus} deviceProfile={deviceProfile} darkMode={darkMode}
            onRetry={()=>setSettingsRetry(current=>current+1)}
            onToggleTheme={isStaticBackgroundTheme && showTopButtons && hiddenSettingsStatus === "ready" ? toggleTheme : undefined}
            onLogout={showLogout ? requestLogout : undefined} />} />
        </Route>

      </Routes>

    </div>
    </ClickSpark>
  );
}

export default App;


import { CalendarDays, ChevronDown, Columns2, LayoutGrid, Moon, Sparkles, Sun } from "lucide-react";
import { ANIMATED_BACKGROUND_OPTIONS } from "../../constants/animatedBackgroundOptions";
import { defaultSettings } from "../../settings";
import { getColorHue, hueToHex } from "../../profileColors";
import { Choice, Options, Slider, Toggle } from "./Controls";
import preview from "../../assets/about/lake.webp";

const palettes = {
  light:{"White":"#ffffff", "Grey":"#b8b8b8", "Dark grey":"#5f6368"},
  dark:{"Charcoal":"#2f333a", "Graphite":"#181a20", "Black":"#000000"}
};

function paletteKeys(theme){
  return ["Start","Middle","End"].map(stop=>theme + "Gradient" + stop);
}

function customSky(theme, settings){
  const keys = paletteKeys(theme);
  if(keys.every(key=>settings[key] === defaultSettings[key])){ return undefined; }
  return "linear-gradient(135deg," + keys.map(key=>settings[key]).join(",") + ")";
}

function Palette({theme, settings, change, mobile}){
  const light = theme === "light";
  const title = light ? "Light background" : "Dark background";
  const keys = paletteKeys(theme);
  const color = settings[keys[0]];
  const set = color=>change(Object.fromEntries(keys.map(key=>[key, color || defaultSettings[key]])));
  const original = !customSky(theme, settings);
  return (
    <div className="pf-field" role="group" aria-label={title}>
      <span>{title}</span>
      <div className="pf-swatches">
        <button type="button" className="pf-default" aria-label={"Restore default " + theme + " sky"}
          title="Twilight sky" aria-pressed={original} onClick={()=>set()}><Sparkles/></button>
        {Object.entries(palettes[theme]).map(([label, value])=>(
          <button type="button" key={value} title={label} style={{background:value}}
            aria-label={label + " background"} aria-pressed={color === value && !original} onClick={()=>set(value)}/>
        ))}
        <input type="color" aria-label={"Custom " + theme + " background"} value={color} onChange={e=>set(e.target.value)}/>
      </div>
      {!mobile && <input type="range" className="pf-hue" min={0} max={359} value={getColorHue(color)}
        aria-label={title + " color"} onChange={e=>set(light ? hueToHex(e.target.value,82,68) : hueToHex(e.target.value,48,13))}/>}
    </div>
  );
}

const sizes = {small:"Small", medium:"Medium", large:"Large"};
const icons = {soft:"Soft glass", minimal:"Minimal glow", circle:"Circle", box:"Fixed box"};
const views = [
  {id:"timeline", title:"Timeline", icon:Columns2},
  {id:"calendar", title:"Calendar", icon:CalendarDays},
  {id:"compact", title:"Tiles", icon:LayoutGrid}
];

function fields(settings, change){
  return key=>({value:settings[key], onChange:value=>change({[key]:value})});
}

export function Appearance({settings, change, mobile}){
  const field = fields(settings, change);
  const animated = settings.animationBackgroundTheme !== "static";
  return (
    <>
      <div className="pf-panel pf-stack">
        <div className="pf-heading"><h2>Appearance</h2><span>Live preview</span></div>
        <Options label="Default theme" {...field("defaultTheme")} disabled={animated} previews
          options={[
            {id:"light", title:"Light", icon:Sun, background:customSky("light",settings)},
            {id:"dark", title:"Dark", icon:Moon, background:customSky("dark",settings)}
          ]}/>
        <Choice label="Background" {...field("animationBackgroundTheme")}
          options={Object.fromEntries(ANIMATED_BACKGROUND_OPTIONS.map(item=>[item.value,item.label]))}/>
        {animated ? <p>Animated backgrounds use dark mode. Select the static theme to change colors.</p> : (
          <div className="pf-grid">
            {["light","dark"].map(theme=><Palette key={theme} {...{theme, settings, change, mobile}}/>)}
          </div>
        )}
      </div>

      <details className="pf-panel">
        <summary>Typography<ChevronDown/></summary>
        <div className="pf-grid">
          <Choice label="Font style" {...field("fontStyle")} options={{normal:"Default", modern:"Modern", rounded:"Rounded",
            classic:"Classic serif", mono:"Monospace", handwritten:"Handwritten", italic:"Italic"}}/>
          <Choice label="Font size" {...field("fontSize")} options={{small:"Small",normal:"Normal",large:"Large",extra:"Extra large"}}/>
          <Choice label="Font weight" {...field("fontWeight")} options={{normal:"Normal",600:"Semi bold",700:"Bold",800:"Extra bold"}}/>
        </div>
      </details>
      <details className="pf-panel">
        <summary>Glass &amp; buttons<ChevronDown/></summary>
        <div className="pf-grid">
          <Toggle label="Container glass effect" checked={settings.containerGlass} onChange={field("containerGlass").onChange}/>
          <Slider label="Container transparency" {...field("containerGlassAlpha")} min={0} max={1} step={.01} unit="%"
            disabled={!settings.containerGlass}/>
          <Toggle label="Button glass effect" checked={settings.buttonGlass} onChange={field("buttonGlass").onChange}/>
          <Slider label="Button transparency" {...field("buttonGlassAlpha")} min={.08} max={.55} step={.01} unit="%"/>
          <label className="pf-toggle">Button background color
            <input type="color" value={settings.buttonBackgroundColor} onChange={e=>change({buttonBackgroundColor:e.target.value})}/>
          </label>
        </div>
      </details>
      <details className="pf-panel">
        <summary>Navigation icons<ChevronDown/></summary>
        <div className="pf-grid">
          <Choice label="Top buttons placement" {...field("topButtonsPosition")} options={{right:"Right",left:"Left"}}/>
          <Choice label="Top buttons icon style" {...field("topButtonsIconStyle")} options={icons}/>
          {!mobile && <Slider label="Top buttons size" {...field("topButtonsSize")} min={42} max={78} step={2}/>}
          <Choice label="Timeline icons style" {...field("toolbarIconStyle")} options={{...icons, separate:"Separate",pill:"Rounded pill"}}/>
          <Slider label="Timeline icon size" {...field("toolbarIconSize")} min={16} max={34}/>
          <Slider label="Timeline icon stretch" {...field("toolbarButtonStretch")} min={.75} max={1.8} unit="×" step={.05}/>
        </div>
      </details>
    </>
  );
}

export function TimelinePreferences({settings, change, mobile}){
  const field = fields(settings, change);
  return (
    <div className="pf-panel pf-stack">
      <h2>Timeline</h2>
      <Options label="Default memory view" options={views} {...field("defaultMemoryView")}/>
      <div className="pf-card-studio">
        <div className="pf-sample" aria-hidden="true" data-circle={settings.defaultMemoryView === "compact" && settings.tileCardShape === "circle"}
          data-size={settings.cardSize}>
          <div><img alt="" src={preview}/></div>
          <span>Lake escape</span>
        </div>
        <div className="pf-stack">
          <Choice label="Memory card size" {...field("cardSize")} options={sizes}/>
          <Choice label="Tile card shape" {...field("tileCardShape")} options={{square:"Square",circle:"Circle"}}/>
          <Slider label="Memory card border radius" {...field("cardBorderRadius")} min={0} max={36}/>
        </div>
      </div>
      <Toggle label="Blur timeline card photos" checked={settings.timelineCardBlur} onChange={field("timelineCardBlur").onChange}/>
      {!mobile && <div className="pf-grid">
        <Toggle label="Enable memory hover" checked={settings.hoverEnabled} onChange={field("hoverEnabled").onChange}/>
        <Slider label="Hover size" {...field("hoverScale")} min={1} max={1.14} step={.01} unit="×" disabled={!settings.hoverEnabled}/>
      </div>}
    </div>
  );
}

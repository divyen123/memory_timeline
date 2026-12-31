import { defaultSettings } from "./settings.js";

// PIN and startup controls have their own authenticated flows. They never
// travel with ordinary preferences, including backups from older versions.
const keys = Object.keys(defaultSettings).filter(key=>!key.startsWith("hidePassword") && key !== "startupScreenEnabled");

export function preferencesOnly(settings){
  return Object.fromEntries(keys.filter(key=>Object.hasOwn(settings, key)).map(key=>[key, settings[key]]));
}

export function readBackup(data){
  const values = preferencesOnly(data.settings ?? data);
  if(!Object.keys(values).length){ throw new Error("No settings in backup"); }
  for(const [key,value] of Object.entries(values)){
    const fallback = defaultSettings[key];
    if(typeof value !== typeof fallback ||
       (typeof value === "number" && !Number.isFinite(value)) ||
       (typeof value === "string" && !(fallback.startsWith("#") ? /^#[\da-f]{6}$/i : /^[a-z0-9]+$/i).test(value))){
      throw new Error("Invalid setting");
    }
  }
  const reminders = Object.entries(data.reminderState || {}).filter(([key,value])=>
    key.startsWith("memory-reminder-") && typeof value === "string"
  );
  return {settings:{...preferencesOnly(defaultSettings), ...values}, reminders};
}

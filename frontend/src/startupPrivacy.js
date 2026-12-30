import { getSettingsStorageKey } from "./settings.js";

const pendingKey = profile => getSettingsStorageKey(profile) + ":startup-screen-pending";

export function getPendingStartupSetting(profile){
  const value = localStorage.getItem(pendingKey(profile));
  return value === "true" ? true : value === "false" ? false : null;
}

export function setPendingStartupSetting(profile, value){
  localStorage.setItem(pendingKey(profile), String(value));
}

export function clearPendingStartupSetting(profile, value){
  if(getPendingStartupSetting(profile) === value){
    localStorage.removeItem(pendingKey(profile));
  }
}

export function resolveStartupSetting(local, remote, pending = null){
  if(typeof pending === "boolean"){ return pending; }
  return typeof remote?.startupScreenEnabled === "boolean"
    ? remote.startupScreenEnabled
    : local?.startupScreenEnabled === true;
}

export function canOpenStartupRoute(status, pathname, fromStartup){
  if(status === "open"){ return true; }
  return status === "locked" && (pathname === "/welcome" || (pathname === "/about" && fromStartup === true));
}

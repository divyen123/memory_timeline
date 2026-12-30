import assert from "node:assert/strict";
import test from "node:test";
import {
  canOpenStartupRoute,
  clearPendingStartupSetting,
  getPendingStartupSetting,
  resolveStartupSetting,
  setPendingStartupSetting
} from "../src/startupPrivacy.js";
import { normalizeSettings } from "../src/settings.js";

test("startup is opt-in and pending preferences survive stale cloud settings", ()=>{
  assert.equal(normalizeSettings().startupScreenEnabled, false);
  assert.equal(normalizeSettings({startupScreenEnabled:"true"}).startupScreenEnabled, false);
  assert.equal(resolveStartupSetting({startupScreenEnabled:true}, {}), true);
  assert.equal(resolveStartupSetting({startupScreenEnabled:true}, {startupScreenEnabled:false}), false);
  assert.equal(resolveStartupSetting({}, {startupScreenEnabled:false}, true), true);
  assert.equal(resolveStartupSetting({}, {startupScreenEnabled:true}, false), false);
});

test("checking and locked startup block private routes until memories are opened", ()=>{
  for(const path of ["/timeline", "/albums", "/memory/123", "/profile", "/hide-image"]){
    assert.equal(canOpenStartupRoute("checking", path, false), false);
    assert.equal(canOpenStartupRoute("locked", path, false), false);
    assert.equal(canOpenStartupRoute("open", path, false), true);
  }
  assert.equal(canOpenStartupRoute("locked", "/welcome", false), true);
  assert.equal(canOpenStartupRoute("locked", "/about", true), true);
  assert.equal(canOpenStartupRoute("locked", "/about", false), false);
  assert.equal(canOpenStartupRoute("checking", "/welcome", false), false);
});

test("pending changes are scoped to the device profile and only cleared for the matching value", t=>{
  const previous = globalThis.localStorage;
  const values = new Map([["memory-app-user-id", "test-user"]]);
  globalThis.localStorage = {
    getItem:key=>values.get(key) ?? null,
    setItem:(key, value)=>values.set(key, value),
    removeItem:key=>values.delete(key)
  };
  t.after(()=>{
    if(previous === undefined){ delete globalThis.localStorage; }
    else{ globalThis.localStorage = previous; }
  });
  setPendingStartupSetting("desktop", true);
  assert.equal(getPendingStartupSetting("mobile"), null);
  setPendingStartupSetting("desktop", false);
  clearPendingStartupSetting("desktop", true);
  assert.equal(getPendingStartupSetting("desktop"), false);
  clearPendingStartupSetting("desktop", false);
  assert.equal(getPendingStartupSetting("desktop"), null);
});

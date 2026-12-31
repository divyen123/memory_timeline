import test from "node:test";
import assert from "node:assert/strict";
import { defaultSettings, normalizeSettings } from "../src/settings.js";
import { preferencesOnly, readBackup } from "../src/profilePreferences.js";

test("saving, resetting and exporting preferences leave security controls alone", ()=>{
  const preferences = preferencesOnly({
    ...defaultSettings, startupScreenEnabled:true, hidePasswordEnabled:true, hidePasswordValue:"1234",
    defaultTheme:"dark", reminderLeadDays:5, extra:"unknown"
  });
  assert.equal(preferences.defaultTheme, "dark");
  assert.equal(preferences.reminderLeadDays, 5);
  for(const key of ["hidePasswordValue","hidePasswordEnabled","hidePasswordType","startupScreenEnabled","extra"]){
    assert.equal(Object.hasOwn(preferences, key), false);
  }
});

test("restoring legacy backups imports preferences and reminder keys only", ()=>{
  const {settings, reminders} = readBackup({
    settings:{defaultTheme:"dark", hidePasswordValue:"1234", startupScreenEnabled:false},
    reminderState:{"memory-reminder-abc":"seen", "memory-app-user-id":"other", "memory-reminder-bad":{}}
  });
  assert.deepEqual(settings, {...preferencesOnly(defaultSettings), defaultTheme:"dark"});
  assert.deepEqual(reminders, [["memory-reminder-abc","seen"]]);
  assert.equal(readBackup({cardBorderRadius:0}).settings.cardBorderRadius, 0);
});

test("older profiles and backups keep button placement and style but drop the retired size", ()=>{
  const legacy = {topButtonsSize:78, topButtonsPosition:"left", topButtonsIconStyle:"soft"};
  for(const settings of [normalizeSettings(legacy), readBackup(legacy).settings]){
    assert.equal(Object.hasOwn(settings, "topButtonsSize"), false);
    assert.equal(settings.topButtonsPosition, "left");
    assert.equal(settings.topButtonsIconStyle, "soft");
  }
});

test("an invalid backup cannot silently reset the user's settings", ()=>{
  for(const data of [{}, [], {settings:{hidePasswordValue:"1234"}}, {settings:{buttonBackgroundColor:"bad"}}, {fontStyle:{}}, {cardSize:"bad value"}]){
    assert.throws(()=>readBackup(data));
  }
});

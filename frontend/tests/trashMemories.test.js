import assert from "node:assert/strict";
import test from "node:test";
import { matchTrash, timeLeft, trashItems } from "../src/trashMemories.js";

const deletedAt = "2026-03-01T09:30:00.000Z";
const now = Date.parse(deletedAt);
const day = 86400000;

test("Trash prefers explicit expiration and falls back to elapsed retention days", ()=>{
  const rows = [
    {deletedAt, trashExpiresAt:"2026-03-02T09:30:00.000Z"},
    {deletedAt, trashExpiresAt:"invalid"},
    {deletedAt:null},
    {deletedAt:"invalid", trashExpiresAt:null}
  ];
  const items = trashItems(rows, 10);
  assert.deepEqual(items.map(item=>item.expiresAt), [now + day, now + 10 * day, null, null]);
  assert.notEqual(items[0], rows[0]);
  assert.equal(rows[0].expiresAt, undefined);
});

test("hidden memories and the legacy reserved title expose only safe metadata", ()=>{
  const source = {_id:"test", deletedAt, images:["secret.jpg"], category:"Private", description:"Confidential"};
  const items = trashItems([
    {...source, hiddenAt:deletedAt, title:"Secret"},
    {...source, title:" App/Hide-Image/ "}
  ], 30);
  for(const item of items){
    assert.deepEqual(item, {_id:"test", title:"Hidden memory", private:true, deletedAt, expiresAt:now + 30 * day});
  }
  assert.deepEqual(matchTrash(items, "private"), []);
  assert.deepEqual(matchTrash(items, "secret"), []);
});

test("time left rounds up at each scale and handles missing and past deadlines", ()=>{
  for(const [remaining, label] of [
    [22 * day + 1, "23 days left"], [day, "1 day left"], [day / 2, "12 hr left"],
    [24 * 60000 + 1, "25 min left"], [60000, "1 min left"], [1, "<1 min left"],
    [0, "Due now"], [-1, "Due now"]
  ]){
    assert.equal(timeLeft(now + remaining, now), label);
  }
  assert.equal(timeLeft(null, now), "");
  assert.equal(timeLeft(NaN, now), "");
});

test("Trash filters literally and sorts copies with unknown dates last", ()=>{
  const rows = [
    {title:"Trip 10", category:"Friends", deletedAt:now, expiresAt:now + day},
    {title:"Trip 2", category:"Travel", deletedAt:now + 1, expiresAt:now + 2 * day},
    {title:"Art [1]", deletedAt:null, expiresAt:null}
  ];
  assert.deepEqual(matchTrash(rows, " TRIP "), [rows[1], rows[0]]);
  assert.deepEqual(matchTrash(rows, "frIeNds"), [rows[0]]);
  assert.deepEqual(matchTrash(rows, "[1]"), [rows[2]]);
  assert.deepEqual(matchTrash(rows, "", "name"), [rows[2], rows[1], rows[0]]);
  assert.deepEqual(matchTrash(rows, "", "expiry"), [rows[0], rows[1], rows[2]]);
  assert.deepEqual(matchTrash(rows, "", "recent"), [rows[1], rows[0], rows[2]]);
  assert.equal(rows[0].title, "Trip 10");
});

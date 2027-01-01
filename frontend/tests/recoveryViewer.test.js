import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

test("recovery viewers offer collection-specific actions and protect hidden Trash entries", async t=>{
  const server = await createServer({server:{middlewareMode:true}, appType:"custom"});
  t.after(()=>server.close());
  const {JournalPhotoDialog} = await server.ssrLoadModule("/src/components/JournalPhotoDialog.jsx");
  const {TrashPreview} = await server.ssrLoadModule("/src/components/TrashDialogs.jsx");
  const now = Date.UTC(2026, 0, 1);
  const item = {
    _id:"fixture", title:"Lake escape", category:"Travel", images:["lake.webp", "boat.webp"],
    deletedAt:new Date(now).toISOString(), expiresAt:now + 86400000
  };
  const hidden = renderToStaticMarkup(createElement(JournalPhotoDialog, {
    item, recovery:"unhide", badge:"Hidden images"
  }));
  const trash = renderToStaticMarkup(createElement(TrashPreview, {item, now}));
  for(const view of [hidden, trash]){
    assert.match(view, /aria-label="Open image"/);
    assert.match(view, /aria-label="Show photo 2"/);
    assert.match(view, /Delete permanently/);
    assert.doesNotMatch(view, /Edit memory|Add to albums|Download|Share/);
  }
  assert.match(hidden, /Unhide/);
  assert.match(trash, /Restore/);
  assert.match(trash, /1 day left/);
  assert.match(trash, /Permanent deletion/);

  const locked = renderToStaticMarkup(createElement(TrashPreview, {
    item:{...item, private:true, description:"Confidential"}, now
  }));
  assert.match(locked, /Hidden memory/);
  assert.match(locked, /Restore/);
  assert.doesNotMatch(locked, /<img|Lake escape|Travel|Confidential|Memory details|Open image/);
});

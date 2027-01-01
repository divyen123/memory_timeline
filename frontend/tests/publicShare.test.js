import assert from "node:assert/strict";
import test from "node:test";
import { publicMemories } from "../src/publicShare.js";
import { requiresAuthenticatedImageFetch } from "../src/services/api.js";

test("shared photos keep their order and use only the public link for media", ()=>{
  const memory = {
    _id:"first", title:"Lake escape", images:["boat.jpg", "lake.jpg"],
    thumbnails:["small-boat.jpg"], publicToken:"original-token"
  };
  const [item] = publicMemories({type:"memory", memory}, "link+token");
  assert.equal(item.images.length, 2);
  item.images.forEach((url, index)=>{
    assert.ok(url.endsWith(`/public/share/link%2Btoken/images/first/${index}/view`));
    assert.equal(requiresAuthenticatedImageFetch(url), false);
  });
  assert.equal(item.thumbnails, undefined);
  assert.equal(item.publicToken, undefined);
});

test("shared collections keep legacy photos and text stories, skipping hidden and trashed memories", ()=>{
  const memories = [
    {_id:"legacy", image:"trip.jpg"},
    {_id:"hidden", hiddenAt:"2026-02-01"},
    {_id:"trash", deletedAt:"2026-02-01"},
    {_id:"story", description:"A summer evening"}
  ];
  const items = publicMemories({type:"category", category:"Travel", memories}, "collection");
  assert.deepEqual(items.map(item=>item._id), ["legacy", "story"]);
  assert.equal(items[0].category, "Travel");
  assert.ok(items[0].images[0].endsWith("/public/share/collection/images/legacy/0/view"));
  assert.deepEqual(items[1].images, []);
  assert.equal(items[1].description, "A summer evening");
  assert.deepEqual(publicMemories({type:"memory", memory:memories[1]}, "hidden"), []);
});

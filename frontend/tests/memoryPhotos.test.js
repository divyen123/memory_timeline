import assert from "node:assert/strict";
import test from "node:test";
import { savedPhotos, validateImages } from "../src/memoryPhotos.js";

test("removing a saved photo keeps the original media and thumbnail indexes", ()=>{
  const photos = savedPhotos({
    _id:"album-photo",
    images:["beach", "lake", "fair"],
    thumbnails:["beach-small", "lake-small", "fair-small"]
  });
  const remaining = photos.slice(1);
  assert.equal(remaining[0].image, "lake");
  assert.equal(remaining[0].thumbnail, "lake-small");
  assert.match(remaining[0].src, /images\/cards\/1\/view/);
  assert.match(remaining[0].thumb, /images\/thumbnails\/1\/view/);
  assert.match(remaining[1].src, /images\/cards\/2\/view/);
});

test("new memories and legacy single images need no thumbnail", ()=>{
  assert.deepEqual(savedPhotos(null), []);
  const [first] = savedPhotos({_id:"old", image:"beach"});
  assert.equal(first.image, "beach");
  assert.equal(first.thumb, "");
  assert.match(first.src, /images\/cards\/0\/view/);
});

test("the ten photo limit includes the images retained during edits", ()=>{
  const photo = {name:"lake.webp", type:"image/webp", size:450};
  assert.equal(validateImages([photo, photo], 8), "");
  assert.match(validateImages([photo, photo], 9), /10 photos/);
});

test("check the type, extension and eight MB size limit before allocating previews", ()=>{
  const jpeg = {name:"snow.JPG", type:"image/jpeg", size:8 * 1024 * 1024};
  assert.equal(validateImages([jpeg, {name:"leaf.png", type:"", size:1024}]), "");
  assert.match(validateImages([{...jpeg, size:jpeg.size + 1}]), /8MB/);
  assert.match(validateImages([{...jpeg, type:"text/plain"}]), /JPG/);
  assert.match(validateImages([{...jpeg, name:"leaf.txt"}]), /JPG/);
});

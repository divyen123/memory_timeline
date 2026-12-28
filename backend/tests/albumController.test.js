const test = require("node:test");
const assert = require("node:assert/strict");
const Album = require("../models/Album");
const Memory = require("../models/Memory");
const albums = require("../controllers/albumController");

const userId = "111111111111111111111111";
const albumId = "222222222222222222222222";
const memoryId = "333333333333333333333333";
const response = ()=>({
  statusCode:200,
  status(code){ this.statusCode = code; return this; },
  json(body){ this.body = body; return this; }
});

test("creating an album trims its name and starts empty", async(t)=>{
  t.mock.method(Album, "create", async (data)=>{ assert.equal(data.nameKey, "family"); return {_id:albumId, ...data}; });
  const res = response();
  await albums.create({user:{userId}, body:{name:" Family "}}, res);
  assert.equal(res.statusCode, 201);
  assert.equal(res.body.album.name, "Family");
  assert.equal(res.body.album.count, 0);
});

test("adding a memory uses a set and selects an initial cover", async(t)=>{
  t.mock.method(Album, "findOne", async()=>({_id:albumId}));
  const updateMemory = t.mock.method(Memory, "findOneAndUpdate", async()=>({
    _id:memoryId, images:["photo"], albumIds:[albumId]
  }));
  const updateAlbum = t.mock.method(Album, "updateOne", async()=>({modifiedCount:1}));
  const res = response();
  await albums.assign({user:{userId}, params:{id:albumId, memoryId}, method:"PUT"}, res);
  assert.deepEqual(updateMemory.mock.calls[0].arguments[1], {$addToSet:{albumIds:albumId}});
  assert.equal(updateAlbum.mock.calls[0].arguments[1].$set.coverMemoryId, memoryId);
  assert.deepEqual(res.body.albumIds, [albumId]);
});

test("deleting an album removes assignments and preserves memories", async(t)=>{
  const deleteOne = t.mock.fn(async()=>({}));
  t.mock.method(Album, "findOne", async()=>({_id:albumId, deleteOne}));
  const update = t.mock.method(Memory, "updateMany", async()=>({modifiedCount:2}));
  const res = response();
  await albums.remove({user:{userId}, params:{id:albumId}}, res);
  assert.deepEqual(update.mock.calls[0].arguments[1], {$pull:{albumIds:albumId}});
  assert.equal(deleteOne.mock.callCount(), 1);
  assert.match(res.body.message, /remain on your timeline/);
});

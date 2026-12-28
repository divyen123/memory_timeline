const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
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
  assert.equal(res.body.album.imageCount, 0);
  assert.equal(res.body.album.color, null);
  assert.equal(res.body.album.defaultColor, null);
});

test("creating an album stores the chosen color or leaves the default in place", async(t)=>{
  const create = t.mock.method(Album, "create", async data=>({_id:albumId, ...data}));
  for(const color of ["#F2bF5A", null]){
    const res = response();
    await albums.create({user:{userId}, body:{name:"Holiday", color, defaultColor:"#287476"}}, res);
    assert.equal(res.statusCode, 201);
    const expected = color === null ? null : "#f2bf5a";
    assert.equal(create.mock.calls.at(-1).arguments[0].color, expected);
    assert.equal(res.body.album.color, expected);
    assert.equal(res.body.album.defaultColor, "#287476");
  }
});

test("folder color is saved for the selected album, survives renaming and can be reset", async(t)=>{
  const album = {_id:albumId, name:"Family", defaultColor:"#287476", save:t.mock.fn(async()=>{})};
  const find = t.mock.method(Album, "findOne", async()=>album);
  t.mock.method(Memory, "aggregate", async()=>[]);
  const patch = async body=>{
    const res = response();
    await albums.update({user:{userId}, params:{id:albumId}, body}, res);
    assert.equal(res.statusCode, 200);
    return res.body.album;
  };
  const changed = await patch({color:"#45AaF0"});
  assert.deepEqual(find.mock.calls[0].arguments[0], {_id:albumId, userId});
  assert.equal(changed.color, "#45aaf0");
  assert.equal(changed.name, "Family");
  assert.equal((await patch({name:"Home"})).color, "#45aaf0");
  const reset = await patch({color:null});
  assert.equal(reset.color, null);
  assert.equal(reset.defaultColor, "#287476");
  assert.equal(album.save.mock.callCount(), 3);
});

test("rejects malformed folder colors without saving", async(t)=>{
  const save = t.mock.fn();
  const create = t.mock.method(Album, "create", async()=>({}));
  t.mock.method(Album, "findOne", async()=>({_id:albumId, save}));
  for(const color of ["#abc", "red", "#12345g", "#12345678", "", ["#abcdef"], 123]){
    const created = response();
    await albums.create({user:{userId}, body:{name:"Holiday", color}}, created);
    assert.equal(created.statusCode, 400);
    const invalidDefault = response();
    await albums.create({user:{userId}, body:{name:"Holiday", defaultColor:color}}, invalidDefault);
    assert.equal(invalidDefault.statusCode, 400);
    const res = response();
    await albums.update({user:{userId}, params:{id:albumId}, body:{color}}, res);
    assert.equal(res.statusCode, 400);
  }
  assert.equal(create.mock.callCount(), 0);
  assert.equal(save.mock.callCount(), 0);
});

test("album summaries keep photo totals separate from memory counts and load the selected cover", async(t)=>{
  const album = {_id:albumId, name:"Holiday", coverMemoryId:memoryId, coverImageIndex:2};
  const cover = {_id:memoryId, albumIds:[albumId], images:["a", "b", "c"], image:"a"};
  t.mock.method(Album, "findOne", async()=>album);
  const aggregate = t.mock.method(Memory, "aggregate", async()=>[{_id:albumId, count:1, imageCount:3}]);
  const find = t.mock.method(Memory, "find", ()=>({select:()=>({lean:async()=>[cover]})}));
  const res = response();
  await albums.get({user:{userId}, params:{id:albumId}}, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.album.count, 1);
  assert.equal(res.body.album.imageCount, 3);
  assert.equal(res.body.album.cover.images[res.body.album.coverImageIndex], "c");
  const pipeline = aggregate.mock.calls[0].arguments[0];
  assert.deepEqual(pipeline.at(-1).$group.imageCount, {$sum:"$photos"});
  const filter = mongoose.sanitizeFilter(find.mock.calls[0].arguments[0]);
  assert.deepEqual(filter._id.$in, [memoryId]);
  assert.equal(filter.userId, userId);
  assert.equal(filter.hiddenAt, null);
  assert.equal(filter.deletedAt, null);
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

const addBatch = async memoryIds=>{
  const res = response();
  await albums.addMemories({user:{userId}, params:{id:albumId}, body:{memoryIds}}, res);
  return res;
};

test("batch add deduplicates, scopes the update to active memories and keeps existing memberships", async(t)=>{
  const otherId = "abcdef1234567890abcdef12";
  const find = t.mock.method(Album, "findOne", async()=>({_id:albumId, coverMemoryId:memoryId}));
  const update = t.mock.method(Memory, "updateMany", async()=>({matchedCount:2, modifiedCount:1}));
  const changeCover = t.mock.method(Album, "updateOne", async()=>({}));
  const res = await addBatch([memoryId, otherId, memoryId, otherId.toUpperCase()]);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, {memoryIds:[memoryId, otherId], addedCount:1});
  assert.deepEqual(find.mock.calls[0].arguments[0], {_id:albumId, userId});
  assert.equal(update.mock.callCount(), 1);
  const [filter, changes] = update.mock.calls[0].arguments;
  mongoose.sanitizeFilter(filter);
  assert.deepEqual(filter._id.$in, [memoryId, otherId]);
  assert.equal(filter.userId, userId);
  assert.equal(filter.deletedAt, null);
  assert.equal(filter.hiddenAt, null);
  assert.deepEqual(changes, {$addToSet:{albumIds:albumId}});
  assert.equal(changeCover.mock.callCount(), 0);
});

test("batch add skips unavailable memories and sets a cover only when empty", async(t)=>{
  t.mock.method(Album, "findOne", async()=>({_id:albumId}));
  t.mock.method(Memory, "updateMany", async()=>({matchedCount:1, modifiedCount:1}));
  const distinct = t.mock.method(Memory, "distinct", async()=>[memoryId]);
  const cover = t.mock.method(Memory, "findOne", ()=>({
    select:()=>({sort:()=>({lean:async()=>({_id:memoryId})})})
  }));
  const update = t.mock.method(Album, "updateOne", async()=>({}));
  const res = await addBatch([memoryId, "444444444444444444444444"]);
  assert.deepEqual(res.body, {memoryIds:[memoryId], addedCount:1});
  assert.equal(distinct.mock.calls[0].arguments[1].userId, userId);
  assert.equal(cover.mock.calls[0].arguments[0].albumIds, albumId);
  assert.deepEqual(update.mock.calls[0].arguments, [
    {_id:albumId, userId, coverMemoryId:null}, {$set:{coverMemoryId:memoryId, coverImageIndex:0}}
  ]);
});

test("batch add rejects invalid selections and inaccessible albums before writing", async(t)=>{
  const find = t.mock.method(Album, "findOne", async()=>null);
  const update = t.mock.method(Memory, "updateMany", async()=>({}));
  for(const ids of [null, [], memoryId, [memoryId, "bad"], [{$ne:null}], Array(501).fill(memoryId)]){
    assert.equal((await addBatch(ids)).statusCode, 400);
  }
  assert.equal(find.mock.callCount(), 0);
  assert.equal((await addBatch([memoryId])).statusCode, 404);
  assert.equal(update.mock.callCount(), 0);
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

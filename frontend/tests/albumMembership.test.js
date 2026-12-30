import assert from "node:assert/strict";
import test from "node:test";
import API, { addAlbumMemories, createAlbum } from "../src/services/api.js";

const albumId = "friends";
const route = `/albums/${albumId}/memories`;
const httpError = (status, data)=>Object.assign(new Error(String(status)), {response:{status, data}});
const confirmed = {data:{albumIds:[albumId]}};

test("batch updates deduplicate IDs and preserve counts across the 500-memory limit", async t=>{
  const ids = Array.from({length:501}, (_, i)=>String(i));
  const put = t.mock.method(API, "put", async (url, {memoryIds})=>{
    assert.equal(url, route);
    return {data:{memoryIds, addedCount:memoryIds.length - 1}};
  });
  const result = await addAlbumMemories(albumId, [...ids, ids[0]]);
  assert.deepEqual(put.mock.calls.map(call=>call.arguments[1].memoryIds.length), [500, 1]);
  assert.deepEqual(result, {memoryIds:ids, addedCount:499});
});

test("a missing bulk route uses the same album for each selected memory after creation", async t=>{
  const post = t.mock.method(API, "post", async ()=>({data:{album:{_id:albumId}}}));
  const put = t.mock.method(API, "put", async url=>{
    if(url === route){ throw httpError(404, `<html>Cannot PUT /api${route}</html>`); }
    if(url === route + "/gone"){ throw httpError(404, {message:"Memory not found"}); }
    return confirmed;
  });
  const {data:{album}} = await createAlbum("Friends");
  const result = await addAlbumMemories(album._id, ["a", "gone", "b", "a"]);
  assert.equal(post.mock.callCount(), 1);
  assert.deepEqual(put.mock.calls.map(call=>call.arguments[0]), [route, route + "/a", route + "/gone", route + "/b"]);
  assert.deepEqual(result, {memoryIds:["a", "b"], addedCount:null});
});

test("a rewritten route or unsupported method uses individual assignments for an existing album", async t=>{
  for(const status of [200, 405, 501]){
    const put = t.mock.method(API, "put", async url=>{
      if(url !== route){ return confirmed; }
      if(status === 200){ return {data:"<!DOCTYPE html><html></html>"}; }
      throw httpError(status, "Unsupported method");
    });
    assert.deepEqual(await addAlbumMemories(albumId, ["a"]), {memoryIds:["a"], addedCount:null});
    assert.equal(put.mock.calls[1].arguments[0], route + "/a");
    put.mock.restore();
  }
});

test("album, validation, permission, network and server errors never trigger individual writes", async t=>{
  for(const error of [
    httpError(404, {message:"Album not found"}), httpError(400), httpError(403),
    httpError(429), httpError(500), new Error("Offline")
  ]){
    const put = t.mock.method(API, "put", async ()=>{ throw error; });
    await assert.rejects(addAlbumMemories(albumId, ["a", "b"]), error);
    assert.equal(put.mock.callCount(), 1);
    put.mock.restore();
  }
});

test("individual updates must confirm membership and stop on failure", async t=>{
  const put = t.mock.method(API, "put", async url=>{
    if(url === route){ throw httpError(405); }
    if(url === route + "/b"){ return {data:{albumIds:["other"]}}; }
    return confirmed;
  });
  await assert.rejects(addAlbumMemories(albumId, ["a", "b", "c"]), /membership was not confirmed/);
  assert.equal(put.mock.callCount(), 3);
});

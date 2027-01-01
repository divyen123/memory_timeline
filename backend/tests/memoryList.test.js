const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Memory = require("../models/Memory");
const ShareLink = require("../models/ShareLink");
const User = require("../models/User");
const {getMemories, getProfileMemoryCounts, getPublicShare, viewPublicShareImage} = require("../controllers/memoryController");

const userId = "111111111111111111111111";

test("public single and category links only read active memories and photos", async t=>{
  const params = {token:"fixture", memoryId:"222222222222222222222222", index:"0"};
  const queries = [];
  t.mock.method(Memory.Query.prototype, "exec", async function(){
    queries.push(this.getFilter());
    return this.op === "find" ? [] : null;
  });
  t.mock.method(ShareLink, "findOne", async()=>({userId, category:"Travel"}));
  t.mock.method(User.Query.prototype, "exec", async()=>({name:"Memory keeper"}));
  const res = {
    statusCode:200,
    status(code){ this.statusCode = code; return this; },
    json(body){ this.body = body; }
  };
  // A missed single-memory lookup falls through to the category query on both endpoints.
  await getPublicShare({params}, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.memories, []);
  await viewPublicShareImage({params}, res);
  assert.equal(res.statusCode, 404);
  assert.equal(queries.length, 4);
  for(const filter of queries){
    assert.equal(filter.hiddenAt, null);
    assert.equal(filter.deletedAt, null);
  }
  for(const filter of [queries[0], queries[2]]){
    assert.equal(filter.publicToken, params.token);
    assert.equal(filter.publicShareRevokedAt, null);
    assert.ok(filter.publicShareExpiresAt.$gt instanceof Date);
  }
  assert.deepEqual(queries[1], {userId, category:"Travel", hiddenAt:null, deletedAt:null});
  assert.equal(queries[2]._id, params.memoryId);
  assert.deepEqual(queries[3], {...queries[1], _id:params.memoryId});
});

test("profile totals and categories use one aggregation over the user's active memories", async t=>{
  const aggregate = t.mock.method(Memory, "aggregate", async()=>[
    {_id:"Travel", count:5, favorites:2},
    {_id:"Other", count:2, favorites:1}
  ]);
  assert.deepEqual(await getProfileMemoryCounts(userId), {
    memoryCount:7, favoriteCount:3, categoryCounts:{Travel:5, Other:2}
  });
  assert.equal(aggregate.mock.callCount(), 1);
  const [match, group] = aggregate.mock.calls[0].arguments[0];
  assert.deepEqual(match.$match, {userId:new mongoose.Types.ObjectId(userId), deletedAt:null, hiddenAt:null});
  assert.deepEqual(group.$group._id, {$cond:[
    {$in:["$category", ["Personal", "Family", "Friends", "Travel", "School", "Work", "Other"]]},
    "$category", "Other"
  ]});
  assert.deepEqual(group.$group.count, {$sum:1});
  assert.deepEqual(group.$group.favorites, {$sum:{$cond:[{$eq:["$favorite", true]}, 1, 0]}});
});

test("profiles without active memories have zero totals and no categories", async t=>{
  t.mock.method(Memory, "aggregate", async()=>[]);
  assert.deepEqual(await getProfileMemoryCounts(userId), {
    memoryCount:0, favoriteCount:0, categoryCounts:{}
  });
});

function captureQueries(t){
  const queries = {};
  t.mock.method(Memory.Query.prototype, "exec", async function(){
    const filter = this.getFilter();
    if(filter.trashExpiresAt){ return []; }
    mongoose.sanitizeFilter(filter);
    queries[this.op] = {filter, options:this.getOptions()};
    return this.op === "countDocuments" ? 31 : [];
  });
  return queries;
}

async function list(query){
  const res = {
    statusCode:200,
    status(code){ this.statusCode = code; return this; },
    json(body){ this.body = body; }
  };
  await getMemories({query, user:{userId}}, res);
  return res;
}

test("profile category lookups return the full active total even with a one-item limit", async t=>{
  const queries = captureQueries(t);
  const res = await list({category:"Travel", page:"1", limit:"1"});
  assert.equal(res.statusCode, 200);
  assert.equal(queries.find.options.limit, 1);
  assert.deepEqual(queries.countDocuments.filter, {userId, category:"Travel", hiddenAt:null, deletedAt:null});
  assert.equal(res.body.total, 31);
});

test("date filters use UTC calendar boundaries, including the end of December", async t=>{
  const queries = captureQueries(t);
  for(const [period, start, end] of [
    ["2024", "2024-01-01", "2025-01-01"],
    ["2024-02", "2024-02-01", "2024-03-01"],
    ["2024-12", "2024-12-01", "2025-01-01"]
  ]){
    const res = await list({period, favorite:"true"});
    assert.equal(res.statusCode, 200);
    const {filter} = queries.find;
    assert.deepEqual(filter, queries.countDocuments.filter);
    assert.equal(filter.userId, userId);
    assert.equal(filter.favorite, true);
    assert.equal(filter.deletedAt, null);
    assert.equal(filter.hiddenAt, null);
    assert.deepEqual(filter.date.$gte, new Date(start));
    assert.deepEqual(filter.date.$lt, new Date(end));
  }
});

test("On this day uses prior years and the requested month and day", async t=>{
  const queries = captureQueries(t);
  const res = await list({onThisDay:"2024-02-29"});
  assert.equal(res.statusCode, 200);
  const {filter} = queries.find;
  assert.deepEqual(filter, queries.countDocuments.filter);
  assert.deepEqual(filter.date.$lt, new Date("2024-01-01"));
  assert.deepEqual(filter.$expr.$and, [
    {$eq:[{$month:"$date"}, 2]}, {$eq:[{$dayOfMonth:"$date"}, 29]}
  ]);
});

test("invalid and conflicting date filters do not return the whole library", async t=>{
  const queries = captureQueries(t);
  for(const query of [{period:"2026-00"}, {period:"2026-13"}, {period:["2026"]},
    {onThisDay:"2025-02-29"}, {onThisDay:"2025-01-01", period:"2025"}]){
    assert.equal((await list(query)).statusCode, 400);
  }
  assert.deepEqual(queries, {});
});

test("alphabetical sorting keeps pins first and applies before pagination", async t=>{
  const queries = captureQueries(t);
  const res = await list({sort:"alphabetical", page:"2", limit:"15"});
  assert.equal(res.statusCode, 200);
  const {options} = queries.find;
  assert.deepEqual(options.sort, {pinned:-1, title:1, _id:1});
  assert.equal(options.skip, 15);
  assert.equal(options.limit, 15);
  assert.deepEqual(options.collation, {locale:"en", strength:2, numericOrdering:true});
  assert.deepEqual(options.collation, queries.countDocuments.options.collation);
  assert.equal(res.body.hasMore, true);
});

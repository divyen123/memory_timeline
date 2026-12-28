const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Memory = require("../models/Memory");
const {getMemories} = require("../controllers/memoryController");

const userId = "111111111111111111111111";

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

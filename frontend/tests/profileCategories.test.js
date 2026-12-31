import test from "node:test";
import assert from "node:assert/strict";
import API from "../src/services/api.js";
import { hasCategoryCounts, loadCategoryCounts } from "../src/profileCategories.js";

test("profile counts must cover the full library before drawing the chart", ()=>{
  assert.equal(hasCategoryCounts({}, 0), true);
  assert.equal(hasCategoryCounts({Family:30, Friends:9}, 39), true);
  for(const counts of [undefined, null, {}, {Family:12}, {Family:40, Travel:-1}, {Personal:"39"}]){
    assert.equal(hasCategoryCounts(counts, 39), false);
  }
});

test("older profiles use full filtered totals, including categories larger than a page", async t=>{
  const totals = {Personal:31, Family:2, Friends:1, Travel:1, Work:2, School:0};
  const {signal} = new AbortController();
  const get = t.mock.method(API, "get", async (route, config)=>{
    assert.equal(route, "/memories");
    assert.equal(config.signal, signal);
    const {category, page, limit} = config.params;
    assert.equal(page, 1);
    assert.equal(limit, 1);
    const total = totals[category];
    return {data:{memories:total ? [{category}] : [], total}};
  });
  const counts = await loadCategoryCounts(39, signal);
  assert.deepEqual(counts, {...totals, Other:2});
  assert.equal(get.mock.callCount(), Object.keys(totals).length);
});

test("missing or inconsistent timeline totals never produce a partial chart", async t=>{
  for(const result of [undefined, -1, 1.5, 40]){
    const get = t.mock.method(API, "get", async ()=>({data:{total:result}}));
    await assert.rejects(loadCategoryCounts(39));
    get.mock.restore();
  }
  t.mock.method(API, "get", async ()=>{ throw new Error("Offline"); });
  await assert.rejects(loadCategoryCounts(39), /Offline/);
});

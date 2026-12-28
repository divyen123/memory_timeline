const test = require("node:test");
const assert = require("node:assert/strict");
const Memory = require("../models/Memory");
const {moveMemoriesToTrash} = require("../controllers/memoryController");

const userId = "111111111111111111111111";
const first = "222222222222222222222222";
const second = "333333333333333333333333";

async function move(ids) {
  const res = {
    statusCode:200,
    status(code){ this.statusCode = code; return this; },
    json(body){ this.body = body; }
  };
  await moveMemoriesToTrash({user:{userId}, body:{ids}}, res);
  return res;
}

test("rejects empty or malformed selections before updating any memories", async t=>{
  const update = t.mock.method(Memory, "updateMany", async()=>({modifiedCount:0}));
  for(const ids of [undefined, [], first, [null], [first, "invalid"], [first, {id:second}]]){
    assert.equal((await move(ids)).statusCode, 400);
  }
  assert.equal(update.mock.callCount(), 0);
});

test("moves only selected active memories owned by the user to Trash for 30 days", async t=>{
  const update = t.mock.method(Memory, "updateMany", async()=>({modifiedCount:1}));
  const res = await move([first, second, first]);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, {moved:1});
  assert.equal(update.mock.callCount(), 1);
  const [filter, changes] = update.mock.calls[0].arguments;
  assert.equal(filter.userId, userId);
  assert.equal(filter.hiddenAt, null);
  assert.equal(filter.deletedAt, null);
  assert.deepEqual(filter._id.$in, [first, second]);
  const {deletedAt, trashExpiresAt} = changes.$set;
  assert.deepEqual(changes, {$set:{deletedAt, trashExpiresAt}});
  assert.equal(trashExpiresAt.getTime() - deletedAt.getTime(), 30 * 24 * 60 * 60 * 1000);
});

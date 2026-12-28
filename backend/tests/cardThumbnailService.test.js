const test = require("node:test");
const assert = require("node:assert/strict");
const sharp = require("sharp");
const {getCardThumbnail} = require("../services/cardThumbnailService");

const makeImage = (width, height) => sharp({
  create:{width, height, channels:3, background:"#663399"}
}).webp().toBuffer();

test("legacy thumbnails are upgraded once and concurrent requests share the job", async()=>{
  const small = await makeImage(220, 160);
  const original = await makeImage(1200, 900);
  const reads = [];
  const readImage = async (name)=>{
    reads.push(name);
    return name === "small" ? small : original;
  };
  const [first, second] = await Promise.all([
    getCardThumbnail("legacy-test", "small", "original", readImage),
    getCardThumbnail("legacy-test", "small", "original", readImage)
  ]);
  assert.strictEqual(first, second);
  assert.deepEqual(reads, ["small", "original"]);
  const metadata = await sharp(first).metadata();
  assert.equal(metadata.format, "webp");
  assert.equal(metadata.width, 640);
  assert.equal(metadata.height, 480);
  await getCardThumbnail("legacy-test", "small", "original", readImage);
  assert.equal(reads.length, 2);
});

test("sufficient thumbnails are reused without reading the original", async()=>{
  const thumbnail = await makeImage(480, 640);
  const bytes = await getCardThumbnail("modern-test", "thumbnail", "original", async (name)=>{
    assert.equal(name, "thumbnail");
    return thumbnail;
  });
  assert.strictEqual(bytes, thumbnail);
});

test("failed jobs can be retried", async()=>{
  await assert.rejects(getCardThumbnail("retry-test", "", "original", async()=>{
    throw new Error("unavailable");
  }));
  const original = await makeImage(100, 80);
  const bytes = await getCardThumbnail("retry-test", "", "original", async()=>original);
  assert.equal((await sharp(bytes).metadata()).width, 100);
});

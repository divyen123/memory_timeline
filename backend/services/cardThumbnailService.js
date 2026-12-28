const sharp = require("sharp");

const MAX_CACHE_BYTES = 24 * 1024 * 1024;
const MAX_CACHE_ENTRIES = 256;
const MAX_JOBS = 2;
const CARD_EDGE = 640;
const cache = new Map();
const pending = new Map();
const waiting = [];
let cacheBytes = 0;
let activeJobs = 0;

const runNext = () => {
  while(activeJobs < MAX_JOBS && waiting.length){
    const {work, resolve, reject} = waiting.shift();
    activeJobs++;
    Promise.resolve().then(work).then(resolve, reject).finally(()=>{
      activeJobs--;
      runNext();
    });
  }
};

const schedule = (work) => new Promise((resolve, reject)=>{
  waiting.push({work, resolve, reject});
  runNext();
});

const remember = (key, bytes) => {
  if(bytes.length > MAX_CACHE_BYTES){
    return;
  }

  cache.set(key, bytes);
  cacheBytes += bytes.length;
  while(cacheBytes > MAX_CACHE_BYTES || cache.size > MAX_CACHE_ENTRIES){
    const oldest = cache.keys().next().value;
    cacheBytes -= cache.get(oldest).length;
    cache.delete(oldest);
  }
};

// Legacy thumbnails may be too small for a card. Create a derivative only on demand.
const getCardThumbnail = (key, thumbnail, original, readImage) => {
  if(cache.has(key)){
    const bytes = cache.get(key);
    cache.delete(key);
    cache.set(key, bytes);
    return Promise.resolve(bytes);
  }
  if(pending.has(key)){
    return pending.get(key);
  }

  const job = schedule(async()=>{
    let bytes;
    if(thumbnail){
      try{
        const candidate = await readImage(thumbnail);
        const metadata = await sharp(candidate).metadata();
        if(metadata.format === "webp" && Math.max(metadata.width || 0, metadata.height || 0) >= CARD_EDGE){
          return candidate;
        }
      }catch{
        // An unavailable thumbnail can still be rendered from the original.
      }
    }
    bytes = await readImage(original);
    return sharp(bytes).rotate().resize({width:CARD_EDGE, height:CARD_EDGE, fit:"inside", withoutEnlargement:true})
      .webp({quality:72}).toBuffer();
  }).then((bytes)=>{
    remember(key, bytes);
    return bytes;
  }).finally(()=>pending.delete(key));
  pending.set(key, job);
  return job;
};

module.exports = {getCardThumbnail};

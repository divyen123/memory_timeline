import { getAuthToken } from "../auth";

const MAX_REQUESTS = 4;
const MAX_CACHE_ENTRIES = 80;
const MAX_CACHE_BYTES = 32 * 1024 * 1024;
const entries = new Map();
const waiting = [];
let activeRequests = 0;
let cacheBytes = 0;

const discard = (entry) => {
  if(entries.get(entry.key) === entry){
    entries.delete(entry.key);
  }
  if(entry.url){
    URL.revokeObjectURL(entry.url);
    cacheBytes -= entry.size;
    entry.url = "";
  }
};

const trimCache = () => {
  for(const entry of entries.values()){
    if(entries.size <= MAX_CACHE_ENTRIES && cacheBytes <= MAX_CACHE_BYTES){
      break;
    }
    if(entry.status === "ready" && entry.references === 0){
      discard(entry);
    }
  }
};

const startWaiting = () => {
  while(activeRequests < MAX_REQUESTS && waiting.length){
    const entry = waiting.shift();
    if(entry.status !== "queued"){
      continue;
    }
    entry.status = "loading";
    activeRequests++;
    const token = getAuthToken();
    fetch(entry.src, {
      credentials:"include",
      headers:token ? {Authorization:`Bearer ${token}`} : undefined,
      signal:entry.controller.signal
    }).then((response)=>{
      if(!response.ok){
        throw new Error("Image failed");
      }
      return response.blob();
    }).then((blob)=>{
      if(entry.status === "cancelled"){
        return;
      }
      entry.url = URL.createObjectURL(blob);
      entry.size = blob.size;
      entry.status = "ready";
      cacheBytes += entry.size;
      entry.resolve({url:entry.url, blob});
      trimCache();
    }).catch((error)=>{
      discard(entry);
      entry.reject(error);
    }).finally(()=>{
      activeRequests--;
      startWaiting();
    });
  }
};

// Share requests and object URLs while bounding both concurrency and retained images.
export const acquireImage = (src, {priority = false} = {}) => {
  const user = localStorage.getItem("memory-app-user-id") || "guest";
  const key = `${user}|${src}`;
  let entry = entries.get(key);
  if(!entry){
    let resolve;
    let reject;
    const promise = new Promise((onResolve, onReject)=>{
      resolve = onResolve;
      reject = onReject;
    });
    entry = {
      key, src, promise, resolve, reject, references:0, status:"queued",
      controller:new AbortController(), transient:priority, url:"", size:0
    };
    entries.set(key, entry);
    if(priority){
      waiting.unshift(entry);
    }else{
      waiting.push(entry);
    }
  }else{
    entries.delete(key);
    entries.set(key, entry);
  }
  entry.references++;
  startWaiting();
  let released = false;
  return {
    promise:entry.promise,
    release:()=>{
      if(released){
        return;
      }
      released = true;
      entry.references--;
      if(entry.references !== 0){
        return;
      }
      if(entry.status === "queued" || entry.status === "loading"){
        entry.status = "cancelled";
        entry.controller.abort();
        discard(entry);
        entry.reject(new Error("Image request cancelled"));
      }else if(entry.transient){
        discard(entry);
      }else{
        trimCache();
      }
    }
  };
};

import axios from "axios";
import { clearAuthenticatedUser, getAuthToken, setAuthenticatedUser } from "../auth.js";

export const API_BASE_URL = import.meta.env?.PROD ? "/api" : (import.meta.env?.VITE_API_URL || "http://localhost:5000/api");
export const API_ORIGIN = API_BASE_URL.replace(/\/api\/?$/,"");
const isInlineOrLocalPreviewImage = (image = "") => {
  const imageUrl = String(image || "");

  return (
    imageUrl.startsWith("blob:") ||
    imageUrl.startsWith("data:")
  );
};

const toMemoryMediaList = (value) => {
  if(Array.isArray(value)){
    return value.filter((item)=>typeof item === "string" && item);
  }

  return typeof value === "string" && value ? [value] : [];
};

export const getMemoryImageList = (memory, kind = "images") => {
  if(kind === "thumbnails"){
    return toMemoryMediaList(memory?.thumbnails);
  }

  const images = toMemoryMediaList(memory?.images);
  return images.length ? images : toMemoryMediaList(memory?.image);
};

export const getImageUrl = (image) => (
  isInlineOrLocalPreviewImage(image || "") ? image : ""
);

export const getMemoryImageUrl = (memory, kind = "images", index = 0) => {
  const images = getMemoryImageList(memory, kind === "cards" ? "images" : kind);
  const image = images[index];

  if(!image){
    return "";
  }

  if(isInlineOrLocalPreviewImage(image)){
    return image;
  }

  const version = encodeURIComponent([
    image,
    memory?.image,
    memory?.updatedAt,
    memory?.createdAt
  ].filter(Boolean).join("|"));

  return `${API_BASE_URL}/memories/${memory._id}/images/${kind}/${index}/view${version ? `?v=${version}` : ""}`;
};

export const getPublicMemoryImageUrl = (token, memory, index = 0) => {
  const images = getMemoryImageList(memory, "images");
  const image = images[index];

  if(!image){
    return "";
  }

  if(isInlineOrLocalPreviewImage(image)){
    return image;
  }

  return `${API_BASE_URL}/public/share/${encodeURIComponent(token)}/images/${memory._id}/${index}/view`;
};

export const requiresAuthenticatedImageFetch = (url = "") => {
  const imageUrl = String(url || "");

  return imageUrl.startsWith(API_BASE_URL) && imageUrl.includes("/memories/") && imageUrl.includes("/view");
};

let refreshRequest = null;
let csrfToken = null;
let csrfRequest = null;
const UNSAFE_METHODS = new Set(["post", "put", "patch", "delete"]);

const API = axios.create({
baseURL:API_BASE_URL,
withCredentials:true
});

const isUnsafeRequest = (method = "get") => UNSAFE_METHODS.has(String(method).toLowerCase());

const getCsrfToken = async() => {
  if(csrfToken){
    return csrfToken;
  }

  if(!csrfRequest){
    csrfRequest = axios.get(`${API_BASE_URL}/csrf-token`, {withCredentials:true})
      .then((res)=>{
        csrfToken = res.data?.csrfToken || "";
        return csrfToken;
      })
      .finally(()=>{
        csrfRequest = null;
      });
  }

  return csrfRequest;
};

API.interceptors.request.use(async(config)=>{
  const token = getAuthToken();

  if(token){
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }

  if(isUnsafeRequest(config.method) && !String(config.url || "").includes("/csrf-token")){
    const nextCsrfToken = await getCsrfToken();

    if(nextCsrfToken){
      config.headers = config.headers || {};
      config.headers["X-CSRF-Token"] = nextCsrfToken;
    }
  }

  return config;
});
API.interceptors.response.use(
  (res)=>res,
  async(error)=>{
    const originalRequest = error.config || {};
    const url = String(originalRequest.url || "");
    const isAuthEndpoint = ["/login", "/register", "/request-reset-code", "/reset-password", "/auth/session", "/auth/refresh"].some((path)=>url.includes(path));
    const isCsrfError = error.response?.status === 403 && String(error.response?.data?.message || "").toLowerCase().includes("csrf");

    if(isCsrfError && !originalRequest._csrfRetry){
      originalRequest._csrfRetry = true;
      csrfToken = null;
      await getCsrfToken();
      return API(originalRequest);
    }

    if(error.response?.status === 401 && !originalRequest._retry && !isAuthEndpoint){
      originalRequest._retry = true;

      try{
        if(!refreshRequest){
          refreshRequest = API.post("/auth/refresh", {})
            .finally(()=>{
              refreshRequest = null;
            });
        }

        const refreshResponse = await refreshRequest;
        setAuthenticatedUser(refreshResponse.data.userId, refreshResponse.data.token);
        return API(originalRequest);
      }catch{
        clearAuthenticatedUser();
        window.location.href = "/";
        return Promise.reject(error);
      }
    }

    return Promise.reject(error);
  }
);
/* ADD MEMORY */
export const addMemory = (data)=>API.post("/memories",data);

/* DELETE MEMORY */
export const deleteMemory = (id)=>API.delete(`/memories/${id}`);
export const moveMemoriesToTrash = (ids)=>API.post("/memories/trash", {ids});
export const clearAllMemories = ()=>API.delete("/memories");
export const getTrashMemories = ()=>API.get("/memories/trash");
export const getHiddenMemories = ()=>API.get("/memories/hidden");
export const restoreMemory = (id)=>API.patch(`/memories/${id}/restore`);
export const restoreMemories = (ids)=>API.post("/memories/trash/restore", {ids});
export const permanentlyDeleteMemory = (id)=>API.delete(`/memories/${id}/permanent`);
export const hideMemory = (id)=>API.patch(`/memories/${id}/hide`);
export const unhideMemory = (id)=>API.patch(`/memories/${id}/unhide`);
export const permanentlyDeleteHiddenMemory = (id)=>API.delete(`/memories/${id}/hidden-permanent`);
export const permanentlyDeleteMemories = (ids)=>API.post("/memories/trash/permanent-delete", {ids});
export const emptyTrash = ()=>API.delete("/memories/trash/empty");

/* UPDATE MEMORY */
export const updateMemory = (id,data)=>API.put(`/memories/${id}`,data);

/* GET MEMORIES */
export const getMemories = (params, signal)=>API.get("/memories",{params, signal});
export const getMemory = (id)=>API.get(`/memories/${id}`);
export const getAlbums = (params)=>API.get("/albums", {params});
export const createAlbum = (name, color, defaultColor)=>API.post("/albums", {name, color:color ?? undefined, defaultColor});
export const getAlbum = (id)=>API.get(`/albums/${id}`);
export const updateAlbum = (id, data)=>API.patch(`/albums/${id}`, data);
export const deleteAlbum = (id)=>API.delete(`/albums/${id}`);
export const getAlbumMemories = (id, params)=>API.get(`/albums/${id}/memories`, {params});
export const setAlbumMemory = (albumId, memoryId, included)=>included
  ? API.put(`/albums/${albumId}/memories/${memoryId}`)
  : API.delete(`/albums/${albumId}/memories/${memoryId}`);

async function tryAddAlbumBatch(albumId, memoryIds) {
  try{
    const {data} = await API.put(`/albums/${albumId}/memories`, {memoryIds});
    // A frontend rewrite can serve the app's HTML for an unavailable route.
    if(typeof data === "string" && /^\s*<(?:!doctype html|html)\b/i.test(data)){ return null; }
    if(!Array.isArray(data?.memoryIds) || !Number.isInteger(data.addedCount)){
      throw new Error("Invalid album update response");
    }
    return data;
  }catch(error){
    const {status, data} = error.response || {};
    // The API returns JSON for a missing album. Express returns HTML for a missing route.
    if(status === 405 || status === 501 || (status === 404 && (data == null || typeof data === "string"))){
      return null;
    }
    throw error;
  }
}

// Older servers only support the idempotent, single-memory PUT.
async function addAlbumMemoriesIndividually(albumId, memoryIds) {
  const members = [];
  for(const id of memoryIds){
    try{
      const {data} = await setAlbumMemory(albumId, id, true);
      if(!Array.isArray(data?.albumIds) || !data.albumIds.includes(albumId)){
        throw new Error("Album membership was not confirmed");
      }
      members.push(id);
    }catch(error){
      if(error.response?.status === 404 && error.response.data?.message === "Memory not found"){ continue; }
      throw error;
    }
  }
  return members;
}

export async function addAlbumMemories(albumId, memoryIds) {
  const ids = [...new Set(memoryIds)];
  const members = [];
  let addedCount = 0;
  // Match the API's batch limit without starting hundreds of simultaneous requests.
  const batchSize = 500;
  for(let start = 0; start < ids.length; start += batchSize){
    const batch = await tryAddAlbumBatch(albumId, ids.slice(start, start + batchSize));
    if(!batch){
      // Single updates confirm membership but don't say which entries were new.
      const remaining = await addAlbumMemoriesIndividually(albumId, ids.slice(start));
      return {memoryIds:members.concat(remaining), addedCount:null};
    }
    members.push(...batch.memoryIds);
    addedCount += batch.addedCount;
  }
  return {memoryIds:members, addedCount};
}

export const downloadMemoryImage = (id,index)=>API.get(`/memories/${id}/images/${index}/download`, {
  responseType:"blob"
});
export const toggleFavorite = (id)=>API.patch(`/memories/${id}/favorite`);
export const togglePin = (id,pinned)=>API.patch(`/memories/${id}/pin`, {pinned});
export const createMemoryShare = (id)=>API.post(`/memories/${id}/share`);
export const createCategoryShare = (data)=>API.post("/share/category",data);
export const revokeMemoryShare = (id)=>API.delete(`/memories/${id}/share`);
export const revokeCategoryShare = (data)=>API.delete("/share/category", {data});
// Public links do not require a session or an authentication refresh on failure.
export const getPublicShare = (token, signal)=>axios.get(`${API_BASE_URL}/public/share/${encodeURIComponent(token)}`, {signal});

/* AUTH */
export const loginUser = (data)=>API.post("/login",data);
export const registerUser = (data)=>API.post("/register",data);
export const getSession = (config = {})=>API.get("/auth/session", config);
export const refreshSession = (config = {})=>API.post("/auth/refresh", {}, config);
export const logoutUser = ()=>API.post("/logout");
export const logoutAllSessions = ()=>API.post("/logout-all");
export const completeOnboarding = ()=>API.patch("/onboarding/complete");
export const getPushConfig = ()=>API.get("/push/config");
export const createPushSubscription = (subscription,timeZone)=>API.post("/push/subscriptions", {
  subscription,
  timeZone
});
export const deletePushSubscription = (endpoint)=>API.delete("/push/subscriptions", {
  data:{endpoint}
});
export const requestResetCode = (data)=>API.post("/request-reset-code",data);
export const resetPassword = (data)=>API.post("/reset-password",data);
export const getProfile = ()=>API.get("/profile");
export const updateProfile = (data)=>API.put("/profile",data);
export const deleteAccount = (password)=>API.delete("/profile", {
  data:{password}
});
export const updatePassword = (data)=>API.put("/profile/password",data);
export const getAppearanceSettings = (profile)=>API.get(`/profile/settings/${profile}`);
export const updateAppearanceSettings = (profile,settings,currentPassword)=>API.put(`/profile/settings/${profile}`, currentPassword ? {settings,currentPassword} : {settings});

export default API;

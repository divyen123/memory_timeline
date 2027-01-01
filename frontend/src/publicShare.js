import { getMemoryImageList, getPublicMemoryImageUrl } from "./services/api.js";

// Only pass public image URLs to the gallery, thumbnail strip and slideshow.
export function publicMemories(share, token){
  const items = share.type === "memory" ? [share.memory] : share.memories || [];
  return items.filter(item=>item && !item.hiddenAt && !item.deletedAt).map(item=>({
    _id:item._id,
    title:item.title?.trim() || "Shared memory",
    category:item.category || share.category || "Memory",
    date:item.date,
    description:item.description,
    images:getMemoryImageList(item).map((_, index)=>getPublicMemoryImageUrl(token, item, index))
  }));
}

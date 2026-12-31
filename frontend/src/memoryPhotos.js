import { getMemoryImageList, getMemoryImageUrl } from "./services/api.js";

export const MAX_MEMORY_IMAGES = 10;
export const MAX_IMAGE_MB = 8;
const ACCEPTED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp"
]);
const ACCEPTED_IMAGE_EXTENSIONS = [".jpg",".jpeg",".png",".webp"];

const isAcceptedImage = (file) => {
  const fileName = file.name.toLowerCase();
  const hasAllowedExtension = ACCEPTED_IMAGE_EXTENSIONS.some((extension)=>fileName.endsWith(extension));
  const hasAllowedMime = !file.type || ACCEPTED_IMAGE_TYPES.has(file.type);

  return hasAllowedExtension && hasAllowedMime;
};

export function savedPhotos(memory){
  return getMemoryImageList(memory).map((image, index)=>({
    image,
    thumbnail:memory.thumbnails?.[index],
    // Saved media endpoints use the original index even after a local removal.
    src:getMemoryImageUrl(memory, "cards", index),
    thumb:getMemoryImageUrl(memory, "thumbnails", index)
  }));
}

export function validateImages(files, retainedCount = 0){
  if(files.length + retainedCount > MAX_MEMORY_IMAGES){
    return `Choose up to ${MAX_MEMORY_IMAGES} photos in total.`;
  }

  const invalidFile = files.find((file)=>!isAcceptedImage(file));
  if(invalidFile){
    return "Only JPG, PNG, and WebP images are allowed";
  }

  const oversizedFile = files.find((file)=>file.size > MAX_IMAGE_MB * 1024 * 1024);
  if(oversizedFile){
    return `Each image must be ${MAX_IMAGE_MB}MB or smaller`;
  }

  return "";
}

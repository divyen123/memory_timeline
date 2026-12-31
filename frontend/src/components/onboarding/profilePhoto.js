const FIRST_PROFILE_PHOTO_MAX_SOURCE_SIZE = 8 * 1024 * 1024;
const FIRST_PROFILE_PHOTO_SIZE = 360;
const FIRST_PROFILE_PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const loadFirstProfileImage = (file) => new Promise((resolve, reject) => {
  const image = new Image();
  const objectUrl = URL.createObjectURL(file);

  image.onload = () => {
    URL.revokeObjectURL(objectUrl);
    resolve(image);
  };

  image.onerror = () => {
    URL.revokeObjectURL(objectUrl);
    reject(new Error("Unable to read profile photo"));
  };

  image.src = objectUrl;
});

export const compressFirstProfilePhoto = async(file) => {
  if(!FIRST_PROFILE_PHOTO_TYPES.has(file.type)){
    throw new Error("Choose a JPG, PNG, or WebP image");
  }

  if(file.size > FIRST_PROFILE_PHOTO_MAX_SOURCE_SIZE){
    throw new Error("Profile photo must be under 8 MB");
  }

  const image = await loadFirstProfileImage(file);
  const imageWidth = image.naturalWidth || image.width;
  const imageHeight = image.naturalHeight || image.height;
  const cropSize = Math.min(imageWidth, imageHeight);
  const sourceX = (imageWidth - cropSize) / 2;
  const sourceY = (imageHeight - cropSize) / 2;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");

  canvas.width = FIRST_PROFILE_PHOTO_SIZE;
  canvas.height = FIRST_PROFILE_PHOTO_SIZE;
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, FIRST_PROFILE_PHOTO_SIZE, FIRST_PROFILE_PHOTO_SIZE);
  context.drawImage(image, sourceX, sourceY, cropSize, cropSize, 0, 0, FIRST_PROFILE_PHOTO_SIZE, FIRST_PROFILE_PHOTO_SIZE);

  return canvas.toDataURL("image/jpeg", 0.84);
};

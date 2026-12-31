export const getColorHue = (hexColor) => {
  const normalized = String(hexColor || "").replace("#", "");
  const value = normalized.length === 3
    ? normalized.split("").map((character)=>character + character).join("")
    : normalized;

  if(!/^[0-9a-f]{6}$/i.test(value)){
    return 0;
  }

  const red = parseInt(value.slice(0, 2), 16) / 255;
  const green = parseInt(value.slice(2, 4), 16) / 255;
  const blue = parseInt(value.slice(4, 6), 16) / 255;
  const maximum = Math.max(red, green, blue);
  const minimum = Math.min(red, green, blue);
  const difference = maximum - minimum;

  if(difference === 0){
    return 0;
  }

  let hue;

  if(maximum === red){
    hue = ((green - blue) / difference) % 6;
  }else if(maximum === green){
    hue = (blue - red) / difference + 2;
  }else{
    hue = (red - green) / difference + 4;
  }

  return Math.round((hue * 60 + 360) % 360);
};

export const hueToHex = (hue, saturation, lightness) => {
  const normalizedHue = ((Number(hue) % 360) + 360) % 360;
  const normalizedSaturation = saturation / 100;
  const normalizedLightness = lightness / 100;
  const chroma = (1 - Math.abs(2 * normalizedLightness - 1)) * normalizedSaturation;
  const segment = normalizedHue / 60;
  const secondary = chroma * (1 - Math.abs(segment % 2 - 1));
  const offset = normalizedLightness - chroma / 2;
  let red = 0;
  let green = 0;
  let blue = 0;

  if(segment < 1){
    red = chroma;
    green = secondary;
  }else if(segment < 2){
    red = secondary;
    green = chroma;
  }else if(segment < 3){
    green = chroma;
    blue = secondary;
  }else if(segment < 4){
    green = secondary;
    blue = chroma;
  }else if(segment < 5){
    red = secondary;
    blue = chroma;
  }else{
    red = chroma;
    blue = secondary;
  }

  return `#${[red, green, blue]
    .map((channel)=>Math.round((channel + offset) * 255).toString(16).padStart(2, "0"))
    .join("")}`;
};

const defaultColors = {
  Teal:"#287476", Indigo:"#555894", Ocean:"#396997", Berry:"#995574",
  Violet:"#7060a3", Pine:"#32745f", Copper:"#9b5c45"
};
const automaticColors = Object.values(defaultColors);
export const swatches = {
  ...defaultColors, Coral:"#e38277", Honey:"#f2bf5a", Mint:"#89d7ba", Sky:"#94caff", Lilac:"#c9b1f6"
};

export function pickDefaultColor() {
  return automaticColors[Math.floor(Math.random() * automaticColors.length)];
}

export function defaultColor(album) {
  // Older albums used their server-generated ID to pick a stable color.
  if(album.defaultColor){ return album.defaultColor; }
  return automaticColors[parseInt(album._id.slice(-6), 16) % automaticColors.length] || automaticColors[0];
}

export function imageLabel(count) {
  return count === 1 ? "1 image" : `${count} images`;
}

// Pick contrasting text for the flap and its menu button, including custom colors.
export function folderInk(hex) {
  const [r, g, b] = [1, 3, 5].map(start=>{
    const value = parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#10121b" : "#ffffff";
}

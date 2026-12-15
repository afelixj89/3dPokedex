// Type colors (used for screen badges, lighting and the 3D model glow)
export const TYPE_COLORS = {
  normal: "#A8A77A",
  fire: "#EE8130",
  water: "#6390F0",
  electric: "#F7D02C",
  grass: "#7AC74C",
  ice: "#96D9D6",
  fighting: "#C22E28",
  poison: "#A33EA1",
  ground: "#E2BF65",
  flying: "#A98FF3",
  psychic: "#F95587",
  bug: "#A6B91A",
  rock: "#B6A136",
  ghost: "#735797",
  dragon: "#6F35FC",
  dark: "#705746",
  steel: "#B7B7CE",
  fairy: "#D685AD",
};

export const typeColor = (type) => TYPE_COLORS[type] || "#9ad3e0";

// Where things sit on the pokedex.glb model (raw model units, before scaling).
// Measured from a straight-on render of the model.
export const SCREENS = {
  main: { center: [-4.65, 1.89, -0.3], size: [6.3, 4.2], px: [768, 512] },
  info: { center: [5.3, 2.8, -0.44], size: [5.55, 2.45], px: [768, 340] },
  types: { center: [-5.82, -5.02, -0.555], size: [2.88, 1.03], px: [384, 138] },
  height: { center: [3.6, -3.57, -0.58], size: [2.72, 1.12], px: [384, 158] },
  weight: { center: [7.0, -3.57, -0.58], size: [2.72, 1.12], px: [384, 158] },
};

// Clickable spots on the model. shape: "box" [w,h] or "circle" radius
export const BUTTONS = {
  dpadUp: { pos: [-2.5, -3.88, -0.44], box: [0.62, 0.62], label: "Main screen: next page" },
  dpadDown: { pos: [-2.5, -5.22, -0.44], box: [0.62, 0.62], label: "Main screen: previous page" },
  dpadLeft: { pos: [-3.17, -4.55, -0.44], box: [0.62, 0.62], label: "Previous Pokemon" },
  dpadRight: { pos: [-1.83, -4.55, -0.44], box: [0.62, 0.62], label: "Next Pokemon" },
  yellow: { pos: [-5.75, -2.4, -0.42], box: [1.6, 0.5], label: "Shiny on/off" },
  blue: { pos: [-3.6, -2.4, -0.42], box: [1.6, 0.5], label: "Play cry" },
  red: { pos: [-6.67, -0.91, -0.12], circle: 0.42, label: "Random Pokemon" },
  lens: { pos: [-7.5, 7.6, 1.02], circle: 1.05, label: "Switch 3D view" },
  entryPrev: { pos: [3.27, -1.97, -0.5], box: [0.85, 0.9], label: "Previous entry" },
  entryNext: { pos: [4.2, -1.97, -0.5], box: [0.85, 0.9], label: "Next entry" },
  search: { pos: [7.73, -1.91, -0.4], circle: 0.45, label: "Search" },
};

// Loads an image once (CORS-enabled so it can be drawn into canvases/textures)
const imageCache = new Map();
export function loadImage(url) {
  if (!url) return Promise.resolve(null);
  if (imageCache.has(url)) return imageCache.get(url);
  const p = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
  imageCache.set(url, p);
  return p;
}

import { typeColor } from "./pokedexData";

// Drawing for the little LCD screens on the 3D model.
// Each function paints onto a 2D canvas that is used as a texture.

const FONT = '"Pokemon Classic", monospace';
const INK = "#16233a";
const INK_SOFT = "rgba(22, 35, 58, 0.55)";

function lcdBackground(ctx, w, h, tint = "#9fd3df") {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#c4ecf2");
  g.addColorStop(1, tint);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function lcdFinish(ctx, w, h) {
  // scanlines
  ctx.fillStyle = "rgba(10, 40, 60, 0.06)";
  for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 2);
  // soft vignette
  const v = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
  v.addColorStop(0, "rgba(0,0,0,0)");
  v.addColorStop(1, "rgba(0,20,40,0.28)");
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
}

function noise(ctx, w, h) {
  const img = ctx.createImageData(w, h);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = 120 + Math.random() * 110;
    img.data[i] = n * 0.75;
    img.data[i + 1] = n * 0.95;
    img.data[i + 2] = n;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

function wrap(ctx, text, maxWidth) {
  const words = text.split(" ");
  const lines = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function fitText(ctx, text, maxW, size, minSize = 10) {
  let s = size;
  ctx.font = `${s}px ${FONT}`;
  while (ctx.measureText(text).width > maxW && s > minSize) {
    s -= 1;
    ctx.font = `${s}px ${FONT}`;
  }
  return s;
}

const pad3 = (n) => String(n).padStart(4, "0");

// Sprites have lots of empty space around them; find the part that's drawn
const boundsCache = new WeakMap();
function spriteBounds(img) {
  if (boundsCache.has(img)) return boundsCache.get(img);
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  let b = { x: 0, y: 0, w: img.width, h: img.height };
  try {
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (let y = 0; y < c.height; y++)
      for (let x = 0; x < c.width; x++)
        if (d[(y * c.width + x) * 4 + 3] > 20) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
    if (x1 >= 0) b = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  } catch {
    // image without CORS headers: just draw the whole thing
  }
  boundsCache.set(img, b);
  return b;
}

const STAT_LABELS = {
  hp: "HP",
  attack: "ATK",
  defense: "DEF",
  "special-attack": "SP.ATK",
  "special-defense": "SP.DEF",
  speed: "SPD",
};

// MAIN SCREEN (left): sprite page or base stats page
export function drawMain(ctx, w, h, { pokemon, sprite, status, page, shiny }) {
  if (status === "loading" && !pokemon) {
    noise(ctx, w, h);
    ctx.fillStyle = INK;
    ctx.font = `28px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText("BOOTING...", w / 2, h / 2);
    lcdFinish(ctx, w, h);
    return;
  }

  lcdBackground(ctx, w, h);
  if (!pokemon) {
    lcdFinish(ctx, w, h);
    return;
  }

  // header bar
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, w, 64);
  ctx.fillStyle = "#c4ecf2";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  fitText(ctx, pokemon.displayName.toUpperCase(), w - 220, 30);
  ctx.fillText(pokemon.displayName.toUpperCase(), 22, 34);
  ctx.textAlign = "right";
  ctx.font = `26px ${FONT}`;
  ctx.fillText(`#${pad3(pokemon.speciesId)}`, w - 22, 34);

  if (page === 0) {
    // sprite, drawn big and pixel-sharp
    if (sprite) {
      const b = spriteBounds(sprite);
      const big = sprite.width > 200; // official artwork fallback
      ctx.imageSmoothingEnabled = big;
      const boxH = h - 64 - 70;
      const boxW = w - 120;
      let scale = Math.min(boxH / b.h, boxW / b.w);
      if (!big) scale = Math.max(1, Math.floor(scale));
      const sw = b.w * scale;
      const sh = b.h * scale;
      const top = 64 + 18 + (boxH - sh);
      // shadow
      ctx.fillStyle = "rgba(22,35,58,0.18)";
      ctx.beginPath();
      ctx.ellipse(w / 2, top + sh + 4, sw * 0.32, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.drawImage(sprite, b.x, b.y, b.w, b.h, (w - sw) / 2, top, sw, sh);
    }
    if (shiny) {
      ctx.fillStyle = "#d9a400";
      ctx.font = `22px ${FONT}`;
      ctx.textAlign = "left";
      ctx.fillText("* SHINY", 22, h - 28);
    }
    ctx.fillStyle = INK_SOFT;
    ctx.font = `16px ${FONT}`;
    ctx.textAlign = "right";
    ctx.fillText("PG 1/2", w - 20, h - 26);
  } else {
    // base stats bars
    const stats = pokemon.stats;
    const top = 92;
    const rowH = (h - top - 46) / stats.length;
    const labelW = 150;
    const barMax = w - labelW - 120;
    ctx.textBaseline = "middle";
    stats.forEach((s, i) => {
      const y = top + i * rowH + rowH / 2;
      ctx.fillStyle = INK;
      ctx.font = `20px ${FONT}`;
      ctx.textAlign = "left";
      ctx.fillText(STAT_LABELS[s.name] || s.name, 22, y);
      ctx.textAlign = "right";
      ctx.fillText(String(s.value), labelW + 70, y);
      ctx.fillStyle = "rgba(22,35,58,0.15)";
      ctx.fillRect(labelW + 90, y - 11, barMax, 22);
      ctx.fillStyle = s.value >= 100 ? "#2f8f5b" : s.value >= 60 ? "#2d6e9e" : "#b5523b";
      ctx.fillRect(labelW + 90, y - 11, Math.min(1, s.value / 200) * barMax, 22);
    });
    const total = stats.reduce((a, s) => a + s.value, 0);
    ctx.fillStyle = INK;
    ctx.font = `18px ${FONT}`;
    ctx.textAlign = "left";
    ctx.fillText(`TOTAL ${total}`, 22, h - 26);
    ctx.fillStyle = INK_SOFT;
    ctx.font = `16px ${FONT}`;
    ctx.textAlign = "right";
    ctx.fillText("PG 2/2", w - 20, h - 26);
  }

  if (status === "loading") {
    ctx.fillStyle = "rgba(196,236,242,0.75)";
    ctx.fillRect(0, h / 2 - 34, w, 68);
    ctx.fillStyle = INK;
    ctx.font = `26px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText("SEARCHING...", w / 2, h / 2);
  }
  if (status === "error") {
    ctx.fillStyle = "#b8322a";
    ctx.fillRect(0, h / 2 - 40, w, 80);
    ctx.fillStyle = "#fff";
    ctx.font = `24px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText("NO DATA FOUND", w / 2, h / 2 - 10);
    ctx.font = `14px ${FONT}`;
    ctx.fillText("check the name and try again", w / 2, h / 2 + 20);
  }
  lcdFinish(ctx, w, h);
}

// INFO SCREEN (right): species + Pokedex entry
export function drawInfo(ctx, w, h, { pokemon, entryIndex }) {
  lcdBackground(ctx, w, h);
  if (!pokemon) {
    lcdFinish(ctx, w, h);
    return;
  }
  const entries = pokemon.entries;
  const idx = ((entryIndex % entries.length) + entries.length) % entries.length;
  const entry = entries[idx];

  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  ctx.fillStyle = INK;
  fitText(ctx, (pokemon.genus || "Pokemon").toUpperCase(), w - 40, 24);
  ctx.fillText((pokemon.genus || "Pokemon").toUpperCase(), 20, 16);
  ctx.fillRect(20, 48, w - 40, 3);

  // find a font size where the entry fits
  const boxTop = 62;
  const boxH = h - boxTop - 40;
  let size = 30;
  let lines;
  for (; size >= 11; size--) {
    ctx.font = `${size}px ${FONT}`;
    lines = wrap(ctx, entry.text, w - 40);
    if (lines.length * size * 1.45 <= boxH) break;
  }
  lines.forEach((l, i) => ctx.fillText(l, 20, boxTop + i * size * 1.45));

  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = INK_SOFT;
  ctx.font = `14px ${FONT}`;
  ctx.fillText(entry.game ? `POKEMON ${entry.game.toUpperCase()}` : "", 20, h - 14);
  ctx.textAlign = "right";
  ctx.fillText(`${idx + 1}/${entries.length}`, w - 20, h - 14);
  lcdFinish(ctx, w, h);
}

// TYPE SCREEN (bottom left)
export function drawTypes(ctx, w, h, { pokemon }) {
  lcdBackground(ctx, w, h);
  if (pokemon) {
    const types = pokemon.types;
    const gap = 12;
    const bw = (w - 24 - gap * (types.length - 1)) / types.length;
    types.forEach((t, i) => {
      const x = 12 + i * (bw + gap);
      ctx.fillStyle = typeColor(t);
      ctx.beginPath();
      ctx.roundRect(x, 24, bw, h - 48, 14);
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.25)";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = "#fff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      fitText(ctx, t.toUpperCase(), bw - 16, 22);
      ctx.fillText(t.toUpperCase(), x + bw / 2, h / 2 + 2);
    });
  }
  lcdFinish(ctx, w, h);
}

// SMALL READOUT (height / weight)
export function drawReadout(ctx, w, h, { label, value }) {
  lcdBackground(ctx, w, h);
  ctx.fillStyle = INK_SOFT;
  ctx.font = `20px ${FONT}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(label, 16, 14);
  ctx.fillStyle = INK;
  ctx.textAlign = "right";
  ctx.textBaseline = "alphabetic";
  fitText(ctx, value, w - 32, 46);
  ctx.fillText(value, w - 16, h - 22);
  lcdFinish(ctx, w, h);
}

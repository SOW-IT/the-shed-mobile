import { fileURLToPath } from "node:url";
import jpeg from "jpeg-js";
import { runnerImport } from "vite";

const load = async (path) => (await runnerImport(fileURLToPath(new URL("../../" + path, import.meta.url)), { configFile: false, logLevel: "silent" })).module;
const { groundCamera, EXTRA_ROWS, EDGE_FADE, paintingHeight } = await load("src/world/groundFrame.ts");
const { garden, places, floorColours } = await load("src/world/palette.ts");
const { PLACE_OBSTACLES } = await load("shared/world.ts");
export const floors = floorColours;
export const painting = (name) => new URL("../../assets/images/world/" + name + ".jpg", import.meta.url);

/** Pigments before the floor lighting pass. */
const floorBases = {
  garden: garden.lawn,
  backyard: places.backyard.grass,
  beach: places.beach.sand,
  campfire: places.campfire.grass,
  cafe: places.cafe.floor,
  chapel: places.chapel.floor,
  library: places.library.floor,
  home: places.home.floor,
};

const clamp = (v) => Math.min(1, Math.max(0, v));
const fract = (v) => v - Math.floor(v);
const hash = (x, y) => (Math.imul(Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801), 2246822519) >>> 0) / 4294967296;
const rgb = (hex) => hex.slice(1).match(/../g).map((s) => parseInt(s, 16));
const pool = (x, z) => clamp(1 - x * x - z * z) ** 2;

// Staggered board ends, fine curved grain and the light falling through panes.
function boards(name, x, z, tint) {
  const row = z * (name === "library" ? 2.6 : 1.8);
  const along = x / 3 + hash(Math.floor(row), 3);
  const edge = fract(row);
  const grain = Math.sin(34 * row + 2 * Math.sin(2 * x + row));
  tint((hash(Math.floor(along), Math.floor(row)) - 0.5) * 16 + grain * 2);
  if (edge < 0.046 || fract(along) < 0.009) tint(-32);
  else if (edge < 0.09) tint(17);
  const u = x - z * 0.48;
  const pane = fract(u / 1.45);
  if (name === "chapel") {
    const glass = places.chapel.glass[Math.floor(Math.abs(u / 1.45)) % 4];
    tint(0, glass, 0.45 * clamp(10 * (pane - 0.08)) * pool((x - 1) / 6, (z + 1) / 11));
  } else if (name !== "library") {
    const beam = pool((u - 1) / 4, (z + 1) / 10);
    tint(0, "#fff4b2", beam * (pane < 0.12 || fract(z / 2.8) < 0.06 ? 0.09 : 0.47));
  }
}

const colours = new Map();
export function paint(name) {
  const { width } = groundCamera;
  const height = paintingHeight;
  const data = Buffer.alloc(width * height * 4);
  const base = rgb(floorBases[name]);
  const edgeColour = rgb(floors[name]);
  const lamps = PLACE_OBSTACLES[name].filter(({ id }) => id.startsWith("lamp") || id === "table" || id === "arcade" || id === "fire");
  const colour = [...base];
  function tint(light, hex, alpha = 0) {
    if (hex && !colours.has(hex)) colours.set(hex, rgb(hex));
    const target = colours.get(hex);
    for (let k = 0; k < 3; k++) colour[k] += light + (target ? (target[k] - colour[k]) * alpha : 0);
  }
  for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
    const { x, z } = groundCamera.ground(i + 0.5, j + 0.5 - EXTRA_ROWS);
    // Feather the perimeter into the solid floor beneath the painting.
    const edge = clamp(Math.min(i, j, width - 1 - i, height - 1 - j) / EDGE_FADE);
    const fade = edge * edge * (3 - 2 * edge);
    for (let k = 0; k < 3; k++) colour[k] = base[k];
    const sun = pool((x - 2) / 10, (z - 2) / 16);
    const night = name === "campfire" || name === "library";
    tint(0, "#263453", (night ? 0.52 : 0.26) * (1 - 0.82 * sun));
    if (name === "beach") {
      const ripple = z * 11 + Math.sin(x * 2 + z) * 1.4;
      tint(5 * Math.sin(ripple) + 3 * Math.sin(ripple * 2), "#fff4ca", sun * 0.54);
      if (hash(i, j) < 0.014) tint(-28);
    } else if (name === "garden" || name === "backyard" || name === "campfire") {
      const dapple = Math.sin(x * 2 + z) + Math.sin(z * 3 - x) + Math.sin(x * 5 + z * 4) * 0.4;
      tint(4 * dapple, "#ffe789", (night ? 0.03 : 0.34) * sun * clamp(0.55 + dapple * 0.53));
      // Short paired leaf strokes in loose clumps.
      const a = x * 4, b = z * 4;
      const seed = hash(Math.floor(a), Math.floor(b));
      if (seed < 0.14 && Math.abs(Math.abs(fract(a) - 0.5) - 0.32 * (1 - fract(b))) < 0.085 && fract(b) < 0.76) tint(seed < 0.09 ? -21 : 27);
    } else boards(name, x, z, tint);
    // Two overlapping slopes behind the arch and pines, in the distance.
    if ((name === "garden" || name === "campfire") && z < -12) {
      const far = name === "garden" ? garden.farHill : places.campfire.pine;
      const near = name === "garden" ? garden.nearHill : places.campfire.pineLight;
      tint(0, far, clamp((-z - 18 - 0.025 * (x + 16) ** 2) / 1.5));
      tint(0, near, clamp((-z - 14 - 0.022 * (x - 17) ** 2) / 1.5));
    }
    if (name === "campfire" && j < 310) {
      // A cool horizon behind the pines. Each patch of sky has at most
      // one star, offset from its neighbours by two independent hashes.
      const ridge = 261 + 18 * Math.sin(i / 98) + 6 * Math.sin(i / 41);
      if (j < ridge) {
        tint(0, places.campfire.sky, 1);
        tint(0, "#887DAA", 0.56 * clamp((j - 95) / 190) ** 2);
        const col = Math.floor(i / 46), row = Math.floor(j / 36);
        const dx = i % 46 - 5 - hash(col, row + 15) * 36;
        const dy = j % 36 - 5 - hash(col, row + 72) * 26;
        const strength = hash(col, row + 31);
        tint(0, "#FFF6D6", strength * (pool(dx / 2, dy / 2) + 0.14 * pool(dx / 5, dy / 5)));
      }
    }
    for (const lamp of lamps) {
      const dx = x - lamp.x, dz = z - lamp.z;
      if (lamp.id === "fire") {
        tint(0, places.campfire.dirt, clamp((1.1 - Math.hypot(dx / 3.5, dz / 3.1)) * 6));
        tint(0, "#ff963f", 0.82 * pool(dx / 5.5, dz / 5));
        tint(0, "#ffe488", pool(dx / 2.3, dz / 2));
      } else if (lamp.id === "arcade") {
        tint(0, garden.arcadeScreen, 0.68 * pool(dx / 1.2, (dz - 0.6) / 1.7));
      } else if (name === "library") tint(0, "#ffd577", 0.78 * pool(dx / 2.6, dz / 2.4));
    }
    const offset = (j * width + i) * 4;
    for (let k = 0; k < 3; k++) data[offset + k] = Math.round(255 * clamp((edgeColour[k] + fade * (colour[k] - edgeColour[k])) / 255));
    data[offset + 3] = 255;
  }
  return jpeg.encode({ width, height, data }, 78).data;
}

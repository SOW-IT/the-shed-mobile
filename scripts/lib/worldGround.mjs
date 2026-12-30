import { fileURLToPath } from "node:url";
import jpeg from "jpeg-js";
import { PNG } from "pngjs";
import { runnerImport } from "vite";

const load = async (path) => (await runnerImport(fileURLToPath(new URL("../../" + path, import.meta.url)), { configFile: false, logLevel: "silent" })).module;
const { groundCamera, EXTRA_ROWS, EDGE_FADE, paintingHeight } = await load("src/world/groundFrame.ts");
const { garden, places, floorColours } = await load("src/world/palette.ts");
const { PLOT_SIZE, PLOTS } = await load("shared/farm.ts");
const { PLACE_OBSTACLES, PORTAL_RADIUS, PORTALS, SIGNPOST } = await load("shared/world.ts");
const { COURT, HEDGES, LILY_PADS, STEPS, TREES, YARD_BARREL, YARD_FENCE, YARD_TREES } = await load("src/world/gardenLayout.ts");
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

const smooth = (from, to, v) => {
  const t = clamp((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};
const noise = (a, b) => {
  const i = Math.floor(a), j = Math.floor(b);
  const u = smooth(0, 1, a - i), v = smooth(0, 1, b - j);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
};

const SUN = { x: -0.62, z: -0.42 };
const POND = { x: -2.9, z: 2.2, rx: 1.95, rz: 1.5 };
const board = ({ x, z }, wide, tall) => [x, z, wide, 0.16, tall];
const spot = (id) => PLACE_OBSTACLES.garden.find((one) => one.id === id);
const box = ([x, z, wide, deep, tall, from = 0]) => ({ x, z, wide: wide / 2, deep: deep / 2, tall, from });
const tree = ([x, z, size]) => ({ x, z, high: 2.2 * size, r: 1.2 * size, stem: 0.17 * size, leafy: true });
const pads = (place) => PORTALS[place].map(({ x, z }) => ({ x, z, r: PORTAL_RADIUS + 0.05, rz: PORTAL_RADIUS + 0.05, tall: 0.11 }));
const OUTDOORS = {
  garden: {
    boxes: [...HEDGES, board(spot("notices"), 1.24, 1.8), board(SIGNPOST, 0.8, 1.35), [spot("arcade").x, spot("arcade").z, 0.8, 0.6, 1.4]].map(box),
    rounds: [...TREES.map(tree), { x: spot("garden-table").x, z: spot("garden-table").z, high: 0.6, r: 0.52, stem: 0.1, leafy: false }],
    slabs: [{ ...COURT, rz: COURT.r, tall: 0.24 }, ...STEPS.map(([x, z]) => ({ x, z, r: 0.42, rz: 0.36, tall: 0.11 })), ...pads("garden")],
  },
  backyard: {
    boxes: [
      ...Array.from({ length: Math.round((2 * YARD_FENCE.half) / YARD_FENCE.step) + 1 }, (_, n) => [n * YARD_FENCE.step - YARD_FENCE.half, YARD_FENCE.z, 0.16, 0.16, YARD_FENCE.tall]),
      ...YARD_FENCE.rails.map((high) => [0, YARD_FENCE.z, 11, 0.06, high + 0.07, high - 0.07]),
      ...PLOTS.map(({ x, z }) => [x, z, PLOT_SIZE.w + 0.16, PLOT_SIZE.d + 0.16, 0.08]),
      [YARD_BARREL.x, YARD_BARREL.z, 0.66, 0.5, 0.9],
    ].map(box),
    rounds: YARD_TREES.map(tree),
    slabs: pads("backyard"),
  },
};

const slabShade = (slabs, x, z) => slabs.reduce((most, slab) => {
  const away = Math.hypot((x - slab.x - SUN.x * slab.tall) / slab.r, (z - slab.z - SUN.z * slab.tall) / slab.rz);
  return away > 2 ? most : Math.max(most, 0.85 * (1 - smooth(1, 1 + 0.12 / slab.r, away)));
}, 0);

const boxShade = (boxes, x, z) => {
  let most = 0;
  for (const box of boxes) {
    const dx = x - box.x, dz = z - box.z;
    if (dx > box.wide + 0.5 || dx < -box.wide - box.tall || dz > box.deep + 0.5 || dz < -box.deep - box.tall) continue;
    for (let n = 0; n <= 8; n++) {
      const out = box.from + (n / 8) * (box.tall - box.from);
      const away = Math.hypot(Math.max(0, Math.abs(dx - SUN.x * out) - box.wide), Math.max(0, Math.abs(dz - SUN.z * out) - box.deep));
      most = Math.max(most, 1 - smooth(-0.03, 0.05 + 0.1 * out, away));
    }
    if (box.from > 0) continue;
    const near = Math.hypot(Math.max(0, Math.abs(dx) - box.wide), Math.max(0, Math.abs(dz) - box.deep));
    most = Math.max(most, 0.55 * (1 - smooth(0, 0.32, near)));
  }
  return most;
};

const roundShade = (rounds, x, z) => {
  let most = 0;
  for (const { x: at, z: to, high, r, stem, leafy } of rounds) {
    const dx = x - at, dz = z - to;
    if (Math.abs(dx) > high + r * 1.5 || Math.abs(dz) > high + r * 1.5) continue;
    const ragged = leafy ? 0.16 * (noise(x * 3.1, z * 3.1) - 0.5) : 0;
    const crown = 1 - smooth(0.86, 1.06, Math.hypot((dx - SUN.x * high) / r, (dz - SUN.z * high) / (r * 0.86)) + ragged);
    const fleck = leafy ? 0.55 * smooth(0.6, 0.95, noise(x * 4.1 + 9, z * 4.7)) : 0;
    const along = clamp((dx * SUN.x + dz * SUN.z) / (SUN.x ** 2 + SUN.z ** 2) / high) * high;
    const trunk = 1 - smooth(stem * 0.8, stem * 1.5, Math.hypot(dx - SUN.x * along, dz - SUN.z * along));
    const foot = 0.8 * (1 - smooth(0, stem * 3.2, Math.hypot(dx, dz * 1.3)));
    most = Math.max(most, crown * (1 - fleck), trunk, foot);
  }
  return most;
};

function lawn(x, z, tint) {
  const lie = 0.6 * noise(x / 2.6 + 7, z / 2.1) + 0.4 * noise(x + 31, z / 0.8) - 0.5;
  tint(0, lie > 0 ? "#f6ec86" : "#2a7a5a", Math.min(0.28, Math.abs(lie) * 0.72));
  tint((noise(x * 3.4, z * 4.2) - 0.5) * 16 + (hash(Math.floor(x * 38), Math.floor(z * 30)) - 0.5) * 7);
  const a = x * 5.2 + z * 0.7, b = z * 3.6;
  const seed = hash(Math.floor(a), Math.floor(b));
  if (seed < 0.4) {
    const u = fract(a) - 0.25 - 0.5 * hash(Math.floor(a), Math.floor(b) + 77), v = 1 - fract(b);
    const lean = (hash(Math.floor(a) + 13, Math.floor(b)) - 0.5) * 0.7;
    if (Math.abs(u - lean * v * v) < 0.055 * (1 - v)) tint(seed < 0.18 ? 20 : -17);
  }
}

function pond(x, z, tint) {
  const dx = x - POND.x, dz = z - POND.z;
  const wobble = 0.05 * (noise(x * 2.3 + 5, z * 2.3) - 0.5);
  const out = Math.hypot(dx / POND.rx, dz / POND.rz) + wobble;
  if (out > 1.35) return false;
  tint(0, "#1d3b4e", 0.45 * (1 - smooth(1.1, 1.22, out)));
  const rim = 1 - smooth(1.1, 1.13, out);
  tint(0, "#e9dcc0", rim);
  tint((noise(x * 6, z * 6) - 0.5) * 34 * rim);
  const water = 1 - smooth(0.985, 1.005, out);
  if (water === 0) return rim > 0;
  const back = clamp((dz / POND.rz + 1) / 2);
  tint(0, "#63cfca", water);
  tint(0, "#1f7d96", water * smooth(1, 0.35, out) * 0.88);
  tint(0, "#d9f4f2", water * 0.42 * (1 - back) ** 1.6);
  const ripple = Math.abs(Math.sin(noise(x * 2.2, z * 3.4) * 9 + z * 3));
  tint(0, "#dffcf4", water * 0.26 * smooth(0.12, 0, ripple));
  const bank = Math.hypot((dx + 0.16) / POND.rx, (dz + 0.13) / POND.rz);
  tint(0, "#0d4356", water * 0.62 * smooth(0.9, 1.03, bank + (dx * 0.62 + dz * 0.42 > 0 ? 0 : -1)));
  for (const [px, pz] of LILY_PADS) tint(0, "#0d4356", water * 0.5 * (1 - smooth(0.7, 1.25, Math.hypot((x - px + 0.1) / 0.28, (z - pz + 0.09) / 0.26))));
  return true;
}

const SKYLINE = 268;
const HILLS = [
  { colour: "#a5cfc8", light: "#e9f3da", soft: 1.4, tops: [[250, 206, 900], [820, 186, 1500], [1490, 200, 1100], [1900, 214, 900]] },
  { colour: "#7fb998", light: "#e3efb8", soft: 1.1, tops: [[-40, 214, 900], [520, 226, 1000], [1180, 222, 1200], [1760, 206, 1100]] },
];
const crest = (i, tops) => tops.reduce((top, [at, high, wide]) => Math.min(top, high + (i - at) ** 2 / wide), SKYLINE);

function distance(i, j, tint) {
  const bushes = SKYLINE - 10 - 17 * noise(i / 27, 4) - 9 * noise(i / 9, 9);
  const beyond = 1 - smooth(-3, 3, j - SKYLINE);
  tint(0, "#a7dbee", beyond);
  tint(0, "#fff3d3", beyond * smooth(60, SKYLINE - 30, j) * 0.85);
  const cloud = smooth(0.5, 0.72, 0.62 * noise(i / 150 + 5, j / 26) + 0.38 * noise(i / 44, j / 11 + 3));
  tint(0, "#fffef8", beyond * cloud * 0.8);
  for (const { colour, light, soft, tops } of HILLS) {
    const top = crest(i, tops) - 2.4 * noise(i / 8, 31);
    const on = beyond * smooth(-soft, soft, j - top);
    tint(0, colour, on);
    tint((noise(i / 9, j / 4) - 0.5) * 14 * on);
    tint(0, light, on * 0.5 * smooth(0, 60, j - top));
  }
  const on = beyond * smooth(-1.2, 1.2, j - bushes);
  tint(0, "#4f9474", on);
  tint((noise(i / 6, j / 5) - 0.5) * 34 * on);
  tint(0, "#d3e8a0", on * 0.4 * (1 - smooth(0, 9, j - bushes)));
  tint(0, "#2c6a5a", on * 0.4 * smooth(8, 26, j - bushes));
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
  const outdoors = OUTDOORS[name];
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
    } else if (outdoors) {
      lawn(x, z, tint);
      tint(0, "#ffe789", 0.1 + 0.26 * sun);
      if (name !== "garden" || !pond(x, z, tint)) tint(0, "#17405e", 0.46 * Math.max(boxShade(outdoors.boxes, x, z), roundShade(outdoors.rounds, x, z), slabShade(outdoors.slabs, x, z)));
    } else if (name === "campfire") {
      const dapple = Math.sin(x * 2 + z) + Math.sin(z * 3 - x) + Math.sin(x * 5 + z * 4) * 0.4;
      tint(4 * dapple, "#ffe789", 0.03 * sun * clamp(0.55 + dapple * 0.53));
      // Short paired leaf strokes in loose clumps.
      const a = x * 4, b = z * 4;
      const seed = hash(Math.floor(a), Math.floor(b));
      if (seed < 0.14 && Math.abs(Math.abs(fract(a) - 0.5) - 0.32 * (1 - fract(b))) < 0.085 && fract(b) < 0.76) tint(seed < 0.09 ? -21 : 27);
    } else boards(name, x, z, tint);
    // Two overlapping slopes behind the arch and pines, in the distance.
    if (outdoors) {
      tint(0, "#dcebc0", 0.4 * smooth(9, 21, -z));
      if (j < SKYLINE + 6) distance(i, j, tint);
    }
    if (name === "campfire" && z < -12) {
      const far = places.campfire.pine;
      const near = places.campfire.pineLight;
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
        tint(0, garden.arcadeScreen, 0.42 * pool(dx / 1.2, (dz - 0.6) / 1.7));
      } else if (name === "library") tint(0, "#ffd577", 0.78 * pool(dx / 2.6, dz / 2.4));
    }
    const offset = (j * width + i) * 4;
    for (let k = 0; k < 3; k++) data[offset + k] = Math.round(255 * clamp((edgeColour[k] + fade * (colour[k] - edgeColour[k])) / 255));
    data[offset + 3] = 255;
  }
  return jpeg.encode({ width, height, data }, 78).data;
}

export const leavesPicture = new URL("../../assets/images/world/leaves.png", import.meta.url);
export function paintLeaves() {
  const size = 96;
  const png = new PNG({ width: size, height: size });
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    let best = { at: 9, light: 0 };
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const [a, b] = [Math.floor(i / 8) + di, Math.floor(j / 6) + dj];
      const [u, v] = [i / 8 - a - 0.2 - 0.6 * hash(a + 5, b + 5), j / 6 - b - 0.2 - 0.6 * hash(a + 50, b + 9)];
      const lean = (hash(a + 21, b + 3) - 0.5) * 1.6;
      const at = Math.hypot(u + v * lean * 0.4, v * 1.35);
      if (at < best.at) best = { at, light: hash(a + 77, b + 41) - v * 0.55 };
    }
    const edge = smooth(0.42, 0.62, best.at);
    const light = best.light > 0.55 && edge < 0.5;
    const k = (j * size + i) * 4;
    const [r, g, b] = light ? [226, 246, 150] : [12, 58, 56];
    png.data.set([r, g, b, Math.round(12 * (light ? 5 * (1 - edge) * clamp(best.light) : 4 * edge + 3 * clamp(0.45 - best.light)))], k);
  }
  return PNG.sync.write(png);
}

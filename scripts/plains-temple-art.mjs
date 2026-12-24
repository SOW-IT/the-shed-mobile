#!/usr/bin/env node
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PINNED } from "./lib/pinnedBrowser.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "assets/images/plains");
const { runnerImport } = await import("vite");
const load = async (file) => (await runnerImport(join(ROOT, file), { configFile: false, logLevel: "silent" })).module;
const { PLAINS } = await load("shared/plains.ts");
const { PICTURE_SCALE } = await load("shared/plainsLayout.ts");

const INK = "#1f2d38";
const SLAB = ["#7fa9a3", "#87b1aa", "#77a19c", "#8db7ae"];
const SLAB_LINE = "#5d8784";
const WALL_TOP = "#3f5f6b";
const WALL_FACE = "#567c86";
const WALL_LINE = "#34505b";
const WATER = "#2f7f93";
const MOSS = "#5f9e6b";
const CORAL = "#ef8f73";
const GOLD = "#f2c75c";

const seeded = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

const templeField = () => {
  const { layout, dungeon } = PLAINS.temple;
  const { art, edges, blocks } = layout;
  const across = PICTURE_SCALE.across;
  const down = PICTURE_SCALE.down;
  const width = Math.round((art.maxX - art.minX) * across);
  const height = Math.round((art.maxZ - art.minZ) * down);
  const px = (x) => (x - art.minX) * across;
  const pz = (z) => (z - art.minZ) * down;
  const random = seeded(4711);
  const rooms = [...dungeon.chambers.map((chamber) => chamber.box), dungeon.hall.box];
  const insideRoom = (x, z, margin) => rooms.some((box) => x > box.minX + margin && x < box.maxX - margin && z > box.minZ + margin && z < box.maxZ - margin);
  const slabs = [];
  for (let row = 0; row * 1.5 < edges.maxZ - edges.minZ; row++) {
    const z = edges.minZ + row * 1.5;
    for (let x = edges.minX - (row % 2) * 1.1; x < edges.maxX; x += 2.2) {
      slabs.push(`<rect x="${px(x) + 2}" y="${pz(z) + 2}" width="${2.2 * across - 4}" height="${1.5 * down - 4}" rx="7" fill="${SLAB[Math.floor(random() * SLAB.length)]}"/>`);
      if (random() < 0.13) slabs.push(`<path d="M${px(x + 0.4)} ${pz(z + 0.3)} l${20 + random() * 26} ${9 + random() * 9} l${10 + random() * 16} ${-6 - random() * 5}" fill="none" stroke="${SLAB_LINE}" stroke-width="2.5"/>`);
    }
  }
  const scattered = [];
  for (let i = 0; i < 260; i++) {
    const x = edges.minX + random() * (edges.maxX - edges.minX);
    const z = edges.minZ + random() * (edges.maxZ - edges.minZ);
    if (!insideRoom(x, z, 0.7)) continue;
    const a = px(x);
    const b = pz(z);
    const kind = random();
    if (kind < 0.24) scattered.push(`<ellipse cx="${a}" cy="${b}" rx="${22 + random() * 38}" ry="${7 + random() * 11}" fill="#a8dfe0" opacity="0.3"/><ellipse cx="${a - 6}" cy="${b - 2}" rx="${10 + random() * 14}" ry="3" fill="#e8ffff" opacity="0.38"/>`);
    else if (kind < 0.6) scattered.push(`<g fill="${MOSS}" opacity="0.72"><ellipse cx="${a}" cy="${b}" rx="13" ry="4"/><ellipse cx="${a + 11}" cy="${b + 3}" rx="8" ry="3"/><ellipse cx="${a - 9}" cy="${b + 3}" rx="7" ry="2.5"/></g>`);
    else if (kind < 0.74) scattered.push(`<path d="M${a} ${b} q-6 -8 0 -14 M${a} ${b} q5 -8 11 -11 M${a} ${b} q-9 -4 -13 -10" fill="none" stroke="${CORAL}" stroke-width="4" stroke-linecap="round" opacity="0.8"/>`);
    else scattered.push(`<ellipse cx="${a}" cy="${b}" rx="6" ry="3.5" fill="#c7dcd3" stroke="${SLAB_LINE}" stroke-width="1.5"/>`);
  }
  const emblem = (box, size) => {
    const a = px((box.minX + box.maxX) / 2);
    const b = pz((box.minZ + box.maxZ) / 2);
    const rx = size * across;
    const ry = size * down;
    const petals = Array.from({ length: 12 }, (_, n) => {
      const turn = (n * Math.PI) / 6;
      return `<ellipse cx="${a + Math.cos(turn) * rx * 0.74}" cy="${b + Math.sin(turn) * ry * 0.74}" rx="${rx * 0.1}" ry="${ry * 0.1}" fill="${n % 2 ? GOLD : "#d6ece4"}"/>`;
    }).join("");
    const swirl = Array.from({ length: 40 }, (_, n) => {
      const turn = n * 0.32;
      const reach = 0.05 + n * 0.012;
      return `${n === 0 ? "M" : "L"}${a + Math.cos(turn) * rx * reach} ${b + Math.sin(turn) * ry * reach}`;
    }).join(" ");
    return `<g opacity="0.5"><ellipse cx="${a}" cy="${b}" rx="${rx}" ry="${ry}" fill="none" stroke="#d6ece4" stroke-width="7"/><ellipse cx="${a}" cy="${b}" rx="${rx * 0.6}" ry="${ry * 0.6}" fill="#5e918f" stroke="${GOLD}" stroke-width="5"/><path d="${swirl}" fill="none" stroke="#d6ece4" stroke-width="6" stroke-linecap="round"/>${petals}</g>`;
  };
  const boxes = blocks.filter((block) => block.shape === "box");
  const paths = (inset) => boxes.map((box) => `M${px(box.minX) + inset} ${pz(box.minZ) + inset} H${px(box.maxX) - inset} V${pz(box.maxZ) - inset} H${px(box.minX) + inset} Z`).join(" ");
  const faces = boxes.map((box) => `<rect x="${px(box.minX)}" y="${pz(box.minZ)}" width="${px(box.maxX) - px(box.minX)}" height="${pz(box.maxZ) - pz(box.minZ)}" fill="${WALL_TOP}"/>`).join("");
  const outlines = `<path d="${paths(-3)}" fill="none" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>`;
  const wallStones = [];
  for (const box of boxes) {
    for (let z = box.minZ + 0.25; z < box.maxZ - 0.3; z += 1.05) {
      for (let x = Math.max(box.minX, art.minX) + 0.15 + random() * 0.4; x < box.maxX - 0.9; x += 1.55) {
        wallStones.push(`<rect x="${px(x)}" y="${pz(z)}" width="${Math.min(1.35, box.maxX - x - 0.1) * across}" height="${0.8 * down}" rx="6" fill="${random() < 0.5 ? "#456874" : "#3b5a66"}" stroke="${WALL_LINE}" stroke-width="2"/>`);
      }
    }
  }
  const lips = rooms.map((box) => `<rect x="${px(box.minX)}" y="${pz(box.minZ)}" width="${px(box.maxX) - px(box.minX)}" height="${0.42 * down}" fill="${INK}" opacity="0.2"/>`).join("");
  const horizon = pz(edges.minZ);
  const pillars = Array.from({ length: 18 }, (_, n) => {
    const a = ((n + 0.5) * width) / 18;
    const broken = n % 5 === 3;
    const top = broken ? horizon * 0.52 : 18;
    return `<rect x="${a - 23}" y="${top}" width="46" height="${horizon - top}" fill="${WALL_FACE}" stroke="${INK}" stroke-width="4"/><path d="M${a - 9} ${top + 8} V${horizon - 14} M${a + 9} ${top + 8} V${horizon - 14}" stroke="${WALL_LINE}" stroke-width="4"/>${broken ? "" : `<rect x="${a - 33}" y="6" width="66" height="18" rx="5" fill="#6d949b" stroke="${INK}" stroke-width="4"/>`}<rect x="${a - 32}" y="${horizon - 20}" width="64" height="20" rx="4" fill="#6d949b" stroke="${INK}" stroke-width="4"/>`;
  }).join("");
  const ripples = Array.from({ length: 80 }, () => `<path d="M${random() * width} ${20 + random() * (horizon - 40)} q14 -7 28 0 t28 0" fill="none" stroke="#7fd0d8" stroke-width="3" opacity="${0.25 + random() * 0.35}"/>`).join("");
  const lamps = rooms.flatMap((box) => [box.minX + 0.55, box.maxX - 0.55].map((x) => {
    const a = px(x);
    const b = pz(box.minZ + 0.75);
    return `<ellipse cx="${a}" cy="${b}" rx="${across * 2.5}" ry="${down * 2.2}" fill="url(#glow)"/><path d="M${a - 13} ${b} h26 l-5 15 h-16 Z" fill="#8d6b3b" stroke="${INK}" stroke-width="3"/><path d="M${a} ${b - 27} q15 17 7 27 h-14 q-9 -10 7 -27 Z" fill="${GOLD}" stroke="${INK}" stroke-width="3"/>`;
  })).join("");
  const halls = `<ellipse cx="${px(dungeon.hall.idol.x)}" cy="${pz(dungeon.hall.idol.z)}" rx="${across * 2.6}" ry="${down * 1.7}" fill="#5e918f" stroke="${GOLD}" stroke-width="7"/>${dungeon.hall.arms.map((arm) => `<ellipse cx="${px(arm.x)}" cy="${pz(arm.z)}" rx="${across * 0.95}" ry="${down * 0.72}" fill="#4c7a80" stroke="#d6ece4" stroke-width="5"/>`).join("")}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" style="display:block"><defs><radialGradient id="glow"><stop offset="0" stop-color="#ffe9a3" stop-opacity="0.62"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient><linearGradient id="deep" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#174d63"/><stop offset="1" stop-color="${WATER}"/></linearGradient></defs><rect width="${width}" height="${height}" fill="${SLAB_LINE}"/>${slabs.join("")}${dungeon.chambers.map((chamber) => emblem(chamber.box, 2.5)).join("")}${emblem({ ...dungeon.hall.box, minZ: dungeon.hall.box.minZ + 5 }, 3.9)}${scattered.join("")}${halls}${lips}${outlines}${faces}${wallStones.join("")}<rect width="${width}" height="${horizon}" fill="url(#deep)"/>${ripples}${pillars}<rect y="${horizon - 5}" width="${width}" height="9" fill="${INK}"/>${lamps}</svg>`;
  return { svg, width, height };
};

const sprite = (body) => `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256" style="display:block"><g stroke="${INK}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">${body}</g></svg>`;
const plain = (body) => `<g stroke="none">${body}</g>`;

const STONE = "#79a39f";
const STONE_LIGHT = "#a5c8bf";
const STONE_DARK = "#557d82";

const idol = ({ eyes, glow, crown, cracks, beaten }) => {
  const back = `<path d="M44 112 q-18 -30 6 -54 q10 20 24 28 q-2 -36 28 -52 q2 26 26 26 q24 0 26 -26 q30 16 28 52 q14 -8 24 -28 q24 24 6 54 Z" fill="${crown}"/><path d="M62 92 q2 -14 -4 -22 M102 66 q-2 -14 2 -22 M154 66 q2 -14 -2 -22 M194 92 q-2 -14 4 -22" fill="none" stroke-width="4"/>`;
  const body = `<path d="M52 238 q-20 -66 18 -104 q58 -26 116 0 q38 38 18 104 Z" fill="${STONE}"/>${plain(`<path d="M172 134 q36 34 24 100 h-28 q18 -50 4 -100 Z" fill="${STONE_DARK}" opacity="0.62"/><path d="M76 144 q-22 32 -15 84 h15 q-8 -42 0 -84 Z" fill="${STONE_LIGHT}" opacity="0.72"/>`)}<path d="M92 236 q-4 -42 36 -44 q40 2 36 44 Z" fill="#cfe3d6"/><path d="M128 230 q-18 -4 -16 -18 q4 -12 16 -10 q11 3 8 12 q-4 8 -11 4" fill="none" stroke="#5e918f" stroke-width="5"/>`;
  const head = `<path d="M66 116 q0 -62 62 -62 q62 0 62 62 q0 50 -62 56 q-62 -6 -62 -56 Z" fill="${STONE_LIGHT}"/>${plain(`<path d="M168 72 q24 22 18 60 q-10 28 -46 38 q38 -40 28 -98 Z" fill="${STONE}" opacity="0.7"/>`)}<path d="M128 58 v22 M104 64 q4 10 0 18 M152 64 q-4 10 0 18" fill="none" stroke-width="4"/>`;
  const eye = (x) => (beaten ? `<path d="M${x - 14} 104 l28 18 M${x + 14} 104 l-28 18" stroke-width="7"/>` : eyes === "shut" ? `<path d="M${x - 17} 110 q17 14 34 0" fill="none" stroke-width="7"/>` : `<ellipse cx="${x}" cy="112" rx="19" ry="${eyes === "wide" ? 17 : 13}" fill="${INK}"/><ellipse cx="${x}" cy="112" rx="${eyes === "wide" ? 12 : 10}" ry="${eyes === "wide" ? 11 : 8}" fill="${glow}" stroke="none"/><ellipse cx="${x - 3}" cy="108" rx="3.5" ry="3" fill="#fffef4" stroke="none"/>`);
  const mouth = beaten || eyes === "shut" ? `<path d="M106 144 h44" stroke-width="6"/>` : `<path d="M100 138 h56 l-7 18 h-42 Z" fill="${INK}"/><path d="M112 139 v9 M128 139 v9 M144 139 v9" stroke="#e8f3ea" stroke-width="7"/>`;
  const brows = eyes === "wide" && !beaten ? `<path d="M80 86 l34 13 M176 86 l-34 13" stroke-width="8"/>` : "";
  const barnacles = `<circle cx="78" cy="196" r="8" fill="#dbe7da" stroke-width="3"/><circle cx="92" cy="184" r="6" fill="#dbe7da" stroke-width="3"/><circle cx="182" cy="204" r="8" fill="#dbe7da" stroke-width="3"/>${plain(`<circle cx="78" cy="196" r="3" fill="${INK}"/><circle cx="92" cy="184" r="2.2" fill="${INK}"/><circle cx="182" cy="204" r="3" fill="${INK}"/><path d="M52 172 q12 -22 28 -18 q-6 16 -28 18 Z M176 160 q20 -2 28 20 q-22 -2 -28 -20 Z" fill="${MOSS}"/>`)}`;
  const split = cracks ? `<path d="M60 206 l18 -12 l-6 -16 l20 -10 M196 186 l-20 -8 l8 -16 l-16 -10 M118 60 l10 14 l-8 12" fill="none" stroke="${glow}" stroke-width="6"/>` : "";
  return `${back}${body}${head}${eye(101)}${eye(155)}${mouth}${brows}${barnacles}${split}`;
};

const ARMS = {
  slam: { tint: "#c9795f", light: "#e8a184" },
  sweep: { tint: "#4f9fb5", light: "#8fd0dc" },
  fire: { tint: "#c9504a", light: "#ef8a5e" },
  frost: { tint: "#7fb4e0", light: "#cdeafc" },
  mend: { tint: "#5fae70", light: "#a8dfa6" },
  call: { tint: "#9a7cc4", light: "#cbb4ea" },
};

const fingers = (light, spots) => spots.map(([x, y, turn, long]) => `<rect x="${x - 13}" y="${y - long}" width="26" height="${long + 14}" rx="13" fill="${light}" transform="rotate(${turn} ${x} ${y})"/>`).join("");
const openHand = (light) => `${fingers(light, [[88, 88, -22, 54], [114, 78, -7, 64], [142, 78, 7, 62], [167, 88, 20, 50]])}<path d="M78 84 q50 -20 100 0 q8 38 -20 60 h-58 q-30 -22 -22 -60 Z" fill="${light}"/>${fingers(light, [[78, 124, -62, 38]])}<path d="M80 92 q46 -20 94 0" fill="none" stroke="${light}" stroke-width="11"/>`;
const HANDS = {
  slam: (light) => `<path d="M72 48 q56 -26 112 0 q16 46 -4 90 q-52 20 -104 0 q-20 -44 -4 -90 Z" fill="${light}"/><path d="M100 40 v44 M128 36 v48 M156 40 v44" fill="none"/><path d="M72 88 q56 18 112 -2" fill="none"/><path d="M70 104 q42 -10 64 12 q-16 22 -58 14 Z" fill="${light}"/>`,
  sweep: (light) => `${openHand(light)}<path d="M24 96 q-14 -34 10 -66 M44 104 q-10 -24 4 -48 M232 96 q14 -34 -10 -66 M212 104 q10 -24 -4 -48" fill="none" stroke="#dff7f8" stroke-width="7"/><path d="M128 126 q-14 -2 -12 -14 q4 -10 14 -8 q9 4 5 11" fill="none"/>`,
  fire: (light) => `${openHand(light)}<path d="M128 26 q34 34 20 62 q-8 20 -22 20 q-22 0 -26 -24 q-2 -14 10 -24 q2 12 10 12 q-4 -26 8 -46 Z" fill="#ffb13d"/><path d="M128 64 q14 16 6 30 q-8 8 -15 0 q-6 -10 9 -30 Z" fill="#fff1a8" stroke="none"/>`,
  frost: (light) => `${openHand(light)}<path d="M128 26 l22 34 l-8 46 h-28 l-8 -46 Z" fill="#eefaff"/><path d="M106 60 h44 M128 26 l-8 34 l8 46 l8 -46 Z" fill="none" stroke-width="4"/><path d="M64 38 l10 16 l-10 16 l-10 -16 Z M198 42 l8 14 l-8 14 l-8 -14 Z" fill="#eefaff" stroke-width="4"/>`,
  mend: (light) => `${openHand(light)}<path d="M128 110 q-34 -12 -30 -46 q28 0 30 26 q2 -30 34 -34 q4 42 -34 54 Z" fill="#e9ffd9"/><path d="M128 110 q-6 -24 -18 -34 M128 110 q4 -26 20 -40" fill="none" stroke="#3f8d55" stroke-width="4"/>`,
  call: (light) => `<path d="M74 34 q58 -34 104 14 q26 30 14 46 q-40 -34 -76 -14 q-34 20 -26 46 q-46 -44 -16 -92 Z" fill="#fff0d9"/><path d="M96 40 q-8 20 -4 38 M126 32 q-6 20 -2 40 M156 42 q-10 16 -8 30" fill="none" stroke-width="4"/><path d="M190 92 q16 -6 26 4 M196 70 q18 -8 32 4" fill="none" stroke="#fff0d9" stroke-width="7"/><path d="M80 96 q48 -18 96 0 q6 32 -18 50 h-58 q-26 -18 -20 -50 Z" fill="${light}"/><path d="M102 92 v26 M126 88 v30 M150 90 v28" fill="none"/>`,
};

const arm = (kind) => {
  const { tint, light } = ARMS[kind];
  return `<ellipse cx="128" cy="232" rx="70" ry="17" fill="${STONE_DARK}"/><path d="M92 232 q-12 -42 6 -94 h60 q18 52 6 94 q-36 14 -72 0 Z" fill="${STONE}"/>${plain(`<path d="M142 138 h16 q18 52 6 94 q-10 6 -22 7 q14 -52 0 -101 Z" fill="${STONE_DARK}" opacity="0.6"/>`)}<path d="M88 178 q40 14 80 0 l2 20 q-42 14 -84 0 Z" fill="${tint}"/><path d="M92 142 q36 13 72 0 l3 16 q-39 14 -78 0 Z" fill="${GOLD}"/><path d="M84 224 q6 -14 18 -8 M160 222 q8 -12 18 0" fill="none" stroke="${MOSS}" stroke-width="8"/>${HANDS[kind](light)}`;
};
const fallenArm = (kind) => {
  const { tint, light } = ARMS[kind];
  return `<path d="M20 190 l26 -20 l34 6 l8 26 l-26 22 l-36 -6 Z" fill="${STONE}"/><path d="M94 184 l40 -14 l26 18 l-6 34 l-46 8 l-20 -20 Z" fill="${STONE}"/><path d="M112 178 l22 -8 l8 6 l-6 48 l-22 3 Z" fill="${tint}"/><path d="M166 176 q28 -22 58 -6 q18 24 4 50 q-32 14 -62 0 q-12 -22 0 -44 Z" fill="${light}"/><path d="M170 186 l-20 -16 M184 174 l-10 -26 M204 168 l2 -26 M222 174 l14 -20" fill="none" stroke="${INK}" stroke-width="19"/><path d="M170 186 l-20 -16 M184 174 l-10 -26 M204 168 l2 -26 M222 174 l14 -20" fill="none" stroke="${light}" stroke-width="10"/><circle cx="60" cy="152" r="8" fill="${STONE_LIGHT}"/><circle cx="106" cy="156" r="6" fill="${STONE_LIGHT}"/>`;
};

const SEALED = { eyes: "shut", glow: GOLD, crown: CORAL, cracks: false, beaten: false };
const AWAKE = { eyes: "open", glow: GOLD, crown: CORAL, cracks: false, beaten: false };
const ANGRY = { eyes: "wide", glow: "#ff6a3d", crown: "#d8564a", cracks: true, beaten: false };

const creature = (name, body) => ({ name, svg: sprite(body), width: 256, height: 256 });
const PICTURES = [
  { name: "field-temple.jpg", ...templeField() },
  creature("temple-idol-asleep.png", idol(SEALED)),
  creature("temple-idol.png", idol(AWAKE)),
  creature("temple-idol-dying.png", idol({ ...AWAKE, beaten: true })),
  creature("temple-idol-angry.png", idol(ANGRY)),
  creature("temple-idol-angry-dying.png", idol({ ...ANGRY, beaten: true })),
  ...Object.keys(ARMS).flatMap((kind) => [creature(`idol-${kind}.png`, arm(kind)), creature(`idol-${kind}-dying.png`, fallenArm(kind))]),
];

const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1].split(",") : null;
const wanted = PICTURES.filter((picture) => !only || only.includes(picture.name));
const { chromium } = await import("playwright");
const browser = await chromium.launch();
try {
  for (const { name, svg, width, height } of wanted) {
    const page = await browser.newPage({ ...PINNED, viewport: { width, height }, deviceScaleFactor: 1 });
    await page.setContent(`<!doctype html><html><body style="margin:0;background:transparent">${svg}</body></html>`);
    writeFileSync(join(OUT, name), await page.locator("svg").screenshot(name.endsWith(".jpg") ? { type: "jpeg", quality: 82 } : { omitBackground: true }));
    await page.close();
  }
} finally {
  await browser.close();
}
console.log(`Drew ${wanted.map((picture) => picture.name).join(", ")}`);

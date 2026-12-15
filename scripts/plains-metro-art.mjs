#!/usr/bin/env node
// Stand-ins for The Metro's pictures (docs/plains/plans/metro.md), until their painted art comes:
//   field-metro-1.jpg   The Metro 1's field, drawn from its layout and track in shared/plains.ts: tiled platforms, a
//                       wall where the room has blocks, and the line across it with a tunnel mouth at each end, so the
//                       picture and the room can't disagree. Run this again if the layout or the track moves.
//   tunnel-rat*.png     the tunnel rat, standing and beaten, on a 256 square facing left; chewed-ticket.png its spoil.
//   metro-train.png     the train that runs along a track, two carriages side on (src/world/plains/Trains.tsx).
//   field-metro-2.jpg   The Metro 2's field, as The Metro 1's: two lines crossing, and its three drain grates.
//   lamp-moth*.png      the lamp moth, standing and beaten; moth-dust.png its spoil.
//   drain-eel*.png      the drain eel out on the floor and beaten, and drain-eel-eyes.png its eyes over the water in its
//                       grate (drawn while it is under, `buried`); eel-fin.png its spoil.
//   metro-train-down.png the train on a north-south line, seen from above and in front.
//   node scripts/plains-metro-art.mjs
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PINNED } from "./lib/pinnedBrowser.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "assets/images/plains");
const { runnerImport } = await import("vite");
const { PLAINS } = (await runnerImport(join(ROOT, "shared/plains.ts"), { configFile: false, logLevel: "silent" })).module;
const { PICTURE_SCALE } = (await runnerImport(join(ROOT, "shared/plainsLayout.ts"), { configFile: false, logLevel: "silent" })).module;

const INK = "#2b2740";
const TILE = "#c9c4b8";
const TILE_LINE = "#b3ad9f";
const WALL = "#7b8a8c";
const WALL_DARK = "#5b686b";
const BALLAST = "#6f6558";
const SLEEPER = "#8a6f52";
const RAIL = "#d7dbe0";
const EDGE = "#f0c419";

const seeded = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

const metroField = (map) => {
  const spec = PLAINS[map];
  const { art, edges, blocks } = spec.layout;
  const W = Math.round((art.maxX - art.minX) * PICTURE_SCALE.across);
  const H = Math.round((art.maxZ - art.minZ) * PICTURE_SCALE.down);
  const px = (x) => (x - art.minX) * PICTURE_SCALE.across;
  const pz = (z) => (z - art.minZ) * PICTURE_SCALE.down;
  const random = seeded(map.length * 131 + 7);
  // The platforms: square tiles a unit across, the odd one a shade off.
  const tiles = [];
  for (let x = Math.floor(edges.minX); x < edges.maxX; x++) {
    for (let z = Math.floor(edges.minZ); z < edges.maxZ; z++) {
      if (random() < 0.12) tiles.push(`<rect x="${px(x)}" y="${pz(z)}" width="${PICTURE_SCALE.across}" height="${PICTURE_SCALE.down}" fill="#d4cfc4"/>`);
    }
  }
  const grid = [
    ...Array.from({ length: Math.ceil(edges.maxX - edges.minX) + 1 }, (_, n) => `<line x1="${px(Math.floor(edges.minX) + n)}" y1="${pz(edges.minZ)}" x2="${px(Math.floor(edges.minX) + n)}" y2="${pz(edges.maxZ)}"/>`),
    ...Array.from({ length: Math.ceil(edges.maxZ - edges.minZ) + 1 }, (_, n) => `<line x1="${px(edges.minX)}" y1="${pz(Math.floor(edges.minZ) + n)}" x2="${px(edges.maxX)}" y2="${pz(Math.floor(edges.minZ) + n)}"/>`),
  ].join("");
  const ground = `<rect x="${px(edges.minX)}" y="${pz(edges.minZ)}" width="${px(edges.maxX) - px(edges.minX)}" height="${pz(edges.maxZ) - pz(edges.minZ)}" fill="${TILE}"/>${tiles.join("")}<g stroke="${TILE_LINE}" stroke-width="2">${grid}</g>`;
  // The line: ballast, a sleeper every unit, two rails, a yellow edge along each platform, a tunnel mouth at each end.
  // A north-south line (The Metro 2) the same turned: its tunnels are in the back wall and past the south edge.
  const lines = (spec.tracks ?? []).map((track) => {
    if (track.along === "z") {
      const left = px(track.minX);
      const right = px(track.maxX);
      const wide = right - left;
      const sleepers = Array.from({ length: Math.ceil(art.maxZ - art.minZ) }, (_, n) => `<rect x="${left + wide * 0.12}" y="${pz(art.minZ + n + 0.35)}" width="${wide * 0.76}" height="${PICTURE_SCALE.down * 0.3}" fill="${SLEEPER}"/>`).join("");
      const rails = [0.3, 0.7].map((share) => `<rect x="${left + wide * share - 4}" y="0" width="8" height="${H}" fill="${RAIL}" stroke="${INK}" stroke-width="2"/>`).join("");
      const platformEdges = [left - 10, right].map((x) => `<rect x="${x}" y="0" width="10" height="${H}" fill="${EDGE}"/>`).join("");
      const middle = (left + right) / 2;
      const mouth = `<path d="M${middle - wide * 0.7} ${pz(edges.minZ)} V${pz(edges.minZ) - 60} Q${middle} ${pz(edges.minZ) - 150} ${middle + wide * 0.7} ${pz(edges.minZ) - 60} V${pz(edges.minZ)} Z" fill="#1b1d24" stroke="${INK}" stroke-width="6"/>`;
      return `<rect x="${left}" y="0" width="${wide}" height="${H}" fill="${BALLAST}"/>${sleepers}${rails}${platformEdges}${mouth}`;
    }
    const top = pz(track.minZ);
    const bottom = pz(track.maxZ);
    const deep = bottom - top;
    const sleepers = Array.from({ length: Math.ceil(art.maxX - art.minX) }, (_, n) => `<rect x="${px(art.minX + n + 0.35)}" y="${top + deep * 0.12}" width="${PICTURE_SCALE.across * 0.3}" height="${deep * 0.76}" fill="${SLEEPER}"/>`).join("");
    const rails = [0.3, 0.7].map((share) => `<rect x="0" y="${top + deep * share - 4}" width="${W}" height="8" fill="${RAIL}" stroke="${INK}" stroke-width="2"/>`).join("");
    const mouth = (x) => `<path d="M${x - 70} ${bottom + 10} V${top - 30} Q${x} ${top - 110} ${x + 70} ${top - 30} V${bottom + 10} Z" fill="#1b1d24" stroke="${INK}" stroke-width="6"/>`;
    const platformEdges = [top - 10, bottom].map((y) => `<rect x="0" y="${y}" width="${W}" height="10" fill="${EDGE}"/>`).join("");
    return `<rect x="0" y="${top}" width="${W}" height="${deep}" fill="${BALLAST}"/>${sleepers}${rails}${platformEdges}${mouth(px(art.minX) + 40)}${mouth(px(art.maxX) - 40)}`;
  });
  const walls = blocks
    .filter((block) => block.shape === "box")
    .map((block) => {
      const left = px(Math.max(block.minX, art.minX - 1));
      const right = px(Math.min(block.maxX, art.maxX + 1));
      const top = pz(Math.max(block.minZ, art.minZ - 1));
      const bottom = pz(Math.min(block.maxZ, art.maxZ + 1));
      const bricks = Array.from({ length: Math.max(1, Math.round((bottom - top) / 34)) }, (_, row) => `<line x1="${left}" y1="${top + row * 34}" x2="${right}" y2="${top + row * 34}"/>`).join("");
      return `<rect x="${left}" y="${top}" width="${right - left}" height="${bottom - top}" rx="10" fill="${WALL}" stroke="${INK}" stroke-width="5"/><g stroke="${WALL_DARK}" stroke-width="3">${bricks}</g>`;
    })
    .join("");
  // The station's back wall along the top, with a poster or two and the station's name.
  const backTop = pz(edges.minZ);
  const posters = Array.from({ length: 4 }, (_, n) => {
    const x = W * (0.2 + n * 0.2);
    return `<rect x="${x - 40}" y="${backTop - 84}" width="80" height="56" rx="4" fill="${["#d96c4f", "#4f8fd9", "#e9c46a", "#6fbf73"][n]}" stroke="${INK}" stroke-width="4"/>`;
  }).join("");
  const back = `<rect x="0" y="0" width="${W}" height="${backTop}" fill="${WALL}"/><rect x="0" y="${backTop - 12}" width="${W}" height="12" fill="${WALL_DARK}"/>${posters}`;
  // Stairs up out of the platform at every south gate.
  const stairs = spec.portals
    .filter((portal) => portal.side === "S")
    .map((portal) => {
      const x = px(portal.x);
      const y = pz(edges.maxZ);
      return Array.from({ length: 5 }, (_, n) => `<rect x="${x - 70 + n * 4}" y="${y + n * 14}" width="${140 - n * 8}" height="14" fill="${n % 2 ? "#a7a194" : "#b9b3a6"}" stroke="${INK}" stroke-width="2"/>`).join("");
    })
    .join("");
  // A drain grate (The Metro 2 and 3): a dark square of water under bars, a drain eel's home.
  const drains = (spec.drains ?? [])
    .map((drain) => {
      const size = 1.3;
      const left = px(drain.x - size / 2);
      const top = pz(drain.z - size / 2);
      const wide = size * PICTURE_SCALE.across;
      const deep = size * PICTURE_SCALE.down;
      const bars = Array.from({ length: 5 }, (_, n) => `<line x1="${left + (wide * (n + 1)) / 6}" y1="${top + 6}" x2="${left + (wide * (n + 1)) / 6}" y2="${top + deep - 6}"/>`).join("");
      return `<rect x="${left}" y="${top}" width="${wide}" height="${deep}" rx="8" fill="#1d2b2a" stroke="${INK}" stroke-width="6"/><g stroke="#8b9496" stroke-width="7">${bars}</g>`;
    })
    .join("");
  // The x lines first, so a north-south line's rails cross over them where they meet.
  const drawn = [...lines.filter((_, i) => spec.tracks[i].along === "x"), ...lines.filter((_, i) => spec.tracks[i].along === "z")];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="${WALL_DARK}"/>${back}${ground}${drawn.join("")}${drains}${stairs}${walls}</svg>`;
  return { svg, width: W, height: H };
};

const sprite = (body, w = 256, h = 256) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><g stroke="${INK}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round">${body}</g></svg>`;
const shut = (x, y) => `<path d="M${x - 7} ${y - 7} l14 14 M${x + 7} ${y - 7} l-14 14" stroke-width="5"/>`;
const rat = (beaten) =>
  sprite(
    beaten
      ? `<path d="M216 200 Q246 160 236 120" fill="none" stroke="#d99a9a" stroke-width="8"/><ellipse cx="128" cy="200" rx="92" ry="34" fill="#7d7468"/><circle cx="52" cy="194" r="26" fill="#7d7468"/><circle cx="48" cy="166" r="14" fill="#d99a9a"/><path d="M90 226 l-6 18 M160 226 l6 18" stroke-width="8"/>${shut(44, 192)}`
      : `<path d="M196 170 Q250 150 244 90" fill="none" stroke="#d99a9a" stroke-width="8"/><path d="M40 176 Q50 110 128 104 Q206 110 214 176 Q128 206 40 176 Z" fill="#7d7468"/><path d="M60 150 Q30 150 18 168 Q40 180 70 172 Z" fill="#7d7468"/><circle cx="70" cy="108" r="22" fill="#7d7468"/><circle cx="70" cy="108" r="11" fill="#d99a9a" stroke="none"/><circle cx="16" cy="166" r="6" fill="#2b2740"/><circle cx="48" cy="146" r="6" fill="#2b2740" stroke="none"/><path d="M14 160 l-12 -6 M14 168 l-12 4" stroke-width="3"/><path d="M80 190 l-6 24 M120 196 v22 M160 196 v22 M196 188 l6 24" stroke-width="8"/>`,
  );
const spoil = (body) => sprite(body, 160, 139);
const ticket = spoil(`<path d="M18 40 H142 V60 Q128 66 142 74 V100 H18 V74 Q32 66 18 60 Z" fill="#efe3c4"/><path d="M118 40 l-8 12 l10 6 l-6 14 l12 4 l-4 24" fill="none" stroke-width="4"/><path d="M34 58 H96 M34 76 H84" stroke="#c0733e" stroke-width="6"/>`);
const train = () => {
  const W = 1120;
  const H = 256;
  const car = (x, nose) => {
    const windows = Array.from({ length: 5 }, (_, n) => `<rect x="${x + 70 + n * 84}" y="70" width="58" height="56" rx="8" fill="#bfe3f2"/>`).join("");
    const front = nose ? `<path d="M${x + 530} 40 Q${x + 556} 40 ${x + 556} 90 V200 H${x + 530} Z" fill="#d9483b"/>` : "";
    return `<rect x="${x}" y="40" width="${nose ? 540 : 540}" height="168" rx="22" fill="#e8e3d8"/><rect x="${x}" y="150" width="540" height="22" fill="#d9483b" stroke="none"/>${windows}${front}<circle cx="${x + 90}" cy="220" r="24" fill="#3b3f4a"/><circle cx="${x + 450}" cy="220" r="24" fill="#3b3f4a"/>`;
  };
  return { svg: sprite(`${car(10, false)}${car(566, true)}`, W, H), width: W, height: H };
};

const moth = (beaten) =>
  sprite(
    beaten
      ? `<ellipse cx="128" cy="206" rx="50" ry="22" fill="#b89a6a"/><path d="M84 200 Q40 170 30 214 Z M172 200 Q216 170 226 214 Z" fill="#e8d6a8"/><circle cx="92" cy="196" r="16" fill="#b89a6a"/>${shut(90, 194)}`
      : `<path d="M120 120 Q40 40 22 110 Q30 170 116 140 Z" fill="#e8d6a8"/><path d="M136 120 Q216 40 234 110 Q226 170 140 140 Z" fill="#e8d6a8"/><path d="M118 146 Q60 170 64 214 Q104 206 124 160 Z" fill="#d9c48e"/><path d="M138 146 Q196 170 192 214 Q152 206 132 160 Z" fill="#d9c48e"/><circle cx="70" cy="104" r="14" fill="#c98a3a" stroke="none"/><circle cx="186" cy="104" r="14" fill="#c98a3a" stroke="none"/><ellipse cx="128" cy="150" rx="20" ry="52" fill="#b89a6a"/><circle cx="128" cy="96" r="22" fill="#b89a6a"/><circle cx="118" cy="92" r="6" fill="#2b2740" stroke="none"/><circle cx="138" cy="92" r="6" fill="#2b2740" stroke="none"/><path d="M118 76 Q100 44 86 40 M138 76 Q156 44 170 40" fill="none" stroke-width="5"/>`,
  );
const eel = (beaten) =>
  sprite(
    beaten
      ? `<path d="M24 210 Q80 180 128 206 Q176 232 232 200" fill="none" stroke="#5f7a5a" stroke-width="30"/><path d="M24 210 Q80 180 128 206 Q176 232 232 200" fill="none" stroke="#2b2740" stroke-width="4" stroke-dasharray="1 0" opacity="0.4"/>${shut(36, 204)}`
      : `<path d="M30 190 Q70 130 120 170 Q170 210 226 160" fill="none" stroke="#2b2740" stroke-width="40"/><path d="M30 190 Q70 130 120 170 Q170 210 226 160" fill="none" stroke="#6f8f63" stroke-width="30"/><path d="M200 150 l26 -30 l8 40 Z" fill="#8fae7a"/><circle cx="28" cy="186" r="22" fill="#6f8f63"/><circle cx="22" cy="178" r="7" fill="#f4e04d"/><circle cx="22" cy="178" r="3" fill="#2b2740" stroke="none"/><path d="M8 196 Q20 204 34 198" fill="none" stroke-width="4"/>`,
  );
// Only its eyes over the water: the grate itself is in the field's picture, under it.
const eelEyes = sprite(`<ellipse cx="128" cy="200" rx="64" ry="20" fill="#30504c" stroke-width="4" opacity="0.9"/><circle cx="104" cy="190" r="16" fill="#f4e04d"/><circle cx="152" cy="190" r="16" fill="#f4e04d"/><circle cx="104" cy="192" r="7" fill="#2b2740" stroke="none"/><circle cx="152" cy="192" r="7" fill="#2b2740" stroke="none"/>`);
const dust = spoil(`<path d="M50 50 Q80 30 110 50 L118 110 Q80 128 42 110 Z" fill="#e8d6a8"/><path d="M56 52 Q80 66 104 52" fill="none" stroke-width="5"/><circle cx="66" cy="84" r="5" fill="#f4e04d" stroke="none"/><circle cx="90" cy="96" r="5" fill="#f4e04d" stroke="none"/><circle cx="96" cy="74" r="4" fill="#f4e04d" stroke="none"/><circle cx="130" cy="40" r="4" fill="#f4e04d" stroke="none"/><circle cx="30" cy="36" r="4" fill="#f4e04d" stroke="none"/>`);
const fin = spoil(`<path d="M22 104 Q60 22 138 30 Q110 70 128 110 Z" fill="#8fae7a"/><path d="M40 98 Q70 60 118 44 M60 104 Q84 76 122 64 M84 106 Q100 90 124 86" fill="none" stroke-width="4"/>`);
// The train on a north-south line: seen from above and in front, its roof running away up the screen, its face at the
// bottom (src/world/plains/Trains.tsx stretches it along the line).
const trainDown = () => {
  const W = 256;
  const H = 1120;
  const roof = (y) => `<rect x="24" y="${y}" width="208" height="528" rx="26" fill="#e8e3d8"/><rect x="40" y="${y + 20}" width="176" height="488" rx="16" fill="#d6d0c3" stroke-width="4"/><rect x="24" y="${y}" width="22" height="528" fill="#d9483b" stroke="none"/><rect x="210" y="${y}" width="22" height="528" fill="#d9483b" stroke="none"/>`;
  const face = `<rect x="24" y="1000" width="208" height="110" rx="20" fill="#d9483b"/><rect x="52" y="1014" width="152" height="50" rx="10" fill="#bfe3f2"/><circle cx="62" cy="1090" r="10" fill="#f4e04d"/><circle cx="194" cy="1090" r="10" fill="#f4e04d"/>`;
  return { svg: sprite(`${roof(10)}${roof(540)}${face}`, W, H), width: W, height: H };
};

const PICTURES = [
  { name: "field-metro-1.jpg", ...metroField("metro1") },
  { name: "tunnel-rat.png", svg: rat(false), width: 256, height: 256 },
  { name: "tunnel-rat-dying.png", svg: rat(true), width: 256, height: 256 },
  { name: "chewed-ticket.png", svg: ticket, width: 160, height: 139 },
  { name: "metro-train.png", ...train() },
  { name: "field-metro-2.jpg", ...metroField("metro2") },
  { name: "lamp-moth.png", svg: moth(false), width: 256, height: 256 },
  { name: "lamp-moth-dying.png", svg: moth(true), width: 256, height: 256 },
  { name: "moth-dust.png", svg: dust, width: 160, height: 139 },
  { name: "drain-eel.png", svg: eel(false), width: 256, height: 256 },
  { name: "drain-eel-dying.png", svg: eel(true), width: 256, height: 256 },
  { name: "drain-eel-eyes.png", svg: eelEyes, width: 256, height: 256 },
  { name: "eel-fin.png", svg: fin, width: 160, height: 139 },
  { name: "metro-train-down.png", ...trainDown() },
];
// `--only name,name` draws just those, so a new map's pictures don't redraw (and change the bytes of) the ones already in.
const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1].split(",") : null;

const { chromium } = await import("playwright");
const browser = await chromium.launch();
try {
  for (const { name, svg, width, height } of PICTURES.filter((picture) => !only || only.includes(picture.name))) {
    const page = await browser.newPage({ ...PINNED, viewport: { width, height }, deviceScaleFactor: 1 });
    await page.setContent(`<!doctype html><html><body style="margin:0;background:transparent">${svg}</body></html>`);
    const jpg = name.endsWith(".jpg");
    writeFileSync(join(OUT, name), await page.locator("svg").screenshot(jpg ? { type: "jpeg", quality: 82 } : { omitBackground: true }));
    await page.close();
  }
} finally {
  await browser.close();
}
console.log(`Drew ${PICTURES.filter((picture) => !only || only.includes(picture.name)).map((picture) => picture.name).join(", ")} in ${OUT}`);

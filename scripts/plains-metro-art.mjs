#!/usr/bin/env node
// Stand-ins for The Metro's pictures (docs/plains/plans/metro.md), until their painted art comes:
//   field-metro-1.jpg   The Metro 1's field, drawn from its layout and track in shared/plains.ts: tiled platforms, a
//                       wall where the room has blocks, and the line across it with a tunnel mouth at each end, so the
//                       picture and the room can't disagree. Run this again if the layout or the track moves.
//   tunnel-rat*.png     the tunnel rat, standing and beaten, on a 256 square facing left; chewed-ticket.png its spoil.
//   metro-train.png     the train that runs along a track, two carriages side on (src/world/plains/Trains.tsx).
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
  const lines = (spec.tracks ?? []).map((track) => {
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
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="${WALL_DARK}"/>${back}${ground}${lines.join("")}${stairs}${walls}</svg>`;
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

const PICTURES = [
  { name: "field-metro-1.jpg", ...metroField("metro1") },
  { name: "tunnel-rat.png", svg: rat(false), width: 256, height: 256 },
  { name: "tunnel-rat-dying.png", svg: rat(true), width: 256, height: 256 },
  { name: "chewed-ticket.png", svg: ticket, width: 160, height: 139 },
  { name: "metro-train.png", ...train() },
];

const { chromium } = await import("playwright");
const browser = await chromium.launch();
try {
  for (const { name, svg, width, height } of PICTURES) {
    const page = await browser.newPage({ ...PINNED, viewport: { width, height }, deviceScaleFactor: 1 });
    await page.setContent(`<!doctype html><html><body style="margin:0;background:transparent">${svg}</body></html>`);
    const jpg = name.endsWith(".jpg");
    writeFileSync(join(OUT, name), await page.locator("svg").screenshot(jpg ? { type: "jpeg", quality: 82 } : { omitBackground: true }));
    await page.close();
  }
} finally {
  await browser.close();
}
console.log(`Drew ${PICTURES.map((picture) => picture.name).join(", ")} in ${OUT}`);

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
//   field-metro-3.jpg   The Metro 3's field: its live line, a siding either side ending in buffer stops, the carriages
//                       parked on them (the room's blocks that stand on a siding) and its four drain grates.
//   track-cricket*.png  the track cricket, standing and beaten; cricket-wing.png its spoil.
//   rust-centipede*.png the rust centipede, standing and beaten; rusty-segment.png its spoil.
//   field-metro-4.jpg   The Metro 4, "The Terminus": the engine's loop round the booking hall, two spurs to buffer stops.
//   clockwork-porter*.png, fuse-sprite*.png, runaway-engine*.png  standing and beaten; brass-cog.png, spark-coil.png,
//                       engine-whistle.png their spoils.
//   node scripts/plains-metro-art.mjs
import { clippedTo } from "./lib/curveShape.mjs";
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
  // A siding (The Metro 3): a line no train runs on, a buffer stop at each end instead of a tunnel.
  const sidings = (spec.sidings ?? []).map((siding) => {
    const top = pz(siding.minZ);
    const bottom = pz(siding.maxZ);
    const deep = bottom - top;
    const sleepers = Array.from({ length: Math.ceil(art.maxX - art.minX) }, (_, n) => `<rect x="${px(art.minX + n + 0.35)}" y="${top + deep * 0.12}" width="${PICTURE_SCALE.across * 0.3}" height="${deep * 0.76}" fill="${SLEEPER}"/>`).join("");
    const rails = [0.3, 0.7].map((share) => `<rect x="0" y="${top + deep * share - 4}" width="${W}" height="8" fill="${RAIL}" stroke="${INK}" stroke-width="2"/>`).join("");
    const stop = (x) => `<rect x="${x - 18}" y="${top + deep * 0.15}" width="36" height="${deep * 0.7}" rx="6" fill="#d9483b" stroke="${INK}" stroke-width="5"/><path d="M${x - 18} ${top + deep * 0.35} h36 M${x - 18} ${top + deep * 0.65} h36" stroke="#f4f1ea" stroke-width="8"/>`;
    return `<rect x="0" y="${top}" width="${W}" height="${deep}" fill="${BALLAST}" opacity="0.85"/>${sleepers}${rails}${stop(px(edges.minX) + 30)}${stop(px(edges.maxX) - 30)}`;
  });
  // The Runaway Engine's rails (The Metro 4): a loop of track, a side at a time, and each spur with a buffer stop at its end.
  const band = (track) => {
    const left = px(track.minX);
    const right = px(track.maxX);
    const top = pz(track.minZ);
    const bottom = pz(track.maxZ);
    if (track.along === "x") {
      const deep = bottom - top;
      const sleepers = Array.from({ length: Math.ceil(track.maxX - track.minX) }, (_, n) => `<rect x="${px(track.minX + n + 0.35)}" y="${top + deep * 0.12}" width="${PICTURE_SCALE.across * 0.3}" height="${deep * 0.76}" fill="${SLEEPER}"/>`).join("");
      const rails = [0.3, 0.7].map((share) => `<rect x="${left}" y="${top + deep * share - 4}" width="${right - left}" height="8" fill="${RAIL}" stroke="${INK}" stroke-width="2"/>`).join("");
      return `<rect x="${left}" y="${top}" width="${right - left}" height="${deep}" fill="${BALLAST}"/>${sleepers}${rails}`;
    }
    const wide = right - left;
    const sleepers = Array.from({ length: Math.ceil(track.maxZ - track.minZ) }, (_, n) => `<rect x="${left + wide * 0.12}" y="${pz(track.minZ + n + 0.35)}" width="${wide * 0.76}" height="${PICTURE_SCALE.down * 0.3}" fill="${SLEEPER}"/>`).join("");
    const rails = [0.3, 0.7].map((share) => `<rect x="${left + wide * share - 4}" y="${top}" width="8" height="${bottom - top}" fill="${RAIL}" stroke="${INK}" stroke-width="2"/>`).join("");
    return `<rect x="${left}" y="${top}" width="${wide}" height="${bottom - top}" fill="${BALLAST}"/>${sleepers}${rails}`;
  };
  const bufferStop = (spur) => {
    const x = px(spur.buffer.x);
    const y = pz(spur.buffer.z);
    const across = spur.track.along === "x";
    const [w, h] = across ? [36, (pz(spur.track.maxZ) - pz(spur.track.minZ)) * 0.7] : [(px(spur.track.maxX) - px(spur.track.minX)) * 0.7, 36];
    const stripes = across ? `<path d="M${x - w / 2} ${y - h / 6} h${w} M${x - w / 2} ${y + h / 6} h${w}" stroke="#f4f1ea" stroke-width="8"/>` : `<path d="M${x - w / 6} ${y - h / 2} v${h} M${x + w / 6} ${y - h / 2} v${h}" stroke="#f4f1ea" stroke-width="8"/>`;
    return `<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="6" fill="#d9483b" stroke="${INK}" stroke-width="5"/>${stripes}`;
  };
  const engine = spec.engine ? [...spec.engine.spurs.map((spur) => band(spur.track)), ...spec.engine.lanes.map(band), ...spec.engine.spurs.map(bufferStop)].join("") : "";
  const onSiding = (block) => (spec.sidings ?? []).some((siding) => block.minZ >= siding.minZ - 0.01 && block.maxZ <= siding.maxZ + 0.01);
  // A parked carriage, seen from above: its roof, a red stripe down each side, vents along the middle.
  const carriages = blocks
    .filter((block) => block.shape === "box" && onSiding(block))
    .map((block) => {
      const left = px(block.minX);
      const right = px(block.maxX);
      const top = pz(block.minZ);
      const bottom = pz(block.maxZ);
      const vents = Array.from({ length: 4 }, (_, n) => `<rect x="${left + ((right - left) * (n + 0.6)) / 4.2}" y="${(top + bottom) / 2 - 12}" width="${(right - left) / 9}" height="24" rx="4" fill="#bdb6a8" stroke="${INK}" stroke-width="3"/>`).join("");
      return `<rect x="${left}" y="${top}" width="${right - left}" height="${bottom - top}" rx="18" fill="#e8e3d8" stroke="${INK}" stroke-width="6"/><rect x="${left + 10}" y="${top + 8}" width="${right - left - 20}" height="12" fill="#d9483b" stroke="none"/><rect x="${left + 10}" y="${bottom - 20}" width="${right - left - 20}" height="12" fill="#d9483b" stroke="none"/>${vents}`;
    })
    .join("");
  const walls = blocks
    .filter((block) => block.shape !== "oval" && !onSiding(block))
    .map((block) => {
      const left = px(Math.max(block.minX, art.minX - 1));
      const right = px(Math.min(block.maxX, art.maxX + 1));
      const top = pz(Math.max(block.minZ, art.minZ - 1));
      const bottom = pz(Math.min(block.maxZ, art.maxZ + 1));
      const bricks = Array.from({ length: Math.max(1, Math.round((bottom - top) / 34)) }, (_, row) => `<line x1="${left}" y1="${top + row * 34}" x2="${right}" y2="${top + row * 34}"/>`).join("");
      return clippedTo(block, px, pz, `<rect x="${left}" y="${top}" width="${right - left}" height="${bottom - top}" rx="10" fill="${WALL}" stroke="${INK}" stroke-width="5"/><g stroke="${WALL_DARK}" stroke-width="3">${bricks}</g>`, `stroke="${INK}" stroke-width="5"`);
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
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="${WALL_DARK}"/>${back}${ground}${sidings.join("")}${drawn.join("")}${engine}${drains}${stairs}${walls}${carriages}</svg>`;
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

const cricket = (beaten) =>
  sprite(
    beaten
      ? `<ellipse cx="128" cy="206" rx="70" ry="24" fill="#6c8a3c"/><path d="M80 200 l-30 30 M170 200 l34 28" stroke-width="8"/><circle cx="68" cy="196" r="20" fill="#6c8a3c"/>${shut(66, 194)}`
      : `<path d="M150 150 L206 82 L236 210" fill="none" stroke="#4f6a2a" stroke-width="12"/><path d="M60 170 Q80 112 150 118 Q206 126 214 172 Q140 196 60 170 Z" fill="#7da04a"/><path d="M90 140 Q140 96 206 150" fill="#9fbf62"/><circle cx="60" cy="150" r="28" fill="#7da04a"/><circle cx="48" cy="142" r="8" fill="#2b2740" stroke="none"/><path d="M40 128 Q20 70 4 60 M52 124 Q44 66 34 50" fill="none" stroke-width="4"/><path d="M80 184 l-10 34 M118 188 l-4 30" stroke-width="7"/>`,
  );
const wing = spoil(`<path d="M20 110 Q40 30 140 24 Q120 80 40 120 Z" fill="#c9e09a"/><path d="M30 108 Q70 64 132 32 M44 114 Q80 86 120 60" fill="none" stroke-width="4"/>`);
const centipede = (beaten) => {
  const body = (y, curl) => Array.from({ length: 7 }, (_, n) => {
    const x = 44 + n * 28;
    const cy = y + Math.sin(n * curl) * 10;
    return `<path d="M${x} ${cy + 18} l-6 22 M${x} ${cy + 18} l6 22" stroke-width="5"/><ellipse cx="${x}" cy="${cy}" rx="18" ry="20" fill="${n % 2 ? "#a45a2c" : "#b8692f"}"/>`;
  }).join("");
  return sprite(
    beaten
      ? `${body(206, 0.2)}<circle cx="30" cy="202" r="20" fill="#8a4824"/>${shut(28, 200)}`
      : `${body(170, 0.9)}<circle cx="28" cy="160" r="24" fill="#8a4824"/><circle cx="20" cy="152" r="6" fill="#f4e04d"/><path d="M12 170 l-10 12 M24 176 l-2 16" stroke-width="5"/><path d="M20 140 Q6 110 -2 104 M32 138 Q30 106 24 96" fill="none" stroke-width="4"/>`,
  );
};
const segment = spoil(`<ellipse cx="80" cy="74" rx="56" ry="40" fill="#b8692f"/><path d="M40 60 Q80 40 120 60 M44 88 Q80 104 116 88" fill="none" stroke="#8a4824" stroke-width="6"/><circle cx="62" cy="66" r="5" fill="#d9a05a" stroke="none"/><circle cx="98" cy="80" r="4" fill="#d9a05a" stroke="none"/>`);

// The Metro 4's monsters.
const porter = (beaten) =>
  sprite(
    beaten
      ? `<rect x="54" y="176" width="150" height="50" rx="10" fill="#b0894a"/><circle cx="80" cy="232" r="14" fill="#5b5048"/><circle cx="178" cy="232" r="14" fill="#5b5048"/><rect x="34" y="150" width="56" height="50" rx="10" fill="#c99a52"/>${shut(62, 174)}`
      : `<rect x="86" y="96" width="92" height="104" rx="14" fill="#c99a52"/><rect x="98" y="36" width="68" height="60" rx="12" fill="#d9ae62"/><circle cx="118" cy="64" r="9" fill="#2b2740" stroke="none"/><circle cx="148" cy="64" r="9" fill="#2b2740" stroke="none"/><path d="M132 36 V14 M120 14 h24" stroke-width="6"/><circle cx="210" cy="126" r="22" fill="#b0894a"/><path d="M210 104 v44 M188 126 h44" stroke-width="5"/><path d="M86 140 L40 170 M178 140 L222 168" stroke-width="10"/><rect x="24" y="170" width="208" height="30" rx="6" fill="#8a6f52"/><circle cx="54" cy="214" r="16" fill="#5b5048"/><circle cx="202" cy="214" r="16" fill="#5b5048"/>`,
  );
const cog = spoil(`<circle cx="80" cy="70" r="40" fill="#d9ae62"/><circle cx="80" cy="70" r="14" fill="#8a6f52"/>${Array.from({ length: 8 }, (_, n) => { const a = (n * Math.PI) / 4; return `<rect x="${80 + Math.cos(a) * 46 - 9}" y="${70 + Math.sin(a) * 46 - 9}" width="18" height="18" rx="3" fill="#d9ae62" transform="rotate(${n * 45} ${80 + Math.cos(a) * 46} ${70 + Math.sin(a) * 46})"/>`; }).join("")}`);
const fuse = (beaten) =>
  sprite(
    beaten
      ? `<ellipse cx="128" cy="210" rx="44" ry="18" fill="#6aa7c9"/><path d="M100 196 l-14 -18 l16 4 l-6 -16" fill="none" stroke="#f4e04d" stroke-width="5"/>${shut(128, 206)}`
      : `<circle cx="128" cy="112" r="46" fill="#9fd6f0"/><circle cx="128" cy="112" r="26" fill="#f4f8ff"/><circle cx="114" cy="106" r="7" fill="#2b2740" stroke="none"/><circle cx="142" cy="106" r="7" fill="#2b2740" stroke="none"/><path d="M60 70 l18 18 l-14 6 l20 18 M196 70 l-18 18 l14 6 l-20 18 M128 40 v-26 M84 168 l-20 24 M172 168 l20 24" fill="none" stroke="#f4e04d" stroke-width="6"/>`,
  );
const coil = spoil(`<path d="M30 70 ${Array.from({ length: 6 }, (_, n) => `q8 -34 16 0 q8 34 16 0`.replace(/^/, n === 0 ? "" : " ")).join("")}" fill="none" stroke="#c0733e" stroke-width="10"/><circle cx="26" cy="70" r="10" fill="#f4e04d"/><circle cx="134" cy="70" r="10" fill="#f4e04d"/>`);
const engineArt = (beaten) =>
  sprite(
    beaten
      ? `<rect x="20" y="150" width="216" height="70" rx="16" fill="#3a3533" transform="rotate(-8 128 185)"/><circle cx="64" cy="226" r="22" fill="#5b5048"/><circle cx="184" cy="216" r="22" fill="#5b5048"/><path d="M200 150 q10 -30 0 -50 q-12 -20 4 -40" fill="none" stroke="#9a9a9a" stroke-width="10"/>${shut(80, 176)}`
      : `<rect x="40" y="96" width="150" height="100" rx="20" fill="#3a3533"/><rect x="150" y="60" width="70" height="136" rx="10" fill="#4a4441"/><rect x="164" y="76" width="42" height="34" rx="6" fill="#f4e04d"/><rect x="60" y="54" width="28" height="46" fill="#4a4441"/><path d="M74 54 q-10 -24 6 -40 q16 -12 6 -10" fill="none" stroke="#9a9a9a" stroke-width="10"/><circle cx="36" cy="146" r="18" fill="#e8b83a"/><path d="M28 196 h200" stroke="#b0894a" stroke-width="10"/><circle cx="76" cy="208" r="26" fill="#5b5048"/><circle cx="140" cy="208" r="26" fill="#5b5048"/><circle cx="196" cy="208" r="26" fill="#5b5048"/><path d="M76 208 L196 208" stroke="#b0894a" stroke-width="6"/><circle cx="24" cy="190" r="12" fill="#d9483b"/>`,
  );
const whistle = spoil(`<rect x="44" y="40" width="40" height="70" rx="8" fill="#d9ae62"/><rect x="84" y="56" width="50" height="22" rx="6" fill="#b0894a"/><path d="M64 40 V20 M50 20 h28" stroke-width="6"/><path d="M50 60 h20 M50 80 h20" stroke="#8a6f52" stroke-width="5"/>`);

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
  { name: "field-metro-3.jpg", ...metroField("metro3") },
  { name: "track-cricket.png", svg: cricket(false), width: 256, height: 256 },
  { name: "track-cricket-dying.png", svg: cricket(true), width: 256, height: 256 },
  { name: "cricket-wing.png", svg: wing, width: 160, height: 139 },
  { name: "rust-centipede.png", svg: centipede(false), width: 256, height: 256 },
  { name: "rust-centipede-dying.png", svg: centipede(true), width: 256, height: 256 },
  { name: "rusty-segment.png", svg: segment, width: 160, height: 139 },
  { name: "field-metro-4.jpg", ...metroField("metro4") },
  { name: "clockwork-porter.png", svg: porter(false), width: 256, height: 256 },
  { name: "clockwork-porter-dying.png", svg: porter(true), width: 256, height: 256 },
  { name: "brass-cog.png", svg: cog, width: 160, height: 139 },
  { name: "fuse-sprite.png", svg: fuse(false), width: 256, height: 256 },
  { name: "fuse-sprite-dying.png", svg: fuse(true), width: 256, height: 256 },
  { name: "spark-coil.png", svg: coil, width: 160, height: 139 },
  { name: "runaway-engine.png", svg: engineArt(false), width: 256, height: 256 },
  { name: "runaway-engine-dying.png", svg: engineArt(true), width: 256, height: 256 },
  { name: "engine-whistle.png", svg: whistle, width: 160, height: 139 },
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

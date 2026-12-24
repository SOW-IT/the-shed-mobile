#!/usr/bin/env node
import { creature as picture, drawPictures, load, seeded } from "./lib/drawPictures.mjs";

const { PLAINS } = await load("shared/plains.ts");
const { PICTURE_SCALE } = await load("shared/plainsLayout.ts");

const INK = "#232338";
const SLABS = ["#7d86a3", "#8790ad", "#747d9a", "#828ba8"];
const SLAB_LINE = "#5b6380";
const ROCK = ["#555e7d", "#4d5573", "#5f6888", "#49506c"];
const ROCK_LINE = "#3a4059";
const IRON = "#5a6076";
const IRON_LIGHT = "#8b93ab";
const IRON_DARK = "#3c4157";
const GOLD = "#f7c25a";
const CRYSTAL = ["#8fe0e6", "#b6a4f2", "#8fc7f5"];

const quarryField = () => {
  const { layout, dungeon } = PLAINS.quarry;
  const { art, edges, blocks } = layout;
  const { across, down } = PICTURE_SCALE;
  const width = Math.round((art.maxX - art.minX) * across);
  const height = Math.round((art.maxZ - art.minZ) * down);
  const px = (x) => (x - art.minX) * across;
  const pz = (z) => (z - art.minZ) * down;
  const random = seeded(5050);
  const pick = (from) => from[Math.floor(random() * from.length)];
  const rooms = [...dungeon.chambers.map((chamber) => chamber.box), dungeon.hall.box];
  const horizon = pz(edges.minZ);

  const slabs = [];
  for (let z = edges.minZ, row = 0; z < edges.maxZ; z += 1.5, row++) {
    for (let x = edges.minX - random() * 1.6; x < edges.maxX; ) {
      const wide = 1.7 + random() * 1.3;
      const [a, b, w, h] = [px(x), pz(z), wide * across, 1.5 * down];
      slabs.push(`<path d="M${a + 7} ${b + 4} L${a + w - 9} ${b + 2 + random() * 5} L${a + w - 4} ${b + h - 7} L${a + 4 + random() * 6} ${b + h - 4} Z" fill="${pick(SLABS)}" stroke="${SLAB_LINE}" stroke-width="3" stroke-linejoin="round"/>`);
      if (random() < 0.3) slabs.push(`<path d="M${a + w * 0.3} ${b + h * 0.25} l${w * 0.14} ${h * 0.2} l-${w * 0.05} ${h * 0.24}" fill="none" stroke="${SLAB_LINE}" stroke-width="3" opacity="0.7"/>`);
      x += wide;
    }
  }

  const rails = (box) => {
    const b = pz((box.minZ + box.maxZ) / 2 - 0.4);
    const from = px(box.minX);
    const to = px(box.maxX);
    const ties = [];
    for (let a = from + 16; a < to - 10; a += 46) ties.push(`<rect x="${a}" y="${b - 25}" width="17" height="66" rx="4" fill="#8a6446" stroke="${INK}" stroke-width="3" opacity="0.9"/>`);
    return `${ties.join("")}${[-12, 24].map((y) => `<path d="M${from} ${b + y} H${to}" stroke="${INK}" stroke-width="11"/><path d="M${from} ${b + y - 1} H${to}" stroke="#aab2c6" stroke-width="5"/>`).join("")}`;
  };

  const pebbles = [];
  for (let i = 0; i < 110; i++) {
    const box = pick(rooms);
    const a = px(box.minX + 0.5 + random() * (box.maxX - box.minX - 1));
    const b = pz(box.minZ + 0.9 + random() * (box.maxZ - box.minZ - 1.4));
    pebbles.push(`<ellipse cx="${a}" cy="${b}" rx="${4 + random() * 6}" ry="${3 + random() * 3}" fill="${pick(ROCK)}" opacity="0.75"/>`);
  }

  const boxes = blocks.filter((block) => block.shape === "box");
  const rocks = boxes.map((box) => {
    const parts = [`<rect x="${px(box.minX)}" y="${pz(box.minZ)}" width="${px(box.maxX) - px(box.minX)}" height="${pz(box.maxZ) - pz(box.minZ)}" fill="${ROCK_LINE}"/>`];
    let row = 0;
    for (let z = box.minZ + 0.05; z < box.maxZ - 0.15; z += 0.95, row++) {
      const high = Math.min(0.9, box.maxZ - z - 0.05) * down;
      for (let x = box.minX - (row % 2 ? 0.7 : 0); x < Math.min(box.maxX, art.maxX) - 0.1; x += 1.45) {
        const from = px(Math.max(x + 0.05, box.minX + 0.05));
        const to = px(Math.min(x + 1.38, box.maxX - 0.05));
        if (to - from > 9 && high > 9) parts.push(`<rect x="${from}" y="${pz(z)}" width="${to - from}" height="${high}" rx="9" fill="${pick(ROCK)}"/><path d="M${from + 8} ${pz(z) + 7} H${to - 10}" stroke="#7f89ab" stroke-width="4" opacity="0.5" stroke-linecap="round"/>`);
      }
    }
    return parts.join("");
  });
  const outlines = `<path d="${boxes.map((box) => `M${px(box.minX) - 3} ${pz(box.minZ) - 3} H${px(box.maxX) + 3} V${pz(box.maxZ) + 3} H${px(box.minX) - 3} Z`).join(" ")}" fill="none" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>`;
  const lips = rooms.map((box) => `<rect x="${px(box.minX)}" y="${pz(box.minZ)}" width="${px(box.maxX) - px(box.minX)}" height="${0.5 * down}" fill="${INK}" opacity="0.28"/>`).join("");

  const cluster = (x, z, size = 1) => {
    const a = px(x);
    const b = pz(z);
    const tint = pick(CRYSTAL);
    const spike = (dx, tall, lean) => `<path d="M${a + (dx - 11) * size} ${b} L${a + (dx - 9 + lean) * size} ${b - tall * 0.7 * size} L${a + (dx + lean) * size} ${b - tall * size} L${a + (dx + 11 + lean) * size} ${b - tall * 0.66 * size} L${a + (dx + 11) * size} ${b} Z" fill="${tint}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><path d="M${a + (dx - 3) * size} ${b - 6} L${a + (dx - 2 + lean) * size} ${b - tall * 0.8 * size}" stroke="#fff" stroke-width="4" opacity="0.6" stroke-linecap="round"/>`;
    return `<ellipse cx="${a}" cy="${b - 18}" rx="${105 * size}" ry="${62 * size}" fill="${tint}" opacity="0.2"/>${spike(-20, 46, -9)}${spike(20, 52, 9)}${spike(0, 78, 0)}<ellipse cx="${a}" cy="${b + 2}" rx="${40 * size}" ry="${9 * size}" fill="${ROCK_LINE}" stroke="${INK}" stroke-width="4"/>`;
  };
  const { hall, chambers } = dungeon;
  const low = boxes.reduce((most, box) => (box.maxX - box.minX > 10 && box.maxZ - box.minZ > 10 ? box : most), boxes[0]);
  const crystals = [
    ...[2.6, 7.4, 12.2].map((z) => cluster(hall.box.minX - 1.8, hall.box.minZ + z, 1.1)),
    ...[[2.4, 4], [6.6, 7.4], [10.8, 4.6], [4, 11.6], [9.4, 12.6]].map(([x, z]) => cluster(low.minX + x + 1, low.minZ + z, 1.25)),
  ].join("");

  const wall = [`<rect width="${width}" height="${horizon}" fill="${ROCK_LINE}"/>`];
  for (let y = 3, row = 0; y < horizon - 8; y += 48, row++)
    for (let x = row % 2 ? -50 : 0; x < width; x += 102) wall.push(`<rect x="${x}" y="${y}" width="96" height="44" rx="10" fill="${pick(ROCK)}"/>`);
  for (let x = 90; x < width - 60; x += 330) {
    wall.push(`<rect x="${x}" y="0" width="26" height="${horizon}" fill="#8a6446" stroke="${INK}" stroke-width="5"/><path d="M${x + 13} 26 l52 -30 M${x + 13} 26 l-52 -30" stroke="${INK}" stroke-width="20"/><path d="M${x + 13} 26 l52 -30 M${x + 13} 26 l-52 -30" stroke="#8a6446" stroke-width="11"/>`);
  }
  wall.push(`<rect y="${horizon - 12}" width="${width}" height="14" fill="${IRON_DARK}" stroke="${INK}" stroke-width="4"/>`);

  const lamps = rooms.flatMap((box) => [box.minX + 0.8, box.maxX - 0.8].map((x) => {
    const a = px(x);
    const b = pz(box.minZ + 1);
    return `<ellipse cx="${a}" cy="${b}" rx="${across * 3}" ry="${down * 2.5}" fill="url(#glow)"/><rect x="${a - 14}" y="${b - 32}" width="28" height="34" rx="6" fill="${GOLD}" stroke="${INK}" stroke-width="4"/><path d="M${a - 19} ${b - 32} h38 l-10 -13 h-18 Z M${a - 17} ${b + 2} h34 v8 h-34 Z" fill="${IRON}" stroke="${INK}" stroke-width="4"/><path d="M${a} ${b - 26} q10 12 3 20 h-6 q-7 -8 3 -20 Z" fill="#fff4cb"/>`;
  })).join("");
  const at = { x: px(hall.boss.x), z: pz(hall.boss.z) };
  const plinth = `<ellipse cx="${at.x}" cy="${at.z}" rx="${across * 6.2}" ry="${down * 4.6}" fill="url(#glow)"/><ellipse cx="${at.x}" cy="${at.z + 8}" rx="${across * 2.8}" ry="${down * 1.9}" fill="${ROCK_LINE}" stroke="${INK}" stroke-width="7"/><ellipse cx="${at.x}" cy="${at.z}" rx="${across * 2.6}" ry="${down * 1.7}" fill="${ROCK[2]}" stroke="${INK}" stroke-width="6"/><ellipse cx="${at.x}" cy="${at.z}" rx="${across * 2}" ry="${down * 1.26}" fill="none" stroke="${GOLD}" stroke-width="8" stroke-dasharray="26 18" opacity="0.8"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" style="display:block"><defs><radialGradient id="glow"><stop offset="0" stop-color="#ffdf94" stop-opacity="0.55"/><stop offset="1" stop-color="#ffc766" stop-opacity="0"/></radialGradient></defs><rect width="${width}" height="${height}" fill="${SLAB_LINE}"/>${slabs.join("")}${chambers.map((chamber) => rails(chamber.box)).join("")}${pebbles.join("")}${plinth}${lips}${outlines}${rocks.join("")}${crystals}${wall.join("")}${lamps}</svg>`;
  return { svg, width, height };
};

const plain = (body) => `<g stroke="none">${body}</g>`;
const FLAMES = {
  gold: { glass: "#ffe39a", out: "#f28a3c", mid: "#ffc24b", heart: "#fff6cf" },
  blue: { glass: "#bfe6ff", out: "#3f7fe0", mid: "#67c3f7", heart: "#effbff" },
};
const lantern = ({ flame, shut = false, eyes = "open" }) => {
  const { glass, out, mid, heart } = FLAMES[flame];
  const lit = eyes !== "cross";
  const hook = `<path d="M106 40 q0 -28 22 -28 t22 28" fill="none" stroke="${INK}" stroke-width="19"/><path d="M106 40 q0 -28 22 -28 t22 28" fill="none" stroke="${IRON_LIGHT}" stroke-width="9"/>`;
  const arms = [-1, 1].map((side) => `<path d="M${128 + side * 66} 118 q${side * 40} 4 ${side * 36} 44" fill="none" stroke="${INK}" stroke-width="19"/><path d="M${128 + side * 66} 118 q${side * 40} 4 ${side * 36} 44" fill="none" stroke="${IRON}" stroke-width="10"/><circle cx="${128 + side * 101}" cy="170" r="14" fill="${IRON_LIGHT}"/>`).join("");
  const roof = `<path d="M50 88 L92 44 h72 L206 88 Z" fill="${IRON}"/>${plain(`<path d="M150 48 h12 L198 85 h-34 Z" fill="${IRON_DARK}" opacity="0.6"/><path d="M70 82 L98 51 h14 L90 82 Z" fill="${IRON_LIGHT}" opacity="0.8"/>`)}<rect x="44" y="86" width="168" height="15" rx="6" fill="${IRON_DARK}"/>`;
  const base = `<path d="M52 212 h152 l12 24 h-176 Z" fill="${IRON}"/>${plain(`<path d="M168 215 h34 l9 18 h-34 Z" fill="${IRON_DARK}" opacity="0.6"/>`)}<path d="M58 236 l-8 14 h28 l4 -14 Z M198 236 l8 14 h-28 l-4 -14 Z" fill="${IRON_DARK}"/>`;
  const pane = `<path d="M62 101 h132 l6 111 h-144 Z" fill="${lit ? glass : "#8b93ab"}"/>`;
  const fire = lit ? `<path d="M128 104 q46 42 36 76 q-6 28 -36 28 t-36 -28 q-5 -22 14 -42 q2 14 11 16 q-6 -24 11 -50 Z" fill="${out}"/>${plain(`<path d="M129 132 q28 28 20 50 q-6 18 -21 18 t-21 -16 q-3 -14 9 -26 q3 8 8 8 q-3 -16 5 -34 Z" fill="${mid}"/><ellipse cx="128" cy="190" rx="12" ry="9" fill="${heart}"/>`)}` : `<path d="M128 206 q-18 -18 0 -34 q20 -16 2 -36" fill="none" stroke="#d7dbe6" stroke-width="9" opacity="0.8"/>`;
  const face = eyes === "cross"
    ? `<path d="M88 146 l22 18 M110 146 l-22 18 M146 146 l22 18 M168 146 l-22 18" stroke-width="8"/><path d="M112 192 q16 -10 32 0" fill="none" stroke-width="7"/>`
    : `${[[98, 1], [158, -1]].map(([x, side]) => `<ellipse cx="${x}" cy="160" rx="15" ry="17" fill="#fffaf0"/><ellipse cx="${x + side * 3}" cy="163" rx="8" ry="10" fill="${INK}" stroke="none"/><circle cx="${x + side * 3 - 3}" cy="158" r="3.2" fill="#fff" stroke="none"/><path d="M${x - side * 19} 136 l${side * 35} 13" stroke-width="10"/>`).join("")}<path d="M104 200 q8 -14 16 0 q8 -14 16 0 q8 -14 16 0" fill="none" stroke-width="7"/>`;
  const slats = [0, 1, 2, 3, 4].map((n) => `<rect x="${59 - n * 0.8}" y="${103 + n * 22}" width="${138 + n * 1.6}" height="20" rx="4" fill="${n % 2 ? IRON : "#666d85"}"/>${plain(`<rect x="70" y="${107 + n * 22}" width="70" height="4" rx="2" fill="${IRON_LIGHT}" opacity="0.8"/>`)}`).join("");
  const leaks = plain(`<rect x="66" y="122.5" width="124" height="3.5" fill="${mid}"/><rect x="66" y="166.5" width="124" height="3.5" fill="${mid}"/>`);
  const asleep = `<path d="M84 152 q14 12 28 0 M144 152 q14 12 28 0" fill="none" stroke-width="8"/>`;
  const bars = `<path d="M62 101 l-6 111 M194 101 l6 111" stroke-width="15"/><path d="M62 101 l-6 111 M194 101 l6 111" stroke="${IRON_LIGHT}" stroke-width="6"/>`;
  return `${hook}${arms}${pane}${shut ? `${slats}${leaks}${asleep}` : `${fire}${face}`}${bars}${roof}${base}`;
};
const lamp = `<path d="M48 34 q0 -20 16 -20 t16 20" fill="none" stroke-width="7"/><path d="M36 44 L48 30 h32 L92 44 Z" fill="${IRON}"/><rect x="40" y="44" width="48" height="50" rx="5" fill="#ffe39a"/><path d="M64 50 q20 22 8 36 h-16 q-12 -16 8 -36 Z" fill="#f28a3c"/><rect x="34" y="94" width="60" height="13" rx="4" fill="${IRON}"/>`;

const creature = (name, body, size) => picture(name, body, INK, size);
await drawPictures([
  { name: "field-quarry.jpg", ...quarryField() },
  creature("quarry-lantern.png", lantern({ flame: "gold" })),
  creature("quarry-lantern-shut.png", lantern({ flame: "gold", shut: true })),
  creature("quarry-lantern-dying.png", lantern({ flame: "gold", eyes: "cross" })),
  creature("quarry-lantern-blue.png", lantern({ flame: "blue" })),
  creature("quarry-lamp.png", lamp, 128),
]);

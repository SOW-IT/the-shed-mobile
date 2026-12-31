#!/usr/bin/env node
import { clippedTo } from "./lib/curveShape.mjs";
import { creature as picture, drawPictures, load, seeded } from "./lib/drawPictures.mjs";

const { PLAINS } = await load("shared/plains.ts");
const { PICTURE_SCALE } = await load("shared/plainsLayout.ts");

const INK = "#2b2230";
const BOARDS = ["#c79a6b", "#bf9063", "#cfa476", "#b98a5e"];
const BOARD_LINE = "#94683f";
const BRICK = ["#8d5f52", "#9a6a5b", "#84574b", "#a07162"];
const MORTAR = "#6a463e";
const GOLD = "#f7cf74";
const COPPER = "#d98a55";
const COPPER_LIGHT = "#f3b983";
const COPPER_DARK = "#a85f39";
const CREAM = "#fbf0dc";

const cellarField = () => {
  const { layout, dungeon } = PLAINS.cellar;
  const { art, edges, blocks } = layout;
  const { across, down } = PICTURE_SCALE;
  const width = Math.round((art.maxX - art.minX) * across);
  const height = Math.round((art.maxZ - art.minZ) * down);
  const px = (x) => (x - art.minX) * across;
  const pz = (z) => (z - art.minZ) * down;
  const random = seeded(2718);
  const rooms = [...dungeon.chambers.map((chamber) => chamber.box), dungeon.hall.box];
  const horizon = pz(edges.minZ);

  const boards = [];
  for (let z = edges.minZ, row = 0; z < edges.maxZ; z += 0.8, row++) {
    for (let x = edges.minX - random() * 2.6; x < edges.maxX; ) {
      const long = 2.6 + random() * 2.2;
      boards.push(`<rect x="${px(x)}" y="${pz(z)}" width="${long * across}" height="${0.8 * down}" fill="${BOARDS[Math.floor(random() * BOARDS.length)]}" stroke="${BOARD_LINE}" stroke-width="2.5"/>`);
      const y = pz(z + 0.4);
      boards.push(`<path d="M${px(x + 0.4)} ${y} q${long * across * 0.3} ${random() < 0.5 ? -5 : 5} ${long * across * 0.6} 0" fill="none" stroke="${BOARD_LINE}" stroke-width="2" opacity="0.35"/><circle cx="${px(x) + 9}" cy="${y}" r="2.6" fill="${BOARD_LINE}" opacity="0.7"/>`);
      x += long;
    }
  }

  const rug = (box, rx, rz, tint) => {
    const a = px((box.minX + box.maxX) / 2);
    const b = pz((box.minZ + box.maxZ) / 2);
    const w = rx * across;
    const h = rz * down;
    return `<g><ellipse cx="${a}" cy="${b}" rx="${w}" ry="${h}" fill="${tint}" stroke="${CREAM}" stroke-width="7"/><ellipse cx="${a}" cy="${b}" rx="${w * 0.78}" ry="${h * 0.78}" fill="none" stroke="${CREAM}" stroke-width="4" stroke-dasharray="16 12"/><path d="M${a - w * 0.2} ${b - h * 0.2} h${w * 0.36} v${h * 0.28} q0 ${h * 0.2} -${w * 0.18} ${h * 0.2} t-${w * 0.18} -${h * 0.2} Z M${a + w * 0.16} ${b - h * 0.12} q${w * 0.16} 0 ${w * 0.1} ${h * 0.2} t-${w * 0.1} ${h * 0.04}" fill="none" stroke="${CREAM}" stroke-width="6" stroke-linejoin="round"/></g>`;
  };

  const beans = [];
  for (let i = 0; i < 90; i++) {
    const box = rooms[Math.floor(random() * rooms.length)];
    const a = px(box.minX + 0.6 + random() * (box.maxX - box.minX - 1.2));
    const b = pz(box.minZ + 0.9 + random() * (box.maxZ - box.minZ - 1.4));
    const turn = random() * 180;
    beans.push(`<g transform="rotate(${turn} ${a} ${b})" opacity="0.8"><ellipse cx="${a}" cy="${b}" rx="7" ry="4.6" fill="#6b4029"/><path d="M${a - 5} ${b} q5 3 10 0" fill="none" stroke="#a9754f" stroke-width="1.6"/></g>`);
  }

  const boxes = blocks.filter((block) => block.shape !== "oval");
  const bricks = boxes.map((box) => {
    const parts = [`<rect x="${px(box.minX)}" y="${pz(box.minZ)}" width="${px(box.maxX) - px(box.minX)}" height="${pz(box.maxZ) - pz(box.minZ)}" fill="${MORTAR}"/>`];
    let row = 0;
    for (let z = box.minZ + 0.06; z < box.maxZ - 0.2; z += 0.5, row++) {
      for (let x = Math.max(box.minX, art.minX) + 0.05 - (row % 2 ? 0.55 : 0); x < Math.min(box.maxX, art.maxX) - 0.1; x += 1.1) {
        const from = Math.max(x, box.minX + 0.05);
        const to = Math.min(x + 1.02, box.maxX - 0.05);
        if (to > from) parts.push(`<rect x="${px(from)}" y="${pz(z)}" width="${(to - from) * across}" height="${0.43 * down}" rx="4" fill="${BRICK[Math.floor(random() * BRICK.length)]}"/>`);
      }
    }
    return clippedTo(box, px, pz, parts.join(""), `stroke="${INK}" stroke-width="8" stroke-linejoin="round"`);
  });
  const outlines = `<path d="${boxes.filter((box) => box.shape === "box").map((box) => `M${px(box.minX) - 3} ${pz(box.minZ) - 3} H${px(box.maxX) + 3} V${pz(box.maxZ) + 3} H${px(box.minX) - 3} Z`).join(" ")}" fill="none" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>`;
  const lips = rooms.map((box) => `<rect x="${px(box.minX)}" y="${pz(box.minZ)}" width="${px(box.maxX) - px(box.minX)}" height="${0.42 * down}" fill="${INK}" opacity="0.22"/>`).join("");

  const wall = [`<rect width="${width}" height="${horizon}" fill="${MORTAR}"/>`];
  const brickHigh = 22;
  for (let y = 4, row = 0; y < horizon - 6; y += brickHigh + 4, row++)
    for (let x = row % 2 ? -34 : 0; x < width; x += 68) wall.push(`<rect x="${x}" y="${y}" width="64" height="${brickHigh}" rx="4" fill="${BRICK[Math.floor(random() * BRICK.length)]}"/>`);
  const shelfAt = horizon * 0.56;
  const jars = ["#e7b36a", "#a7c9a0", "#d98a7a", "#8fb6c9", "#c9a4d6"];
  for (let x = 40; x + 300 < width; x += 400) {
    wall.push(`<rect x="${x}" y="${shelfAt}" width="280" height="14" rx="4" fill="#8a5a36" stroke="${INK}" stroke-width="4"/>`);
    for (let n = 0; n < 6; n++) {
      const a = x + 14 + n * 44;
      const tall = 34 + random() * 18;
      wall.push(n % 3 === 2 ? `<path d="M${a} ${shelfAt} q-6 -${tall * 0.8} 16 -${tall * 0.9} q22 ${tall * 0.1} 16 ${tall * 0.9} Z" fill="#d9bd92" stroke="${INK}" stroke-width="3.5"/><path d="M${a + 6} ${shelfAt - tall * 0.85} h20" stroke="${INK}" stroke-width="4"/>` : `<rect x="${a}" y="${shelfAt - tall}" width="30" height="${tall}" rx="7" fill="${jars[Math.floor(random() * jars.length)]}" stroke="${INK}" stroke-width="3.5"/><rect x="${a + 3}" y="${shelfAt - tall - 8}" width="24" height="10" rx="3" fill="#b98a5e" stroke="${INK}" stroke-width="3"/><rect x="${a + 5}" y="${shelfAt - tall * 0.6}" width="20" height="13" rx="2" fill="${CREAM}"/>`);
    }
  }
  wall.push(`<rect y="${horizon - 14}" width="${width}" height="16" fill="#7a4f31" stroke="${INK}" stroke-width="4"/>`);

  const barrel = (x, z) => {
    const a = px(x);
    const b = pz(z);
    return `<ellipse cx="${a}" cy="${b + 26}" rx="36" ry="10" fill="${INK}" opacity="0.25"/><path d="M${a - 28} ${b - 30} q-12 28 0 56 q28 12 56 0 q12 -28 0 -56 Z" fill="#a86d3f" stroke="${INK}" stroke-width="4"/><ellipse cx="${a}" cy="${b - 30}" rx="28" ry="10" fill="#c98d59" stroke="${INK}" stroke-width="4"/><path d="M${a - 34} ${b - 12} q34 13 68 0 M${a - 34} ${b + 10} q34 13 68 0" fill="none" stroke="#5c6a72" stroke-width="6"/>`;
  };
  const sack = (x, z) => {
    const a = px(x);
    const b = pz(z);
    return `<ellipse cx="${a}" cy="${b + 24}" rx="38" ry="10" fill="${INK}" opacity="0.25"/><path d="M${a - 32} ${b + 22} q-12 -40 16 -50 h32 q28 10 16 50 q-32 12 -64 0 Z" fill="#dcc096" stroke="${INK}" stroke-width="4"/><path d="M${a - 16} ${b - 28} q16 10 32 0 q-4 -14 -16 -12 q-12 -2 -16 12 Z" fill="#6b4029" stroke="${INK}" stroke-width="4"/><path d="M${a - 11} ${b + 2} q11 -12 22 0 q-11 12 -22 0 Z" fill="#6b4029"/>`;
  };
  const walls = dungeon.hall.box;
  const stock = [barrel(walls.minX - 1.2, walls.minZ + 2.4), sack(walls.minX - 1.3, walls.minZ + 5), barrel(walls.minX - 1.1, walls.minZ + 8.6), sack(walls.maxX + 1.2, walls.minZ + 2.2), barrel(walls.maxX + 1.3, walls.minZ + 5.4), sack(walls.maxX + 1.2, walls.minZ + 9)].join("");

  const lamps = rooms.flatMap((box) => [box.minX + 0.6, box.maxX - 0.6].map((x) => {
    const a = px(x);
    const b = pz(box.minZ + 0.8);
    return `<ellipse cx="${a}" cy="${b}" rx="${across * 2.7}" ry="${down * 2.3}" fill="url(#glow)"/><rect x="${a - 13}" y="${b - 30}" width="26" height="32" rx="6" fill="${GOLD}" stroke="${INK}" stroke-width="4"/><path d="M${a - 17} ${b - 30} h34 l-9 -11 h-16 Z M${a - 15} ${b + 2} h30 v7 h-30 Z" fill="#5c4a52" stroke="${INK}" stroke-width="3.5"/><path d="M${a} ${b - 24} q9 11 3 18 h-6 q-6 -7 3 -18 Z" fill="#fff6d2"/>`;
  })).join("");
  const { boss } = dungeon.hall;
  const stove = `<ellipse cx="${px(boss.x)}" cy="${pz(boss.z)}" rx="${across * 2.4}" ry="${down * 1.6}" fill="#5c4a52" stroke="${INK}" stroke-width="6"/><ellipse cx="${px(boss.x)}" cy="${pz(boss.z)}" rx="${across * 1.9}" ry="${down * 1.22}" fill="none" stroke="#f0834e" stroke-width="9" opacity="0.85"/><ellipse cx="${px(boss.x)}" cy="${pz(boss.z)}" rx="${across * 1.35}" ry="${down * 0.84}" fill="none" stroke="#f7b267" stroke-width="7" opacity="0.8"/>`;
  const [first, second] = dungeon.chambers;
  const hallRug = { ...dungeon.hall.box, minZ: dungeon.hall.box.minZ + 3 };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" style="display:block"><defs><radialGradient id="glow"><stop offset="0" stop-color="#ffe6a0" stop-opacity="0.6"/><stop offset="1" stop-color="#ffcf7a" stop-opacity="0"/></radialGradient></defs><rect width="${width}" height="${height}" fill="${BOARD_LINE}"/>${boards.join("")}${rug(first.box, 3.4, 2.2, "#7f9c86")}${rug(second.box, 3.4, 2.2, "#b8716a")}${rug(hallRug, 4.6, 2.3, "#6f8ba3")}${beans.join("")}${stove}${lips}${outlines}${bricks.join("")}${stock}${wall.join("")}${lamps}</svg>`;
  return { svg, width, height };
};

const plain = (body) => `<g stroke="none">${body}</g>`;
const steam = `<path d="M98 34 q-14 -12 0 -24 M126 28 q-14 -12 0 -24 M154 34 q-14 -12 0 -24" fill="none" stroke="#f7f3ee" stroke-width="8"/>`;
const kettle = ({ lid, eyes }) => {
  const up = lid === "open";
  const spout = `<path d="M196 160 q30 -8 32 -48 l20 -6 q2 66 -46 86 Z" fill="${COPPER}"/>${plain(`<path d="M204 166 q26 -10 30 -50 l8 -3 q-2 50 -36 68 Z" fill="${COPPER_DARK}" opacity="0.5"/>`)}`;
  const handle = `<path d="M56 116 q-46 6 -36 60 q8 30 40 26" fill="none" stroke="${INK}" stroke-width="21"/><path d="M56 116 q-46 6 -36 60 q8 30 40 26" fill="none" stroke="#6b4029" stroke-width="11"/>`;
  const feet = `<path d="M82 224 l-10 22 h24 l4 -20 Z M174 224 l10 22 h-24 l-4 -20 Z" fill="${COPPER_DARK}"/>`;
  const body = `<path d="M60 100 q68 -26 136 0 q28 40 16 90 q-10 42 -84 44 q-74 -2 -84 -44 q-12 -50 16 -90 Z" fill="${COPPER}"/>${plain(`<path d="M184 102 q30 42 16 94 q-12 30 -50 36 q46 -50 34 -130 Z" fill="${COPPER_DARK}" opacity="0.55"/><path d="M72 112 q-20 34 -10 74 q8 8 12 -2 q-6 -38 10 -70 q-4 -8 -12 -2 Z" fill="${COPPER_LIGHT}" opacity="0.9"/>`)}<path d="M58 104 q70 26 140 0" fill="none" stroke-width="5"/>`;
  const top = up
    ? `${steam}<ellipse cx="128" cy="96" rx="64" ry="15" fill="#4a2f2a"/>${plain(`<ellipse cx="128" cy="99" rx="50" ry="9" fill="#8a5434"/>`)}<g transform="rotate(-9 128 66)"><path d="M66 74 q62 -46 124 0 q-62 20 -124 0 Z" fill="${COPPER_LIGHT}"/><circle cx="128" cy="42" r="12" fill="#6b4029"/></g>`
    : `<path d="M60 102 q68 -50 136 0 q-68 24 -136 0 Z" fill="${COPPER_LIGHT}"/><circle cx="128" cy="64" r="12" fill="#6b4029"/><path d="M52 92 l14 22 M204 92 l-14 22" stroke-width="10"/><path d="M52 92 l14 22 M204 92 l-14 22" stroke="#d7dde0" stroke-width="4"/>`;
  const eye = (x, side) => (eyes === "cross" ? `<path d="M${x - 11} 146 l22 18 M${x + 11} 146 l-22 18" stroke-width="7"/>` : eyes === "shut" ? `<path d="M${x - 14} 152 q14 12 28 0" fill="none" stroke-width="7"/>` : `<ellipse cx="${x}" cy="156" rx="14" ry="16" fill="#fffaf0"/><ellipse cx="${x + side * 2}" cy="159" rx="7.5" ry="9" fill="${INK}" stroke="none"/><circle cx="${x + side * 2 - 2}" cy="155" r="3" fill="#fff" stroke="none"/><path d="M${x - side * 17} 134 l${side * 32} 12" stroke-width="9"/>`);
  const mouth = eyes === "cross" ? `<path d="M112 200 q16 -10 32 0" fill="none" stroke-width="6"/>` : `<path d="M104 200 q24 -20 48 0" fill="none" stroke-width="7"/>`;
  const cheeks = plain(`<ellipse cx="82" cy="184" rx="13" ry="8" fill="#ef7f6b" opacity="0.65"/><ellipse cx="174" cy="184" rx="13" ry="8" fill="#ef7f6b" opacity="0.65"/>`);
  return `${handle}${spout}${feet}${body}${top}${cheeks}${eye(102, 1)}${eye(154, -1)}${mouth}`;
};
const sugar = `<path d="M18 44 l46 -20 l46 20 v44 l-46 22 l-46 -22 Z" fill="#fffdf6"/><path d="M18 44 l46 20 l46 -20 M64 64 v46" fill="none"/><g stroke="none"><path d="M64 64 l46 -20 v44 l-46 22 Z" fill="#d9d3e0" opacity="0.6"/></g>`;

const creature = (name, body, size) => picture(name, body, INK, size);
await drawPictures([
  { name: "field-cellar.jpg", ...cellarField() },
  creature("cellar-kettle.png", kettle({ lid: "open", eyes: "open" })),
  creature("cellar-kettle-shut.png", kettle({ lid: "shut", eyes: "shut" })),
  creature("cellar-kettle-dying.png", kettle({ lid: "open", eyes: "cross" })),
  creature("cellar-sugar.png", sugar, 128),
]);

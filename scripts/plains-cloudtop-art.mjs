#!/usr/bin/env node
import { curveShape } from "./lib/curveShape.mjs";
import { drawPictures, load, seeded } from "./lib/drawPictures.mjs";

const { PLAINS } = await load("shared/plains.ts");
const { PICTURE_SCALE } = await load("shared/plainsLayout.ts");

const INK = "#3a4a78";
const GROUND = "#b4c3ea";
const BANDS = ["#bccaee", "#acbce6", "#c3d0f1"];
const RIM = "#dfe7fb";
const SHADE = "#8fa2d6";
const STONE = ["#f3e6c4", "#ecdcb4", "#f8eed3"];
const STONE_LINE = "#c9b27f";
const SOFT = "#eef3ff";

const curves = curveShape();
const middleX = (hole) => hole.x ?? (hole.minX + hole.maxX) / 2;

const fieldOf = ({ map, name, seed, sky: tones, around, approach }) => {
const { layout, snow, portals, signpost } = PLAINS[map];
const { art, edges, blocks } = layout;
const { across, down } = PICTURE_SCALE;
const width = Math.round((art.maxX - art.minX) * across);
const height = Math.round((art.maxZ - art.minZ) * down);
const px = (x) => (x - art.minX) * across;
const pz = (z) => (z - art.minZ) * down;
const random = seeded(seed);
const pick = (from) => from[Math.floor(random() * from.length)];
const FLAT = down / across;

const puffs = (points, r, colour, dy = 0) => points.map(({ x, z, size }) => `<ellipse cx="${px(x)}" cy="${pz(z) + dy}" rx="${r * size * across}" ry="${r * size * across * (FLAT + 0.12)}" fill="${colour}"/>`).join("");
const alongCurve = (curve, count, out = 0) => {
  const { points } = curve;
  return Array.from({ length: count }, (_, i) => {
    const at = (i / count) * points.length;
    const [a, b] = [points[Math.floor(at)], points[(Math.floor(at) + 1) % points.length]];
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    const side = curve.shape === "curve" ? out : -out;
    return { x: a.x + (at % 1) * (b.x - a.x) + (side * (b.z - a.z)) / long, z: a.z + (at % 1) * (b.z - a.z) - (side * (b.x - a.x)) / long };
  });
};
const ringOf = (oval, count) => curves.isCurve(oval) ? alongCurve(oval, count).map((at) => ({ ...at, size: 0.5 + random() * 0.25 })) : Array.from({ length: count }, (_, i) => {
  const turn = (i / count) * Math.PI * 2;
  return { x: oval.x + Math.cos(turn) * oval.rx, z: oval.z + Math.sin(turn) * oval.rz, size: 0.5 + random() * 0.25 };
});
const holes = blocks.filter((block) => block.shape !== "box");
const inside = (block, x, z) => curves.isCurve(block) ? curves.inside(block, x, z) : ((x - block.x) / block.rx) ** 2 + ((z - block.z) / block.rz) ** 2 < 1;
const open = (x, z) => !holes.some((hole) => inside(hole, x, z));

const wisps = Array.from({ length: 26 }, () => {
  const [x, y, s] = [random() * width, random() * height, 0.6 + random()];
  return `<g opacity="${0.35 + random() * 0.4}" fill="#eaf4ff"><ellipse cx="${x}" cy="${y}" rx="${74 * s}" ry="${15 * s}"/><ellipse cx="${x - 18 * s}" cy="${y - 11 * s}" rx="${30 * s}" ry="${17 * s}"/><ellipse cx="${x + 22 * s}" cy="${y - 8 * s}" rx="${24 * s}" ry="${13 * s}"/></g>`;
}).join("");
const stars = Array.from({ length: 70 }, () => `<circle cx="${random() * width}" cy="${random() * pz(edges.minZ)}" r="${1.2 + random() * 2.2}" fill="#fff7d6" opacity="${0.4 + random() * 0.6}"/>`).join("");
const sky = `<rect width="${width}" height="${height}" fill="url(#sky)"/>${wisps}`;

const side = 1.5;
const outline = [
  ...Array.from({ length: 40 }, (_, i) => edges.minX + ((edges.maxX - edges.minX) * i) / 39).flatMap((x) => [{ x, z: edges.minZ - 0.5 }, { x, z: edges.maxZ + 0.7 }]),
  ...Array.from({ length: 24 }, (_, i) => edges.minZ + ((edges.maxZ - edges.minZ) * i) / 23).flatMap((z) => [{ x: edges.minX - 0.5, z }, { x: edges.maxX + 0.5, z }]),
].filter(({ x, z }) => open(x, z)).map((at) => ({ ...at, size: 0.85 + random() * 0.4 }));
const rims = holes.flatMap((hole) => ringOf(hole, Math.round((curves.isCurve(hole) ? (hole.maxX - hole.minX + hole.maxZ - hole.minZ) / 2 : hole.rx + hole.rz) * 4.6))).filter(({ x, z }) => x > edges.minX - side && x < edges.maxX + side && z > edges.minZ - side && z < edges.maxZ + side);
const shore = [...outline, ...rims];
const land = `<rect x="${px(edges.minX)}" y="${pz(edges.minZ)}" width="${px(edges.maxX) - px(edges.minX)}" height="${pz(edges.maxZ) - pz(edges.minZ)}" fill="#fff"/>${holes.map((hole) => curves.isCurve(hole) ? `<path d="${curves.path(hole, px, pz)}" fill="#000"/>` : `<ellipse cx="${px(hole.x)}" cy="${pz(hole.z)}" rx="${hole.rx * across}" ry="${hole.rz * down}" fill="#000"/>`).join("")}`;
const swells = Array.from({ length: 190 }, () => {
  const x = edges.minX + random() * (edges.maxX - edges.minX);
  const z = edges.minZ + random() * (edges.maxZ - edges.minZ);
  return `<ellipse cx="${px(x)}" cy="${pz(z)}" rx="${40 + random() * 90}" ry="${10 + random() * 16}" fill="${pick(BANDS)}" opacity="0.75"/>`;
}).join("");
const curls = Array.from({ length: 90 }, () => {
  const x = edges.minX + 0.8 + random() * (edges.maxX - edges.minX - 1.6);
  const z = edges.minZ + 0.8 + random() * (edges.maxZ - edges.minZ - 1.6);
  return open(x, z) ? `<path d="M${px(x)} ${pz(z)} q12 -13 25 0 q9 -8 18 1" fill="none" stroke="#dbe4fb" stroke-width="4" stroke-linecap="round" opacity="0.85"/>` : "";
}).join("");

const loop = (hole) => curves.isCurve(hole) ? alongCurve(hole, 25, 2.3) : Array.from({ length: 25 }, (_, i) => {
  const turn = (i / 25) * Math.PI * 2;
  return { x: hole.x + Math.cos(turn) * (hole.rx + 2.3), z: hole.z + Math.sin(turn) * (hole.rz + 2.2) };
});
const inward = { N: { x: 0, z: 1 }, S: { x: 0, z: -1 }, W: { x: 1, z: 0 }, E: { x: -1, z: 0 } };
const steps = (gate) => Array.from({ length: approach }, (_, i) => ({ x: gate.x + inward[gate.side].x * (0.2 + i * 0.95), z: gate.z + inward[gate.side].z * (0.2 + i * 0.95) }));
const way = [...holes.filter(around).flatMap(loop), ...portals.flatMap(steps)];
const stones = [];
for (const at of way) if (open(at.x, at.z) && stones.every((other) => Math.hypot(other.x - at.x, other.z - at.z) > 0.85) && Math.hypot(at.x - signpost.x, at.z - signpost.z) > 0.8) stones.push(at);
const path = stones.map(({ x, z }) => {
  const [a, b, w] = [px(x), pz(z), 25 + random() * 6];
  return `<ellipse cx="${a}" cy="${b + 5}" rx="${w}" ry="${w * 0.52}" fill="${SHADE}" opacity="0.8"/><ellipse cx="${a}" cy="${b}" rx="${w}" ry="${w * 0.5}" fill="${pick(STONE)}" stroke="${STONE_LINE}" stroke-width="3"/><path d="M${a - w * 0.5} ${b - w * 0.16} q${w * 0.4} -${w * 0.2} ${w * 0.8} -${w * 0.04}" fill="none" stroke="#fffdf2" stroke-width="3" stroke-linecap="round"/>`;
}).join("");

const drifts = snow.map((patch) => {
  const lumps = Array.from({ length: 60 }, () => {
    const turn = random() * Math.PI * 2;
    const far = Math.sqrt(random()) * 0.86;
    return { x: patch.x + Math.cos(turn) * patch.rx * far, z: patch.z + Math.sin(turn) * patch.rz * far, size: 0.75 + random() * 0.5 };
  }).sort((a, b) => a.z - b.z);
  return `<ellipse cx="${px(patch.x)}" cy="${pz(patch.z) + 6}" rx="${patch.rx * across}" ry="${patch.rz * down}" fill="${SHADE}" opacity="0.6"/><ellipse cx="${px(patch.x)}" cy="${pz(patch.z)}" rx="${patch.rx * across}" ry="${patch.rz * down}" fill="#d5dff8"/>${puffs(lumps, 0.42, "#c9d5f4", 5)}${puffs(lumps, 0.38, SOFT)}`;
}).join("");

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" style="display:block"><defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${tones[0]}"/><stop offset="0.3" stop-color="${tones[1]}"/><stop offset="1" stop-color="${tones[2]}"/></linearGradient><mask id="land" maskUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}">${land}</mask></defs>${sky}${stars}${puffs(shore, 0.92, INK, 13)}${puffs(shore, 0.86, SHADE, 13)}${puffs(shore, 0.9, INK)}${puffs(shore, 0.82, RIM)}<g mask="url(#land)"><rect width="${width}" height="${height}" fill="${GROUND}"/>${swells}${puffs(shore, 0.72, RIM)}${puffs(shore, 0.42, "#edf2ff", -4)}</g>${curls}${path}${drifts}</svg>`;
return { name, svg, width, height };
};

const DUSK = ["#4d62ad", "#5579cc", "#5f9be0"];
const STORM = ["#3f4f9c", "#4a68bd", "#5a8fd6"];
await drawPictures([
  fieldOf({ map: "cloudtop", name: "field-cloudtop.jpg", seed: 7075, sky: DUSK, around: (hole) => hole.shape !== "outline" && Math.abs(middleX(hole)) < 8, approach: 4 }),
  fieldOf({ map: "cloudtop2", name: "field-cloudtop-2.jpg", seed: 7076, sky: DUSK, around: (hole) => hole.shape !== "outline" && Math.abs(middleX(hole)) < 8, approach: 4 }),
  fieldOf({ map: "cloudtop3", name: "field-cloudtop-3.jpg", seed: 7077, sky: STORM, around: (hole) => hole.shape !== "outline" && Math.abs(middleX(hole)) < 1, approach: 9 }),
]);

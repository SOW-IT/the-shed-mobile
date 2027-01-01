#!/usr/bin/env node
// node scripts/plains-mood.mjs [--only <look>] [--out dir]
// Bakes the pictures the lit maps are drawn from into assets/images/plains/mood, a set for each look in
// scripts/lib/plainsMoods.mjs: the grounds graded with haze towards their backs, the monsters and trees with the sun on
// them, a pool of light in each colour, and two depths of what drifts in the air. Reads the pictures the game draws today and never writes over them. Run it again after any is repainted.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { runnerImport } from "vite";
import { LAYOUTS } from "../docs/plains/plans/map-layouts/layouts.mjs";
import { curveShape } from "./lib/curveShape.mjs";
import { PINNED } from "./lib/pinnedBrowser.mjs";
import { LOOKS } from "./lib/plainsMoods.mjs";

const ART = fileURLToPath(new URL("../assets/images/plains/", import.meta.url));
const option = (name, fallback) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : fallback);

const only = option("only", null);
const looks = Object.entries(LOOKS).filter(([name]) => only === null || name === only);
if (looks.length === 0) throw new Error(`--only is one of ${Object.keys(LOOKS).join(", ")}`);
const out = resolve(option("out", join(ART, "mood")));

// The lights' colours are the palette's.
const palette = readFileSync(fileURLToPath(new URL("../src/world/palette.ts", import.meta.url)), "utf8");
const TINTS = Object.fromEntries([...(/moodTints: \{([^}]*)\}/.exec(palette)?.[1] ?? "").matchAll(/(\w+): "(#[0-9A-F]{6})"/g)].map(([, tint, colour]) => [tint, colour]));
if (Object.keys(TINTS).length === 0) throw new Error("no moodTints in src/world/palette.ts");

const TONES = fileURLToPath(new URL("./lib/plainsMoodGrounds.json", import.meta.url));
const tones = existsSync(TONES) ? JSON.parse(readFileSync(TONES, "utf8")) : {};

const uri = (name) => `data:image/${name.endsWith(".jpg") ? "jpeg" : "png"};base64,${readFileSync(join(ART, name)).toString("base64")}`;

/** Everything the page's painters share. Runs in the browser. */
const kit = () => {
  const load = async (src) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    return image;
  };
  const sheet = (w, h) => {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    return [canvas, canvas.getContext("2d", { willReadFrequently: true })];
  };
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const mix = (a, b, t) => a + (b - a) * t;
  const random = (seed) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  globalThis.kit = { load, sheet, rgb, mix, random };
};

const readTones = async (src) => {
  const { load, sheet } = globalThis.kit;
  const art = await load(src);
  const [, c] = sheet(art.width, art.height);
  c.drawImage(art, 0, 0);
  const { data } = c.getImageData(0, 0, art.width, art.height);
  const channel = Array.from({ length: 256 }, (_, v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  const seen = [];
  for (let i = 0; i < data.length; i += 4 * 7) seen.push([0.2126 * channel[data[i]] + 0.7152 * channel[data[i + 1]] + 0.0722 * channel[data[i + 2]], data[i], data[i + 1], data[i + 2]]);
  seen.sort((a, b) => a[0] - b[0]);
  return Array.from({ length: 21 }, (_, n) => seen[Math.round((n / 20) * (seen.length - 1))].slice(1));
};

const paintGround = async ({ src, grade, dim, quiet, haze, ramp, air, warm: ember, keep, warmFrom, gateFrom, ice: shine, from, bend, sunny, own = false, pinks = 1, walls = null, horizon = 0, veil = 0.26, rich = 1, pools = [], sea = null }) => {
  const { load, sheet, rgb, mix } = globalThis.kit;
  const art = await load(src);
  const { width: w, height: h } = art;
  const [canvas, c] = sheet(w, h);
  c.drawImage(art, 0, 0);
  c.globalAlpha = quiet;
  c.filter = "blur(5px)";
  c.drawImage(art, 0, 0);
  c.filter = "none";
  c.globalAlpha = 1;
  const pixels = c.getImageData(0, 0, w, h);
  const { data } = pixels;
  const [, water] = sheet(w, h);
  if (sea) {
    water.scale(w / sea.units, h / sea.units);
    water.fill(new Path2D(sea.path));
  }
  const inSea = sea ? water.getImageData(0, 0, w, h).data : null;
  const [dark, middle, bright, far, fire] = [...ramp, air, ember].map(rgb);
  for (let i = 0; i < data.length; i += 4) {
    const y = Math.floor(i / 4 / w) / h;
    const tone = (data[i] + 2 * data[i + 1] + data[i + 2]) / 1020;
    // Gates' pools and flowers stay warm: warm things are what the eye should find.
    const warm = Math.min(1, Math.max(0, (data[i] - data[i + 2] - warmFrom) / 60));
    // A pool is broad and pale, a petal small and strong: petals keep their own colour.
    const pool = Math.min(data[i], data[i + 1]) > gateFrom;
    // Ice is far bluer than snow, and keeps its shine.
    // Its own colours kept: the sky, and what is pinker than grass or stone.
    const bare = sea?.leaves ? 1 - Math.min(1, Math.max(0, (data[i + 1] - data[i] - 2) / 16)) : 1;
    const kept = !own ? 0 : y < horizon ? 0.9 * bare : inSea && inSea[i + 3] > 0 ? (walls === null ? sea.kept : walls + (0.9 - walls) * Math.max(0, 1 - (y - horizon) / 0.16) ** 1.6) * bare : 0.75 * pinks * Math.min(1, Math.max(0, (data[i] - data[i + 1] - 14) / 34)) * Math.min(1, Math.max(0, (data[i + 2] - data[i + 1] + 12) / 16));
    const ice = shine * Math.min(1, Math.max(0, (data[i + 2] - data[i] - 34) / 50));
    const t = Math.min(1, Math.max(0, (tone - from) / (1 - from))) ** bend;
    const back = horizon <= 0 ? 0 : y < horizon ? Math.exp(-(horizon - y) / 0.05) : Math.exp(-(y - horizon) / 0.085);
    const thick = Math.min(0.85, haze * Math.max(0, 1 - y / 0.62) ** 1.5 + veil * back);
    for (let j = 0; j < 3; j++) {
      const cold = t < 0.5 ? mix(dark[j], middle[j], t * 2) : mix(middle[j], bright[j], t * 2 - 1);
      const graded = mix(mix(data[i + j], cold, grade) * dim, fire[j], warm * (pool ? 0.8 : keep) * grade);
      const shone = mix(graded, data[i + j] * [0.5, 0.82, 0.98][j], ice * grade);
      data[i + j] = mix(mix(shone, far[j] * mix(1, dim, 0.5), thick * (1 - 0.6 * warm)), data[i + j], kept);
    }
    if (rich !== 1) {
      const grey = (data[i] + 2 * data[i + 1] + data[i + 2]) / 4;
      for (let j = 0; j < 3; j++) data[i + j] = grey + (data[i + j] - grey) * rich;
    }
  }
  c.putImageData(pixels, 0, 0);
  // The low sun comes from the upper left, where the grounds' painted shadows say it is.
  c.globalCompositeOperation = "soft-light";
  const sun = c.createLinearGradient(0, 0, w, h);
  sun.addColorStop(0, sunny[0]);
  sun.addColorStop(0.45, sunny[0].replace(/[\d.]+\)$/, "0)"));
  sun.addColorStop(1, sunny[1]);
  c.fillStyle = sun;
  c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = "screen";
  for (const { x, y, rx, ry, colour, share } of pools) {
    c.save();
    c.translate(x * w, y * h);
    c.scale(rx * w, ry * h);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (let n = 0; n <= 10; n++) g.addColorStop(n / 10, `${colour}${Math.round(255 * share * (1 - n / 10) ** 1.6).toString(16).padStart(2, "0")}`);
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
  c.globalCompositeOperation = "source-over";
  for (const { x, y, rx, ry, unlit } of pools.filter((pool) => pool.unlit > 0)) {
    const [asPainted, p] = sheet(w, h);
    p.drawImage(art, 0, 0);
    p.globalCompositeOperation = "destination-in";
    p.translate(x * w, y * h);
    p.scale(rx * w, ry * h);
    const mask = p.createRadialGradient(0, 0, 0, 0, 0, 1);
    mask.addColorStop(0, "#000000");
    mask.addColorStop(unlit * 0.75, "#000000");
    mask.addColorStop(unlit, "#00000000");
    p.fillStyle = mask;
    p.fillRect(-w, -h, 2 * w, 2 * h);
    c.globalAlpha = 0.9;
    c.drawImage(asPainted, 0, 0);
    c.globalAlpha = 1;
  }
  return canvas.toDataURL("image/webp", 0.86);
};

/** `side`: the side of the picture the sun is on, -1 its left. A monster looking the other way is drawn mirrored. */
const paintSprite = async ({ src, crop, side, rim, cool, size, shade: shadeHex, sun: sunHex, vivid = 1 }) => {
  const { load, sheet, rgb, mix } = globalThis.kit;
  const loaded = await load(src);
  const from = crop ?? { x: 0, y: 0, w: loaded.width, h: loaded.height };
  const art = { width: from.w, height: from.h };
  // Never bigger than it was painted.
  const scale = Math.min(1, size / Math.max(art.width, art.height));
  const w = Math.round(art.width * scale);
  const h = Math.round(art.height * scale);
  const [canvas, c] = sheet(w, h);
  c.drawImage(loaded, from.x, from.y, from.w, from.h, 0, 0, w, h);
  const pixels = c.getImageData(0, 0, w, h);
  const { data } = pixels;
  const alpha = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : data[(y * w + x) * 4 + 3] / 255);
  const [shade, sun] = [shadeHex, sunHex].map(rgb);
  const reach = Math.max(6, w * 0.3);
  const steps = 14;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (data[i + 3] === 0) continue;
      let open = 0;
      for (let n = 1; n <= steps; n++) open += 1 - alpha(Math.round(x + (side * n * reach) / steps), Math.round(y - (n * reach * 0.8) / steps));
      const bright = Math.min(1, Math.max(0, (Math.max(data[i], data[i + 1], data[i + 2]) - 70) / 110));
      const warmed = 0.42 * rim * (open / steps) ** 1.6 * bright;
      const away = Math.min(1, Math.max(0, (side < 0 ? x / w : 1 - x / w) * 0.75 + (y / h) * 0.45 - 0.15));
      const white = Math.min(1, Math.max(0, (Math.min(data[i], data[i + 1], data[i + 2]) - 150) / 60));
      const shaded = cool * away * 1.6 * (1 - 0.85 * white);
      const grey = (data[i] + 2 * data[i + 1] + data[i + 2]) / 4;
      for (let j = 0; j < 3; j++) {
        const own = grey + (data[i + j] - grey) * vivid;
        data[i + j] = mix(mix(own, (own * shade[j]) / 190, shaded), sun[j], warmed);
      }
    }
  c.putImageData(pixels, 0, 0);
  return canvas;
};

const paintSheet = async ({ painter, cells, gap, quality }) => {
  const { sheet, painters } = globalThis.kit;
  const painted = [];
  for (const cell of cells) painted.push(await painters[painter](cell));
  if (painted.length === 1) return painted[0].toDataURL("image/webp", quality);
  const [{ width: w, height: h }] = painted;
  if (painted.some(({ width, height }) => width !== w || height !== h)) throw new Error(`${cells.length} pictures of one monster aren't one size`);
  const between = w * gap;
  if (between % 2 !== 0) throw new Error(`a picture ${w} px wide has no even gap`);
  const [canvas, c] = sheet(w * painted.length + between * (painted.length - 1), h);
  painted.forEach((picture, n) => {
    const x = n * (w + between);
    if (n > 0) c.drawImage(picture, 0, 0, 1, h, x - between / 2, 0, between / 2, h);
    if (n < painted.length - 1) c.drawImage(picture, w - 1, 0, 1, h, x + w, 0, between / 2, h);
    c.drawImage(picture, x, 0);
  });
  return canvas.toDataURL("image/webp", quality);
};

/** A tile of snow that repeats every way. `near`: fewer, bigger and out of focus, as things close to the eye are. */
const paintSnow = ({ near }) => {
  const { sheet, random } = globalThis.kit;
  const size = 512;
  const [canvas, c] = sheet(size, size);
  const next = random(near ? 77 : 41);
  for (let n = 0; n < (near ? 11 : 100); n++) {
    const r = near ? 3 + next() ** 2 * 8 : 1 + next() * 1.9;
    const x = next() * size;
    const y = next() * size;
    const glow = near ? 0.14 + 0.28 * next() : 0.35 + 0.5 * next();
    for (const dx of [-size, 0, size])
      for (const dy of [-size, 0, size]) {
        const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        g.addColorStop(0, `rgba(240,248,255,${glow})`);
        g.addColorStop(near ? 0.55 : 0.4, `rgba(226,240,255,${glow * 0.8})`);
        g.addColorStop(1, "rgba(214,232,255,0)");
        c.fillStyle = g;
        c.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r);
      }
  }
  return canvas.toDataURL("image/webp", 0.8);
};

/** A tile of drifting petals that repeats every way, as the snow does. `sparks`: fireflies among them. */
const paintPetals = ({ near, petal, sparks = false }) => {
  const { sheet, random } = globalThis.kit;
  const size = 512;
  const [canvas, c] = sheet(size, size);
  const next = random(near ? 91 : 57);
  for (let n = 0; n < (near ? 9 : 34); n++) {
    const r = near ? 6 + next() * 6 : 2.6 + next() * 2;
    const [x, y, turn, fold] = [next() * size, next() * size, next() * 6.3, 0.4 + next() * 0.5];
    c.globalAlpha = near ? 0.4 + 0.25 * next() : 0.6 + 0.35 * next();
    for (const dx of [-size, 0, size])
      for (const dy of [-size, 0, size]) {
        c.save();
        c.translate(x + dx, y + dy);
        if (sparks && n % 3 === 0) {
          const g = c.createRadialGradient(0, 0, 0, 0, 0, r * 2);
          g.addColorStop(0, "#fff6c8");
          g.addColorStop(0.3, "#ffd070aa");
          g.addColorStop(1, "#ffb04000");
          c.fillStyle = g;
          c.fillRect(-2 * r, -2 * r, 4 * r, 4 * r);
        } else {
          c.rotate(turn);
          c.scale(1, fold);
          if (near) c.filter = "blur(1.4px)";
          c.fillStyle = petal;
          c.beginPath();
          c.moveTo(-r, 0);
          c.quadraticCurveTo(-r * 0.2, -r * 1.1, r, -r * 0.35);
          c.lineTo(r * 0.72, 0);
          c.lineTo(r, r * 0.35);
          c.quadraticCurveTo(-r * 0.2, r * 1.1, -r, 0);
          c.fill();
        }
        c.restore();
      }
  }
  return canvas.toDataURL("image/webp", 0.8);
};

// Light adds to what it falls on. Blending each pool that way as it moves cost more than all the rest of the lighting, so
// its colour is worked out here, as light laid on the middle of the ground, and the game lays it on plainly. `own`: how
// much of the light's own colour it keeps, for bright ground, where light added to it would all look white.
const paintGlows = async ({ colours, ground, size, own = 0 }) => {
  const { sheet, mix } = globalThis.kit;
  const image = new Image();
  image.src = ground;
  await image.decode();
  const [, s] = sheet(1, 1);
  s.drawImage(image, image.width / 4, image.height / 4, image.width / 2, image.height / 2, 0, 0, 1, 1);
  const snow = s.getImageData(0, 0, 1, 1).data;
  const [canvas, c] = sheet(size * colours.length, size);
  colours.forEach((colour, cell) => {
    const lit = "#" + [1, 3, 5].map((at, n) => Math.round(mix(255 * (1 - (1 - parseInt(colour.slice(at, at + 2), 16) / 255) * (1 - snow[n] / 255)), parseInt(colour.slice(at, at + 2), 16), own)).toString(16).padStart(2, "0")).join("");
    const middle = size * (cell + 0.5);
    const g = c.createRadialGradient(middle, size / 2, 0, middle, size / 2, size / 2);
    for (let n = 0; n <= 12; n++) g.addColorStop(n / 12, `${lit}${Math.round(255 * (1 - n / 12) ** 1.7).toString(16).padStart(2, "0")}`);
    c.fillStyle = g;
    c.fillRect(size * cell, 0, size, size);
  });
  return canvas.toDataURL("image/webp", 0.9);
};

/** A tile of pollen that repeats every way: warm motes, each a small bright heart in a soft ring. `near`: fewer and out of focus. */
const paintPollen = ({ near, mote = ["#fffce2", "#ffeea6"], many = 1, wide = 1 }) => {
  const { sheet, random, rgb } = globalThis.kit;
  const [heart, ring] = mote.map((colour) => rgb(colour).join(","));
  const size = 512;
  const [canvas, c] = sheet(size, size);
  const next = random(near ? 23 : 67);
  for (let n = 0; n < Math.round((near ? 7 : 46) * many); n++) {
    const r = (near ? 4 + next() * 5 : 1.6 + next() * 1.8) * wide;
    const [x, y] = [next() * size, next() * size];
    const glow = near ? 0.2 + 0.2 * next() : 0.55 + 0.4 * next();
    for (const dx of [-size, 0, size])
      for (const dy of [-size, 0, size]) {
        const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        g.addColorStop(0, `rgba(${heart},${glow})`);
        g.addColorStop(near ? 0.5 : 0.35, `rgba(${ring},${glow * 0.7})`);
        g.addColorStop(1, mote[1] === "#ffeea6" ? "rgba(255,222,120,0)" : `rgba(${ring},0)`);
        c.fillStyle = g;
        c.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r);
      }
  }
  return canvas.toDataURL("image/webp", 0.8);
};

const paintMist = ({ near, mote }) => {
  const { sheet, random, rgb } = globalThis.kit;
  const [heart, ring] = mote.map((colour) => rgb(colour).join(","));
  const size = 512;
  const [canvas, c] = sheet(size, size);
  const next = random(near ? 31 : 83);
  for (let n = 0; n < (near ? 4 : 9); n++) {
    const [x, y, r, flat] = [next() * size, next() * size, (near ? 150 : 110) + next() * 90, 0.24 + next() * 0.14];
    const glow = near ? 0.036 + 0.02 * next() : 0.2 + 0.14 * next();
    for (const dx of [-size, 0, size])
      for (const dy of [-size, 0, size]) {
        c.save();
        c.translate(x + dx, y + dy);
        c.scale(r, r * flat);
        const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
        g.addColorStop(0, `rgba(${heart},${glow})`);
        g.addColorStop(0.5, `rgba(${ring},${glow * 0.45})`);
        g.addColorStop(1, `rgba(${ring},0)`);
        c.fillStyle = g;
        c.fillRect(-1, -1, 2, 2);
        c.restore();
      }
  }
  return canvas.toDataURL("image/webp", 0.8);
};

const readThickest = async (src) => {
  const image = new Image();
  image.src = src;
  await image.decode();
  const c = new OffscreenCanvas(image.width, image.height).getContext("2d");
  c.drawImage(image, 0, 0);
  const alphas = c.getImageData(0, 0, image.width, image.height).data.filter((_, n) => n % 4 === 3);
  return Number((alphas.reduce((most, alpha) => Math.max(most, alpha), 0) / 255).toFixed(3));
};

const FLYING = "-flying";
const TREE_VIVID = 1.22;
const TREE_SHADE = 0.75;
const AIR = { snow: paintSnow, pollen: paintPollen, fireflies: paintPollen, spray: paintPollen, dust: paintPollen, embers: paintPollen, stardust: paintPollen, mist: paintMist, petals: paintPetals };
/** The back fence stands this far behind where anyone can walk, and the sky starts at it. */
const FENCE_DEPTH = 0.8;
const RIM_DEPTH = 0.15;
const SEA_UNITS = 1000;
const WALLS_KEPT = { water: 0.85, cliff: 0.72, palisade: 0.62, ridge: 0.6, mesa: 0.7, terrace: 0.72, sky: 0.9 };
/** Where a look's pools fall on the ground's picture, and where its sky ends, both as shares of it. */
const placed = ({ PLAINS, edgesOf }, field, { gates = 0, lamps = [], spots = [] } = {}) => {
  const map = field.replace("field-", "").replaceAll("-", "");
  const { portals, trees, layout: { art, blocks } } = PLAINS[map];
  const [wide, deep] = [art.maxX - art.minX, art.maxZ - art.minZ];
  const pool = ({ x, z }, { reach, colour, share, unlit = 0 }) => ({ x: (x - art.minX) / wide, y: (z - art.minZ) / deep, rx: reach / wide, ry: reach / deep, colour, share, unlit });
  const pools = [
    ...trees.filter((tree) => tree.kind === "lantern").flatMap(({ x, z }) => lamps.map((lamp) => pool({ x, z: z + 0.2 }, lamp))),
    ...(gates > 0 ? portals.map((gate) => pool(gate, { reach: 2.6, colour: "#ffb347", share: gates })) : []),
    ...spots.map((spot) => pool(spot, spot)),
  ];
  const { kind } = LAYOUTS.find(({ id }) => id === map)?.outline ?? {};
  const kept = WALLS_KEPT[kind];
  const shore = kept ? blocks.find(({ shape }) => shape === "outline") : undefined;
  const sea = shore ? { kept, leaves: kind === "palisade" || ["terraces3", "terraces4"].includes(map), units: SEA_UNITS, path: (kind === "sky" ? blocks : [shore]).map((block) => curveShape().path(block, (x) => ((x - art.minX) / wide) * SEA_UNITS, (z) => ((z - art.minZ) / deep) * SEA_UNITS)).join("") } : null;
  return { pools, sea, horizon: (edgesOf(map).minZ - (kind === "sky" ? RIM_DEPTH : FENCE_DEPTH) - art.minZ) / deep };
};

for (const [name, { ground = {}, fields }] of looks)
  for (const { sunny } of [ground, ...Object.values(fields)])
    if (sunny && !sunny.every((colour) => /^rgba\(\d+,\d+,\d+,[\d.]+\)$/.test(colour))) throw new Error(`${name}: sunny is two colours written rgba(r,g,b,a)`);

const pictureOf = (name) => {
  if (existsSync(join(ART, `${name}.png`))) return { src: uri(`${name}.png`) };
  const dying = name.endsWith("-dying");
  const kind = dying ? name.slice(0, -"-dying".length) : name;
  return { src: uri(`${kind}-sheet.png`), crop: PACKED.parts[dying ? "dying" : "standing"] };
};
const game = async (path) => (await runnerImport(fileURLToPath(new URL(`../${path}`, import.meta.url)), { configFile: false, logLevel: "silent" })).module;
const [plainsMaps, { BODY_CELLS, CELL_GAP, cellsFor, GLOW_CELLS, GLOW_SIZE, PACKED }] = await Promise.all([game("shared/plains.ts"), game("src/world/plains/litSheets.ts")]);
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ ...PINNED });
  await page.evaluate(kit);
  await page.evaluate(`globalThis.kit.painters = { sprite: ${paintSprite} }`);
  mkdirSync(out, { recursive: true });
  const save = async (name, painted) => {
    const data = Buffer.from((await painted).split(",")[1], "base64");
    writeFileSync(join(out, `${name}.webp`), data);
    return data.length;
  };
  const sizes = [];
  for (const [, { prefix, fields, ground, sprite, standing = [], dying = [], big = {}, trees = [], treeCool, air, petal, sparks, mote, many, wide, pools, glowOwn, unpainted }] of looks) {
    for (const [name, over] of Object.entries(fields)) {
      sizes.push(await save(name, page.evaluate(paintGround, { src: uri(`lit/${name}.jpg`), ...ground, ...over, ...placed(plainsMaps, name, pools) })));
      const picture = readFileSync(join(out, `${name}.webp`));
      tones[name] = { picture: createHash("sha256").update(picture).digest("hex"), darkToLight: await page.evaluate(readTones, `data:image/webp;base64,${picture.toString("base64")}`) };
    }
    for (const name of standing.filter((one) => !one.endsWith(FLYING))) {
      const flies = standing.includes(name + FLYING);
      const pictures = { standing: name, flying: name + FLYING, dying: dying.find((one) => basename(one) === `${basename(name)}-dying`) };
      const cellsOf = (cells) => cellsFor(cells, flies).map(({ pose, side }) => ({ ...pictureOf(pictures[pose]), side: side === "left" ? -1 : 1 }));
      sizes.push(await save(`${prefix}${basename(name)}-body`, page.evaluate(paintSheet, { painter: "sprite", cells: cellsOf(BODY_CELLS).map((cell) => ({ ...cell, size: big[basename(name)] ?? 256, ...sprite })), gap: CELL_GAP, quality: 0.88 })));
    }
    for (const name of trees) sizes.push(await save(prefix + name, page.evaluate(paintSheet, { painter: "sprite", cells: [{ src: uri(existsSync(join(ART, "lit", `${name}.png`)) ? `lit/${name}.png` : `${name}.png`), side: -1, size: 640, ...sprite, cool: treeCool * TREE_SHADE, vivid: TREE_VIVID }], quality: 0.88 })));
    for (const near of air ? [true, false] : []) sizes.push(await save(`${prefix}${air}-${near ? "near" : "far"}`, page.evaluate(AIR[air], { near, petal, sparks, mote, many, wide })));
    if (air === "mist") {
      const picture = readFileSync(join(out, `${prefix}mist-near.webp`));
      tones[`${prefix}mist-near`] = { picture: createHash("sha256").update(picture).digest("hex"), thickest: await page.evaluate(readThickest, `data:image/webp;base64,${picture.toString("base64")}`) };
    }
    const under = unpainted ? uri(`lit/${unpainted[0]}.jpg`) : `data:image/webp;base64,${readFileSync(join(out, `${Object.keys(fields)[0]}.webp`)).toString("base64")}`;
    sizes.push(await save(`${prefix}glows`, page.evaluate(paintGlows, { colours: GLOW_CELLS.map((tint) => TINTS[tint]), ground: under, size: GLOW_SIZE, own: glowOwn })));
  }
  if (out === join(ART, "mood")) writeFileSync(TONES, `{\n${Object.keys(tones).sort().map((name) => `  "${name}": ${JSON.stringify(tones[name])}`).join(",\n")}\n}\n`);
  console.log(`${sizes.length} pictures, ${Math.round(sizes.reduce((a, b) => a + b, 0) / 1024)} KB, in ${out}`);
} finally {
  await browser.close();
}

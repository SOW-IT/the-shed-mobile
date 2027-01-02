import { createHash } from "node:crypto";
// Rebuild from the original paintings each time. Never re-encode the previous bake.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { installTrailArt, trailSites } from "./trailArt.mjs";
import { GROUNDS, installGroundArt } from "./groundArt.mjs";
import { installShadowArt, shadowsOn } from "./shadowArt.mjs";
import { curveShape } from "./curveShape.mjs";
import { kindsOf } from "./drawnMap.mjs";
import { LAYOUTS } from "../../docs/plains/plans/map-layouts/layouts.mjs";
import { PNG } from "pngjs";
import { runnerImport } from "vite";

const root = new URL("../../", import.meta.url);
const asset = (name) => new URL("assets/images/plains/" + name, root);
const load = async (file) => (await runnerImport(fileURLToPath(new URL(file, root)), { configFile: false, logLevel: "silent" })).module;
const url = (name) => "data:image/" + (name.endsWith(".jpg") ? "jpeg" : "png") + ";base64," + readFileSync(asset(name)).toString("base64");
const save = (name, data) => writeFileSync(asset(name), Buffer.from(data.split(",")[1], "base64"));

const OWN_DETAILS = ["forest", "highlands", "outpost", "terraces"];

// Light mask, shade, sunlight. Keep the midtones quiet for the actors.
const grades = {
  plains: ["meadow", "#407970", "#ffe481"],
  forest: ["forest", "#073952", "#8fe483"],
  beach: ["sand", "#028e9e", "#ffedb8"],
  highlands: ["meadow", "#466890", "#edeb95"],
  ruins: ["sand", "#574371", "#ffc078"],
  mountains: [null, "#6860ae", "#fff3ea"],
  outpost: [null, "#477199", "#ffedbc"],
  terraces: ["meadow", "#4d7a86", "#fff0b4"],
  desert: [null, "#994b54", "#ffc25c"],
};

const DUNGEON_QUALITY = { temple: 0.62, cellar: 0.52, quarry: 0.66 };
const litField = (map, name) => (DUNGEON_QUALITY[map] ? name.replace(".jpg", ".webp") : name);

const digest = (data) => createHash("sha256").update(data).digest("hex");

async function fieldHashes(page) {
  const hashes = {};
  const { PLAINS, hasMeadow, plantGrows } = await load("shared/plains.ts");
  const { HEALING_SPOTS } = await load("shared/plainsFountain.ts");
  const { signalFoot } = await load("src/world/plains/signalFoot.ts");
  const { bakedPlant, plantsOn } = await load("src/world/plains/meadow.ts");
  const { TREE_HALF } = await load("src/world/plains/treeSize.ts");
  const silhouette = (kind) => {
    const name = { lantern: "stone-lantern.png", stalagmite: "dark-stalagmite.png" }[kind] ?? `tree-${kind}.png`;
    const { width, height } = PNG.sync.read(readFileSync(asset(name)));
    return { half: TREE_HALF[kind], tall: (2 * TREE_HALF[kind] * height) / width, src: url(name) };
  };
  for (const [map, field] of Object.entries(PLAINS)) {
    const region = map.replace(/\d+$/, "");
    const name = "field-" + (map === "cavecamp" ? "cave-camp" : map.replace(/(\d+)$/, "-$1")) + ".jpg";
    const grade = grades[region];
    const mask = grade?.[0] ?? ({ metro1: "station", metro2: "junction", metro3: "depot", metro4: "terminus" })[map];
    const art = field.layout.art;
    const plants = hasMeadow(map) ? plantsOn(art).filter((p, i) => bakedPlant(map, i) && plantGrows(map, p) && p.z > field.layout.edges.minZ - 0.6) : [];
    if (plants.length && !grade) throw new Error("Missing meadow palette for " + map);
    const drawing = field.layout.blocks.some(curveShape().isCurve) ? LAYOUTS.find(({ id }) => id === map) : undefined;
    const kinds = drawing && kindsOf(drawing);
    const fire = HEALING_SPOTS.find((spot) => spot.place === map);
    const input = {
      trails: !(drawing && OWN_DETAILS.includes(region)) && ["forest", "beach", "highlands"].includes(region) ? trailSites(map, field, fire) : undefined,
      signals: field.tracks?.flatMap((track) => [signalFoot(track, "start"), signalFoot(track, "end")]),
      rails: region === "metro" ? [
        ...field.tracks ?? [], ...field.sidings ?? [], ...field.engine?.lanes ?? [],
        ...field.engine?.spurs.map((spur) => spur.track) ?? [],
      ] : undefined,
      floor: field.cave && { edges: field.layout.edges, blocks: field.layout.blocks },
      cave: field.cave, levers: field.engine?.levers, drains: field.drains,
      ...(DUNGEON_QUALITY[map] ? { dungeon: DUNGEON_QUALITY[map] } : {}), map, region, grade, art, plants, base: url(name), light: mask && url(mask + "-light.png"),
      shadows: { ...shadowsOn(map), edges: field.layout.edges, blocks: field.layout.blocks, silhouettes: Object.fromEntries([...new Set(field.trees.map(({ kind }) => kind))].map((kind) => [kind, silhouette(kind)])) },
      ground: GROUNDS[region], kinds, horizonZ: field.layout.edges.minZ - 0.8,
      portals: field.portals, trees: field.trees, snow: map.startsWith("cloudtop") ? [] : (field.snow ?? []), fire,
    };
    if (page) save("lit/" + litField(map, name), await page.evaluate(paint, input));
    hashes[map] = { input: digest(JSON.stringify(input)), image: digest(readFileSync(asset("lit/" + litField(map, name)))) };
  }
  return hashes;
}

const snails = ["green", "blue", "red"].flatMap((colour) => [colour + "-snail", colour + "-snail-dying"]);
export const mountainAndRuinsPoses = [
  ...["bat", "skeleton", "mummy", "stone-golem", "golem-king", "mountain-goat", "wolf", "eagle", "yeti", "great-yeti"]
    .flatMap((kind) => [kind, kind + "-dying"]),
  "bat-flying", "eagle-flying",
];
const sprites = [...snails, "tree-round", "tree-pine", "tree-autumn", "tree-palm", "tree-cactus", "portal"];
const fallen = "stone-golem-dying";
const skies = ["cloud", "near", "far"];
const spans = [0, 1, 2, 3, 4];

export async function bakeHashes(page) {
  const fields = await fieldHashes(page);
  const outputs = [fallen, ...sprites, ...skies, ...spans.map((count) => "fence-" + count)];
  const pngHashes = (names, dir) => Object.fromEntries(names.map((name) => [name, digest(readFileSync(asset(dir + name + ".png")))]));
  return {
    ...fields,
    recipe: digest(Buffer.concat(["plainsBake.mjs", "trailArt.mjs", "shadowArt.mjs", "groundArt.mjs", "curveShape.mjs", "drawnMap.mjs"].map((file) => readFileSync(new URL(file, import.meta.url))))),
    sources: pngHashes([...sprites, ...mountainAndRuinsPoses], ""),
    scenery: pngHashes(outputs, "lit/"),
  };
}

// Match the warm lit faces of the standing golem. Its shadows stay slate,
// and the moss, stars, ink and antialiased edge keep their original colours.
function warmStone() {
  const image = PNG.sync.read(readFileSync(asset(fallen + ".png")));
  const { data, width } = image;
  const neighbours = [-4, 4, -4 * width, 4 * width];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] !== 255 || neighbours.some((d) => !data[i + d + 3])) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    if (Math.max(r, g, b) - Math.min(r, g, b) > 42) continue;
    const light = Math.max(0, Math.min(1, (g - 90) / 78));
    data[i] = Math.min(255, Math.round(r + 9 * light));
    data[i + 1] = Math.min(255, Math.round(g + 3 * light));
    data[i + 2] = Math.max(0, Math.round(b - 5 * light));
  }
  writeFileSync(asset("lit/" + fallen + ".png"), PNG.sync.write(image, { deflateStrategy: 0 }));
}

export async function bake(page) {
  await page.evaluate(`globalThis.curves = (${curveShape})()`);
  await page.evaluate(installTrailArt);
  await page.evaluate(installShadowArt);
  await page.evaluate(installGroundArt);
  mkdirSync(asset("lit"), { recursive: true });
  warmStone();
  for (const name of sprites) {
    save("lit/" + name + ".png", await page.evaluate(relight, { name, src: url(name + ".png") }));
  }
  for (const name of skies) save("lit/" + name + ".png", await page.evaluate(weather, name));
  for (const count of spans) save("lit/fence-" + count + ".png", await page.evaluate(fence, count));
  // Publish the manifest only once all scenery and fields have been written.
  const hashes = await bakeHashes(page);
  writeFileSync(new URL("./plainsBake.json", import.meta.url), JSON.stringify(hashes, null, 2) + "\n");
}

async function paint({ dungeon, trails, signals, rails, floor, cave, levers, drains, map, region, grade, art, plants, base, light, shadows, ground: soil, kinds, horizonZ, portals, trees, snow, fire }) {
  const image = async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    return img;
  };
  const ground = await image(base);
  const canvas = document.createElement("canvas");
  const w = canvas.width = ground.width;
  const h = canvas.height = ground.height;
  const c = canvas.getContext("2d");
  c.drawImage(ground, 0, 0);
  if (dungeon) return canvas.toDataURL("image/webp", dungeon);
  const painted = kinds && c.getImageData(0, 0, w, h).data;
  const landmarks = shadows.blocks.filter((block, i) => block.shape === "curve" && !["water", "hedge", "thicket"].includes(kinds[i]));
  const sea = shadows.blocks.find((block, i) => block.shape === "outline" && kinds[i] === "water");
  const crag = shadows.blocks.find((block, i) => block.shape === "outline" && ["cliff", "palisade", "ridge", "mesa"].includes(kinds[i]));
  const x = (v) => (v - art.minX) * w / (art.maxX - art.minX);
  const y = (v) => (v - art.minZ) * h / (art.maxZ - art.minZ);
  const unit = w / (art.maxX - art.minX);
  const deep = h / (art.maxZ - art.minZ);
  const place = [...map].reduce((sum, letter) => sum + letter.charCodeAt(0), 0);
  if (soil) globalThis.paintGround({ c, w, h, ground: soil, blocks: shadows.blocks, horizon: y(horizonZ), x, y, unit, deep, seed: place });
  if (light) c.drawImage(await image(light), 0, 0, w, h);
  let seed = map.length * 7919 + map.charCodeAt(map.length - 1);
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const oval = (a, b, rx, ry, fill, angle = 0) => {
    c.fillStyle = fill;
    c.beginPath();
    c.ellipse(a, b, rx, ry, angle, 0, Math.PI * 2);
    c.fill();
  };
  if (grade) {
    const [, cool, warm] = grade;
    const pixels = c.getImageData(0, 0, w, h);
    const data = pixels.data;
    const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const low = rgb(cool);
    const high = rgb(warm);
    for (let i = 0; i < data.length; i += 4) {
      const t = (data[i] + 2 * data[i + 1] + data[i + 2]) / 1020;
      // Keep the lagoon turquoise and the dry sand warm.
      const wet = region === "beach" ? Math.min(1, Math.max(0, (data[i + 2] - data[i] + 6) / 60)) : 0;
      const sea = [data[i] * (1 - 0.43 * wet), Math.min(255, data[i + 1] * (1 + 0.08 * wet)), data[i + 2]];
      const shade = Math.min(1, (1 - t) ** 2 * 1.65);
      const mix = region === "forest" ? 0.42 : 0.25;
      for (let j = 0; j < 3; j++) {
        const pigment = low[j] * shade + high[j] * (1 - shade);
        const sand = data[i + j] * (1 - mix) + pigment * mix + (t - 0.64) * 66;
        data[i + j] = sand + (sea[j] - sand) * Math.min(1, wet * 2);
      }
    }
    c.putImageData(pixels, 0, 0);
    if (painted) globalThis.keepPetals({ c, w, h, painted, horizon: region === "terraces" ? 0 : y(horizonZ), x, y, landmarks: [...landmarks, ...[sea, crag].filter(Boolean)], least: region === "mountains" ? 0.95 : sea || ["ruins", "desert", "terraces"].includes(region) ? 0.7 : crag ? 0.3 : 0, woods: region === "forest", heath: Boolean(crag) && region !== "mountains" && region !== "desert", frosty: region === "mountains" });
    const frost = region === "mountains" || region === "outpost";
    const petals = ["#fff7dd", "#ffc458", "#ff9686", "#dbc4ff"];
    for (const p of plants) {
      c.save();
      c.translate(x(p.x), y(p.z));
      const scale = p.size * w / 1376;
      c.scale(scale, scale);
      oval(3, 1, 15, 4, cool + "45");
      for (let i = 0; i < 15; i++) {
        const a = random() * 29 - 14;
        const b = random() * 7 - 3;
        const len = 2 + random() * 5;
        oval(a, b - len * 0.7, 1.6, len, i % 3 ? (frost ? "#7387ab" : "#397651") : warm, a * 0.052 - 0.4);
      }
      if (p.kind === "flower") {
        for (let i = 0; i < 3; i++) {
          const a = i * 8 - 9;
          const b = -8 - random() * 6;
          oval(a + 1, b + 2, 4, 3, cool);
          for (let j = 0; j < 5; j++) oval(a + 2.3 * Math.cos(1.257 * j), b + 2 * Math.sin(1.257 * j), 2, 2, petals[p.tint]);
          oval(a, b, 1.8, 1.8, "#ed952e");
        }
      }
      c.restore();
    }
  }
  const pool = (a, b, rx, ry, colour, angle = 0) => {
    c.save();
    c.translate(a, b);
    c.rotate(angle);
    c.scale(rx, ry);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, colour);
    g.addColorStop(1, colour.slice(0, 7) + "00");
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  };
  const OWN_LIGHT = { tint: 0.16, punch: 24 };
  const walls = shadows.blocks;
  const camp = map === "cavecamp";
  const station = region === "metro";
  if (cave || camp || station) {
    // Split-tone the stone and the existing pools of station light.
    const sodium = [255, 170, 42];
    const pixels = c.getImageData(0, 0, w, h);
    const data = pixels.data;
    const shadows = cave ? [25, 16, 68] : camp ? [42, 29, 80] : [8, 29, 64];
    const highlights = cave ? [110, 228, 248] : camp ? [240, 191, 212] : [182, 245, 249];
    for (let i = 0; i < data.length; i += 4) {
      const tone = (data[i] + 2 * data[i + 1] + data[i + 2]) / 1020;
      const amber = station ? Math.min(1, Math.max(0, (data[i] - data[i + 2] + 4) / 26)) : 0;
      const t = tone ** 2;
      if (kinds && !station) continue;
      const tint = kinds ? OWN_LIGHT.tint : 0.38;
      const punch = kinds ? OWN_LIGHT.punch : 68;
      for (let j = 0; j < 3; j++) {
        const top = highlights[j] + (sodium[j] - highlights[j]) * amber;
        data[i + j] = data[i + j] * (kinds ? 1 - tint : 0.62) + (shadows[j] * (1 - t) + top * t) * tint + (tone - 0.5) * punch;
      }
    }
    c.putImageData(pixels, 0, 0);
    c.save();
    c.globalCompositeOperation = "screen";
    const gleam = (a, b, tint, size) => {
      pool(a, b, unit * size, deep * size * 0.82, tint + "72");
      for (let i = 0; i < 24; i++) {
        const px = a + (random() - 0.5) * unit * size * 1.38;
        const py = b + (random() - 0.5) * deep * size;
        const r = unit * (0.011 + random() * 0.024);
        pool(px, py, r * 4, r * 4, tint + "80");
        oval(px, py, r, r, "#fffce3bd");
      }
    };
    if (camp) {
      // Lantern heads and feet in the original painting.
      for (const [a, b] of kinds ? [] : [[110, 28], [210, 24], [310, 28], [110, 162], [310, 162]]) {
        const px = w * a / 420;
        const py = h * b / 194;
        pool(px, py, w * 0.047, h * 0.1, "#ffb328ca");
        gleam(px, py + h * 0.12, "#ff9b26", 2.4);
      }
      if (fire) gleam(x(fire.x), y(fire.z), "#ffca87", 2.6);
    }
    if (cave) {
      // Mineral seams only. The moving darkness still controls visibility
      // and the bright halo belongs exclusively to a lit crystal.
      for (const crystal of cave.crystals) {
        const a = x(crystal.x);
        const b = y(crystal.z);
        pool(a, b, unit * 1.4, deep * 0.72, "#9d59ff38");
        for (let i = 0; i < 17; i++) {
          const angle = random() * Math.PI * 2;
          const d = 0.32 + random() ** 2 * 0.89;
          const px = a + unit * d * Math.cos(angle);
          const py = b + deep * d * Math.sin(angle);
          oval(px, py, unit * 0.08, deep * 0.025, "#bb96e45c", angle);
        }
      }
      if (cave.daylight) gleam(x(cave.daylight.x), y(cave.daylight.z), "#88f3ff", cave.daylight.reach);
      // Keep the whole mark inside the walkable edges, clear of wall tops.
      const onFloor = (a, b, rx, rz) => {
        const px = art.minX + a / unit;
        const pz = art.minZ + b / deep;
        const { edges, blocks } = floor;
        if (px - rx < edges.minX || px + rx > edges.maxX || pz - rz < edges.minZ || pz + rz > edges.maxZ) return false;
        return !blocks.some((block) => block.shape === "box"
          ? px + rx >= block.minX && px - rx <= block.maxX && pz + rz >= block.minZ && pz - rz <= block.maxZ
          : globalThis.curves.isCurve(block)
            ? globalThis.curves.inside(block, px, pz, Math.max(rx, rz))
            : Math.abs(px - block.x) <= block.rx + rx && Math.abs(pz - block.z) <= block.rz + rz);
      };
      // Broken rings where drips land on the damp stone.
      for (let i = 0; i < 19; i++) {
        const a = random() * w;
        const b = random() * h;
        if (!onFloor(a, b, 0.86, 0.38)) continue;
        pool(a, b, unit * 0.86, deep * 0.38, "#358feb45");
        for (const radius of [0.19, 0.33]) {
          c.beginPath();
          c.ellipse(a, b, unit * radius, deep * radius * 0.43, 0, i, i + 4.8);
          c.strokeStyle = "#8ddcff69";
          c.lineWidth = 1.4;
          c.stroke();
        }
      }
      // The ellipse rotates in image pixels. Convert its bounding box back
      // to floor units only after rotating, since the two axes scale differently.
      const rx = unit * 2;
      const ry = deep * 0.94;
      const angle = -0.32;
      const extentX = Math.hypot(rx * Math.cos(angle), ry * Math.sin(angle)) / unit;
      const extentZ = Math.hypot(rx * Math.sin(angle), ry * Math.cos(angle)) / deep;
      for (let i = 0; i < 47; i++) {
        const a = random() * w;
        const b = random() * h;
        if (!onFloor(a, b, extentX, extentZ)) continue;
        pool(a, b, rx, ry, i % 2 ? "#26bede29" : "#823eff36", angle);
        for (let j = 0; j < 6; j++) {
          oval(a + (random() - 0.5) * unit, b + (random() - 0.5) * deep * 0.5, unit * random() * 0.15, 0.9, "#8fedff68", -0.2);
        }
      }
    }
    if (station) {
      // Only the live lamp shows the state of the line.
      for (const post of signals ?? []) pool(x(post.x), y(post.z), unit * 0.85, deep * 0.47, "#fff3ac94");
      for (const drain of drains ?? []) pool(x(drain.x), y(drain.z), unit, deep * 0.55, "#36dfff55");
      for (const lever of levers ?? []) gleam(x(lever.x), y(lever.z), "#ffbb43", 1.15);
      for (let i = 0; i < 750; i++) {
        const px = Math.floor(random() * w);
        const py = Math.floor(random() * h);
        const k = (py * w + px) * 4;
        if (data[k + 1] < 170) continue;
        // Include the full streak and its soft edge, including at crossings.
        if (rails.some((rail) => px + unit * 0.74 >= x(rail.minX) && px - unit * 0.74 <= x(rail.maxX)
          && py + 3 >= y(rail.minZ) && py - 3 <= y(rail.maxZ))) continue;
        if (kinds && (i % 3 > 0 || walls.some((block) => globalThis.curves.inside(block, art.minX + px / unit, art.minZ + py / deep, 0.9)))) continue;
        const tint = data[k] > data[k + 2] ? "#ffbd41" : "#82efff";
        pool(px, py, unit * 0.74, 3, tint + "65");
        oval(px, py, random() * unit * 0.21, 0.8, "#fffde975");
      }
    }
    for (const gate of portals) gleam(x(gate.x), y(gate.z), cave ? "#46eaff" : "#ffbf48", 2.1);
    c.restore();
  }
  if (trails) globalThis.paintTrails({ c, region, map, ...trails, x, y, unit, deep, oval, pool });
  if (sea) globalThis.paintGlints({ c, w, h, painted, sea, from: y(horizonZ - 1.2), x, y, unit, deep, seed: place });
  const ponds = shadows.blocks.filter((block, i) => block.shape === "curve" && kinds?.[i] === "water");
  if (ponds.length > 0) globalThis.paintPonds({ c, ponds, x, y, unit, deep, seed: place });
  await globalThis.paintShadows({ c, w, h, x, y, unit, deep, trees, ...shadows, standing: kinds ? landmarks : shadows.blocks });
  for (const patch of snow) {
    const [mid, level, rx, ry] = [x(patch.x), y(patch.z), unit * patch.rx, deep * patch.rz];
    const waves = [[2, 0.03], [5, 0.025], [9, 0.015]].map(([count, tall]) => [count, tall, random() * 6.3]);
    const rim = (grow, down = 0) => {
      c.beginPath();
      for (let i = 0; i < 176; i++) {
        const turn = (i / 88) * Math.PI;
        const reach = waves.reduce((sum, [count, tall, from]) => sum - tall * (0.5 + 0.5 * Math.sin(count * turn + from)), 1) * grow;
        c.lineTo(mid + Math.cos(turn) * rx * reach, level + down + Math.sin(turn) * ry * reach);
      }
      c.closePath();
    };
    c.save();
    c.filter = `blur(${unit * 0.07}px)`;
    c.fillStyle = "#4f70aecc";
    rim(1.02, deep * 0.1);
    c.fill();
    c.filter = "none";
    rim(1);
    c.clip();
    const bank = c.createLinearGradient(mid, level - ry, mid, level + ry);
    for (const [at, colour] of [[0, "#ffffff"], [0.55, "#fbfdff"], [0.8, "#dbe8fa"], [1, "#a9c0e6"]]) bank.addColorStop(at, colour);
    c.fillStyle = bank;
    c.fillRect(mid - rx * 1.1, level - ry * 1.1, rx * 2.2, ry * 2.2);
    for (const [left, right, crest, foot] of [[-0.95, 0.35, -0.62, 0.05], [-0.3, 1, -0.2, 0.5], [-0.8, 0.55, 0.2, 0.95]]) {
      const [from, to, top, low] = [mid + left * rx, mid + right * rx, level + (crest + 0.1 * random()) * ry, level + foot * ry];
      const lee = c.createLinearGradient(0, top, 0, low);
      for (const [at, colour] of [[0, "#8fb0e4d0"], [0.4, "#b9cff060"], [1, "#dbe8fa00"]]) lee.addColorStop(at, colour);
      c.fillStyle = lee;
      c.beginPath();
      c.moveTo(from, low);
      c.bezierCurveTo(from + 0.25 * (to - from), top + 0.1 * ry, from + 0.5 * (to - from), top - 0.16 * ry, from + 0.68 * (to - from), top + 0.1 * ry);
      c.quadraticCurveTo(from + 0.86 * (to - from), top + 0.42 * ry, to, low);
      c.closePath();
      c.fill();
    }
    c.restore();
  }
  if (region === "forest") {
    // Sun shafts widen toward the ground. Leave the centre quiet for moving actors.
    c.save();
    c.globalCompositeOperation = "screen";
    c.scale(w, h);
    for (const [a, b, radius] of [[0.29, 0.7, 0.041], [0.51, 0.94, 0.017], [0.69, 0.84, 0.06], [0.75, 0.77, 0.014], [0.96, 0.63, 0.035]]) {
      c.save();
      c.translate(a, 0);
      c.transform(1, 0, -0.39, 1, 0, 0);
      for (let i = 0; i < 10; i++) {
        const r = radius * (1 - i / 11);
        const glow = c.createLinearGradient(0, 0, 0, b);
        glow.addColorStop(0, "#fffadb00");
        glow.addColorStop(0.27, "#fff9b60b");
        glow.addColorStop(0.74, "#ffe48607");
        glow.addColorStop(1, "#ffe48600");
        c.fillStyle = glow;
        c.beginPath();
        c.moveTo(-r * 0.28, 0);
        c.lineTo(r * 0.28, 0);
        c.lineTo(r, b);
        c.lineTo(-r, b);
        c.fill();
      }
      for (let i = 0; i < 28; i++) {
        const px = (random() - 0.5) * radius * 1.7;
        const py = (0.18 + random() * 0.75) * b;
        pool(px, py, 0.005, 0.009, "#fff8a795");
        oval(px, py, 0.0009, 0.0016, "#ffffcde6");
      }
      c.restore();
    }
    c.restore();
  }
  for (const gate of portals) {
    pool(x(gate.x), y(gate.z), unit * 1.52, deep * 1.22, "#ffe479c9");
    pool(x(gate.x), y(gate.z), unit, deep * 0.65, "#fffacff5");
  }
  if (fire) pool(x(fire.x), y(fire.z), unit * fire.reach, deep * fire.reach, "#ffad394d");
  return canvas.toDataURL("image/jpeg", 0.85);
}

// Sections overlap at the terminal post. A zero-span piece caps an isolated gate.
function fence(count) {
  const canvas = document.createElement("canvas");
  canvas.width = count * 120 + 18;
  canvas.height = 74;
  const c = canvas.getContext("2d");
  const timber = (x, y, width, height, lean) => {
    c.save();
    c.translate(x, y);
    c.rotate(lean);
    c.fillStyle = "#503b36";
    c.beginPath();
    c.roundRect(0, 0, width, height, 4);
    c.fill();
    c.fillStyle = "#af693d";
    c.fillRect(2, 2, width - 5, height - 6);
    c.fillStyle = "#f7c77a";
    c.fillRect(2, 2, width - 5, 2);
    c.fillRect(2, 3, 2, height - 7);
    c.fillStyle = "#784834";
    c.fillRect(width * 0.4, height * 0.42, width * 0.37, height * 0.12);
    c.restore();
  };
  for (let i = 0; i <= count; i++) {
    const x = i * 120;
    timber(x, 0, 18, 74, 0);
    for (const top of [15, 44]) {
      if (i < count) timber(x + 6, top, 128, 13, i % 2 ? 0.015 : -0.012);
      c.fillStyle = "#493831";
      c.fillRect(x + 7, top + 4, 4, 4);
    }
    c.fillStyle = "#749044";
    c.fillRect(x + 1, 67, 11, 5);
    c.fillStyle = "#b6cc62";
    c.fillRect(x + 3, 64, 5, 5);
  }
  return canvas.toDataURL();
}

// Preserve each silhouette and its existing anchor. Light the same contours in every pose.
function relight({ name, src }) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onerror = reject;
    image.onload = () => {
      const canvas = document.createElement("canvas");
      const w = canvas.width = image.width;
      const h = canvas.height = image.height;
      const c = canvas.getContext("2d");
      c.drawImage(image, 0, 0);
      c.globalCompositeOperation = "source-atop";
      const light = c.createLinearGradient(0, 0, w * 0.45, h);
      light.addColorStop(0, name.includes("-snail") ? "#ffed9312" : "#ffed9399");
      light.addColorStop(0.4, "#ffde730d");
      light.addColorStop(0.86, name.includes("-snail") ? "#193c6d38" : "#193c6d66");
      c.fillStyle = light;
      c.fillRect(0, 0, w, h);
      let seed = 48;
      const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
      if (name.includes("-snail")) {
        // The three 256 × 229 snails share the same shell in both poses.
        const tint = name.startsWith("red") ? "#ffbe65" : name.startsWith("blue") ? "#75edf5" : "#c6f578";
        const glaze = c.createRadialGradient(144, 56, 4, 163, 93, 90);
        glaze.addColorStop(0, tint + "93");
        glaze.addColorStop(0.63, tint + "00");
        glaze.addColorStop(1, "#12285868");
        c.fillStyle = glaze;
        c.beginPath();
        c.ellipse(170, 97, 73, 80, 0.23, 0, Math.PI * 2);
        c.fill();
        c.lineCap = "round";
        const pearl = new Path2D("M136 116 C139 60 202 42 217 86 C233 139 166 163 166 116 C166 88 201 88 192 111");
        c.lineWidth = 8;
        c.strokeStyle = tint;
        c.stroke(pearl);
        c.lineWidth = 2;
        c.strokeStyle = "#fffbc6";
        c.stroke(pearl);
        for (const [a, b, r] of [[112, 84, 5], [125, 70, 3], [151, 47, 4], [166, 41, 2], [209, 49, 5], [226, 64, 3], [211, 141, 3], [201, 150, 2]]) {
          c.fillStyle = "#fff5bdcc";
          c.beginPath();
          c.ellipse(a, b, r, r * 0.8, -0.5, 0, Math.PI * 2);
          c.fill();
        }
        c.fillStyle = "#fffce5";
        c.fill(new Path2D("M128 31 Q129 45 140 46 Q129 48 128 60 Q126 48 116 46 Q126 44 128 31"));
      }
      if (name.startsWith("tree-")) {
        const pine = name === "tree-pine";
        for (let i = 0; i < 70; i++) {
          const a = random() * w;
          const b = random() * h * (pine ? 0.89 : 0.67);
          const tint = a / w + b / h < 0.92 ? "#fff6954d" : "#12355330";
          const lean = random() * 1.4 - 0.7;
          const size = 0.45 + random() * 0.8;
          for (let j = -1; j <= 1; j++) {
            c.fillStyle = tint;
            c.beginPath();
            c.ellipse(a + j * 11, b + j * lean * 9, size * (pine ? 5 : 12), size * (pine ? 15 : 6), lean + j * 0.48, 0, Math.PI * 2);
            c.fill();
          }
        }
      } else if (name === "portal") {
        c.globalCompositeOperation = "destination-over";
        c.shadowBlur = 10;
        c.shadowColor = "#fff3ac";
        c.drawImage(image, 0, 0);
      }
      resolve(canvas.toDataURL());
    };
    image.src = src;
  });
}

function weather(name) {
  const cloud = name === "cloud";
  const canvas = document.createElement("canvas");
  const w = canvas.width = cloud ? 256 : 768;
  const h = canvas.height = cloud ? 128 : 384;
  const c = canvas.getContext("2d");
  let seed = name === "far" ? 95 : 34;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < (cloud ? 33 : name === "far" ? 23 : 11); i++) {
    const r = cloud ? random() * 23 + 15 : name === "far" ? random() + 1.7 : random() * 2 + 2.9;
    const x = r + (w - 2 * r) * random();
    const y = r + (h - 2 * r) * random();
    const wash = c.createRadialGradient(x, y, 0, x, y, r);
    wash.addColorStop(0, cloud ? "#19396813" : name === "far" ? "#e1f4ffab" : "#ffffff");
    wash.addColorStop(1, cloud ? "#19396800" : "#ffffff00");
    c.fillStyle = wash;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  return canvas.toDataURL();
}

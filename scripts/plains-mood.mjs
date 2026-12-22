#!/usr/bin/env node
// node scripts/plains-mood.mjs [--strength soft|medium|strong] [--out dir]
// Bakes the pictures The Mountains 3's lighting is drawn from into assets/images/plains/mood: the ground graded cold
// with haze towards its back, its monsters and pines with the low sun on their edge, white masks of the side a light
// falls on, a pool of light in each colour, and two depths of snow. Reads the pictures the game draws today and never writes over them. Run it again
// after either is repainted.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { PINNED } from "./lib/pinnedBrowser.mjs";

const ART = fileURLToPath(new URL("../assets/images/plains/", import.meta.url));
const option = (name, fallback) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : fallback);

// grade: how far the ground goes to the night blues. dim: its brightness after. quiet: how much of its fine detail is
// smoothed away. haze: how thick the air is at the very back. rim: how bright the sun's edge is. cool: how blue the
// shaded side of a monster goes.
const STRENGTHS = {
  soft: { grade: 0.5, dim: 1, quiet: 0.3, haze: 0.45, rim: 0.6, cool: 0.16 },
  medium: { grade: 0.8, dim: 0.92, quiet: 0.5, haze: 0.68, rim: 0.9, cool: 0.26 },
  strong: { grade: 0.94, dim: 0.74, quiet: 0.62, haze: 0.8, rim: 1, cool: 0.38 },
};
const strength = STRENGTHS[option("strength", "strong")];
if (!strength) throw new Error("--strength is soft, medium or strong");
const out = resolve(option("out", join(ART, "mood")));

// The lights' colours are the palette's.
const palette = readFileSync(fileURLToPath(new URL("../src/world/palette.ts", import.meta.url)), "utf8");
const TINTS = [...(/moodTints: \{([^}]*)\}/.exec(palette)?.[1] ?? "").matchAll(/(\w+): "(#[0-9A-F]{6})"/g)].map(([, tint, colour]) => [tint, colour]);
if (TINTS.length === 0) throw new Error("no moodTints in src/world/palette.ts");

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

const paintGround = async ({ src, grade, dim, quiet, haze }) => {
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
  const [night, dusk, snow, air, ember] = ["#101c4a", "#3459a6", "#b4d3fb", "#86aae0", "#ffc266"].map(rgb);
  for (let i = 0; i < data.length; i += 4) {
    const y = Math.floor(i / 4 / w) / h;
    const tone = (data[i] + 2 * data[i + 1] + data[i + 2]) / 1020;
    // Gates' pools and flowers stay warm: warm things are what the eye should find.
    const warm = Math.min(1, Math.max(0, (data[i] - data[i + 2]) / 60));
    // A pool is broad and pale, a petal small and strong: petals keep their own colour.
    const pool = Math.min(data[i], data[i + 1]) > 205;
    // Ice is far bluer than snow, and keeps its shine.
    const ice = 0.7 * Math.min(1, Math.max(0, (data[i + 2] - data[i] - 34) / 50));
    // The snow is nearly all in the top quarter of the tones, so that quarter is spread out.
    const t = Math.min(1, Math.max(0, (tone - 0.35) / 0.65)) ** 2.1;
    const thick = haze * Math.max(0, 1 - y / 0.62) ** 1.5;
    for (let j = 0; j < 3; j++) {
      const cold = t < 0.5 ? mix(night[j], dusk[j], t * 2) : mix(dusk[j], snow[j], t * 2 - 1);
      const graded = mix(mix(data[i + j], cold, grade) * dim, ember[j], warm * (pool ? 0.8 : 0.3) * grade);
      const shone = mix(graded, data[i + j] * [0.5, 0.82, 0.98][j], ice * grade);
      data[i + j] = mix(shone, air[j] * mix(1, dim, 0.5), thick * (1 - 0.6 * warm));
    }
  }
  c.putImageData(pixels, 0, 0);
  // The low sun comes from the upper left, where the pines' painted shadows say it is.
  c.globalCompositeOperation = "soft-light";
  const sun = c.createLinearGradient(0, 0, w, h);
  sun.addColorStop(0, "rgba(255,214,160,0.3)");
  sun.addColorStop(0.45, "rgba(255,214,160,0)");
  sun.addColorStop(1, "rgba(10,16,52,0.5)");
  c.fillStyle = sun;
  c.fillRect(0, 0, w, h);
  return canvas.toDataURL("image/webp", 0.86);
};

/** `side`: the side of the picture the sun is on, -1 its left. A monster looking the other way is drawn mirrored. */
const paintSprite = async ({ src, side, rim, cool, size }) => {
  const { load, sheet, rgb, mix } = globalThis.kit;
  const art = await load(src);
  const scale = size / Math.max(art.width, art.height);
  const w = Math.round(art.width * scale);
  const h = Math.round(art.height * scale);
  const [canvas, c] = sheet(w, h);
  c.drawImage(art, 0, 0, w, h);
  const pixels = c.getImageData(0, 0, w, h);
  const { data } = pixels;
  const alpha = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : data[(y * w + x) * 4 + 3] / 255);
  const [shade, sun] = ["#24408c", "#ffdca0"].map(rgb);
  // How open the sky is towards the sun from here: 1 on the outline that faces it.
  const edge = new Float32Array(w * h);
  const wide = Math.max(3, Math.round(w * 0.027));
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let open = 0;
      for (let n = 1; n <= wide; n++) open += 1 - alpha(x + side * n, y - Math.round(n * 0.8));
      edge[y * w + x] = open / wide;
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const away = Math.min(1, Math.max(0, (side < 0 ? x / w : 1 - x / w) * 0.75 + (y / h) * 0.45 - 0.15));
      const lit = Math.min(1, edge[y * w + x] * 1.35) * rim;
      // White fur stays white: shaded as the rest is, it goes grey.
      const white = Math.min(1, Math.max(0, (Math.min(data[i], data[i + 1], data[i + 2]) - 150) / 60));
      const shaded = cool * away * 1.6 * (1 - 0.85 * white);
      for (let j = 0; j < 3; j++) data[i + j] = mix(mix(data[i + j], (data[i + j] * shade[j]) / 190, shaded), sun[j], lit);
    }
  c.putImageData(pixels, 0, 0);
  return canvas.toDataURL("image/webp", 0.88);
};

/** White where a light on that side falls: its outline, and a softer wash a third of the way in. Tinted as it's drawn. */
const paintMask = async ({ src, side, size }) => {
  const { load, sheet } = globalThis.kit;
  const art = await load(src);
  const [canvas, c] = sheet(size, Math.round((size * art.height) / art.width));
  const { width: w, height: h } = canvas;
  c.drawImage(art, 0, 0, w, h);
  const pixels = c.getImageData(0, 0, w, h);
  const { data } = pixels;
  const solid = Float32Array.from({ length: w * h }, (_, n) => data[n * 4 + 3] / 255);
  const wide = Math.round(w * 0.2);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let open = 0;
      let near = 0;
      for (let n = 1; n <= wide; n++) {
        const at = x + side * n;
        const gap = at < 0 || at >= w ? 1 : 1 - solid[y * w + at];
        open += gap;
        if (n <= 5) near += gap / 5;
      }
      const i = (y * w + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 255;
      data[i + 3] = 255 * solid[y * w + x] * Math.min(1, 0.95 * near + 0.6 * (open / wide));
    }
  c.putImageData(pixels, 0, 0);
  return canvas.toDataURL("image/webp", 0.8);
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

// Light adds to what it falls on. Blending each pool that way as it moves cost more than all the rest of the lighting, so
// its colour is worked out here, as light laid on the middle of the ground's snow, and the game lays it on plainly.
const paintGlow = async ({ colour, ground }) => {
  const { sheet } = globalThis.kit;
  const image = new Image();
  image.src = ground;
  await image.decode();
  const [, s] = sheet(1, 1);
  s.drawImage(image, image.width / 4, image.height / 4, image.width / 2, image.height / 2, 0, 0, 1, 1);
  const snow = s.getImageData(0, 0, 1, 1).data;
  const lit = "#" + [1, 3, 5].map((at, n) => Math.round(255 * (1 - (1 - parseInt(colour.slice(at, at + 2), 16) / 255) * (1 - snow[n] / 255))).toString(16).padStart(2, "0")).join("");
  const [canvas, c] = sheet(192, 192);
  const g = c.createRadialGradient(96, 96, 0, 96, 96, 96);
  for (let n = 0; n <= 12; n++) g.addColorStop(n / 12, `${lit}${Math.round(255 * (1 - n / 12) ** 1.7).toString(16).padStart(2, "0")}`);
  c.fillStyle = g;
  c.fillRect(0, 0, 192, 192);
  return canvas.toDataURL("image/webp", 0.9);
};

const STANDING = ["eagle", "eagle-flying", "yeti", "great-yeti"];
const DYING = ["eagle-dying", "yeti-dying", "great-yeti-dying"];

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ ...PINNED });
  await page.evaluate(kit);
  mkdirSync(out, { recursive: true });
  const save = async (name, painted) => {
    const data = Buffer.from((await painted).split(",")[1], "base64");
    writeFileSync(join(out, `${name}.webp`), data);
    return data.length;
  };
  const sizes = [await save("field-mountains-3", page.evaluate(paintGround, { src: uri("lit/field-mountains-3.jpg"), ...strength }))];
  for (const name of STANDING)
    for (const [end, side] of [["left", -1], ["right", 1]]) {
      sizes.push(await save(`${name}-sun-${end}`, page.evaluate(paintSprite, { src: uri(`${name}.png`), side, size: 256, ...strength })));
      sizes.push(await save(`${name}-lit-${end}`, page.evaluate(paintMask, { src: uri(`${name}.png`), side, size: 128 })));
    }
  for (const name of DYING) sizes.push(await save(name, page.evaluate(paintSprite, { src: uri(`${name}.png`), side: -1, size: 256, ...strength })));
  sizes.push(await save("tree-pine", page.evaluate(paintSprite, { src: uri("lit/tree-pine.png"), side: -1, size: 640, ...strength, cool: Math.min(0.62, strength.cool * 1.8) })));
  sizes.push(await save("snow-near", page.evaluate(paintSnow, { near: true })));
  sizes.push(await save("snow-far", page.evaluate(paintSnow, { near: false })));
  const ground = `data:image/webp;base64,${readFileSync(join(out, "field-mountains-3.webp")).toString("base64")}`;
  for (const [tint, colour] of TINTS) sizes.push(await save(`glow-${tint}`, page.evaluate(paintGlow, { colour, ground })));
  console.log(`${sizes.length} pictures, ${Math.round(sizes.reduce((a, b) => a + b, 0) / 1024)} KB, in ${out}`);
} finally {
  await browser.close();
}

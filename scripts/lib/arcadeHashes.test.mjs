import { readFileSync } from "node:fs";
import { PNG } from "pngjs";
import { expect, test } from "vitest";
import hashes from "./arcadeHashes.json";
import { arcadeHashes } from "./arcadeHashes.mjs";
import { garden, hexRgb, slicer } from "../../src/world/palette";
import { worldColours } from "../../src/worldColours";

test("arcade paintings match their recipe and files (node scripts/arcade-art.mjs)", () => {
  expect(arcadeHashes()).toEqual(hashes);
});

test.each([
  ["swoop-peaks", 3072, -1],
  ["swoop-woods", 3072, -1],
  ["flap-sod", 1920, 0],
])("%s scrolls through a full span without a gap", (name, pixels, edge) => {
  const image = new URL(`../../assets/images/arcade/${name}.png`, import.meta.url);
  const { data, width, height } = PNG.sync.read(readFileSync(image));
  expect(width).toBe(pixels);
  // Identical samples either side of the wrap, including both neighbours
  // used when a fractional shift falls between two source columns.
  for (let y = 0; y < height; y++) {
    const start = y * width * 4;
    const mid = start + width * 2;
    expect(data.subarray(start, mid).equals(data.subarray(mid, mid + width * 2))).toBe(true);
  }
  // A blank column duplicated in both halves would also pass equality.
  const row = edge === 0 ? 0 : height - 1;
  for (let x = 0; x < width; x++) {
    expect(data[(row * width + x) * 4 + 3]).toBeGreaterThan(0);
  }
});

const pixels = (name) => PNG.sync.read(readFileSync(new URL(`../../assets/images/arcade/${name}.png`, import.meta.url)));

const column = ({ data, width, height }, x) => Array.from({ length: height }, (_, y) => [...data.subarray((y * width + x) * 4, (y * width + x) * 4 + 4)]);

test.each(["runner-ridges", "runner-path"])("%s starts again exactly where its copies overlap", (name) => {
  const image = pixels(name);
  expect(image.width).toBe(1528);
  for (let x = 0; x < 8; x++) expect(column(image, 1520 + x)).toEqual(column(image, x));
});

test("the ruins are clear where they repeat, so no line shows", () => {
  const image = pixels("runner-ruins");
  for (const x of [0, 1, image.width - 2, image.width - 1]) expect(column(image, x).every(([, , , a]) => a === 0)).toBe(true);
});

const light = (v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const luminance = ([r, g, b]) => 0.2126 * light(r) + 0.7152 * light(g) + 0.0722 * light(b);
const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

test.each([
  ["runner-stone", [140, 107, 168]],
  ["runner-monolith", [164, 135, 190]],
])("%s stands out from the mist at the path, on its lit side and its shaded one", (name, own) => {
  const over = (under, [r, g, b, a]) => under.map((v, k) => v * (1 - a / 255) + [r, g, b][k] * (a / 255));
  const ridges = pixels("runner-ridges");
  // The lightest mist in the 40 units over the path, where the ground obstacles stand.
  let mist = 0;
  for (let x = 0; x < ridges.width; x += 8) {
    for (const p of column(ridges, x).slice(-84, -4)) mist = Math.max(mist, luminance(over([43, 27, 63], p)));
  }
  const face = pixels(name);
  for (const side of [0.1, 0.5, 0.92]) {
    const seen = column(face, Math.floor(side * face.width)).map((p) => contrast(luminance(over(own, p)), mist)).sort((a, b) => a - b);
    expect(seen[Math.floor(seen.length / 2)]).toBeGreaterThanOrEqual(3);
  }
});

test("the shooter's sky stays far darker than its bullets, wherever the cloud and stars are", () => {
  const each = ({ data }, visit) => {
    for (let i = 0; i < data.length; i += 4) visit(data[i], data[i + 1], data[i + 2], data[i + 3] / 255);
  };
  // The brightest sky channel with the strongest cloud and star over it.
  let sky = [0, 0, 0];
  each(pixels("shooter-sky"), (...rgb) => (sky = sky.map((v, k) => Math.max(v, rgb[k]))));
  for (const name of ["shooter-stars", "shooter-wisps"]) {
    const under = sky;
    each(pixels(name), (r, g, b, a) => (sky = sky.map((v, k) => Math.max(v, under[k] * (1 - a) + [r, g, b][k] * a))));
  }
  const bullet = [255, 92, 138];
  const ratio = (luminance([255, 255, 255]) + 0.05) / (luminance(sky) + 0.05);
  expect({ rim: ratio, core: luminance(bullet) > luminance(sky) }).toEqual({ rim: expect.any(Number), core: true });
  expect(ratio).toBeGreaterThan(3);
});

test("Slicer's sky starts in the score bar's own colour, so the two meet unseen", () => {
  // fixedColours.games.slicer.sky in src/theme.ts, less the packing's rounding.
  const image = pixels("slicer-sky");
  for (const x of [0, 360, image.width - 1]) {
    const [r, g, b] = column(image, x)[0];
    expect(Math.max(Math.abs(r - 0xcd), Math.abs(g - 0xe9), Math.abs(b - 0xec))).toBeLessThanOrEqual(1);
  }
});

test("a Slicer piece whose picture hasn't loaded has an edge that shows all over the painted sky", () => {
  const rgb = hexRgb(slicer.plainEdge);
  const edge = luminance([rgb >> 16, (rgb >> 8) & 255, rgb & 255]);
  const image = pixels("slicer-sky");
  const faintest = Math.min(...[0, 0.25, 0.5, 0.75].flatMap((at) => column(image, Math.floor(at * image.width)).map((p) => contrast(edge, luminance(p)))));
  expect(faintest).toBeGreaterThanOrEqual(3);
});

const lightOf = (hex) => luminance([16, 8, 0].map((shift) => (hexRgb(hex) >> shift) & 255));

// The number covers the middle of its tile: this much of it either way for five digits.
const middle = (image) =>
  Array.from({ length: Math.round(image.height * 0.32) }, (_, i) => Math.round(image.height * 0.34) + i).flatMap((y) =>
    Array.from({ length: Math.round(image.width * 0.76) }, (_, i) => Math.round(image.width * 0.12) + i).map((x) => [...image.data.subarray((y * image.width + x) * 4, (y * image.width + x) * 4 + 3)])
  );
const { tiles, beyond } = worldColours.doubles;
test.each([...tiles.map((tile) => [tile.value, tile]), ["beyond", beyond]])("the number on Doubles' %s tile stands out from what's painted behind it", (name, { bg, text }) => {
  const image = pixels(`doubles-${name}`);
  const ink = lightOf(text);
  const behind = middle(image).map((colour) => contrast(ink, luminance(colour)));
  // Large text needs 3:1. A leaf's tip may reach in, but nearly all of it is clear.
  expect(behind.filter((ratio) => ratio < 3).length / behind.length).toBeLessThan(0.02);
  // The colour under the picture until it loads is the picture's own.
  expect(contrast(ink, lightOf(bg))).toBeGreaterThan(3);
});

test("what's on Snakes' lawn has an edge or a patch of earth that shows on both its greens", () => {
  // All read from the pictures: two squares side by side, each by its commonest shade.
  const lawn = pixels("snakes-garden");
  const shade = (nth) => {
    const [size, wall] = [27 * 2, 19.5 * 2];
    const seen = Array.from({ length: size * size }, (_, i) => {
      const at = (Math.floor(wall + 3 * size + Math.floor(i / size)) * lawn.width + Math.floor(wall + nth * size + (i % size))) * 4;
      return luminance(lawn.data.subarray(at, at + 3));
    });
    return seen.sort((a, b) => a - b)[Math.floor(seen.length / 2)];
  };
  const greens = [shade(3), shade(4)];
  expect(contrast(...greens)).toBeGreaterThan(1.05);
  // The soil's commonest shade across its middle: it has darker and paler crumbs.
  const soil = pixels("snakes-soil");
  const across = Array.from({ length: Math.round(soil.width * 0.7) }, (_, i) => luminance(column(soil, Math.round(soil.width * 0.15) + i)[soil.height / 2])).sort((x, y) => x - y);
  const earth = across[Math.floor(across.length / 2)];
  for (const green of greens) {
    expect(contrast(lightOf(garden.ink), green)).toBeGreaterThan(4.5);
    expect(contrast(earth, green)).toBeGreaterThan(3);
  }
});

import { readFileSync } from "node:fs";
import { PNG } from "pngjs";
import { expect, test } from "vitest";
import hashes from "./arcadeHashes.json";
import { arcadeHashes } from "./arcadeHashes.mjs";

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

/** The biggest jump between neighbouring columns: the wrap must not be worse than the painting's own edges. */
const columnStep = ({ data, width, height }, a, b) => {
  let sum = 0;
  for (let y = 0; y < height; y++) {
    for (let k = 0; k < 4; k++) sum += Math.abs(data[(y * width + a) * 4 + k] - data[(y * width + b) * 4 + k]);
  }
  return sum / height;
};

test.each(["runner-ridges", "runner-ruins", "runner-path"])("%s meets itself where it repeats", (name) => {
  const image = pixels(name);
  const inside = Array.from({ length: image.width - 1 }, (_, x) => columnStep(image, x, x + 1));
  expect(columnStep(image, image.width - 1, 0)).toBeLessThanOrEqual(Math.max(...inside));
});

test("the shooter's sky stays far darker than its bullets, wherever the cloud and stars are", () => {
  const light = (v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  const luminance = ([r, g, b]) => 0.2126 * light(r) + 0.7152 * light(g) + 0.0722 * light(b);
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

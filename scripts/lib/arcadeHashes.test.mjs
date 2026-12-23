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

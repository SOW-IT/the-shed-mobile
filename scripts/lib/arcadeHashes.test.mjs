import { readFileSync } from "node:fs";
import { PNG } from "pngjs";
import { expect, test } from "vitest";
import hashes from "./arcadeHashes.json";
import { arcadeHashes } from "./arcadeHashes.mjs";

test("arcade paintings match their recipe and files (node scripts/arcade-art.mjs)", () => {
  expect(arcadeHashes()).toEqual(hashes);
});

test.each(["peaks", "woods"])("Swoop’s %s scroll through a full span without a gap", (name) => {
  const image = new URL(`../../assets/images/arcade/swoop-${name}.png`, import.meta.url);
  const { data, width, height } = PNG.sync.read(readFileSync(image));
  expect(width).toBe(3072);
  // Identical samples either side of the wrap, including both neighbours
  // used when a fractional shift falls between two source columns.
  for (let y = 0; y < height; y++) {
    const start = y * width * 4;
    const mid = start + width * 2;
    expect(data.subarray(start, mid).equals(data.subarray(mid, mid + width * 2))).toBe(true);
  }
  // A blank column duplicated in both halves would also pass equality.
  for (let x = 0; x < width; x++) {
    expect(data[((height - 1) * width + x) * 4 + 3]).toBeGreaterThan(0);
  }
});

import { expect, test } from "vitest";
import { plainsScale as appScale } from "../../src/world/plains/plainsCamera";
import { plainsScale } from "./plainsZoom.mjs";

const SIZES = [
  [874, 402],
  [844, 390],
  [390, 844],
  [667, 375],
  [1280, 800],
  [1920, 1080],
  [2560, 1440],
  [3440, 1000],
  [500, 1400],
  [200, 120],
];

test.each(SIZES)("the checks' zoom is the app's at %i × %i", (width, height) => {
  expect(plainsScale(width, height), "scripts/lib/plainsZoom.mjs no longer matches plainsScale in src/world/plains/plainsCamera.ts: change both").toBe(appScale(width, height));
});

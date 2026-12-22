import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { floors, paint, painting } from "./worldGround.mjs";

test.each(Object.keys(floors))("%s ground matches its camera and recipe (node scripts/world-ground.mjs)", (name) => {
  expect(readFileSync(painting(name)).equals(paint(name))).toBe(true);
});

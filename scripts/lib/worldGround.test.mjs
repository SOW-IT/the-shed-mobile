import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { floors, leavesPicture, paint, painting, paintLeaves } from "./worldGround.mjs";

test.each(Object.keys(floors))("%s ground matches its camera and recipe (node scripts/world-ground.mjs)", (name) => {
  expect(readFileSync(painting(name)).equals(paint(name))).toBe(true);
});

test("the hedges' leaves match their recipe (node scripts/world-ground.mjs)", () => {
  expect(readFileSync(leavesPicture).equals(paintLeaves())).toBe(true);
});

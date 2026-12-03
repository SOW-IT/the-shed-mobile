import { expect, test } from "vitest";
import { inBounds } from "../../../shared/plains";
import { plainsCamera } from "./plainsCamera";

const bottomEdge = inBounds({ x: 0, z: 99 });

test("someone at the map's bottom edge is drawn above the HUD's bottom strip", () => {
  const cam = plainsCamera(1280, 800, bottomEdge, 60);
  expect(cam.project([bottomEdge.x, 0, bottomEdge.z]).y).toBeLessThan(800 - 60);
  expect(plainsCamera(1280, 800, bottomEdge).project([bottomEdge.x, 0, bottomEdge.z]).y).toBeGreaterThan(800 - 60);
});

test("away from the bottom edge the clearance changes nothing", () => {
  const middle = { x: 0, z: 0 };
  expect(plainsCamera(1280, 800, middle, 60).focus).toEqual(plainsCamera(1280, 800, middle).focus);
});

import { expect, test } from "vitest";
import { inBounds } from "../../../shared/plains";
import { inView, plainsCamera, TILT } from "./plainsCamera";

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

test("only what can show on screen counts as in view, with room for its width and height", () => {
  const cam = plainsCamera(844, 390, { x: 0, z: 0 });
  const halfWide = 844 / 2 / cam.k;
  const halfDeep = 390 / 2 / (cam.k * TILT);
  const down = (units: number) => ({ x: 0, z: halfDeep + units / TILT });
  expect(inView(cam, { x: 0, z: 0 }, 1, 2)).toBe(true);
  expect(inView(cam, { x: halfWide + 0.9, z: 0 }, 1, 2)).toBe(true);
  expect(inView(cam, { x: halfWide + 1.1, z: 0 }, 1, 2)).toBe(false);
  expect(inView(cam, { x: -halfWide - 1.1, z: 0 }, 1, 2)).toBe(false);
  expect(inView(cam, { x: halfWide, z: 0 }, 0, 0)).toBe(false);
  expect(inView(cam, down(1.5), 1, 2)).toBe(true);
  expect(inView(cam, down(1.5), 1, 1)).toBe(false);
  expect(inView(cam, { x: 0, z: -halfDeep - 1.5 / TILT }, 1, 2)).toBe(false);
});

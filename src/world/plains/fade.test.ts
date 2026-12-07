import { expect, test } from "vitest";
import { CROWD_FADED, FADED, fadeFor, gapToBox } from "./fade";

const box = { left: 100, top: 100, width: 100, height: 50 };

test("the gap from a point to a box is 0 inside it and straight-line outside", () => {
  expect(gapToBox({ x: 150, y: 120 }, box)).toBe(0);
  expect(gapToBox({ x: 90, y: 120 }, box)).toBe(10);
  expect(gapToBox({ x: 203, y: 154 }, box)).toBe(5);
});

test("the fade is gradual: faded over something, clear from `near` away, in proportion between (Daniel, 4 Dec)", () => {
  expect(fadeFor([{ x: 150, y: 120 }], box, 60)).toBe(FADED);
  expect(fadeFor([{ x: 40, y: 120 }], box, 60)).toBe(1);
  expect(fadeFor([{ x: 70, y: 120 }], box, 60)).toBe(0.65);
  const steps = [0, 10, 20, 30, 40, 50, 60].map((gap) => fadeFor([{ x: 100 - gap, y: 120 }], box, 60));
  for (let i = 1; i < steps.length; i++) expect(steps[i] - steps[i - 1]).toBeLessThan(0.16);
  expect(fadeFor([], box, 60)).toBe(1);
  expect(fadeFor([{ x: 1000, y: 1000 }, { x: 150, y: 120 }], box, 60)).toBe(FADED);
});

test("a monster under the map or the chat fades it only a little, so they stay readable (Daniel, 8 Dec)", () => {
  expect(fadeFor([{ x: 150, y: 120 }], box, 60, CROWD_FADED)).toBe(0.85);
  expect(CROWD_FADED - FADED).toBeGreaterThan(0.5);
});

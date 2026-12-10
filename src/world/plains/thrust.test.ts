import { expect, test } from "vitest";
import { PIERCE_MS } from "../../../shared/plains";
import { lungeAimLength, pierceAimLength, thrustOut, thrustPose } from "./thrust";

const REST = { hand: [0.42, 0.42] as [number, number], angle: 18, lean: 0, lunge: 0 };

test("Pierce's sword drives out fast, stays out through the lunge, and comes back at its end", () => {
  expect(thrustOut(0)).toBe(0);
  expect(thrustOut(30)).toBeGreaterThan(0.5);
  for (let age = 60; age <= PIERCE_MS - 70; age += 10) expect(thrustOut(age)).toBe(1);
  expect(thrustOut(PIERCE_MS)).toBe(0);
  expect(thrustOut(PIERCE_MS + 50)).toBe(0);
  const out = thrustPose(120, REST);
  expect(out.angle).toBe(90);
  expect(out.hand[0]).toBeGreaterThan(REST.hand[0]);
  expect(thrustPose(0, REST)).toEqual(REST);
});

test("the charge aim shows the lunge you'd get on release: it grows to Pierce's 1.6-unit floor by 0.3 s, then to 4 units at 0.6 s", () => {
  expect(pierceAimLength(0)).toBeCloseTo(0.4, 5);
  expect(pierceAimLength(150)).toBeCloseTo(1, 5);
  expect(pierceAimLength(300)).toBeCloseTo(1.6, 5);
  expect(pierceAimLength(450)).toBeCloseTo(2.8, 5);
  expect(pierceAimLength(600)).toBeCloseTo(4, 5);
  expect(pierceAimLength(5000)).toBeCloseTo(4, 5);
  for (const held of [0, 100, 200, 350, 900]) expect(lungeAimLength(held, 350, 3, 3)).toBeCloseTo(0.4 + 2.6 * Math.min(1, held / 350), 5);
});

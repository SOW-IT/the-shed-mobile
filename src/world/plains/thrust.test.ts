import { expect, test } from "vitest";
import { PIERCE_MS } from "../../../shared/plains";
import { thrustOut, thrustPose } from "./thrust";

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

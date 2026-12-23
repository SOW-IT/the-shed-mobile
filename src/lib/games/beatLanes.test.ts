import { expect, test } from "vitest";
import { laneAt, tappedAt } from "./beatLanes";
import { BEAT } from "./beatTuning";

test("a touch is in the lane under it, right up to the edges", () => {
  expect([0, 99, 100, 250, 399].map((x) => laneAt(x, 400))).toEqual([0, 0, 1, 2, 3]);
  expect(laneAt(-1, 400)).toBeNull();
  expect(laneAt(400, 400)).toBeNull();
});

test("a tap counts from when the finger landed, unless the stamp can't be this clock's", () => {
  expect(tappedAt(10_000 - BEAT.grace * 1000, 10_000)).toBe(9_800);
  expect(tappedAt(9_800, 10_000)).toBe(9_800);
  expect(tappedAt(10_005, 10_000)).toBe(10_000);
  expect(tappedAt(5, 10_000)).toBe(10_000);
});

test("a tap handed over too late to judge is dropped, not counted as made now", () => {
  expect(tappedAt(9_700, 10_000)).toBeNull();
});

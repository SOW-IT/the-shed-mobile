import { expect, test } from "vitest";
import { holdLane, laneAt, liftFinger, tappedAt } from "./beatLanes";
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

test("a lane stays lit while any finger on it is down, and fades when the last one lifts", () => {
  let held = holdLane({}, "a", 2).held;
  const two = holdLane(held, "b", 2);
  expect(two.fade).toBeNull();
  held = two.held;
  const first = liftFinger(held, "a");
  expect(first).toEqual({ held: { b: 2 }, fade: null });
  expect(liftFinger(first.held, "b")).toEqual({ held: {}, fade: 2 });
  expect(liftFinger({}, "a")).toEqual({ held: {}, fade: null });
});

test("a finger that lands again on another lane before its lift was seen lets the old lane fade", () => {
  expect(holdLane({ a: 1 }, "a", 3)).toEqual({ held: { a: 3 }, fade: 1 });
  expect(holdLane({ a: 1, b: 1 }, "a", 3)).toEqual({ held: { a: 3, b: 1 }, fade: null });
  expect(holdLane({ a: 1 }, "a", 1)).toEqual({ held: { a: 1 }, fade: null });
});

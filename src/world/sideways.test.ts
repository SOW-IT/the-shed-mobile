import { expect, test } from "vitest";
import { isSideways } from "./sideways";

test("a drag mostly across is sideways, once it's past the slop", () => {
  expect(isSideways(20, 4)).toBe(true);
  expect(isSideways(-20, 10)).toBe(true);
  expect(isSideways(5, 0)).toBe(false);
});

test("a drag mostly up or down is a scroll, not sideways", () => {
  expect(isSideways(4, 30)).toBe(false);
  expect(isSideways(12, -14)).toBe(false);
  expect(isSideways(10, 10)).toBe(false);
});

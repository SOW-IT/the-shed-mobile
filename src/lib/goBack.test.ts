import { expect, test } from "vitest";
import { leavesWithoutAsking } from "./goBack";

test("a link leaves a screen that asks first at once; Back, Android's back and the browser's back still ask", () => {
  expect(leavesWithoutAsking({ type: "NAVIGATE", payload: { name: "(tabs)", pop: true } })).toBe(true);
  expect(leavesWithoutAsking({ type: "NAVIGATE", payload: { name: "(tabs)" } })).toBe(false);
  expect(leavesWithoutAsking({ type: "NAVIGATE" })).toBe(false);
  expect(leavesWithoutAsking({ type: "GO_BACK" })).toBe(false);
  expect(leavesWithoutAsking({ type: "POP", payload: { count: 1 } })).toBe(false);
  expect(leavesWithoutAsking({ type: "RESET", payload: { routes: [] } })).toBe(false);
  expect(leavesWithoutAsking({ type: "POP_TO_TOP" })).toBe(false);
});

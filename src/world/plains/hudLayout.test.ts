import { expect, test } from "vitest";
import { potionsLifted } from "./hudLayout";

test("the potion slot goes up above the bars only where it would cover them and the Bag", () => {
  expect(potionsLifted(667, 24)).toBe(true);
  expect(potionsLifted(667, 12)).toBe(true);
  expect(potionsLifted(852, 24)).toBe(false);
  expect(potionsLifted(1280, 24)).toBe(false);
  expect(potionsLifted(1180, 24)).toBe(false);
});

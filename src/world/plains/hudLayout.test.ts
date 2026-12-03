import { expect, test } from "vitest";
import { LABEL_WIDTH, labelSpot, mapBoardScale, potionsLifted } from "./hudLayout";

test("the potion slot goes up above the bars only where it would cover them and the Bag", () => {
  expect(potionsLifted(667, 24)).toBe(true);
  expect(potionsLifted(667, 12)).toBe(true);
  expect(potionsLifted(852, 24)).toBe(false);
  expect(potionsLifted(1280, 24)).toBe(false);
  expect(potionsLifted(1180, 24)).toBe(false);
});

test("a portal label stays on screen and below the top-right buttons", () => {
  const screen = { width: 1280, height: 800 };
  const buttons = { left: 1280 - 210, bottom: 58 };
  expect(labelSpot({ left: 400, top: 300 }, screen, buttons)).toEqual({ left: 400, top: 300 });
  const corner = labelSpot({ left: 1220, top: 20 }, screen, buttons);
  expect(corner.left).toBe(1280 - LABEL_WIDTH - 8);
  expect(corner.top).toBe(66);
  expect(labelSpot({ left: 900, top: 20 }, screen, buttons)).toEqual({ left: 900, top: 20 });
  expect(labelSpot({ left: -50, top: -30 }, screen, buttons)).toEqual({ left: 8, top: 8 });
});

test("the World map's board shrinks to fit a narrow screen, and never grows", () => {
  expect(mapBoardScale(1280)).toBe(1);
  expect(mapBoardScale(396)).toBe(1);
  expect(mapBoardScale(360)).toBeCloseTo(304 / 340);
  expect(mapBoardScale(320) * 340 + 2 * 28).toBeCloseTo(320);
});

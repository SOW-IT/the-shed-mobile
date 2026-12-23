import { expect, test } from "vitest";
import { CURRENT_GAME_VERSION as APP } from "../../shared/games";
import { CURRENT_GAME_VERSION, currentVersion, parseCurrentVersions } from "./gameVersions.mjs";

test("the checks read every game's current version from the app's source", () => {
  expect(CURRENT_GAME_VERSION).toEqual(APP);
});

test("a game the app doesn't score throws, rather than seed version 1's board", () => {
  expect(currentVersion("glider")).toBe(APP.glider);
  expect(() => currentVersion("tetris")).toThrow(/no current version for "tetris"/);
});

test("comments in the object are skipped, and a missing or empty object throws", () => {
  expect(parseCurrentVersions("export const CURRENT_GAME_VERSION: Record<A, B> = {\n  a: 2,\n  // b: 9,\n  c: 3,\n  \"d-e\": 4,\n};")).toEqual({ a: 2, c: 3, "d-e": 4 });
  expect(() => parseCurrentVersions("const x = 1;")).toThrow(/no CURRENT_GAME_VERSION/);
  expect(() => parseCurrentVersions("export const CURRENT_GAME_VERSION = {};")).toThrow(/lists no games/);
});

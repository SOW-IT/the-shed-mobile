import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { isSidewaysGame, SIDEWAYS_GAMES } from "./sidewaysGames";

const here = new URL("./", import.meta.url);
const read = (file: string) => readFileSync(new URL(file, here), "utf8");

// Which game id each screen component is, from GAME_SCREENS (`runner: RunnerGame,`).
const screens = new Map([...read("gameScreens.ts").matchAll(/^\s+(\w+): (\w+Game),$/gm)].map(([, id, component]) => [component, id]));

test("every game that turns the phone sideways is listed, and no other", () => {
  expect(screens.size, "GAME_SCREENS wasn't read").toBeGreaterThan(5);
  const turning = readdirSync(here)
    .filter((file) => /^\w+Game\.tsx$/.test(file) && /\buseSideways\(/.test(read(file)))
    .map((file) => screens.get(file.replace(".tsx", "")));
  expect(turning).not.toContain(undefined);
  expect([...turning].sort()).toEqual([...SIDEWAYS_GAMES].sort());
});

test("isSidewaysGame reads a route's game param", () => {
  expect(isSidewaysGame("slicer")).toBe(true);
  expect(isSidewaysGame("flappy")).toBe(false);
  expect(isSidewaysGame(undefined)).toBe(false);
});

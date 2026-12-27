import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { isSidewaysGame, SIDEWAYS_GAMES, turnsWithoutSlide } from "./sidewaysGames";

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

const tabs = { key: "tabs", name: "(tabs)" };
const games = { key: "games", name: "games/index" };
const slicer = { key: "slicer", name: "games/[game]", params: { game: "slicer", preview: "start" } };
const hop = { key: "hop", name: "games/[game]", params: { game: "hop" } };
const notifications = { key: "notifications", name: "notifications" };
const root = (...routes: { key: string; name: string; params?: object }[]) => ({ routes: [{ key: "root", name: "__root", state: { routes } }] });

test("a screen over a sideways game, or a sideways game itself, opens without the slide", () => {
  expect(turnsWithoutSlide(slicer, root(tabs, slicer))).toBe(true);
  expect(turnsWithoutSlide(games, root(tabs, slicer, games))).toBe(true);
  expect(turnsWithoutSlide(notifications, root(tabs, slicer, notifications))).toBe(true);
  expect(turnsWithoutSlide(hop, root(tabs, slicer, hop))).toBe(true);
  expect(turnsWithoutSlide(slicer, undefined)).toBe(true);
});

test("a screen over an upright one keeps the slide", () => {
  expect(turnsWithoutSlide(games, root(tabs, games))).toBe(false);
  expect(turnsWithoutSlide(hop, root(tabs, games, hop))).toBe(false);
  expect(turnsWithoutSlide(games, root(tabs, slicer, hop, games))).toBe(false);
  expect(turnsWithoutSlide(tabs, root(tabs))).toBe(false);
  expect(turnsWithoutSlide({ name: "games/index" }, root(tabs, slicer))).toBe(false);
  expect(turnsWithoutSlide(games, undefined)).toBe(false);
});

import { describe, expect, test } from "vitest";
import { CURRENT_GAME_VERSION } from "../../../shared/games";
import { newChase, stepChase } from "./chase";
import { newCrossing, stepCrossing } from "./crossing";
import { newFlappy, stepFlappy } from "./flappy";
import { newGlider, stepGlider } from "./glider";
import { newHop, stepHop } from "./hop";
import {
  decodeKept,
  encodeKept,
  fitsShape,
  gameToReopen,
  isKeptKind,
  keptAfterFailure,
  keptRoute,
  keptVersion,
  plainStart,
  WORLD_CAFE_WITHIN_MS,
  REOPEN_WITHIN_MS,
  runIsFor,
  saveId,
  type Kept,
  type KeptKind,
} from "./keptGame";
import { newRunner, stepRunner } from "./runner";
import { newShooter, stepShooter } from "./shooter";
import { newSlicer, stepSlicer } from "./slicer";
import { advanceTo, newSnakes } from "./snakes";
import { newStack, stepStack } from "./stack";
import { askDrop, newHarvest, stepHarvest } from "./harvest";

const kept = <T>(kind: KeptKind, state: T, savedAt = 1000): Kept<T> => ({ format: 1, kind, version: keptVersion(kind), owner: null, savedAt, state });

/** Plays `frames` steps of 1/60 s, stopping at game over. */
const play = <S extends { over: boolean }>(state: S, step: (state: S, dt: number) => S, frames = 240): S => {
  let now = state;
  for (let i = 0; i < frames && !now.over; i++) now = step(now, 1 / 60);
  return now;
};

// Each arcade game's run part-way through: what the phone keeps.
type Run = { over: boolean };

/** A run part-way through comes back exactly from the phone, fits this version, and plays on the same. */
const checkRun = <S extends Run>(kind: KeptKind, fresh: () => S, run: () => S, step: (state: S) => S) => () => {
  const state = run();
  expect(state.over).toBe(false);
  const saved = encodeKept(kept(kind, state));
  // Small enough to write every few seconds without a dropped frame.
  expect(saved.length).toBeLessThan(64_000);
  const back = decodeKept(saved, kind);
  expect(back?.state).toEqual(state);
  expect(fitsShape(back?.state, fresh())).toBe(true);
  expect(step(back?.state as S)).toEqual(step(state));
};

const RUNS: [KeptKind, () => void][] = [
  ["runner", checkRun("runner", () => newRunner(400, 1), () => play(newRunner(400, 7), stepRunner, 60), (s) => play(s, stepRunner, 60))],
  ["shooter", checkRun("shooter", () => newShooter(390, 700, 1), () => play(newShooter(390, 700, 7), stepShooter), (s) => play(s, stepShooter))],
  ["flappy", checkRun("flappy", () => newFlappy(400, 700, 1), () => play(newFlappy(400, 700, 7), stepFlappy, 30), (s) => play(s, stepFlappy, 30))],
  ["glider", checkRun("glider", () => newGlider(1, 1.2, 1), () => play(newGlider(7, 1.2, 1), stepGlider, 60), (s) => play(s, stepGlider, 60))],
  ["hop", checkRun("hop", () => newHop(400, 700, 1), () => play(newHop(400, 700, 7), stepHop), (s) => play(s, stepHop))],
  ["chase", checkRun("chase", () => newChase(1), () => play(newChase(7), stepChase), (s) => play(s, stepChase))],
  ["crossing", checkRun("crossing", () => newCrossing(1), () => play(newCrossing(7), stepCrossing), (s) => play(s, stepCrossing))],
  ["slicer", checkRun("slicer", () => newSlicer(760, 400, 1), () => play(newSlicer(760, 400, 7), stepSlicer), (s) => play(s, stepSlicer))],
  ["snakes", checkRun("snakes", () => newSnakes(1), () => advanceTo(newSnakes(7), 0.5), (s) => advanceTo(s, s.time + 2))],
  ["stack", checkRun("stack", () => newStack(400, 700), () => play(newStack(400, 700), stepStack, 90), (s) => play(s, stepStack, 90))],
  ["harvest", checkRun("harvest", () => newHarvest(1), () => play(askDrop(play(askDrop(newHarvest(7)), stepHarvest, 60)), stepHarvest, 30), (s) => play(s, stepHarvest, 90))],
];

describe("a kept game", () => {
  test.each(RUNS)("%s: a run part-way through comes back exactly, fits this version and plays on the same", (_kind, check) => check());

  test("Infinity and NaN, which JSON can't hold, come back as they were", () => {
    const state = { until: Infinity, since: -Infinity, odd: NaN, list: [1, Infinity], plain: { $number: 3, other: 1 } };
    const back = decodeKept(encodeKept(kept("snakes", state)), "snakes");
    expect(back?.state).toEqual(state);
  });

  test("anything that isn't a kept game of that kind reads as nothing", () => {
    const good = encodeKept(kept("stack", { over: false }));
    expect(decodeKept(null, "stack")).toBeNull();
    expect(decodeKept("not json", "stack")).toBeNull();
    expect(decodeKept("12", "stack")).toBeNull();
    expect(decodeKept(good, "hop")).toBeNull();
    expect(decodeKept(good.replace('"format":1', '"format":2'), "stack")).toBeNull();
    expect(decodeKept(JSON.stringify({ ...kept("stack", {}), owner: 3 }), "stack")).toBeNull();
    expect(decodeKept(JSON.stringify({ ...kept("stack", {}), savedAt: "now" }), "stack")).toBeNull();
    expect(decodeKept(JSON.stringify({ ...kept("stack", {}), state: null }), "stack")).toBeNull();
    expect(decodeKept(good, "stack")?.state).toEqual({ over: false });
  });

  test("an arcade run kept under another version of its game, or with none, isn't carried on; the others have no version", () => {
    expect(keptVersion("glider")).toBe(CURRENT_GAME_VERSION.glider);
    expect(keptVersion("cafe")).toBeNull();
    expect(keptVersion("guess")).toBeNull();
    const run = kept("glider", { over: false });
    expect(decodeKept(encodeKept(run), "glider")?.version).toBe(CURRENT_GAME_VERSION.glider);
    expect(decodeKept(encodeKept({ ...run, version: CURRENT_GAME_VERSION.glider - 1 }), "glider")).toBeNull();
    expect(decodeKept(encodeKept({ ...run, version: CURRENT_GAME_VERSION.glider + 1 }), "glider")).toBeNull();
    const { version: _none, ...unversioned } = run;
    expect(decodeKept(JSON.stringify(unversioned), "glider")).toBeNull();
    const table = kept("cafe", { kind: "ticTacToe" });
    expect(decodeKept(encodeKept(table), "cafe")?.state).toEqual({ kind: "ticTacToe" });
    expect(decodeKept(encodeKept({ ...table, version: 2 }), "cafe")).toBeNull();
  });
});

describe("fitsShape", () => {
  const fresh = { score: 0, over: false, moving: null, bales: [{ x: 1 }], camera: { y: 0 }, later: undefined };

  test("a state with everything a fresh one has fits, extra parts and all", () => {
    expect(fitsShape({ score: 9, over: false, moving: { x: 3 }, bales: [], camera: { y: 4, z: 1 }, gone: 1 }, fresh)).toBe(true);
    expect(fitsShape({ score: 9, over: false, moving: null, bales: [{ w: 2 }], camera: null }, fresh)).toBe(true);
  });

  test("a state kept before the game gained a part, or with a part of another kind, doesn't", () => {
    expect(fitsShape({ score: 9, over: false, moving: null, bales: [] }, fresh)).toBe(false);
    expect(fitsShape({ score: "9", over: false, moving: null, bales: [], camera: { y: 0 } }, fresh)).toBe(false);
    expect(fitsShape({ score: 9, over: false, moving: null, bales: {}, camera: { y: 0 } }, fresh)).toBe(false);
    expect(fitsShape({ score: 9, over: false, moving: null, bales: [], camera: [] }, fresh)).toBe(false);
    expect(fitsShape({ score: 9, over: false, moving: null, bales: [], camera: {} }, fresh)).toBe(false);
    expect(fitsShape("a run", fresh)).toBe(false);
    expect(fitsShape(undefined, fresh)).toBe(false);
  });
});

describe("opening a kept game again", () => {
  const now = 10 * REOPEN_WITHIN_MS;

  test("the app opens on the game kept last, if it was kept within the day", () => {
    expect(gameToReopen([], now)).toBeNull();
    expect(gameToReopen([{ kind: "stack", savedAt: now - 5000 }, { kind: "cafe", savedAt: now - 1000 }], now)?.kind).toBe("cafe");
    expect(gameToReopen([{ kind: "stack", savedAt: now - REOPEN_WITHIN_MS - 1 }], now)).toBeNull();
    expect(gameToReopen([{ kind: "stack", savedAt: now - REOPEN_WITHIN_MS }], now)?.kind).toBe("stack");
  });

  test("a save dated well after now (a clock set back) doesn't count", () => {
    expect(gameToReopen([{ kind: "guess", savedAt: now + 3_600_000 }, { kind: "hop", savedAt: now - 1 }], now)?.kind).toBe("hop");
  });

  test("a save opened once on a cold start isn't opened again: if it closed the app, the app still starts", () => {
    const kept = { kind: "stack" as const, savedAt: now - 1000 };
    expect(saveId(kept)).toBe(`stack ${now - 1000}`);
    expect(gameToReopen([kept], now, saveId(kept))).toBeNull();
    // Played on and saved again since: opened again.
    expect(gameToReopen([{ ...kept, savedAt: now - 10 }], now, saveId(kept))?.kind).toBe("stack");
  });

  test("each game opens on its own screen", () => {
    expect(keptRoute("stack")).toBe("/games/stack");
    expect(keptRoute("cafe")).toBe("/games/cafe");
    expect(keptRoute("guess")).toBe("/games/guess");
    expect(keptRoute("spot-on")).toBe("/games/spot-on");
    expect(isKeptKind("spot-on")).toBe(true);
    expect(isKeptKind("doubles")).toBe(false);
  });

  test("a run is carried on by whoever played it, or by anyone if played signed out", () => {
    expect(runIsFor("a@sow.org.au", "a@sow.org.au")).toBe(true);
    expect(runIsFor("a@sow.org.au", "b@sow.org.au")).toBe(false);
    expect(runIsFor("a@sow.org.au", null)).toBe(false);
    expect(runIsFor(null, "b@sow.org.au")).toBe(true);
    expect(runIsFor("a@sow.org.au", "unknown")).toBe(true);
  });
});

describe("a game closed by a screen that threw", () => {
  test("is kept as it last drew, once: not again if it was carried on that way and threw before being kept anew", () => {
    expect(keptAfterFailure(true, false)).toBe(true);
    expect(keptAfterFailure(true, true)).toBe(false);
    expect(keptAfterFailure(false, false)).toBe(false);
  });

  test("the mark of a rescued save reads back, and a save without it has none", () => {
    const saved = { ...kept("stack", { over: false }), rescued: true as const };
    expect(decodeKept(encodeKept(saved), "stack")?.rescued).toBe(true);
    expect(decodeKept(encodeKept(kept("stack", { over: false })), "stack")).not.toHaveProperty("rescued");
  });
});

describe("a game at a World café table", () => {
  test("opens the World again, only while the server still keeps the game", () => {
    const now = 10_000_000;
    expect(keptRoute("world-cafe")).toBe("/world");
    expect(isKeptKind("world-cafe")).toBe(true);
    expect(keptVersion("world-cafe")).toBeNull();
    expect(gameToReopen([{ kind: "world-cafe", savedAt: now - WORLD_CAFE_WITHIN_MS }], now)?.kind).toBe("world-cafe");
    expect(gameToReopen([{ kind: "world-cafe", savedAt: now - WORLD_CAFE_WITHIN_MS - 1 }], now)).toBeNull();
    // An older café game in the World is gone; a game kept on the phone before it still opens.
    expect(gameToReopen([{ kind: "stack", savedAt: now - 10 * 60_000 }, { kind: "world-cafe", savedAt: now - 5 * 60_000 }], now)?.kind).toBe("stack");
  });
});

describe("plainStart", () => {
  test("a start at home opens the kept game; a link, even one to home, opens what it's for", () => {
    expect(plainStart("/", {})).toBe(true);
    expect(plainStart("/home", {})).toBe(true);
    expect(plainStart("/", { tab: "review" })).toBe(false);
    expect(plainStart("/", { tab: "review", focus: "x", thread: "1" })).toBe(false);
    expect(plainStart("/notifications", {})).toBe(false);
    expect(plainStart("/games/stack", {})).toBe(false);
  });
});

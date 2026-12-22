import { expect, test } from "vitest";
import type { SeenFighter } from "@shared/plainsRoom";
import { CIRCLE_MS, circlingOf, FADE_MS, hawkFlight, peckersOf } from "./hawks";
import { originCamera } from "./plainsCamera";

const fighter = (id: string, hawk?: SeenFighter["hawk"], dead = false): Pick<SeenFighter, "hawk" | "dead"> & { id: string } => ({ id, dead, ...(hawk ? { hawk } : {}) });

test("a hawk circles its Archer until it has a monster, its time is up or they fall", () => {
  const hawk = { skill: "raptor", until: 5000, on: null } as const;
  expect(circlingOf(fighter("me", hawk), 4999)).toEqual(hawk);
  expect(circlingOf(fighter("me", hawk), 5000)).toBeNull();
  expect(circlingOf(fighter("me", hawk, true), 1000)).toBeNull();
  expect(circlingOf(fighter("me", { ...hawk, on: 7 }), 1000)).toBeNull();
  expect(circlingOf(null, 1000)).toBeNull();
});

test("the first two hawks pecking a monster, mine first; one gone or on another monster isn't counted (Fable on #1026)", () => {
  const mine = { skill: "raptor", until: 5000, on: 7 } as const;
  const theirs = { skill: "eagleeye", until: 6000, on: 7 } as const;
  const view = { me: fighter("me", mine), others: [fighter("a", { skill: "scouthawk", until: 6000, on: 8 }), fighter("b", theirs), fighter("c", { skill: "skyhunter", until: 6000, on: 7 })] };
  expect(peckersOf(view, 7, 1000)).toEqual([mine, theirs]);
  expect(peckersOf(view, 8, 1000)).toEqual([{ skill: "scouthawk", until: 6000, on: 8 }, null]);
  expect(peckersOf(view, 7, 5500)).toEqual([theirs, { skill: "skyhunter", until: 6000, on: 7 }]);
  expect(peckersOf({ me: fighter("me", mine, true), others: [] }, 7, 1000)).toEqual([null, null]);
  expect(peckersOf({ me: fighter("me"), others: [] }, 7, 1000)).toEqual([null, null]);
});

test("a hawk flies round as time passes, facing the way it goes, a second one half a turn from the first, and fades as it leaves", () => {
  const cam = originCamera(900, 430);
  const at = (now: number, more: { left?: number; half?: boolean } = {}) => hawkFlight(cam, { x: 0, z: 0 }, { height: 2, left: 5000, now, ...more });
  expect(at(0).x - at(CIRCLE_MS / 2).x).toBeGreaterThan(cam.k * 0.5);
  expect(at(CIRCLE_MS / 4).y).not.toBeCloseTo(at((3 * CIRCLE_MS) / 4).y);
  expect([at(CIRCLE_MS / 4).scaleX, at((3 * CIRCLE_MS) / 4).scaleX]).toEqual([1, -1]);
  expect(at(100, { half: true }).x).toBeCloseTo(at(100 + CIRCLE_MS / 2).x);
  expect([at(0).opacity, at(0, { left: FADE_MS / 2 }).opacity, at(0, { left: 0 }).opacity]).toEqual([1, 0.5, 0]);
});

test("a circling hawk never stands still, and two hawks on one monster stay apart all the way round (the brief after #1041)", () => {
  const cam = originCamera(900, 430);
  const over = { x: 3, z: -2 };
  const at = (now: number, half = false) => hawkFlight(cam, over, { height: 2, left: 5000, now, half });
  const gap = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
  for (let now = 0; now < 2 * CIRCLE_MS; now += 50) {
    // A tenth of a second on, it has moved: the circle has no spot where the hawk hangs on screen.
    expect(gap(at(now), at(now + 100)), `at ${now} ms`).toBeGreaterThan(cam.k * 0.03);
    // The pecking pair: never drawn on top of each other, at least half the circle's width apart.
    expect(gap(at(now), at(now, true)), `at ${now} ms`).toBeGreaterThan(cam.k * 0.4);
  }
});

import { describe, expect, test } from "vitest";
import { BEAT_SONGS } from "./beatCharts";
import { barsInView, comboTier, milestoneOf, progressOf, roadFor, seenAt, sparksAt, starsAt } from "./beatRoad";
import { PERFECT } from "./beat";

describe("the road", () => {
  const road = roadFor(460, 150);

  test("starts far, small and high, and reaches the line at full size", () => {
    expect(seenAt(road, 0).rise).toBeCloseTo(460);
    expect(seenAt(road, 0).scale).toBeCloseTo(0.32);
    expect(seenAt(road, 1)).toEqual({ rise: 0, scale: 1 });
  });

  test("grows and speeds up all the way in", () => {
    const steps = Array.from({ length: 11 }, (_, i) => seenAt(road, i / 10));
    const moves = steps.slice(1).map((step, i) => steps[i].rise - step.rise);
    moves.slice(1).forEach((move, i) => expect(move).toBeGreaterThan(moves[i]));
    steps.slice(1).forEach((step, i) => expect(step.scale).toBeGreaterThan(steps[i].scale));
  });

  test("runs on under the line to the bottom of the screen", () => {
    expect(seenAt(road, 1 + road.near / road.length).rise).toBeCloseTo(-150);
  });
});

test("a bar crosses the line on every beat of every song", () => {
  for (const { bpm } of BEAT_SONGS) {
    const every = 60 / bpm;
    for (const beat of [0, 1, 4, 17]) {
      const bar = barsInView(beat * every - 0.001, bpm, 2).find((one) => one.beat === beat);
      expect(bar?.along).toBeCloseTo(1, 2);
      expect(bar?.strong).toBe(beat % 4 === 0);
    }
    barsInView(3.3, bpm, 2).forEach(({ along }) => {
      expect(along).toBeGreaterThanOrEqual(0);
      expect(along).toBeLessThanOrEqual(1);
    });
  }
});

test("an effect starts with its hit and ends on time", () => {
  expect(progressOf(1, 1, 0.5)).toBe(0);
  expect(progressOf(0.98, 1, 0.5)).toBe(0);
  expect(progressOf(1.25, 1, 0.5)).toBe(0.5);
  expect(progressOf(1.5, 1, 0.5)).toBeNull();
  expect(progressOf(0.2, 1, 0.5)).toBeNull();
});

test("sparks fly out and burn away", () => {
  const far = (through: number) => sparksAt(8, 3, through, 50).map(({ x }) => Math.abs(x));
  expect(sparksAt(8, 3, 0, 50).every(({ x, y, scale }) => Math.abs(x) + Math.abs(y) === 0 && scale === 1)).toBe(true);
  far(0.6).forEach((x, i) => expect(x).toBeGreaterThanOrEqual(far(0.2)[i]));
  expect(sparksAt(8, 3, 1, 50).every(({ scale }) => scale === 0)).toBe(true);
});

test("the combo steps up at 25, 50 and 100", () => {
  expect([0, 24, 25, 49, 50, 99, 100, 400].map(comboTier)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
});

test("every 25 in a row is marked, until the next note", () => {
  const last = { mark: PERFECT, lane: 1, at: 9 } as const;
  expect(milestoneOf({ combo: 25, last })).toEqual({ combo: 25, at: 9 });
  expect(milestoneOf({ combo: 26, last })).toBeNull();
  expect(milestoneOf({ combo: 0, last })).toBeNull();
  expect(milestoneOf({ combo: 0, last: null })).toBeNull();
});

test("stars stay the same for the same moment, before the song starts too", () => {
  expect(starsAt(6, -2, 390, 700)).toEqual(starsAt(6, -2, 390, 700));
  starsAt(6, -2, 390, 700).forEach(({ shine, size }) => {
    expect(shine).toBeGreaterThanOrEqual(0);
    expect(size).toBeGreaterThan(0);
  });
});

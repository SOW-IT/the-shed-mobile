import { describe, expect, test } from "vitest";
import { BEAT_SONGS } from "./beatCharts";
import { barsInView, clampSpeed, comboTier, fallAt, milestoneOf, NOTE_LENGTH, noteLengthAt, parseSpeed, progressOf, roadFor, seenAt, sparksAt, speedLabel, starsAt } from "./beatRoad";
import { BEAT } from "./beatTuning";
import { newBeat, notesInView, PERFECT, songOf } from "./beat";

describe("the road", () => {
  const road = roadFor(460, 150);

  test("starts far, small and high, and reaches the line at full size", () => {
    expect(seenAt(road, 0).rise).toBeCloseTo(460);
    expect(seenAt(road, 0).scale).toBeCloseTo((0.32 * 2) / 3);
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

describe("the road lying lower", () => {
  const speeds = [BEAT.slowest, 0.75, 1, 1.5, 2, BEAT.fastest];
  const before = { aheadAt1x: 2, farScale: 0.32 };
  const road = roadFor(460, 150);
  const riseOf = (ahead: number, speed: number) => seenAt(road, 1 - ahead / fallAt(speed)).rise;

  test("shows each note half as long again before it reaches the line, at every speed", () => {
    expect(speeds.map(fallAt)).toEqual([6, 4, 3, 2, 1.5, 1]);
    expect(speeds.map((speed) => before.aheadAt1x / speed)).toEqual([4, 8 / 3, 2, 4 / 3, 1, 2 / 3]);
    expect(riseOf(fallAt(1), 1)).toBeCloseTo(460);
    expect(riseOf(before.aheadAt1x, 1)).toBeLessThan(460 - 30);
  });

  test("brings a note down at the line as fast as before, so a speed means what it did", () => {
    for (const speed of speeds) {
      const atLineBefore = 460 / (before.farScale * (before.aheadAt1x / speed));
      expect(riseOf(1e-6, speed) / 1e-6 / atLineBefore).toBeCloseTo(1, 4);
      expect(riseOf(0, speed)).toBe(0);
    }
  });

  test("puts a note at the top when it comes into view and on the line at the moment it's due", () => {
    const { at, index } = songOf("beach").notes[40];
    for (const speed of speeds) {
      const along = (time: number) => notesInView({ ...newBeat("beach"), time }, fallAt(speed)).find((note) => note.index === index)?.along ?? NaN;
      expect(seenAt(road, along(at)).rise).toBeCloseTo(0, 6);
      expect(seenAt(road, along(at - fallAt(speed) + 1e-6)).rise).toBeCloseTo(460, 2);
    }
  });

  test("draws the furthest note at least 16 points wide on a small phone", () => {
    expect(seenAt(roadFor(200, 150), 0).scale * (375 / BEAT.lanes - 16)).toBeGreaterThan(16);
  });

  test("draws far notes at least 5 points high, growing smoothly to their full length near the line", () => {
    const shown = (along: number) => {
      const half = noteLengthAt(road, along) / 2 / road.length;
      return seenAt(road, along - half).rise - seenAt(road, along + half).rise;
    };
    const steps = Array.from({ length: 501 }, (_, i) => shown(i / 500));
    steps.forEach((height) => expect(height).toBeGreaterThanOrEqual(4.9));
    steps.slice(1).forEach((height, i) => expect(height).toBeGreaterThan(steps[i] - 0.01));
    steps.slice(1).forEach((height, i) => expect(height - steps[i]).toBeLessThan(0.5));
    expect(noteLengthAt(road, 1)).toBe(NOTE_LENGTH);
  });
});

test("the speed goes from 0.5x to 3x in quarters, and 1x shows a note three seconds ahead", () => {
  expect(fallAt(1)).toBe(3);
  expect([0.5, 3].map(fallAt)).toEqual([6, 1]);
  expect([0.1, 0.5, 1.3, 2.99, 9].map(clampSpeed)).toEqual([0.5, 0.5, 1.25, 3, 3]);
  expect(["1.5", "0.75", "", "nonsense", "-2", "Infinity"].map(parseSpeed)).toEqual([1.5, 0.75, 1, 1, 1, 1]);
  expect([0.5, 1, 1.25, 3].map(speedLabel)).toEqual(["0.5x", "1x", "1.25x", "3x"]);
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

import { describe, expect, test } from "vitest";
import { flyerBob, RESTING_WINGS, wingScale } from "./flyerLook";

const over = (ms: number, step: number) => Array.from({ length: Math.floor(ms / step) }, (_, i) => i * step);
const beats = (values: readonly number[]) => values.slice(1).filter((v, i) => Math.sign(v - 1 + 0.075) !== Math.sign(values[i] - 1 + 0.075)).length;

describe("each flier's wings (Daniel, 10 Dec: the eagle and the bat move differently from the hawk)", () => {
  test("the hawk beats as it always has", () => {
    for (const now of [0, 333, 1000, 4567]) expect(wingScale("hawk", now, 3)).toBeCloseTo(0.925 + 0.075 * Math.sin(now / 45 + 3));
    expect(RESTING_WINGS).toBe(0.925);
  });

  test("the bat flutters several times faster than the hawk beats, and bobs as it flies", () => {
    const times = over(2000, 4);
    expect(beats(times.map((t) => wingScale("bat", t, 1)))).toBeGreaterThan(2 * beats(times.map((t) => wingScale("hawk", t, 1))));
    const bobs = times.map((t) => flyerBob("bat", t, 1, false));
    expect(Math.max(...bobs) - Math.min(...bobs)).toBeGreaterThan(0.15);
    expect(flyerBob("hawk", 1234, 1, false)).toBe(0);
  });

  test("the eagle glides with its wings held out for most of its time, between slow beats, and hangs still as it winds up", () => {
    const times = over(30_000, 20);
    const held = times.filter((t) => wingScale("eagle", t, 2) === 1 - 0.06).length / times.length;
    expect(held).toBeGreaterThan(0.5);
    expect(beats(times.map((t) => wingScale("eagle", t, 2)))).toBeLessThan(beats(times.map((t) => wingScale("hawk", t, 2))) / 3);
    expect(flyerBob("eagle", 1234, 2, true)).toBe(0);
    expect(flyerBob("hawk", 1234, 2, true)).not.toBe(0);
  });

  test("the eagle holds its wings spread and still through a wind-up, whenever in its beat it starts; the hawk and bat beat on", () => {
    // Every 10 ms of a 600 ms wind-up, from starts all through the eagle's beat cycle (CodeRabbit on #886).
    for (const start of over(3000, 37)) {
      const windup = Array.from({ length: 61 }, (_, i) => wingScale("eagle", start + i * 10, 2, true));
      expect(new Set(windup)).toEqual(new Set([1 - 0.06]));
    }
    expect(new Set(over(600, 10).map((t) => wingScale("hawk", 1000 + t, 2, true))).size).toBeGreaterThan(1);
    expect(new Set(over(600, 10).map((t) => wingScale("bat", 1000 + t, 2, true))).size).toBeGreaterThan(1);
  });
});

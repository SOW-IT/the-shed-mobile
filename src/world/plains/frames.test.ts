import { describe, expect, test } from "vitest";
import { everyMs, newFrames, perFrame, sameEntries, sameList } from "./frames";

describe("frames", () => {
  test("hands the latest frame to everyone listening, until they stop", () => {
    const frames = newFrames<number>();
    const heard: (number | null)[] = [];
    expect(frames.get()).toBeNull();
    const stop = frames.subscribe(() => heard.push(frames.get()));
    frames.set(1);
    frames.set(2);
    stop();
    frames.set(3);
    expect(heard).toEqual([1, 2]);
    expect(frames.get()).toBe(3);
  });

  test("a listener that stops another mid-frame doesn't break the round", () => {
    const frames = newFrames<number>();
    let seen = 0;
    const stops: (() => void)[] = [];
    stops.push(frames.subscribe(() => stops[1]?.()));
    stops.push(frames.subscribe(() => (seen += 1)));
    frames.set(1);
    frames.set(2);
    expect(seen).toBe(1);
  });
});

describe("sameEntries", () => {
  test("compares one level deep", () => {
    expect(sameEntries({ a: 1 }, { a: 1 })).toBe(true);
    expect(sameEntries({ a: 1 }, { a: 2 })).toBe(false);
    expect(sameEntries<{ a: number; b?: number }>({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(sameEntries(undefined, undefined)).toBe(true);
    expect(sameEntries({ a: 1 }, undefined)).toBe(false);
  });
});

describe("everyMs", () => {
  test("is the same frame within a step and a new one past it", () => {
    const same = everyMs(100);
    expect(same({ now: 1010 }, { now: 1090 })).toBe(true);
    expect(same({ now: 1090 }, { now: 1100 })).toBe(false);
    expect(same(null, { now: 1100 })).toBe(false);
  });
});

describe("sameList", () => {
  test("is the same list item for item, in order", () => {
    expect(sameList([1, 2], [1, 2])).toBe(true);
    expect(sameList([1, 2], [2, 1])).toBe(false);
    expect(sameList([1], [1, 2])).toBe(false);
    const shared = ["a"];
    expect(sameList(shared, shared)).toBe(true);
  });
});

describe("perFrame", () => {
  test("works a frame out once, however many parts of the field ask", () => {
    let made = 0;
    const doubled = perFrame((frame: { n: number }) => {
      made += 1;
      return frame.n * 2;
    });
    const first = { n: 2 };
    expect(doubled(first)).toBe(4);
    expect(doubled(first)).toBe(4);
    expect(made).toBe(1);
    expect(doubled({ n: 3 })).toBe(6);
    expect(made).toBe(2);
  });

  test("keeps an undefined answer too", () => {
    let made = 0;
    const nothing = perFrame((_frame: object) => {
      made += 1;
      return undefined;
    });
    const frame = {};
    nothing(frame);
    nothing(frame);
    expect(made).toBe(1);
  });
});

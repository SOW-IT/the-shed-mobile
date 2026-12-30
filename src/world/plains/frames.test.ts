import { describe, expect, test } from "vitest";
import { everyMs, gatedFrames, newFrames, perFrame, sameEntries, sameList } from "./frames";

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

  test("a 30 fps step keeps one 60 fps frame in two", () => {
    const same = everyMs(1000 / 30);
    const frames = Array.from({ length: 60 }, (_, n) => ({ now: 10_000 + n * (1000 / 60) }));
    const drawn = frames.filter((frame, n) => n === 0 || !same(frames[n - 1], frame));
    expect(drawn.length).toBeGreaterThanOrEqual(29);
    expect(drawn.length).toBeLessThanOrEqual(31);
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

describe("gatedFrames", () => {
  test("passes every frame until gated, then one a step, and catches up the moment it opens", () => {
    const source = newFrames<{ now: number }>();
    const { frames, gate } = gatedFrames(source);
    const heard: number[] = [];
    const stop = frames.subscribe(() => heard.push(frames.get()?.now ?? -1));
    source.set({ now: 0 });
    source.set({ now: 16 });
    gate(100);
    for (const now of [32, 48, 64, 100, 116, 205]) source.set({ now });
    gate(null);
    source.set({ now: 221 });
    expect(heard).toEqual([0, 16, 32, 100, 205, 205, 221]);
    stop();
    source.set({ now: 237 });
    expect(heard).toHaveLength(7);
  });

  test("a 30 fps step keeps one 60 fps frame in two, and a longer step keeps fewer", () => {
    const source = newFrames<{ now: number }>();
    const { frames, gate } = gatedFrames(source);
    let heard = 0;
    const stop = frames.subscribe(() => {
      heard += 1;
    });
    gate(1000 / 30);
    for (let n = 0; n < 60; n++) source.set({ now: 10_000 + n * (1000 / 60) });
    expect(heard).toBeGreaterThanOrEqual(29);
    expect(heard).toBeLessThanOrEqual(31);
    heard = 0;
    gate(100);
    for (let n = 60; n < 120; n++) source.set({ now: 10_000 + n * (1000 / 60) });
    expect(heard).toBeGreaterThanOrEqual(10);
    expect(heard).toBeLessThanOrEqual(11);
    stop();
  });

  type Field = { now: number; monsters: number };
  const listening = () => {
    const source = newFrames<Field>();
    const { frames, gate } = gatedFrames(source, (shown, next) => shown.monsters !== next.monsters);
    const places: (number | null)[] = [];
    const art: (number | null)[] = [];
    frames.subscribe(() => places.push(frames.get()?.now ?? null));
    const stop = frames.subscribeArt?.(() => art.push(frames.get()?.now ?? null));
    return { source, gate, places, art, stop };
  };
  const oneSecondAt = (perSecond: number) => {
    const { source, places, art } = listening();
    for (let n = 0; n < perSecond; n++) source.set({ now: 5000 + (n * 1000) / perSecond, monsters: 1 });
    return { places: places.length, art: art.length };
  };

  test("places move on every frame, and what React draws on every frame up to 90 Hz and every second one at 120", () => {
    expect(oneSecondAt(60)).toEqual({ places: 60, art: 60 });
    expect(oneSecondAt(90)).toEqual({ places: 90, art: 90 });
    expect(oneSecondAt(120)).toEqual({ places: 120, art: 60 });
  });

  test("a monster gone, no field at all or a clock held or set back is drawn at once, not a frame late", () => {
    const { source, art, stop } = listening();
    source.set({ now: 5000, monsters: 2 });
    source.set({ now: 5008, monsters: 1 });
    source.set({ now: 5016, monsters: 1 });
    source.set(null);
    source.set({ now: 5020, monsters: 1 });
    source.set({ now: 4990, monsters: 1 });
    source.set({ now: 4990, monsters: 1 });
    expect(art).toEqual([5000, 5008, null, 5020, 4990, 4990]);
    stop?.();
    source.set({ now: 6000, monsters: 1 });
    expect(art).toHaveLength(6);
  });
});

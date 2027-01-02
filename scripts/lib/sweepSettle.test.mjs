import { describe, expect, test } from "vitest";
import { BUILD_MS, changeBetween, LOOK_MS, READY_MS, settleWatch, SLOW_MS, STILL_MS } from "./sweepSettle.mjs";

const run = (screenAt, { lookTakes = 0, limitMs = 300_000 } = {}) => {
  let clock = 0;
  const watch = settleWatch({ now: () => clock });
  for (let n = 0; clock < limitMs; n += 1) {
    const took = typeof lookTakes === "function" ? lookTakes(clock) : lookTakes;
    clock += LOOK_MS + took;
    const settled = watch.look(screenAt(clock, n));
    if (settled !== null) return { settled, at: clock, why: watch.why() };
  }
  throw new Error("it never gave an answer");
};

describe("a screen", () => {
  test("is settled once its words have been the same for a second", () => {
    const { settled, at } = run((clock) => ({ text: clock < 3_000 ? `loading ${clock}` : "Home" }));
    expect(settled).toBe(true);
    expect(at).toBeGreaterThanOrEqual(3_000 + STILL_MS);
    expect(at).toBeLessThanOrEqual(3_000 + STILL_MS + 2 * LOOK_MS);
  });

  test("that keeps changing its own words is broken after 15 s, and says what changed", () => {
    const { settled, at, why } = run((clock, n) => ({ text: `Score ${n} Play` }));
    expect(settled).toBe(false);
    expect(at).toBeLessThanOrEqual(READY_MS + 2 * LOOK_MS);
    expect(why).toMatch(/^last change: "\d+" became "\d+"$/);
  });

  test("whose spinner never stops is broken, and says so", () => {
    expect(run(() => ({ text: "Home", busy: true }))).toMatchObject({ settled: false, why: "it still shows a spinner" });
  });

  test("that never draws anything is broken, and says so", () => {
    expect(run(() => ({}))).toMatchObject({ settled: false, why: "nothing has been drawn" });
  });

  test("that stands still but isn't ready is broken, with the reason", () => {
    expect(run(() => ({ text: "Garden", notReady: 'the World says "Opening the Garden…"' }))).toMatchObject({ settled: false, why: 'the World says "Opening the Garden…"' });
  });
});

describe("a slow machine", () => {
  test("has a page too busy to answer wait for it, where 15 s on the wall would run out", () => {
    const { settled, at } = run((clock) => ({ text: clock < 20_000 ? "" : "Home" }), { lookTakes: (clock) => (clock < 20_000 ? 1_800 : 0) });
    expect(settled).toBe(true);
    expect(at).toBeGreaterThan(READY_MS);
  });

  test("still calls a page that changes at every look broken", () => {
    expect(run((clock, n) => ({ text: `tick ${n}` }), { lookTakes: 800 }).settled).toBe(false);
  });

  test("gives a page that never answers quickly a minute at most", () => {
    const { settled, at } = run((clock, n) => ({ text: `tick ${n}` }), { lookTakes: 5_000 });
    expect(settled).toBe(false);
    expect(at).toBeLessThanOrEqual(READY_MS + SLOW_MS + 6_000);
  });

  test("isn't fooled by one long stall: a second still is five looks alike, not two", () => {
    const { at } = run((clock) => ({ text: clock < 4_000 ? "Home" : "Home, and a card" }), { lookTakes: (clock) => (clock < 3_000 ? 2_500 : 0) });
    expect(at).toBeGreaterThan(4_000 + STILL_MS);
  });
});

describe("Metro building a screen's file", () => {
  test("doesn't count against the screen, for every screen of a run alike", () => {
    expect(run((clock) => (clock < 40_000 ? { building: true } : { text: "Home" })).settled).toBe(true);
  });

  test("counts once it has taken a minute", () => {
    const { settled, at } = run(() => ({ building: true }));
    expect(settled).toBe(false);
    expect(at).toBeLessThanOrEqual(BUILD_MS + READY_MS + 2 * LOOK_MS);
  });
});

test("a change is told by the words that differ", () => {
  expect(changeBetween("Garden 150 2 people", "Garden 150 3 people")).toBe('"2" became "3"');
  expect(changeBetween("Garden", "Garden z z z")).toBe('"" became "z z z"');
  expect(changeBetween("Garden \u{F0A29} 2", "Garden \uF107 3")).toBe('"2" became "3"');
  expect(changeBetween("a", "b ".repeat(100).trim()).length).toBeLessThan(90);
});

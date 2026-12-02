import { describe, expect, test } from "vitest";
import { ACTIVE_STAMP_MS, isNapping, lastActiveAt, NAP_AFTER_MS, napState, stampCheckAt, stampDue, type NapSigns } from "./nap";
import { WALK_SPEED } from "./world";

const T0 = 1_000_000;
const still: NapSigns = { walk: { fromX: 0, fromZ: 0, toX: 0, toZ: 0, startedAt: T0 } };

describe("napping after 20 seconds", () => {
  test("19 seconds still is awake, 21 is napping", () => {
    expect(NAP_AFTER_MS).toBe(20_000);
    expect(isNapping(still, T0 + 19_000)).toBe(false);
    expect(isNapping(still, T0 + 21_000)).toBe(true);
  });

  test("a walk counts until you get there", () => {
    const walk = { fromX: 0, fromZ: 0, toX: WALK_SPEED * 10, toZ: 0, startedAt: T0 };
    expect(lastActiveAt({ walk })).toBe(T0 + 10_000);
    expect(isNapping({ walk }, T0 + 29_000)).toBe(false);
    expect(isNapping({ walk }, T0 + 31_000)).toBe(true);
  });

  test.each([
    ["walking", { walk: { fromX: 0, fromZ: 0, toX: 0, toZ: 0, startedAt: T0 + 15_000 } }],
    ["an emote", { act: { at: T0 + 15_000 } }],
    ["a line sent", { say: { at: T0 + 15_000 } }],
    ["typing a line", { typing: T0 + 15_000 }],
    ["asking for a high five", { ask: { at: T0 + 15_000 } }],
    ["answering one", { reply: { at: T0 + 15_000 } }],
    ["a tap or a menu (the busy stamp)", { activeAt: T0 + 15_000 }],
  ] as const)("%s wakes them", (_, sign) => {
    const now = T0 + 25_000;
    expect(isNapping(still, now)).toBe(true);
    expect(isNapping({ ...still, ...sign }, now)).toBe(false);
  });

  test("at the arcade, reading a devotional or in a game, nobody naps", () => {
    expect(isNapping({ ...still, busy: true }, T0 + 10 * 60_000)).toBe(false);
  });

  test("with nothing to go on, nobody naps", () => {
    expect(isNapping({}, T0)).toBe(false);
    expect(isNapping({ walk: { fromX: 0, fromZ: 0, toX: 0, toZ: 0, startedAt: 0 } }, T0)).toBe(false);
  });

  test("the room's nap set and the next time someone falls asleep", () => {
    const people = [
      { id: "a", ...still },
      { id: "b", ...still, act: { at: T0 + 5000 } },
      { id: "c", ...still, busy: true },
    ];
    expect(napState(people, T0 + 21_000)).toEqual({ napping: new Set(["a"]), nextAt: T0 + 25_000 });
    expect(napState(people, T0 + 10_000)).toEqual({ napping: new Set(), nextAt: T0 + NAP_AFTER_MS });
    expect(napState([people[2]], T0)).toEqual({ napping: new Set(), nextAt: null });
  });
});

describe("the busy stamp", () => {
  test("nothing done since others last saw you: nothing to send", () => {
    expect(stampDue({ inputAt: null, shownAt: T0, now: T0 + 60_000 })).toBeNull();
    expect(stampDue({ inputAt: T0, shownAt: T0, now: T0 + 60_000 })).toBeNull();
    expect(stampCheckAt({ inputAt: T0 - 1, shownAt: T0 })).toBeNull();
  });

  test("a tap soon after what others saw waits, then sends the tap's time", () => {
    const tap = T0 + 3000;
    expect(stampDue({ inputAt: tap, shownAt: T0, now: tap })).toBeNull();
    expect(stampCheckAt({ inputAt: tap, shownAt: T0 })).toBe(T0 + ACTIVE_STAMP_MS);
    expect(stampDue({ inputAt: tap, shownAt: T0, now: T0 + ACTIVE_STAMP_MS })).toBe(tap);
  });

  test("a menu opened mid-walk is looked at again once the walk's time is old", () => {
    const arrives = T0 + 8000;
    const now = T0 + 2000;
    // The walk isn't over: nothing to send yet, and a tap alone sets no timer.
    expect(stampDue({ inputAt: now, shownAt: arrives, now })).toBeNull();
    expect(stampCheckAt({ inputAt: now, shownAt: arrives })).toBeNull();
    // Busy in the menu, the phone looks again ACTIVE_STAMP_MS after arriving, and stamps then.
    expect(stampCheckAt({ inputAt: now, shownAt: arrives, busy: true })).toBe(arrives + ACTIVE_STAMP_MS);
    const later = arrives + ACTIVE_STAMP_MS;
    expect(stampDue({ inputAt: later, shownAt: arrives, now: later })).toBe(later);
    expect(isNapping({ activeAt: arrives }, later)).toBe(false);
  });

  test("waking from a nap is sent at once", () => {
    const now = T0 + 60_000;
    expect(stampDue({ inputAt: now, shownAt: T0, now })).toBe(now);
    expect(stampDue({ inputAt: now, shownAt: null, now })).toBe(now);
  });

  test("someone busy the whole time is stamped often enough never to look asleep", () => {
    expect(ACTIVE_STAMP_MS).toBeLessThan(NAP_AFTER_MS);
    // A minute busy, stamped as each comes due: four writes at most.
    let shown = T0;
    let sent = 0;
    for (let now = T0; now <= T0 + 60_000; now += 250) {
      const at = stampDue({ inputAt: now, shownAt: shown, now });
      if (at !== null) {
        shown = at;
        sent++;
      }
      expect(isNapping({ activeAt: shown }, now)).toBe(false);
    }
    expect(sent).toBeLessThanOrEqual(4);
  });
});

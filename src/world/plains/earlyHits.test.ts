import { describe, expect, test } from "vitest";
import type { FieldEvent } from "../../../shared/plains";
import type { SeenMonster } from "../../../shared/plainsRoom";
import { afterRelease, firstHitMs, flashedBy, holdOver, keptAfterShown, keptWhileHeld, landsAtLungeEnd, LEAD_MARGIN_MS, leadFor, leadOf, leadTrip, splitEarly, splitLandings } from "./earlyHits";

const hit = (monster: number, by = "me", skill?: "heavy" | "pierce" | "fanofknives" | "cleave"): FieldEvent => ({ kind: "hit", monster, by, damage: 7, x: 0, z: 1, at: 1000, ...(skill ? { skill } : {}) });
const kill = (monster: number): FieldEvent => ({ kind: "kill", monster, monsterKind: "green-snail", x: 0, z: 1, exp: { me: 2 } });
const spoil = (to: string): FieldEvent => ({ kind: "spoil", item: "green-snail-shell", to, x: 0, z: 1 });
const level = (fighter: string): FieldEvent => ({ kind: "level", fighter, level: 2 });
const hurt: FieldEvent = { kind: "hurt", fighter: "me", damage: 9 };

describe("answers that arrive before the hit frame", () => {
  test("the lead asked for is the round trip plus a margin, in whole milliseconds", () => {
    expect(leadFor(82.4)).toBe(82 + LEAD_MARGIN_MS);
    expect(leadFor(0)).toBe(LEAD_MARGIN_MS);
  });

  test("the margin covers two room steps: the wait to hear the press, and the hit rounding up to a step", () => {
    expect(LEAD_MARGIN_MS).toBe(100);
  });

  test("the lead is taken from a slow round trip, the fourth of the last five, so one quick ping doesn't make the hit late", () => {
    expect(leadTrip([310, 120, 260, 300, 280], 150)).toBe(300);
    expect(leadTrip([200], 150)).toBe(200);
    expect(leadTrip([], 150)).toBe(150);
  });

  test("with fewer than five round trips, one slow ping after joining doesn't set the lead", () => {
    expect(leadTrip([90, 400], 150)).toBe(90);
    expect(leadTrip([90, 400, 100], 150)).toBe(100);
    expect(leadTrip([90, 400, 100, 110], 150)).toBe(110);
  });

  test("a fast melee skill's hits wait for its own impact frame, like the Heavy attack's", () => {
    const events = [hit(3, "me", "fanofknives"), kill(3), hit(4, "me", "cleave"), hit(5)];
    const split = splitEarly(events, "me", { sword: false, cast: "fanofknives" });
    expect(split.held).toEqual([hit(3, "me", "fanofknives"), kill(3)]);
    expect(split.waits).toEqual({ sword: false, cast: "fanofknives" });
    expect(holdOver(split.waits, { sword: false, cast: "fanofknives" }, 100)).toBe(false);
    expect(holdOver(split.waits, { sword: false, cast: null }, 100)).toBe(true);
  });

  test("a skill's impact frame: the Heavy attack's, a melee skill's first hit; shots and lunges, which the lunge hold already times, have none", () => {
    expect(firstHitMs("heavy")).toBe(525);
    expect(firstHitMs("fanofknives")).toBe(150);
    expect(firstHitMs("cleave")).toBe(150);
    expect(firstHitMs("twinstab")).toBeNull();
    expect(firstHitMs("rush")).toBeNull();
    expect(firstHitMs("doubleshot")).toBeNull();
    expect(firstHitMs("twinclaw")).toBeNull();
    expect(firstHitMs("pierce")).toBeNull();
    expect(firstHitMs("dash")).toBeNull();
  });

  test("the lead never passes the rewind, so the room still looks back at the snails you saw", () => {
    expect(leadOf([100, 100, 100, 100, 100], 150, 260)).toBe(200);
    expect(leadOf([100, 100, 100, 100, 180], 150, 150)).toBe(150);
    expect(leadOf([100, 100, 100, 180, 180], 150, 200)).toBe(200);
  });

  test("your own sword hit, its kill and what the kill gave you wait; everything else shows now", () => {
    const theirs = hit(4, "them");
    const events = [theirs, hit(7), kill(7), spoil("me"), level("me"), hurt, spoil("them")];
    const split = splitEarly(events, "me", { sword: true, cast: null });
    expect(split.held).toEqual([hit(7), kill(7), spoil("me"), level("me")]);
    expect(split.shown).toEqual([theirs, hurt, spoil("them")]);
    expect(split.waits).toEqual({ sword: true, cast: null });
  });

  test("a miss waits for the hit frame too, so the phone's guess is taken back in step", () => {
    const miss: FieldEvent = { kind: "miss", fighter: "me" };
    expect(splitEarly([miss], "me", { sword: true, cast: null }).held).toEqual([miss]);
    expect(splitEarly([{ kind: "miss", fighter: "them" }], "me", { sword: true, cast: null }).held).toEqual([]);
  });

  test("with no swing still to land, nothing waits", () => {
    const events = [hit(7), kill(7), spoil("me")];
    const split = splitEarly(events, "me", { sword: false, cast: null });
    expect(split.held).toEqual([]);
    expect(split.shown).toEqual(events);
    expect(split.waits).toEqual({ sword: false, cast: null });
  });

  test("a heavy attack's hits wait only for the heavy attack, and a pierce never waits", () => {
    const events = [hit(3, "me", "heavy"), hit(5, "me", "heavy"), kill(5), hit(9, "me", "pierce"), hit(2)];
    const split = splitEarly(events, "me", { sword: false, cast: "heavy" });
    expect(split.held).toEqual([hit(3, "me", "heavy"), hit(5, "me", "heavy"), kill(5)]);
    expect(split.shown).toEqual([hit(9, "me", "pierce"), hit(2)]);
    expect(split.waits).toEqual({ sword: false, cast: "heavy" });
  });

  test("your spoils from someone else's kill in the same message show with that kill, not with your held one", () => {
    const events = [hit(3, "me", "heavy"), kill(3), spoil("me"), hit(4, "them"), kill(4), spoil("me")];
    const split = splitEarly(events, "me", { sword: false, cast: "heavy" });
    expect(split.held).toEqual([hit(3, "me", "heavy"), kill(3), spoil("me")]);
    expect(split.shown).toEqual([hit(4, "them"), kill(4), spoil("me")]);
  });

  test("someone else's kill of another snail, and their level, are never held", () => {
    const split = splitEarly([hit(7), kill(8), level("them")], "me", { sword: true, cast: null });
    expect(split.held).toEqual([hit(7)]);
    expect(split.shown).toEqual([kill(8), level("them")]);
  });

  test("held answers are let go once the swing they wait for has landed, or after 150 ms whatever happens", () => {
    const sword = { sword: true, cast: null };
    const heavy = { sword: false, cast: "heavy" as const };
    expect(holdOver(sword, { sword: true, cast: null }, 40)).toBe(false);
    expect(holdOver(sword, { sword: false, cast: null }, 40)).toBe(true);
    expect(holdOver(sword, { sword: false, cast: "heavy" }, 40)).toBe(true);
    expect(holdOver(heavy, { sword: false, cast: "heavy" }, 149)).toBe(false);
    expect(holdOver(heavy, { sword: false, cast: "heavy" }, 150)).toBe(true);
  });
});

describe("arrows in flight (Daniel, 6 Dec: the number and the death show when the arrow arrives)", () => {
  const arrow = (monster: number, by = "me"): FieldEvent => ({ kind: "hit", monster, by, damage: 7, x: 0, z: 1, at: 1000, from: { x: 0, z: -4 }, skill: "doubleshot" });
  const flies = (event: Extract<FieldEvent, { kind: "hit" }>) => (event.from !== undefined ? 160 : 0);

  test("an arrow's hit, its kill and what the kill gave you fly; everything else shows now", () => {
    const sword = hit(2);
    const events = [arrow(7, "them"), kill(7), spoil("me"), level("me"), sword, kill(2), hurt];
    const split = splitLandings(events, "me", flies);
    expect(split.landing).toEqual([{ wait: 160, events: [arrow(7, "them"), kill(7), spoil("me"), level("me")] }]);
    expect(split.shown).toEqual([sword, kill(2), hurt]);
  });

  test("with no arrow in the air nothing waits", () => {
    const events = [hit(7), kill(7), spoil("me")];
    expect(splitLandings(events, "me", flies)).toEqual({ shown: events, landing: [] });
  });

  test("a kill lands with the last hit on its snail, so a quicker arrow doesn't take it ahead of your lunge", () => {
    const rush: FieldEvent = { kind: "hit", monster: 5, by: "me", damage: 40, x: 0, z: 1, at: 1000, skill: "rush" };
    const events = [arrow(5, "them"), rush, kill(5), spoil("me")];
    const split = splitLandings(events, "me", (event) => (event.skill === "rush" ? 250 : 160));
    expect(split.landing).toEqual([
      { wait: 250, events: [rush, kill(5), spoil("me")] },
      { wait: 160, events: [arrow(5, "them")] },
    ]);
    expect(split.shown).toEqual([]);
  });

  test("what a kill gave you lands with that kill: a held arrow's spoils wait, a shown sword kill's don't", () => {
    const events = [arrow(1), kill(1), spoil("me"), spoil("them"), level("me"), hit(2), kill(2), spoil("me"), level("me"), hurt];
    const split = splitLandings(events, "me", flies);
    expect(split.landing).toEqual([{ wait: 160, events: [arrow(1), kill(1), spoil("me"), level("me")] }]);
    expect(split.shown).toEqual([spoil("them"), hit(2), kill(2), spoil("me"), level("me"), hurt]);
  });
});

describe("a snail while its hits are held back", () => {
  const snail = (id: number, hp: number, x = 0): SeenMonster => ({ id, kind: "green-snail", x, z: 0, heading: 0, moving: false, hp, hitAt: 0, bornAt: 0 });
  const held = (...kept: SeenMonster[]) => [{ stamp: 1000, kept }];

  test("keeps its bar where it was until the number shows", () => {
    const shown = keptWhileHeld([snail(1, 12, 0.5), snail(2, 30)], held(snail(1, 30)), new Map());
    expect(shown).toEqual([snail(1, 30, 0.5), snail(2, 30)]);
  });

  test("one the room has already knocked back and flashed stays where it was, unflashed, until the hit lands", () => {
    const knocked = { ...snail(1, 12, 2), hitAt: 900, moving: false };
    const before = { ...snail(1, 30, 1), heading: 1, moving: true };
    expect(keptWhileHeld([knocked], held(before), new Map())).toEqual([{ ...knocked, x: 1, heading: 1, moving: true, hitAt: 0, hp: 30 }]);
  });

  test("a killed one stays where it was until its number and corpse show", () => {
    const shown = keptWhileHeld([snail(2, 30)], held(snail(1, 9, 1.5)), new Map());
    expect(shown).toEqual([snail(2, 30), snail(1, 9, 1.5)]);
  });

  test("with nothing held, the room's snails as they are", () => {
    const sampled = [snail(1, 12)];
    expect(keptWhileHeld(sampled, [], new Map())).toEqual(sampled);
  });

  test("an older arrow still held doesn't bring back HP a later hit has already taken off", () => {
    const melee = { ...snail(1, 80, 3), hitAt: 1200 };
    expect(keptWhileHeld([melee], [{ stamp: 1000, kept: [snail(1, 100)] }], new Map([[1, 1200]]))).toEqual([melee]);
  });

  test("a later hit already shown keeps its place and flash over an older held snail", () => {
    const melee = { ...snail(1, 80, 3), heading: 2, moving: true, hitAt: 1200 };
    expect(keptWhileHeld([melee], [{ stamp: 1000, kept: [{ ...snail(1, 100, 1), hitAt: 500 }] }], new Map([[1, 1200]]))).toEqual([melee]);
  });

  test("a melee hit shown in the same message as a held arrow: the bar shows the melee's HP, not the arrow's", () => {
    const kept = keptAfterShown([snail(1, 100)], [hit(1)].map((e) => ({ ...e, left: 80 })), 1000);
    const afterBoth = { ...snail(1, 60, 3), hitAt: 1000 };
    expect(keptWhileHeld([afterBoth], [{ stamp: 1000, kept }], new Map([[1, 1000]]))).toEqual([{ ...afterBoth, hp: 80 }]);
  });

  test("a train's hit shown in the same message as a held fireball: the bar shows the train's HP, not the HP before it", () => {
    const train: FieldEvent = { kind: "run-over", monster: 1, damage: 30, x: 0, z: 0, left: 70 };
    const kept = keptAfterShown([snail(1, 100)], [train], 1000);
    const afterBoth = { ...snail(1, 40, 3), hitAt: 1000 };
    expect(keptWhileHeld([afterBoth], [{ stamp: 1000, kept }], new Map([[1, 1000]]))).toEqual([{ ...afterBoth, hp: 70 }]);
  });

  test("a melee hit and a lethal arrow in one message: the snail stays, at the melee's HP, until the arrow lands", () => {
    const kept = keptAfterShown([snail(1, 100, 2)], [hit(1)].map((e) => ({ ...e, left: 30 })), 1000);
    expect(keptWhileHeld([snail(2, 50)], [{ stamp: 1000, kept }], new Map([[1, 1000]]))).toEqual([snail(2, 50), { ...snail(1, 30, 2), hitAt: 1000 }]);
  });

  test("a held arrow newer than the shown hit still holds the bar, from its own copy", () => {
    const sampled = { ...snail(1, 60, 3), hitAt: 1400 };
    const held = [
      { stamp: 1000, kept: [snail(1, 100)] },
      { stamp: 1400, kept: [{ ...snail(1, 80, 2), hitAt: 1200 }] },
    ];
    expect(keptWhileHeld([sampled], held, new Map([[1, 1200]]))).toEqual([{ ...sampled, x: 2, hitAt: 1200, hp: 80 }]);
  });

  test("with no later hit shown, the oldest held copy holds the bar", () => {
    const held = [
      { stamp: 1400, kept: [snail(1, 80)] },
      { stamp: 1000, kept: [snail(1, 100)] },
    ];
    expect(keptWhileHeld([snail(1, 60)], held, new Map([[1, 900]]))).toEqual([snail(1, 100)]);
  });
});

describe("a held arrow's copy of its snail", () => {
  const snail = (id: number, hp: number): SeenMonster => ({ id, kind: "green-snail", x: 0, z: 0, heading: 0, moving: false, hp, hitAt: 0, bornAt: 0 });

  test("takes the HP and hit time of the last hit shown on it in the same message", () => {
    const shown = [hit(1), hit(1), hit(2)].map((e, i) => ({ ...e, left: [80, 70, 40][i] }));
    expect(keptAfterShown([snail(1, 100), snail(3, 50)], shown, 1000)).toEqual([{ ...snail(1, 70), hitAt: 1000 }, snail(3, 50)]);
  });

  test("a shown hit with no HP left on it changes nothing", () => {
    expect(keptAfterShown([snail(1, 100)], [hit(1)], 1000)).toEqual([snail(1, 100)]);
  });
});

describe("which hits flash their snail", () => {
  test("your own hits flash as they show, someone else's flash from the room's snapshot", () => {
    expect(flashedBy([hit(1), hit(2, "them"), hurt], "me", false)).toEqual([1]);
  });

  test("someone else's held arrow flashes its snail when it lands", () => {
    expect(flashedBy([hit(2, "them"), hit(1)], "me", true)).toEqual([2, 1]);
  });
});

test("your lunges' hits wait for the lunge's end, but Trample's show as the run reaches each monster (CodeRabbit on #867)", () => {
  expect((["pierce", "twinstab", "triplestab", "rush", "stunningcharge"] as const).map(landsAtLungeEnd)).toEqual([true, true, true, true, true]);
  expect([landsAtLungeEnd("trample"), landsAtLungeEnd("cleave"), landsAtLungeEnd(undefined)]).toEqual([false, false, false]);
});

describe("a frame that lets held hits go", () => {
  const at = (id: number, hp: number) => ({ id, hp });

  test("drops each struck bar to what the newest released hit left it", () => {
    expect(afterRelease([at(1, 30), at(2, 30)], new Map([[1, 12]]), new Set())).toEqual([at(1, 12), at(2, 30)]);
  });

  test("never raises a bar above what's drawn", () => {
    expect(afterRelease([at(1, 8)], new Map([[1, 12]]), new Set())).toEqual([at(1, 8)]);
  });

  test("takes a monster a released hit killed off the field in the same frame", () => {
    expect(afterRelease([at(1, 30), at(2, 30)], new Map([[1, 0]]), new Set([1]))).toEqual([at(2, 30)]);
  });
});

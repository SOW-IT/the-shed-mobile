import { describe, expect, test } from "vitest";
import type { FieldEvent } from "../../../shared/plains";
import type { SeenMonster } from "../../../shared/plainsRoom";
import { holdOver, keptWhileHeld, LEAD_MARGIN_MS, leadFor, splitEarly, splitFlights } from "./earlyHits";

const hit = (monster: number, by = "me", skill?: "heavy" | "pierce"): FieldEvent => ({ kind: "hit", monster, by, damage: 7, x: 0, z: 1, at: 1000, ...(skill ? { skill } : {}) });
const kill = (monster: number): FieldEvent => ({ kind: "kill", monster, monsterKind: "green-snail", x: 0, z: 1, exp: { me: 2 } });
const spoil = (to: string): FieldEvent => ({ kind: "spoil", item: "green-snail-shell", to, x: 0, z: 1 });
const level = (fighter: string): FieldEvent => ({ kind: "level", fighter, level: 2 });
const hurt: FieldEvent = { kind: "hurt", fighter: "me", damage: 9 };

describe("answers that arrive before the hit frame", () => {
  test("the lead asked for is the round trip plus a margin, in whole milliseconds", () => {
    expect(leadFor(82.4)).toBe(82 + LEAD_MARGIN_MS);
    expect(leadFor(0)).toBe(LEAD_MARGIN_MS);
  });

  test("your own sword hit, its kill and what the kill gave you wait; everything else shows now", () => {
    const theirs = hit(4, "them");
    const events = [theirs, hit(7), kill(7), spoil("me"), level("me"), hurt, spoil("them")];
    const split = splitEarly(events, "me", { sword: true, heavy: false });
    expect(split.held).toEqual([hit(7), kill(7), spoil("me"), level("me")]);
    expect(split.shown).toEqual([theirs, hurt, spoil("them")]);
    expect(split.waits).toEqual({ sword: true, heavy: false });
  });

  test("a miss waits for the hit frame too, so the phone's guess is taken back in step", () => {
    const miss: FieldEvent = { kind: "miss", fighter: "me" };
    expect(splitEarly([miss], "me", { sword: true, heavy: false }).held).toEqual([miss]);
    expect(splitEarly([{ kind: "miss", fighter: "them" }], "me", { sword: true, heavy: false }).held).toEqual([]);
  });

  test("with no swing still to land, nothing waits", () => {
    const events = [hit(7), kill(7), spoil("me")];
    const split = splitEarly(events, "me", { sword: false, heavy: false });
    expect(split.held).toEqual([]);
    expect(split.shown).toEqual(events);
    expect(split.waits).toEqual({ sword: false, heavy: false });
  });

  test("a heavy attack's hits wait only for the heavy attack, and a pierce never waits", () => {
    const events = [hit(3, "me", "heavy"), hit(5, "me", "heavy"), kill(5), hit(9, "me", "pierce"), hit(2)];
    const split = splitEarly(events, "me", { sword: false, heavy: true });
    expect(split.held).toEqual([hit(3, "me", "heavy"), hit(5, "me", "heavy"), kill(5)]);
    expect(split.shown).toEqual([hit(9, "me", "pierce"), hit(2)]);
    expect(split.waits).toEqual({ sword: false, heavy: true });
  });

  test("someone else's kill of another snail, and their level, are never held", () => {
    const split = splitEarly([hit(7), kill(8), level("them")], "me", { sword: true, heavy: false });
    expect(split.held).toEqual([hit(7)]);
    expect(split.shown).toEqual([kill(8), level("them")]);
  });

  test("held answers are let go once the swing they wait for has landed, or after 150 ms whatever happens", () => {
    const sword = { sword: true, heavy: false };
    const heavy = { sword: false, heavy: true };
    expect(holdOver(sword, { sword: true, heavy: false }, 40)).toBe(false);
    expect(holdOver(sword, { sword: false, heavy: false }, 40)).toBe(true);
    expect(holdOver(sword, { sword: false, heavy: true }, 40)).toBe(true);
    expect(holdOver(heavy, { sword: false, heavy: true }, 149)).toBe(false);
    expect(holdOver(heavy, { sword: false, heavy: true }, 150)).toBe(true);
  });
});

describe("arrows in flight (Daniel, 6 Dec: the number and the death show when the arrow arrives)", () => {
  const arrow = (monster: number, by = "me"): FieldEvent => ({ kind: "hit", monster, by, damage: 7, x: 0, z: 1, at: 1000, from: { x: 0, z: -4 }, skill: "doubleshot" });
  const flies = (event: Extract<FieldEvent, { kind: "hit" }>) => event.from !== undefined;

  test("an arrow's hit, its kill and what the kill gave you fly; everything else shows now", () => {
    const sword = hit(2);
    const events = [arrow(7, "them"), kill(7), spoil("me"), level("me"), sword, kill(2), hurt];
    const split = splitFlights(events, "me", flies);
    expect(split.flying).toEqual([arrow(7, "them"), kill(7), spoil("me"), level("me")]);
    expect(split.shown).toEqual([sword, kill(2), hurt]);
  });

  test("with no arrow in the air nothing waits", () => {
    const events = [hit(7), kill(7), spoil("me")];
    expect(splitFlights(events, "me", flies)).toEqual({ shown: events, flying: [] });
  });
});

describe("a snail while its hits are held back", () => {
  const snail = (id: number, hp: number, x = 0): SeenMonster => ({ id, kind: "green-snail", x, z: 0, heading: 0, moving: false, hp, hitAt: 0, bornAt: 0 });

  test("keeps its bar where it was until the number shows", () => {
    const shown = keptWhileHeld([snail(1, 12, 0.5), snail(2, 30)], new Map([[1, snail(1, 30)]]));
    expect(shown).toEqual([snail(1, 30, 0.5), snail(2, 30)]);
  });

  test("one the room has already knocked back and flashed stays where it was, unflashed, until the hit lands", () => {
    const knocked = { ...snail(1, 12, 2), hitAt: 900, moving: false };
    const before = { ...snail(1, 30, 1), heading: 1, moving: true };
    expect(keptWhileHeld([knocked], new Map([[1, before]]))).toEqual([{ ...knocked, x: 1, heading: 1, moving: true, hitAt: 0, hp: 30 }]);
  });

  test("a killed one stays where it was until its number and corpse show", () => {
    const shown = keptWhileHeld([snail(2, 30)], new Map([[1, snail(1, 9, 1.5)]]));
    expect(shown).toEqual([snail(2, 30), snail(1, 9, 1.5)]);
  });

  test("with nothing held, the room's snails as they are", () => {
    const sampled = [snail(1, 12)];
    expect(keptWhileHeld(sampled, new Map())).toEqual(sampled);
  });
});

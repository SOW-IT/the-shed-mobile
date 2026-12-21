import { expect, test } from "vitest";
import { addFighter, advance, askCast, castKnockback, HIT_STOP_MS, hitPush, knockFor, newField, newFighter, type FieldEvent, type Monster, type MonsterKind } from "../../../shared/plains";
import type { SeenMonster } from "../../../shared/plainsRoom";
import { BEAM } from "../../../shared/plainsUltimates";
import { placedFor, skillKnock, startStrike, stepStrike, type Strike } from "./smooth";

const T0 = 1_000_000;
const FRAME_MS = 50;
/** How far behind the room the phone draws monsters. */
const BEHIND = 100;

/**
 * Plays a Mage's Arcane Beam on the room and draws its monsters as the phone does (usePlainsRoom's `land` and frame
 * loop, with no lag): a hit of your own that the phone plays a knockback for starts it from where the monster is drawn,
 * and the monster shows there until the room catches up. Returns how far from the Mage each monster is drawn, frame by
 * frame.
 */
const drawnBeam = (kind: MonsterKind, spots: { x: number; z: number }[]) => {
  const field = newField("forest1", T0, 11);
  addFighter(field, newFighter("me", { level: 40, exp: 0 }, { x: 0, z: 0 }, T0, undefined, {}, [], "mage", []));
  const me = field.fighters.me;
  me.ult = 1;
  me.hp = 1_000_000;
  field.respawns = Array.from({ length: 30 }, () => Infinity);
  field.monsters = spots.map((at, n): Monster => ({ id: 100 + n, kind, x: at.x, z: at.z, heading: Math.PI, moving: false, hp: 10_000_000, chasing: "me", farSince: null, wanderTo: null, restUntil: 0, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: -Infinity, nextMoveAt: 0 }));
  askCast(field, "me", "arcanebeam", "cast", { x: 0, z: 1 });
  const seenAt = new Map<number, SeenMonster[]>();
  const strikes = new Map<number, Strike>();
  let lastShown = new Map<number, SeenMonster>();
  const drawn = new Map<number, number[]>();
  for (let now = T0 + FRAME_MS; now <= T0 + BEAM.lastsMs + 1000; now += FRAME_MS) {
    const events: FieldEvent[] = advance(field, now);
    seenAt.set(now, field.monsters.map((m) => ({ id: m.id, kind: m.kind, x: m.x, z: m.z, heading: m.heading, moving: m.moving, hp: m.hp, hitAt: m.hitAt, bornAt: m.bornAt, move: m.move ?? null })));
    for (const event of events) {
      const target = lastShown.get(event.kind === "hit" ? event.monster : -1);
      if (event.kind !== "hit" || event.skill === undefined || !target) continue;
      // What usePlainsRoom plays for a hit of your own skill.
      const knock = skillKnock({ skill: event.skill, pull: event.pull, pushedFrom: event.pushedFrom }, target, me, me.heading, HIT_STOP_MS);
      if (!knock?.push) continue;
      const push = hitPush(knock.push, me.level, target.kind, event.damage, event.skill);
      strikes.set(event.monster, { ...startStrike(me, target, now, 1000 + push.wait, push), ackAt: now });
    }
    const shownAt = now - BEHIND;
    const seen = seenAt.get(shownAt) ?? [];
    const byId = new Map(seen.map((m) => [m.id, m]));
    for (const [id, strike] of strikes) {
      const next = stepStrike(strike, byId.get(id), shownAt, now, FRAME_MS / 1000, field.map);
      if (next) strikes.set(id, next);
      else strikes.delete(id);
    }
    const shown = seen.map((m) => placedFor(m, strikes.get(m.id), now));
    lastShown = new Map(shown.map((m) => [m.id, m]));
    for (const m of shown) drawn.set(m.id, [...(drawn.get(m.id) ?? []), Math.hypot(m.x - me.x, m.z - me.z)]);
  }
  return drawn;
};

/** The furthest a monster is drawn jumping toward the Mage in one frame. */
const worstJumpIn = (distances: readonly number[]) => Math.max(0, ...distances.slice(1).map((d, n) => distances[n] - d));

test.each(["slime", "snake", "bull", "mountain-goat"] as const)("the phone never draws a %s in the beam jumping toward the Mage, during it or as it ends", (kind) => {
  const drawn = drawnBeam(kind, [{ x: 0, z: 1.6 }, { x: 0.3, z: 2.6 }]);
  for (const [, distances] of drawn) {
    // From the beam's first tick on: before it, they chase as ever. A chaser walks about 0.1 a frame; a jump is more.
    const fromTick = distances.slice(BEAM.everyMs / FRAME_MS + BEHIND / FRAME_MS + 1);
    expect(worstJumpIn(fromTick)).toBeLessThan(0.15);
  }
});

test("the phone plays no knockback of its own for an Arcane Beam tick, and still does for other skills", () => {
  const me = { x: 0, z: 0, heading: 0 };
  const target = { x: 0, z: 2 };
  expect(skillKnock({ skill: "arcanebeam" }, target, me, 0, HIT_STOP_MS)).toBeNull();
  expect(skillKnock({ skill: "arcanebeam" }, undefined, null, 0, HIT_STOP_MS)).toBeNull();
  expect(skillKnock({ skill: "fireball" }, target, me, 0, HIT_STOP_MS)).toEqual({ push: knockFor(me, target, 0, castKnockback("fireball"), HIT_STOP_MS) });
  expect(skillKnock({ skill: "fireball" }, undefined, me, 0, HIT_STOP_MS)).toEqual({});
  expect(skillKnock({ skill: "warp", pull: { x: 0, z: 0 } }, target, me, 0, HIT_STOP_MS)?.dragged).toBe(true);
});

// Fable on #1013: the room holds a burning monster still, so the caster's phone played a jolt and a slide back on each tick.
test("a burn's tick plays no knockback; a wormhole drags by its own row's pull; a collapse pushes from the hole", () => {
  const me = { x: 0, z: 5, heading: 0 };
  const target = { x: 0, z: 2 };
  expect(skillKnock({ skill: "pyroblast", burn: true }, target, me, 0, HIT_STOP_MS)).toBeNull();
  expect(skillKnock({ skill: "hallowedground", burn: true }, target, me, 0, HIT_STOP_MS)).toBeNull();
  // Fable on #1023: Battering Ram's carried monsters are moved by the room, so the phone plays no knock for them.
  expect(skillKnock({ skill: "batteringram", carried: true }, target, me, 0, HIT_STOP_MS)).toBeNull();
  expect(skillKnock({ skill: "batteringram" }, target, me, 0, HIT_STOP_MS)?.push).toBeDefined();
  // CodeRabbit on #1032: Aftershock's landing holds its monsters for the second ring; that ring pushes from where it shook.
  expect(skillKnock({ skill: "aftershock", held: true }, target, me, 0, HIT_STOP_MS)).toBeNull();
  const ring = skillKnock({ skill: "aftershock", pushedFrom: { x: 0, z: 0 } }, target, me, 0, HIT_STOP_MS)?.push;
  expect(ring?.z).toBeGreaterThan(0);
  const hole = { x: 0, z: 0 };
  expect(skillKnock({ skill: "singularity", pull: hole }, target, me, 0, HIT_STOP_MS)?.push?.left).toBeCloseTo(0.8);
  expect(skillKnock({ skill: "warp", pull: hole }, target, me, 0, HIT_STOP_MS)?.push?.left).toBeCloseTo(0.6);
  // Pushed from the hole at z 0, it goes further from it (up z), not toward it, as from the Mage at z 5 it would.
  expect(skillKnock({ skill: "singularity", pushedFrom: hole }, target, me, 0, HIT_STOP_MS)?.push?.z).toBeGreaterThan(0);
});

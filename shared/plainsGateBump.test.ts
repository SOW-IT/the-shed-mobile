import { describe, expect, test } from "vitest";
import {
  addFighter,
  advance,
  arrivalSpot,
  MONSTERS,
  newField,
  newFighter,
  PLAINS,
  PLAINS_MAPS,
  PORTAL_STAND_MS,
  portalAt,
  STEP_MS,
  steer,
  stompOf,
  type Field,
  type FieldEvent,
  type Monster,
  type MonsterKind,
  type PlainsMap,
} from "./plains";

// A monster's bump never takes you through a map gate (Daniel, 12 Dec 2026): a gate counts down only for a fighter
// who walked onto it, not for one a monster's push slid there.

const T0 = 1_000_000;
const gateOf = (map: PlainsMap, to: string) => {
  const gate = PLAINS[map].portals.find((p) => p.to === to);
  if (!gate) throw new Error(`no gate from ${map} to ${to}`);
  return gate;
};

const arrived = (map: PlainsMap, from: string) => {
  const field = newField(map, T0, 7);
  addFighter(field, newFighter("me", { level: 50, exp: 0 }, arrivalSpot(map, from), T0));
  field.monsters = field.monsters.slice(0, 1).map((m) => ({ ...m, kind: PLAINS[map].monsters[0], hp: MONSTERS[PLAINS[map].monsters[0]].hp }));
  field.respawns = Array.from({ length: 20 }, () => Infinity);
  if (field.bossAt !== undefined) field.bossAt = Infinity;
  const spare = field.monsters[0];
  const gate = gateOf(map, from);
  const me = field.fighters.me;
  const length = Math.hypot(gate.x - me.x, gate.z - me.z);
  return { field, me, gate, spare, toGate: { x: (gate.x - me.x) / length, z: (gate.z - me.z) / length } };
};

/** A still monster `gap` from you on the side away from the gate, so its push sends you at the gate. */
const behind = ({ field, me, toGate, spare }: Pick<ReturnType<typeof arrived>, "field" | "me" | "toGate" | "spare">, gap: number, patch: Partial<Monster> = {}) => {
  field.monsters = [{ ...spare, x: me.x - toGate.x * gap, z: me.z - toGate.z * gap, chasing: null, farSince: null, wanderTo: null, restUntil: Infinity, bornAt: -Infinity, damage: {}, ...patch }];
};

const run = (field: Field, ms: number) => advance(field, field.now + ms);
const trips = (events: FieldEvent[]) => events.flatMap((e) => (e.kind === "portal" ? [e.to] : []));
const hurts = (events: FieldEvent[]) => events.filter((e) => e.kind === "hurt").length;

/** Bumped by a monster standing behind you until you're on the gate, then left alone there. */
const bumpOntoGate = (map: PlainsMap, from: string) => {
  const at = arrived(map, from);
  const { field, me } = at;
  const events: FieldEvent[] = [];
  for (let bump = 0; bump < 4 && !portalAt(map, me); bump++) {
    me.guardUntil = field.now;
    behind(at, 0.3);
    events.push(...run(field, STEP_MS));
    field.monsters = [];
    events.push(...run(field, 300));
  }
  return { ...at, events };
};

/** Holds the stick until you're on the gate, then lets go. */
const walkOnto = ({ field, me, toGate }: ReturnType<typeof arrived>, map: PlainsMap) => {
  steer(field, "me", { stick: toGate });
  const events: FieldEvent[] = [];
  for (let ms = 0; ms < 3000 && (me.push !== null || !portalAt(map, me)); ms += STEP_MS) events.push(...run(field, STEP_MS));
  steer(field, "me", { stick: null });
  return events;
};

const GATES = PLAINS_MAPS.filter((map) => PLAINS[map].monsters.length > 0).flatMap((map) => PLAINS[map].portals.map((p) => [map, p.to] as const));

describe("a monster's push and the map gates", () => {
  test.each(GATES)("%s: bumped onto the gate to %s just after arriving, you stay in the map", (map, from) => {
    const { field, me, events } = bumpOntoGate(map, from);
    expect(hurts(events)).toBeGreaterThan(0);
    expect(portalAt(map, me)?.to).toBe(from);
    events.push(...run(field, 2 * PORTAL_STAND_MS));
    expect(trips(events)).toEqual([]);
    expect(portalAt(map, me)?.to).toBe(from);
    expect(me.portalSince).toBeNull();
  });

  test("walking straight back out after arriving works, as does stepping on a gate you were bumped onto", () => {
    const back = arrived("plains1", "garden");
    back.field.monsters = [];
    walkOnto(back, "plains1");
    expect(portalAt("plains1", back.me)?.to).toBe("garden");
    expect(trips(run(back.field, PORTAL_STAND_MS + STEP_MS))).toEqual(["garden"]);

    const bumped = bumpOntoGate("plains1", "garden");
    expect(trips(run(bumped.field, 2 * PORTAL_STAND_MS))).toEqual([]);
    steer(bumped.field, "me", { stick: { x: bumped.gate.x - bumped.me.x, z: bumped.gate.z - bumped.me.z } });
    run(bumped.field, STEP_MS);
    steer(bumped.field, "me", { stick: null });
    expect(portalAt("plains1", bumped.me)?.to).toBe("garden");
    expect(trips(run(bumped.field, PORTAL_STAND_MS))).toEqual(["garden"]);
  });

  test("a bump on the way to a gate doesn't cancel the trip, by stick or by an older app's tap", () => {
    for (const input of ["stick", "tap"] as const) {
      const at = arrived("plains1", "garden");
      const { field, me, gate, toGate } = at;
      steer(field, "me", input === "stick" ? { stick: toGate } : { walkTo: { x: gate.x, z: gate.z } });
      behind(at, 0.3);
      const events = run(field, STEP_MS);
      expect(hurts(events), input).toBe(1);
      expect(portalAt("plains1", me), input).toBeNull();
      field.monsters = [];
      if (input === "stick") events.push(...walkOnto(at, "plains1"));
      events.push(...run(field, PORTAL_STAND_MS + 600));
      expect(trips(events)[0], input).toBe("garden");
    }
  });

  test("a bump while you're already waiting on the gate starts the wait again, and you still go", () => {
    const at = arrived("plains1", "garden");
    const { field, me } = at;
    field.monsters = [];
    walkOnto(at, "plains1");
    run(field, 1000);
    expect(me.portalSince).not.toBeNull();
    behind(at, 0.3);
    expect(hurts(run(field, STEP_MS))).toBe(1);
    field.monsters = [];
    run(field, 300);
    expect(portalAt("plains1", me)?.to).toBe("garden");
    expect(trips(run(field, 1000))).toEqual([]);
    expect(trips(run(field, PORTAL_STAND_MS - 1000))).toEqual(["garden"]);
  });

  test("one big knockback beside a gate, a Giant Snail's stomp, leaves you on the gate and in the map", () => {
    const at = arrived("plains3", "plains2");
    const { field, me } = at;
    const kind: MonsterKind = "giant-snail";
    const stomp = stompOf(kind);
    if (!stomp) throw new Error("the Giant Snail has no stomp");
    behind(at, 1.5, { kind, hp: 5000, chasing: "me", stompAt: field.now });
    const events: FieldEvent[] = [];
    for (let ms = 0; ms < 2000 && hurts(events) === 0; ms += STEP_MS) events.push(...run(field, STEP_MS));
    expect(hurts(events)).toBe(1);
    field.monsters = [];
    events.push(...run(field, 300));
    expect(portalAt("plains3", me)?.to).toBe("plains2");
    events.push(...run(field, 2 * PORTAL_STAND_MS));
    expect(trips(events)).toEqual([]);
  });
});

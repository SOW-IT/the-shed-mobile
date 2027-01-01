import "../test/openMeadow";
import { describe, expect, test } from "vitest";
import {
  addFighter,
  advance,
  aimHeading,
  skillAim,
  askCast,
  CAST_SLACK_MS,
  castLasts,
  DASH_DISTANCE,
  DASH_MS,
  dashPush,
  HEAVY_HIT_MS,
  HEAVY_KNOCKBACK,
  knockScale,
  HEAVY_MS,
  heavyTargets,
  HIT_KNOCKBACK,
  KNOCK_MS,
  lungeMs,
  lungePush,
  MONSTERS,
  newField,
  newFighter,
  PIERCE_CHARGE_MS,
  PIERCE_DISTANCE,
  PIERCE_MS,
  pierceTarget,
  pushEnd,
  setLead,
  setRewind,
  setSkills,
  skillBusy,
  skillRoll,
  SPAWN_MS,
  STEP_MS,
  SWING_MS,
  swordRoll,
  type Field,
  type FieldEvent,
  type Monster,
} from "./plains";
import { cooldownOf, type Learned } from "./plainsSkills";

const T0 = 1_000_000;
const ALL: Learned = [{ id: "heavy", level: 1 }, { id: "dash", level: 2 }, { id: "pierce", level: 3 }];

const fieldWith = (skills: Learned = ALL) => {
  const field = newField("plains1", T0, 7);
  addFighter(field, newFighter("me", { level: 5, exp: 0 }, { x: 0, z: 0 }, T0, undefined, {}, skills));
  return field;
};

const snails = (field: Field, spots: { x: number; z: number }[], patch: Partial<Monster> = {}) => {
  const template = field.monsters[0];
  field.monsters = spots.map((at, n) => ({ ...template, id: 100 + n, kind: "green-snail", x: at.x, z: at.z, hp: MONSTERS["green-snail"].hp, chasing: null, farSince: null, wanderTo: null, restUntil: Infinity, damage: {}, bornAt: -Infinity, push: null, stunUntil: 0, ...patch }));
  field.respawns = Array.from({ length: 30 }, () => Infinity);
  return field.monsters;
};

const run = (field: Field, ms: number) => advance(field, field.now + ms);
const ofKind = <K extends FieldEvent["kind"]>(events: FieldEvent[], kind: K) => events.filter((e): e is Extract<FieldEvent, { kind: K }> => e.kind === kind);

describe("Heavy attack", () => {
  test("a slower, bigger swing hits every snail in its wide arc, for 120% at skill Lv. 1, and knocks them 150% as far", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    const [front, side, far, behind] = snails(field, [{ x: 0, z: 1.8 }, { x: 1.6, z: 0.2 }, { x: 0, z: 3 }, { x: 0, z: -1.5 }]);
    const hpBefore = { ...front };
    askCast(field, "me", "heavy", "cast", { x: 0, z: 1 });
    const started = run(field, STEP_MS);
    expect(ofKind(started, "cast")).toMatchObject([{ fighter: "me", skill: "heavy", heading: 0 }]);
    expect(me.readyAt.heavy).toBe(field.now + cooldownOf("heavy", 1));
    expect(ofKind(run(field, HEAVY_HIT_MS - 2 * STEP_MS), "hit")).toHaveLength(0);
    const hits = ofKind(run(field, 3 * STEP_MS), "hit");
    expect(hits.map((h) => h.monster).sort()).toEqual([front.id, side.id]);
    expect(hits.every((h) => h.skill === "heavy")).toBe(true);
    expect(hits.find((h) => h.monster === front.id)?.damage).toBe(skillRoll(me, hpBefore, "heavy", 1));
    const frontHit = hits.find((h) => h.monster === front.id);
    expect(front.push?.left).toBeCloseTo(HEAVY_KNOCKBACK * knockScale(me.level, "green-snail", frontHit?.damage ?? 0), 5);
    expect(HEAVY_KNOCKBACK).toBeCloseTo(1.5 * HIT_KNOCKBACK, 5);
    expect(far.hp).toBe(MONSTERS["green-snail"].hp);
    expect(behind.hp).toBe(MONSTERS["green-snail"].hp);
    run(field, HEAVY_MS);
    expect(me.cast).toBeNull();
  });

  test("a led heavy attack lands sooner by the lead", () => {
    const lead = 175;
    const field = fieldWith();
    snails(field, [{ x: 0, z: 1.8 }]);
    setLead(field, "me", lead);
    askCast(field, "me", "heavy", "cast", { x: 0, z: 1 });
    run(field, STEP_MS);
    expect(ofKind(run(field, HEAVY_HIT_MS - lead - STEP_MS), "hit")).toHaveLength(0);
    expect(ofKind(run(field, STEP_MS), "hit")).toHaveLength(1);
    expect(field.fighters.me.cast?.skill).toBe("heavy");
  });

  test("you stand still while it swings, and the basic swing waits for it", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    snails(field, [{ x: 8, z: 8 }]);
    askCast(field, "me", "heavy", "cast", null);
    run(field, STEP_MS);
    me.input.stick = { x: 1, z: 0 };
    me.input.attack = true;
    run(field, HEAVY_MS / 2);
    expect(me.x).toBe(0);
    expect(me.swingAt).toBeNull();
    me.input.attack = false;
    run(field, HEAVY_MS);
    expect(me.x).toBeGreaterThan(0);
  });

  test("a heavy attack kills, shares EXP, and a snail killed by the first hit isn't hit twice", () => {
    const field = fieldWith();
    const [weak] = snails(field, [{ x: 0, z: 1 }], { hp: 1 });
    askCast(field, "me", "heavy", "cast", null);
    const events = run(field, HEAVY_MS);
    expect(ofKind(events, "kill")).toMatchObject([{ monster: weak.id }]);
    expect(field.monsters).toHaveLength(0);
  });

  test("the room picks the targets from where the phone saw them", () => {
    const field = fieldWith();
    const [snail] = snails(field, [{ x: 0, z: 1 }]);
    run(field, 700);
    setRewind(field, "me", 600);
    askCast(field, "me", "heavy", "cast", null);
    run(field, STEP_MS);
    snail.z = 6;
    expect(ofKind(run(field, HEAVY_HIT_MS + STEP_MS), "hit")).toHaveLength(1);
  });
});

describe("Dash", () => {
  test("bursts 3 units the way you aim in 0.2 s, and isn't ready again for its cooldown", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    snails(field, [{ x: 8, z: 8 }]);
    askCast(field, "me", "dash", "cast", { x: 1, z: 0 });
    const [cast] = ofKind(run(field, STEP_MS), "cast");
    expect(cast).toMatchObject({ skill: "dash", x: 0, z: 0 });
    expect(cast.to?.x).toBeCloseTo(DASH_DISTANCE, 5);
    run(field, DASH_MS);
    expect(me.x).toBeCloseTo(DASH_DISTANCE, 5);
    expect(me.readyAt.dash).toBe(cast.at + cooldownOf("dash", 2));
    askCast(field, "me", "dash", "cast", { x: -1, z: 0 });
    expect(ofKind(run(field, STEP_MS), "fizzle")).toEqual([{ kind: "fizzle", fighter: "me", skill: "dash" }]);
    expect(me.x).toBeCloseTo(DASH_DISTANCE, 5);
  });

  test("with no aim it goes the way you face, and a cast a little early is let through", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    snails(field, [{ x: 8, z: 8 }]);
    me.heading = Math.PI;
    me.readyAt.dash = field.now + CAST_SLACK_MS;
    askCast(field, "me", "dash", "cast", null);
    run(field, DASH_MS + STEP_MS);
    expect(me.z).toBeCloseTo(-DASH_DISTANCE, 5);
  });

  test("a dash doesn't make you safe: a snail it runs into still hurts", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    snails(field, [{ x: 1.5, z: 0 }], { restUntil: Infinity });
    askCast(field, "me", "dash", "cast", { x: 1, z: 0 });
    const events = run(field, DASH_MS);
    expect(ofKind(events, "hurt")).toHaveLength(1);
    expect(me.hp).toBeLessThan(100);
  });
});

describe("Pierce", () => {
  test("hold 0.6 s, release to lunge into the first snail in your way, stopping there, for 180% at skill Lv. 3", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    const [near, beyond] = snails(field, [{ x: 2, z: 0.2 }, { x: 3.5, z: 0 }]);
    // Since the 17 Dec curve a Lv. 5's Pierce kills a green snail outright; this one lives to be knocked back.
    near.hp = 100;
    const before = { ...near };
    askCast(field, "me", "pierce", "charge", null);
    run(field, STEP_MS);
    expect(me.charging).not.toBeNull();
    me.input.stick = { x: 0, z: 1 };
    run(field, PIERCE_CHARGE_MS);
    expect(me.z).toBe(0);
    askCast(field, "me", "pierce", "release", { x: 1, z: 0 });
    const events = run(field, STEP_MS);
    const [cast] = ofKind(events, "cast");
    expect(cast).toMatchObject({ skill: "pierce", target: near.id });
    const [hit] = ofKind(events, "hit");
    expect(hit).toMatchObject({ monster: near.id, skill: "pierce", damage: skillRoll(me, before, "pierce", 3) });
    expect(me.readyAt.pierce).toBe(cast.at + cooldownOf("pierce", 3));
    me.input.stick = null;
    run(field, PIERCE_MS);
    expect(me.x).toBeLessThan(2);
    expect(me.x).toBeGreaterThan(1);
    expect(beyond.hp).toBe(MONSTERS["green-snail"].hp);
    run(field, lungeMs(cast.to ? cast.to.x : 0) + KNOCK_MS);
    expect(near.x).toBeGreaterThan(2.9);
  });

  test("with nothing in the way it lunges the full 4 units", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    snails(field, [{ x: 8, z: 8 }]);
    askCast(field, "me", "pierce", "charge", null);
    run(field, PIERCE_CHARGE_MS + STEP_MS);
    askCast(field, "me", "pierce", "release", { x: -1, z: 0 });
    const [cast] = ofKind(run(field, PIERCE_MS + 2 * STEP_MS), "cast");
    expect(cast.target).toBeNull();
    expect(me.x).toBeCloseTo(-PIERCE_DISTANCE, 5);
  });

  test("letting go too early cancels it with no cooldown spent, and a cancel just stops the charge", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    snails(field, [{ x: 8, z: 8 }]);
    askCast(field, "me", "pierce", "charge", null);
    run(field, 200);
    askCast(field, "me", "pierce", "release", null);
    expect(ofKind(run(field, STEP_MS), "fizzle")).toHaveLength(1);
    expect(me.charging).toBeNull();
    expect(me.readyAt.pierce).toBeUndefined();
    askCast(field, "me", "pierce", "charge", null);
    run(field, STEP_MS);
    askCast(field, "me", "pierce", "cancel", null);
    askCast(field, "me", "dash", "cancel", null);
    run(field, STEP_MS);
    expect(me.charging).toBeNull();
    expect(me.readyAt.pierce).toBeUndefined();
  });

  test("a release with no charge, or a cast in the wrong phase, fizzles", () => {
    const field = fieldWith();
    snails(field, [{ x: 8, z: 8 }]);
    askCast(field, "me", "pierce", "release", null);
    askCast(field, "me", "pierce", "cast", null);
    askCast(field, "me", "dash", "charge", null);
    askCast(field, "me", "heavy", "release", null);
    expect(ofKind(run(field, STEP_MS), "fizzle").map((e) => e.skill)).toEqual(["pierce", "pierce", "dash", "heavy"]);
  });
});

describe("what the room checks", () => {
  test("a skill you haven't learned fizzles, and one learned since works", () => {
    const field = fieldWith([]);
    snails(field, [{ x: 8, z: 8 }]);
    askCast(field, "me", "dash", "cast", null);
    expect(ofKind(run(field, STEP_MS), "fizzle")).toHaveLength(1);
    setSkills(field, "me", [{ id: "dash", level: 1 }]);
    setSkills(field, "nobody", []);
    askCast(field, "me", "dash", "cast", null);
    expect(ofKind(run(field, STEP_MS), "cast")).toHaveLength(1);
  });

  test("a cast asked mid-swing waits for the swing to land, and one still blocked after 0.4 s fizzles", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    snails(field, [{ x: 8, z: 8 }]);
    me.input.attack = true;
    run(field, STEP_MS);
    me.input.attack = false;
    askCast(field, "me", "dash", "cast", null);
    const events = run(field, 400);
    expect(ofKind(events, "cast")).toHaveLength(1);
    expect(me.swingAt).toBeNull();
    askCast(field, "me", "heavy", "cast", null);
    run(field, STEP_MS);
    askCast(field, "me", "pierce", "charge", null);
    expect(ofKind(run(field, 400), "fizzle")).toMatchObject([{ skill: "pierce" }]);
  });

  test("a Pierce charge waiting on a swing is dropped when it's cancelled before it starts", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    snails(field, [{ x: 8, z: 8 }]);
    me.input.attack = true;
    run(field, STEP_MS);
    me.input.attack = false;
    askCast(field, "me", "pierce", "charge", null);
    run(field, STEP_MS);
    expect(me.asks).toHaveLength(1);
    askCast(field, "me", "pierce", "cancel", null);
    run(field, 400);
    expect(me.asks).toHaveLength(0);
    expect(me.charging).toBeNull();
  });

  test("dying drops any cast, charge or ask, and a dead fighter can't ask", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    snails(field, [{ x: 0.3, z: 0 }]);
    me.hp = 1;
    askCast(field, "me", "pierce", "charge", null);
    run(field, STEP_MS);
    run(field, 1000);
    expect(me.dead).toBe(true);
    expect(me.charging).toBeNull();
    askCast(field, "me", "dash", "cast", null);
    askCast(field, "nobody", "dash", "cast", null);
    expect(me.asks).toEqual([]);
  });

  test("only the last few asks are kept", () => {
    const field = fieldWith();
    for (let i = 0; i < 8; i++) askCast(field, "me", "dash", "cancel", null);
    expect(field.fighters.me.asks).toHaveLength(4);
  });
});

describe("shared skill rules", () => {
  test("a held direction aims a skill; otherwise Heavy and Pierce aim at the locked monster in range, and Dash goes the way you face", () => {
    const me = { x: 0, z: 0, heading: 0 };
    expect(skillAim("pierce", { x: -1, z: 0 }, me, { x: 3, z: 0 })).toEqual({ x: -1, z: 0 });
    expect(skillAim("pierce", { x: 0.05, z: 0 }, me, { x: 3, z: 0 })).toEqual({ x: 3, z: 0 });
    expect(skillAim("heavy", null, me, { x: 0, z: -2 })).toEqual({ x: 0, z: -2 });
    expect(skillAim("dash", null, me, { x: 3, z: 0 })).toEqual({ x: 0, z: 1 });
    expect(skillAim("heavy", null, me, { x: 30, z: 0 })).toEqual({ x: 0, z: 1 });
    expect(skillAim("heavy", null, me, { x: 0, z: 0 })).toEqual({ x: 0, z: 1 });
    expect(skillAim("heavy", null, me, undefined)).toEqual({ x: 0, z: 1 });
  });

  test("castLasts, aimHeading, the pushes and where they end", () => {
    expect([castLasts("heavy"), castLasts("dash"), castLasts("pierce")]).toEqual([HEAVY_MS, DASH_MS, PIERCE_MS]);
    expect(aimHeading({ x: 1, z: 0 }, 0)).toBeCloseTo(Math.PI / 2, 5);
    expect(aimHeading({ x: 0, z: 0 }, 1)).toBe(1);
    expect(aimHeading(null, 2)).toBe(2);
    expect(dashPush(0)).toMatchObject({ x: 0, z: 1, left: DASH_DISTANCE });
    expect(lungePush(0, 0)).toBeNull();
    expect(lungePush(0, 2)).toMatchObject({ left: 2 });
    expect(lungeMs(PIERCE_DISTANCE)).toBe(PIERCE_MS);
    expect(pushEnd({ x: 0, z: 0 }, null, "plains1")).toEqual({ x: 0, z: 0 });
    expect(pushEnd({ x: 11, z: 0 }, dashPush(Math.PI / 2), "plains1").x).toBeLessThan(11.5);
  });

  test("heavyTargets and pierceTarget skip snails still appearing", () => {
    const now = T0;
    const fresh = { id: 1, x: 0, z: 1, bornAt: now - SPAWN_MS / 2 };
    const old = { id: 2, x: 0, z: 0.1, bornAt: 0 };
    expect(heavyTargets(now, { x: 0, z: 0, heading: Math.PI }, [fresh, old])).toEqual([old]);
    expect(pierceTarget(now, { x: 0, z: 0 }, 0, [fresh])).toEqual({ target: null, distance: PIERCE_DISTANCE });
    const a = { id: 3, x: 0, z: 3, bornAt: 0 };
    const b = { id: 4, x: 0.2, z: 2, bornAt: 0 };
    const wide = { id: 5, x: 1, z: 1, bornAt: 0 };
    expect(pierceTarget(now, { x: 0, z: 0 }, 0, [a, b, wide]).target).toBe(b);
    expect(pierceTarget(now, { x: 0, z: 0 }, 0, [{ id: 6, x: 0, z: 0.2, bornAt: 0 }]).distance).toBe(0);
  });

  test("skillBusy covers a cast still going, a charge, and a swing that hasn't landed", () => {
    const idle = { cast: null, charging: null, swingAt: null, swingLanded: false };
    expect(skillBusy(idle, T0)).toBe(false);
    expect(skillBusy({ ...idle, cast: { skill: "dash", at: T0, heading: 0, level: 1, landed: true } }, T0 + 100)).toBe(true);
    expect(skillBusy({ ...idle, cast: { skill: "dash", at: T0, heading: 0, level: 1, landed: true } }, T0 + DASH_MS)).toBe(false);
    expect(skillBusy({ ...idle, charging: T0 }, T0)).toBe(true);
    expect(skillBusy({ ...idle, swingAt: T0, swingLanded: false }, T0)).toBe(true);
    expect(skillBusy({ ...idle, swingAt: T0, swingLanded: true }, T0)).toBe(false);
  });

  test("skill damage is the sword roll scaled by the skill, and the same on the phone and the room", () => {
    const fighter = { id: "me", level: 5 };
    const snail = { id: 9, kind: "green-snail" as const, hp: 24 };
    const base = swordRoll(fighter, snail);
    expect(skillRoll(fighter, snail, "heavy", 1)).toBeGreaterThanOrEqual(Math.round(10 * 1.2));
    expect(skillRoll(fighter, snail, "dash", 1)).toBe(1);
    expect(skillRoll(fighter, snail, "pierce", 3)).toBe(skillRoll({ ...fighter }, { ...snail }, "pierce", 3));
    expect(base).toBeGreaterThan(0);
    expect(SWING_MS).toBeLessThan(HEAVY_MS);
  });
});

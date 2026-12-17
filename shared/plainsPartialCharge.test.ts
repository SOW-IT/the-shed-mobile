import { describe, expect, test } from "vitest";
import {
  addFighter,
  advance,
  askCast,
  chargeHeldMs,
  chargeNeeds,
  lungeMs,
  MONSTERS,
  MOVE_WINDUP_MS,
  newField,
  newFighter,
  PIERCE_CHARGE_MS,
  PIERCE_DISTANCE,
  PIERCE_MIN_HOLD_MS,
  PIERCE_MS,
  PIERCE_SAFE_LEEWAY_MS,
  pierceCharge,
  pierceSafeMs,
  STEP_MS,
  type Field,
  type FieldEvent,
  type Monster,
  type MonsterKind,
  type PlainsMap,
} from "./plains";
import { chargeGrowth, cleaveArea, healCircle, isChargeSkill, legacyGrowthHold, rainVolley, type Job, type LearnedJobSkills } from "./plainsJobs";
import type { Learned } from "./plainsSkills";

const T0 = 1_000_000;
const BEGINNER: Learned = [{ id: "heavy", level: 3 }, { id: "dash", level: 3 }, { id: "pierce", level: 3 }];

const fieldFor = (map: PlainsMap = "plains1", level = 5, job?: Job, jobSkills: LearnedJobSkills = []) => {
  const field = newField(map, T0, 7);
  addFighter(field, newFighter("me", { level, exp: 0 }, { x: 0, z: 0 }, T0, undefined, {}, BEGINNER, job, jobSkills));
  field.fighters.me.guardUntil = T0;
  return field;
};

const place = (field: Field, kind: MonsterKind, spots: { x: number; z: number }[], patch: Partial<Monster> = {}) => {
  field.monsters = spots.map((at, n) => ({ id: 100 + n, kind, x: at.x, z: at.z, heading: 0, moving: false, hp: 5000, chasing: null, farSince: null, wanderTo: null, restUntil: Infinity, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: -Infinity, ...patch }));
  field.respawns = Array.from({ length: 30 }, () => Infinity);
  field.bossAt = null;
  return field.monsters;
};

const run = (field: Field, ms: number) => advance(field, field.now + ms);
const ofKind = <K extends FieldEvent["kind"]>(events: FieldEvent[], kind: K) => events.filter((e): e is Extract<FieldEvent, { kind: K }> => e.kind === kind);

const releasePierce = (field: Field, holdMs: number, sent: number | "none" = holdMs) => {
  askCast(field, "me", "pierce", "charge", null);
  run(field, STEP_MS);
  run(field, holdMs);
  askCast(field, "me", "pierce", "release", { x: 1, z: 0 }, false, sent === "none" ? undefined : sent);
  return run(field, STEP_MS);
};

describe("partial charges (Daniel, 7 Dec)", () => {
  test("every hold-to-charge skill keeps its minimum hold; Heavy attack doesn't charge", () => {
    expect([chargeNeeds("pierce"), chargeNeeds("groupheal"), chargeNeeds("arrowrain"), chargeNeeds("cleave"), chargeNeeds("twinstab")]).toEqual([PIERCE_MIN_HOLD_MS, 300, 300, 300, 350]);
    expect(PIERCE_MIN_HOLD_MS).toBe(300);
    expect(isChargeSkill("heavy")).toBe(false);
  });

  test("Pierce scales linearly from 40% distance and damage at 0.3 s to full at 0.6 s", () => {
    expect(pierceCharge(3, 0)).toEqual({ reach: 1.6, share: 0.72 });
    expect(pierceCharge(3, PIERCE_MIN_HOLD_MS)).toEqual({ reach: 1.6, share: 0.72 });
    expect(pierceCharge(3, 450)).toEqual({ reach: 2.8, share: 1.26 });
    expect(pierceCharge(3, PIERCE_CHARGE_MS)).toEqual({ reach: PIERCE_DISTANCE, share: 1.8 });
    expect(pierceCharge(3, 60_000)).toEqual(pierceCharge(3, PIERCE_CHARGE_MS));
    expect(pierceCharge(1, 450).share).toBe(0.98);
  });

  test("class charges start from their floor at the minimum hold and grow to full", () => {
    expect(healCircle(1, 300)).toEqual(healCircle(1, 0));
    expect(healCircle(1, 900)).toEqual({ radius: 1.9, amount: 20, others: 40 });
    expect(healCircle(1, 1500)).toEqual({ radius: 2.6, amount: 28, others: 56 });
    expect(cleaveArea(1, 300)).toEqual({ reach: 1.8, share: 1.38 });
    expect(cleaveArea(1, 750)).toEqual({ reach: 2.34, share: 1.84 });
    expect(cleaveArea(1, 1200)).toEqual({ reach: 2.88, share: 2.3 });
    expect([rainVolley(1, 300).ticks, rainVolley(1, 900).ticks, rainVolley(1, 1500).ticks]).toEqual([2, 4, 6]);
    expect(chargeGrowth("twinstab", 350)).toBe(1);
  });

  test("the room uses the hold the phone sends, no more than it saw itself plus slack; an old phone with none gets today's result", () => {
    expect(chargeHeldMs("pierce", 400, 380)).toBe(380);
    expect(chargeHeldMs("pierce", 400, 900)).toBe(550);
    expect(chargeHeldMs("pierce", 450, undefined)).toBe(PIERCE_CHARGE_MS);
    expect(cleaveArea(1, chargeHeldMs("cleave", 600, undefined)).reach).toBe(2.34);
    expect(healCircle(1, legacyGrowthHold("groupheal", 750)).radius).toBe(1.9);
    expect(rainVolley(1, legacyGrowthHold("arrowrain", 750)).ticks).toBe(4);
  });
});

describe("a partly charged Pierce in the room", () => {
  test("half a charge lunges and hurts less, stopping where the charge took it", () => {
    const field = fieldFor();
    const me = field.fighters.me;
    place(field, "green-snail", [{ x: 8, z: 8 }]);
    const [cast] = ofKind(releasePierce(field, 450), "cast");
    expect(cast.to?.x).toBeCloseTo(pierceCharge(3, 450).reach, 5);
    run(field, PIERCE_MS + STEP_MS);
    expect(me.x).toBeCloseTo(2.8, 5);
    expect(me.readyAt.pierce).toBe(cast.at + 13000);

    const hitFor = (holdMs: number) => {
      const at = fieldFor();
      place(at, "green-snail", [{ x: 2, z: 0 }]);
      return ofKind(releasePierce(at, holdMs), "hit")[0];
    };
    const half = hitFor(450);
    const full = hitFor(PIERCE_CHARGE_MS);
    expect(half.skill).toBe("pierce");
    expect(half.damage).toBeLessThan(full.damage);
    expect(half.damage).toBeGreaterThan(full.damage * 0.4);
  });

  test("a snail past the shorter reach isn't hit", () => {
    const field = fieldFor();
    const [snail] = place(field, "green-snail", [{ x: 2.6, z: 0 }]);
    const events = releasePierce(field, PIERCE_MIN_HOLD_MS);
    expect(ofKind(events, "cast")[0].target).toBeNull();
    expect(snail.hp).toBe(5000);
  });

  test("below the minimum hold nothing fires and no cooldown is spent", () => {
    const field = fieldFor();
    place(field, "green-snail", [{ x: 8, z: 8 }]);
    const events = releasePierce(field, 250);
    expect(ofKind(events, "fizzle")).toMatchObject([{ skill: "pierce" }]);
    expect(ofKind(events, "cast")).toHaveLength(0);
    expect(field.fighters.me.readyAt.pierce).toBeUndefined();
    expect(field.fighters.me.charging).toBeNull();
  });

  test("an old phone that sends no hold still fizzles before 0.6 s and lunges the full 4 units after it", () => {
    const early = fieldFor();
    place(early, "green-snail", [{ x: 8, z: 8 }]);
    expect(ofKind(releasePierce(early, 350, "none"), "fizzle")).toHaveLength(1);
    const late = fieldFor();
    place(late, "green-snail", [{ x: 8, z: 8 }]);
    const [cast] = ofKind(releasePierce(late, PIERCE_CHARGE_MS, "none"), "cast");
    expect(cast.to?.x).toBeCloseTo(PIERCE_DISTANCE, 5);
  });

  test("a hold longer than the room saw is cut to what it saw plus slack", () => {
    const field = fieldFor();
    place(field, "green-snail", [{ x: 8, z: 8 }]);
    const [cast] = ofKind(releasePierce(field, 300, 600), "cast");
    expect(cast.to?.x).toBeLessThan(PIERCE_DISTANCE);
    expect(cast.to?.x).toBeGreaterThan(pierceCharge(1, 300).reach);
  });
});

describe("class charges in the room use the sent hold", () => {
  const released = (job: Job, skill: "cleave" | "groupheal" | "arrowrain", holdMs: number) => {
    const field = fieldFor("forest1", 15, job, [{ id: skill, level: 1 }]);
    place(field, "slime", [{ x: 4, z: 0 }]);
    askCast(field, "me", skill, "charge", null);
    run(field, STEP_MS);
    run(field, holdMs);
    askCast(field, "me", skill, "release", { x: 1, z: 0 }, false, holdMs);
    return ofKind(run(field, STEP_MS), "cast")[0];
  };

  test("Cleave, Group Heal and Arrow Rain take the size of the hold", () => {
    expect(released("warrior", "cleave", 750).size).toBe(cleaveArea(1, 750).reach);
    expect(released("mage", "groupheal", 900).size).toBe(healCircle(1, 900).radius);
    expect(released("archer", "arrowrain", 300).lasts).toBe(rainVolley(1, 300).lastsMs);
    expect(released("archer", "arrowrain", 300).lasts).toBeLessThan(rainVolley(1, 1500).lastsMs);
  });
});

describe("nothing hurts you through Pierce and a leeway after it (Daniel, 7 Dec)", () => {
  test("the window is the charge's lunge plus 250 ms, so a shorter Pierce is safe for less", () => {
    expect(PIERCE_SAFE_LEEWAY_MS).toBe(250);
    expect(pierceSafeMs(PIERCE_CHARGE_MS)).toBe(PIERCE_MS + PIERCE_SAFE_LEEWAY_MS);
    expect(pierceSafeMs(PIERCE_MIN_HOLD_MS)).toBeCloseTo(lungeMs(1.6) + PIERCE_SAFE_LEEWAY_MS, 5);
    const field = fieldFor();
    place(field, "green-snail", [{ x: 8, z: 8 }]);
    const [cast] = ofKind(releasePierce(field, 450), "cast");
    expect(field.fighters.me.safe).toEqual({ from: cast.at, until: cast.at + pierceSafeMs(450) });
  });

  test("a snail at the lunge's far edge doesn't hurt you through the lunge or the leeway, but does after", () => {
    const field = fieldFor();
    const me = field.fighters.me;
    place(field, "green-snail", [{ x: 4, z: 0.65 }]);
    const [cast] = ofKind(releasePierce(field, PIERCE_CHARGE_MS), "cast");
    expect(cast.target).toBeNull();
    const safeUntil = cast.at + pierceSafeMs(PIERCE_CHARGE_MS);
    expect(ofKind(advance(field, cast.at + PIERCE_MS + STEP_MS), "hurt")).toEqual([]);
    expect(ofKind(advance(field, safeUntil - STEP_MS), "hurt")).toEqual([]);
    expect(me.x).toBeCloseTo(PIERCE_DISTANCE, 5);
    expect(ofKind(advance(field, safeUntil + STEP_MS), "hurt")).toHaveLength(1);
  });

  test("the snail it lunges into, stopped just short of, doesn't hurt you as the lunge ends", () => {
    const field = fieldFor();
    place(field, "green-snail", [{ x: 4.5, z: 0 }]);
    const [cast] = ofKind(releasePierce(field, PIERCE_CHARGE_MS), "cast");
    expect(cast.target).toBe(100);
    expect(ofKind(advance(field, cast.at + pierceSafeMs(PIERCE_CHARGE_MS) + 500), "hurt")).toEqual([]);
  });

  test("a late report of a touch inside the window does nothing", () => {
    const field = fieldFor();
    const me = field.fighters.me;
    me.reportsTouch = true;
    const [snail] = place(field, "green-snail", [{ x: 4, z: 0.65 }]);
    const [cast] = ofKind(releasePierce(field, PIERCE_CHARGE_MS), "cast");
    advance(field, cast.at + PIERCE_MS + 2 * STEP_MS);
    me.reported = snail.id;
    expect(ofKind(run(field, STEP_MS), "hurt")).toEqual([]);
  });

  const thrown = (pierce: boolean) => {
    const field = fieldFor("forest3", 16);
    const me = field.fighters.me;
    const spec = MONSTERS.monkey.move;
    if (!spec) throw new Error("the monkey has no move");
    const [monkey] = place(field, "monkey", [{ x: -3, z: 0 }]);
    askCast(field, "me", "pierce", "charge", null);
    run(field, STEP_MS);
    run(field, PIERCE_CHARGE_MS);
    const to = { x: pierce ? 1.2 : 0, z: 0 };
    monkey.move = { kind: "throw", at: field.now + 2 * STEP_MS - MOVE_WINDUP_MS - spec.flightMs, from: { x: -3, z: 0 }, to };
    if (pierce) askCast(field, "me", "pierce", "release", { x: 1, z: 0 }, false, PIERCE_CHARGE_MS);
    else askCast(field, "me", "pierce", "cancel", null);
    const events = run(field, 2 * STEP_MS);
    expect(ofKind(events, "landed")).toHaveLength(1);
    expect(Math.hypot(me.x - to.x, me.z - to.z)).toBeLessThanOrEqual(spec.radius);
    return { hurt: ofKind(events, "hurt"), me };
  };

  test("a monkey's coconut landing on you mid-lunge does nothing, though it hurts standing still", () => {
    expect(thrown(false).hurt).toHaveLength(1);
    expect(thrown(true).hurt).toEqual([]);
  });

  test("Twin Stab and Dodge keep their own windows: Twin Stab sets no Pierce window", () => {
    const field = fieldFor("forest1", 15, "rogue", [{ id: "twinstab", level: 1 }]);
    place(field, "slime", [{ x: 8, z: 8 }]);
    askCast(field, "me", "twinstab", "charge", null);
    run(field, STEP_MS);
    run(field, 400);
    askCast(field, "me", "twinstab", "release", { x: 1, z: 0 }, false, 400);
    expect(ofKind(run(field, STEP_MS), "cast")).toHaveLength(1);
    expect(field.fighters.me.safe).toBeNull();
  });
});

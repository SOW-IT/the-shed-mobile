// The Warrior's fourth skill (docs/plains/plans/skills-layer3.md, section 4; PR 10 of the skills rework): Leap, from
// Lv. 20, with Earthquake and Guardian Leap under it and Aftershock and Last Stand under those. The room's messages to
// older phones are in plainsRoom.test.ts ("the thirteenth round").
import { describe, expect, test } from "vitest";
import { addFighter, advance, askCast, friendInTrouble, leapLanding, LEAP_BESIDE, maxHp, newField, newFighter, type Field, type FieldEvent, type MonsterKind } from "./plains";
import { canRaiseJobSkill, jobCooldownOf, jobSkillNumbers, jobSkillRow, JOB_SKILL_MAX, knownBefore, leapOf, opensAtOf, unknownTo, upgradesOf, type LearnedJobSkills } from "./plainsJobs";
import { groundAimOf } from "./plainsGroundAim";

const T0 = 1_000_000;
const THREE: LearnedJobSkills = [{ id: "heavy", level: 5 }, { id: "rush", level: 5 }, { id: "ironwall", level: 5 }];
const FAMILY = ["leap", "earthquake", "aftershock", "guardianleap", "laststand"] as const;
type Leap = (typeof FAMILY)[number];

const withLeap = (id: Leap, level = 1): LearnedJobSkills => {
  const path: Leap[] = id === "leap" ? [] : id === "earthquake" || id === "guardianleap" ? [id] : [id === "aftershock" ? "earthquake" : "guardianleap", id];
  return [...THREE, { id: "leap", level: id === "leap" ? level : JOB_SKILL_MAX }, ...path.map((p) => ({ id: p, level: p === id ? level : JOB_SKILL_MAX }))];
};
const warrior = (learned: LearnedJobSkills, level = 45, seed = 12) => {
  const field = newField("plains1", T0, seed);
  // The Plains 1 keeps open ground round (0, 0).
  addFighter(field, newFighter("me", { level, exp: 0 }, { x: 0, z: 0 }, T0, undefined, {}, [], "warrior", learned));
  return field;
};
const monsters = (field: Field, spots: { x: number; z: number; kind?: MonsterKind }[]) => {
  field.monsters = spots.map((at, n) => ({ id: 100 + n, kind: at.kind ?? "slime", x: at.x, z: at.z, heading: 0, moving: false, hp: 500_000, chasing: null, farSince: null, wanderTo: null, restUntil: Infinity, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: -Infinity }));
  field.respawns = Array.from({ length: 30 }, () => Infinity);
  field.bossAt = null;
  return field.monsters;
};
const run = (field: Field, ms: number) => advance(field, field.now + ms);
type Hit = Extract<FieldEvent, { kind: "hit" }>;
const hitsOf = (events: FieldEvent[]) => events.filter((e): e is Hit => e.kind === "hit");
/** Holds `skill`, then lets go aimed at `spot` (as an offset from the Warrior); returns the events to `ms` after. */
const leapTo = (field: Field, skill: Leap, spot: { x: number; z: number }, ms: number) => {
  askCast(field, "me", skill, "charge", null);
  run(field, 350);
  askCast(field, "me", skill, "release", spot, false, 350, spot);
  return run(field, ms);
};

describe("the Warrior's fourth skill in the tree", () => {
  test("Leap is a fourth class skill from Lv. 20, with a pair under it and one under each of those, in the thirteenth round", () => {
    expect(jobSkillRow("leap").set).toBe(13);
    for (const id of FAMILY) expect(opensAtOf(id), id).toBe(20);
    expect(upgradesOf("leap")).toEqual(["earthquake", "guardianleap"]);
    expect(upgradesOf("earthquake")).toEqual(["aftershock"]);
    expect(upgradesOf("guardianleap")).toEqual(["laststand"]);
    const some: LearnedJobSkills = [{ id: "heavy", level: 5 }, { id: "rush", level: 3 }, { id: "ironwall", level: 3 }];
    expect(canRaiseJobSkill(19, "warrior", some, "leap")).toBe(false);
    expect(canRaiseJobSkill(20, "warrior", some, "leap")).toBe(true);
    for (const id of FAMILY) expect(jobSkillNumbers(id, 1).length, id).toBeGreaterThan(0);
  });

  test("older phones are told nothing of it: it has no skill above it to go by", () => {
    for (const id of FAMILY) {
      expect(unknownTo(id, 12), id).toBe(true);
      expect(unknownTo(id, 13), id).toBe(false);
    }
    expect(knownBefore("leap", 1)).toBe("leap");
  });

  test("the plan's numbers: 4 units, 0.6 s in the air, 150% to 180%, Earthquake 230% to 260% stunning 0.8 s, Aftershock's ring 120% to 140% 0.6 s later, Guardian Leap 200% from 6 units, Last Stand 40% to 50% for 5 s", () => {
    const l = leapOf(1);
    expect([l.reach, l.airMs, l.radius, l.dazeMs, l.ring, l.guard]).toEqual([4, 600, 1.8, 0, null, null]);
    // 150% at rank 1, 180% with rank 5's 10% on top. The upgrades carry that 10% at every rank, as Shadow Clone's do.
    expect([leapOf(1).share, leapOf(JOB_SKILL_MAX).share]).toEqual([1.5, 1.98]);
    expect([leapOf(1, "earthquake").share, leapOf(JOB_SKILL_MAX, "earthquake").share, leapOf(1, "earthquake").dazeMs, leapOf(1, "earthquake").radius]).toEqual([2.53, 2.86, 800, 2.4]);
    expect(leapOf(1, "aftershock").ring).toEqual({ share: 1.32, radius: 3.2, afterMs: 600 });
    expect(leapOf(JOB_SKILL_MAX, "aftershock").ring?.share).toBe(1.54);
    expect(leapOf(1, "guardianleap").share).toBe(2.2);
    expect(leapOf(JOB_SKILL_MAX, "laststand").guard?.cut).toBe(0.5);
    expect(leapOf(1, "guardianleap").guard).toEqual({ reach: 6, tauntRadius: 3, tauntMs: 4000, cut: 0, wallMs: 0 });
    expect(leapOf(1, "laststand").guard).toEqual({ reach: 6, tauntRadius: 3, tauntMs: 4000, cut: 0.4, wallMs: 5000 });
    for (const id of FAMILY) expect(groundAimOf(id, 1)?.reach, id).toBe(4);
    expect([jobCooldownOf("leap", 1), jobCooldownOf("earthquake", 1), jobCooldownOf("guardianleap", 1)]).toEqual([13000, 9900, 11700]);
    expect(jobCooldownOf("leap", JOB_SKILL_MAX)).toBe(11700);
  });
});

describe("Leap in the room", () => {
  test("it carries the Warrior to the aimed spot in 0.6 s, unhurt, and lands on every monster within its ring", () => {
    const field = warrior(withLeap("leap"));
    const [near, edge, far] = monsters(field, [
      { x: 0.5, z: 3.5 },
      { x: 0, z: 3 + 1.7 },
      { x: 0, z: 3 + 3 },
    ]);
    const events = leapTo(field, "leap", { x: 0, z: 3 }, 150);
    const me = field.fighters.me;
    expect(me.z).toBeGreaterThan(0);
    expect(me.z).toBeLessThan(3);
    expect(hitsOf(events)).toEqual([]);
    const landed = run(field, 550);
    expect(Math.hypot(me.x, me.z - 3)).toBeLessThan(0.05);
    const hits = hitsOf(landed).filter((e) => e.skill === "leap");
    expect(hits.map((e) => e.monster).sort()).toEqual([near.id, edge.id].sort());
    expect(hits.some((e) => e.monster === far.id)).toBe(false);
  });

  test("locked on, it leaps onto the monster wherever the stick points", () => {
    const field = warrior(withLeap("leap"));
    const [target] = monsters(field, [{ x: -2.5, z: 2 }]);
    field.fighters.me.lockedOn = target.id;
    const cast = leapTo(field, "leap", { x: 0, z: 4 }, 100).find((e) => e.kind === "cast" && e.skill === "leap");
    const to = cast?.kind === "cast" ? cast.to : undefined;
    // On the slime, which has crept toward the Warrior while they held it, not 4 units up the stick.
    expect(Math.hypot((to?.x ?? 0) - target.x, (to?.z ?? 0) - target.z)).toBeLessThan(0.5);
    expect(to?.x ?? 0).toBeLessThan(-2);
  });

  test("Earthquake stuns what it lands on, and a boss not", () => {
    const field = warrior(withLeap("earthquake"));
    const [slime, boss] = monsters(field, [
      { x: 0, z: 3.5 },
      { x: 1, z: 3, kind: "giant-snail" },
    ]);
    leapTo(field, "earthquake", { x: 0, z: 3 }, 700);
    expect(slime.dazedUntil ?? 0).toBeGreaterThan(field.now);
    expect(boss.dazedUntil ?? 0).toBeLessThanOrEqual(field.now);
  });

  test("Aftershock's landing stuns its monsters where they stand, and a second, wider ring 0.6 s later hits and knocks them back, once", () => {
    const field = warrior(withLeap("aftershock"));
    const [inner, outer] = monsters(field, [
      { x: 0, z: 4.5 },
      { x: 0, z: 3 + 3 },
    ]);
    const first = leapTo(field, "aftershock", { x: 0, z: 3 }, 700);
    expect(hitsOf(first).filter((e) => e.skill === "aftershock").map((e) => e.monster)).toEqual([inner.id]);
    expect(field.fighters.me.quake).not.toBeNull();
    expect(Math.abs(inner.z - 4.5)).toBeLessThan(0.05);
    const second = run(field, 800);
    const ring = hitsOf(second).filter((e) => e.skill === "aftershock");
    expect(ring.map((e) => e.monster).sort()).toEqual([inner.id, outer.id].sort());
    expect(field.fighters.me.quake).toBeNull();
    expect(hitsOf(run(field, 1000)).filter((e) => e.skill === "aftershock")).toEqual([]);
  });

  test("a monster can't hurt the Warrior in the air", () => {
    const field = warrior(withLeap("leap"));
    monsters(field, [{ x: 0, z: 1.2, kind: "boar" }]);
    const me = field.fighters.me;
    const hp = me.hp;
    askCast(field, "me", "leap", "charge", null);
    run(field, 350);
    const before = me.hp;
    askCast(field, "me", "leap", "release", { x: 0, z: 3 }, false, 350, { x: 0, z: 3 });
    const air = run(field, 550);
    expect(air.filter((e) => e.kind === "hurt" && e.fighter === "me")).toEqual([]);
    expect(me.hp).toBe(before);
    expect(hp).toBeGreaterThan(0);
  });
});

describe("Guardian Leap and Last Stand", () => {
  const party = (skill: Leap, friendHp: (top: number) => number, friendAt = { x: 2, z: 4 }) => {
    const field = warrior(withLeap(skill));
    addFighter(field, newFighter("friend", { level: 30, exp: 0 }, friendAt, T0, undefined, {}, [], "mage", []));
    addFighter(field, newFighter("stranger", { level: 30, exp: 0 }, { x: -2, z: 4 }, T0, undefined, {}, [], "mage", []));
    const view = { id: "p1", leader: "me", members: ["me", "friend"] };
    field.fighters.me.party = view;
    field.fighters.friend.party = view;
    field.fighters.friend.hp = friendHp(maxHp(30, "mage"));
    field.fighters.stranger.hp = 1;
    return field;
  };

  test("it leaps to the party member in most trouble within 6, beside them, whatever the aim, and not to a stranger", () => {
    const field = party("guardianleap", (top) => Math.round(top / 2));
    leapTo(field, "guardianleap", { x: 0, z: -3 }, 700);
    const me = field.fighters.me;
    const friend = field.fighters.friend;
    expect(Math.hypot(me.x - friend.x, me.z - friend.z)).toBeCloseTo(LEAP_BESIDE, 1);
  });

  test("monsters within 3 of the friend turn on the Warrior for 4 s", () => {
    const field = party("guardianleap", (top) => Math.round(top / 2));
    const [round, away] = monsters(field, [
      { x: 2, z: 6 },
      { x: 2, z: 9 },
    ]);
    round.chasing = "friend";
    away.chasing = "friend";
    leapTo(field, "guardianleap", { x: 0, z: -3 }, 700);
    expect(round.chasing).toBe("me");
    expect(round.taunt?.fighter).toBe("me");
    expect(round.taunt?.until ?? 0).toBeGreaterThan(field.now + 3000);
    expect(away.chasing).toBe("friend");
  });

  test("with no one hurt, or no party, it lands where aimed", () => {
    const field = party("guardianleap", (top) => top);
    leapTo(field, "guardianleap", { x: 0, z: -3 }, 700);
    expect(Math.hypot(field.fighters.me.x, field.fighters.me.z + 3)).toBeLessThan(0.05);
    expect(friendInTrouble({ x: 0, z: 0, id: "me" }, [{ id: "a", x: 1, z: 0, hp: 1, level: 30 }], 6)).toBeNull();
  });

  test("Last Stand guards the friend 40% for 5 s and steadies the Warrior as long; a bigger guard of theirs stays", () => {
    const field = party("laststand", (top) => Math.round(top / 2));
    leapTo(field, "laststand", { x: 0, z: -3 }, 700);
    const friend = field.fighters.friend;
    expect(friend.wall?.cut).toBe(0.4);
    expect((friend.wall?.until ?? 0) - field.now).toBeGreaterThan(4000);
    expect((field.fighters.me.steadyUntil ?? 0) - field.now).toBeGreaterThan(4000);

    const guarded = party("laststand", (top) => Math.round(top / 2));
    guarded.fighters.friend.wall = { until: guarded.now + 60_000, cut: 0.6 };
    leapTo(guarded, "laststand", { x: 0, z: -3 }, 700);
    expect(guarded.fighters.friend.wall?.cut).toBe(0.6);
  });

  test("the friend picked: the smallest share of HP left, nearer on a tie, never past 6", () => {
    const me = { id: "me", x: 0, z: 0, party: "p" };
    const top = maxHp(30, "mage");
    const a = { id: "a", x: 3, z: 0, hp: Math.round(top / 2), level: 30, job: "mage" as const, party: "p" };
    const b = { id: "b", x: 1, z: 0, hp: Math.round(top / 2), level: 30, job: "mage" as const, party: "p" };
    const c = { id: "c", x: 7, z: 0, hp: 1, level: 30, job: "mage" as const, party: "p" };
    const d = { id: "d", x: 2, z: 0, hp: Math.round(top / 4), level: 30, job: "mage" as const, party: "p", dead: true };
    expect(friendInTrouble(me, [a, b, c, d], 6)?.id).toBe("b");
    expect(friendInTrouble(me, [a, { ...b, hp: top }], 6)?.id).toBe("a");
  });

  test("the landing: beside the friend on the Warrior's side, or on the aim; none when it goes nowhere", () => {
    const beside = leapLanding({ x: 0, z: 0 }, { x: 0, z: 4 }, { x: 3, z: 4 }, 600, "plains1");
    expect(beside.to.x).toBeCloseTo(3 - (3 / 5) * LEAP_BESIDE, 6);
    expect(beside.to.z).toBeCloseTo(4 - (4 / 5) * LEAP_BESIDE, 6);
    expect(leapLanding({ x: 0, z: 0 }, { x: 0, z: 4 }, null, 600, "plains1").to).toEqual({ x: 0, z: 4 });
    expect(leapLanding({ x: 0, z: 0 }, { x: 0, z: 4 }, { x: 0.3, z: 0 }, 600, "plains1")).toEqual({ to: { x: 0, z: 0 }, push: null });
  });
});

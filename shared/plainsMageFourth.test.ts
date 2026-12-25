// The Mage's fourth skill (docs/plains/plans/skills-layer3.md, section 4; PR 7 of the skills rework): Arcane Orb, from
// Lv. 20, with Meteor Orb and Orb Explosion under it and Meteor Shower and Chain Reaction under those. The room's
// messages to older phones are in plainsRoom.test.ts ("the tenth round").
import { describe, expect, test } from "vitest";
import { addFighter, advance, askCast, GIANT_BULL_KIND, newField, newFighter, STEP_MS, type Field, type FieldEvent, type MonsterKind } from "./plains";
import { aimsCircle, groundAimOf } from "./plainsGroundAim";
import {
  canRaiseJobSkill,
  jobCooldownOf,
  jobPointsToSpend,
  jobSkillRow,
  JOB_SKILL_MAX,
  jobSlotsOf,
  knownBefore,
  opensAtOf,
  orbOf,
  skillLineDps,
  starfall,
  unknownTo,
  UPGRADE_SET,
  upgradesOf,
  type JobSkillId,
  type LearnedJobSkills,
} from "./plainsJobs";

const T0 = 1_000_000;
const THREE: LearnedJobSkills = [{ id: "twinclaw", level: 5 }, { id: "blink", level: 5 }, { id: "groupheal", level: 5 }];
const FAMILY = ["arcaneorb", "meteororb", "orbexplosion", "meteorshower", "chainreaction"] as const;

const mage = (learned: LearnedJobSkills, level = 45, field = newField("plains1", T0, 11)) => {
  // The Plains 1 keeps open ground round (0, 0).
  addFighter(field, newFighter("me", { level, exp: 0 }, { x: 0, z: 0 }, T0, undefined, {}, [], "mage", learned));
  return field;
};
const monsters = (field: Field, spots: { x: number; z: number; hp?: number; kind?: MonsterKind; bornAt?: number }[]) => {
  field.monsters = spots.map((at, n) => ({ id: 100 + n, kind: at.kind ?? "slime", x: at.x, z: at.z, heading: 0, moving: false, hp: at.hp ?? 50_000, chasing: null, farSince: null, wanderTo: null, restUntil: Infinity, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: at.bornAt ?? -Infinity }));
  field.respawns = Array.from({ length: 30 }, () => Infinity);
  field.bossAt = null;
  return field.monsters;
};
const run = (field: Field, ms: number) => advance(field, field.now + ms);
const hits = (events: FieldEvent[], skill: JobSkillId) => events.filter((e): e is Extract<FieldEvent, { kind: "hit" }> => e.kind === "hit" && e.skill === skill);
const withOrb = (id: JobSkillId, level = 1): LearnedJobSkills => {
  const path: JobSkillId[] = id === "arcaneorb" ? [] : id === "meteororb" || id === "orbexplosion" ? [id] : [id === "meteorshower" ? "meteororb" : "orbexplosion", id];
  return [...THREE, { id: "arcaneorb", level: id === "arcaneorb" ? level : JOB_SKILL_MAX }, ...path.map((p) => ({ id: p, level: p === id ? level : JOB_SKILL_MAX }))];
};

describe("the Mage's fourth skill in the tree", () => {
  test("Arcane Orb is a fourth class skill from Lv. 20, with a pair under it and one under each of those, in the tenth round", () => {
    expect(jobSkillRow("arcaneorb").set).toBe(10);
    expect(UPGRADE_SET).toBeGreaterThanOrEqual(10);
    expect(upgradesOf("arcaneorb")).toEqual(["meteororb", "orbexplosion"]);
    expect(upgradesOf("meteororb")).toEqual(["meteorshower"]);
    expect(upgradesOf("orbexplosion")).toEqual(["chainreaction"]);
    for (const id of FAMILY) expect([id, opensAtOf(id), jobSkillRow(id).set]).toEqual([id, 20, 10]);
    expect(opensAtOf("twinclaw")).toBe(0);
  });

  test("it can't be learned before Lv. 20, even with points; from Lv. 20 it takes the fourth ring", () => {
    // 11 points spent: a Lv. 19 has 12, a Lv. 20 13.
    const some: LearnedJobSkills = [{ id: "twinclaw", level: 5 }, { id: "blink", level: 3 }, { id: "groupheal", level: 3 }];
    expect(canRaiseJobSkill(19, "mage", some, "arcaneorb")).toBe(false);
    expect(canRaiseJobSkill(20, "mage", some, "arcaneorb")).toBe(true);
    // Its path's 20 ranks are counted among those a point could buy: 80 for the whole tree, so all 68 points less the 15 spent.
    expect(jobPointsToSpend(75, "mage", THREE)).toBe(53);
    expect(jobSlotsOf([...THREE, { id: "arcaneorb", level: 1 }])).toEqual(["twinclaw", "blink", "groupheal", "arcaneorb"]);
  });

  test("older phones are told nothing of it: it has no skill above it to go by", () => {
    for (const id of FAMILY) {
      expect(unknownTo(id, 9), id).toBe(true);
      expect(unknownTo(id, 10), id).toBe(false);
    }
    expect(unknownTo("starfall", 1)).toBe(false);
    expect(knownBefore("arcaneorb", 1)).toBe("arcaneorb");
  });

  test("each layer beats the one above it at rank 1, the upgrades Arcane Orb at rank 5, the layer 3s their upgrade at rank 5", () => {
    const dps = (id: JobSkillId, rank: number) => skillLineDps("mage", id, rank).dps;
    for (const [low, high] of [["arcaneorb", "meteororb"], ["arcaneorb", "orbexplosion"], ["meteororb", "meteorshower"], ["orbexplosion", "chainreaction"]] as const) expect(dps(high, 1), `${high} over ${low}`).toBeGreaterThan(dps(low, 5));
    // The plan's 11 s, and 10 s at the top (9.9 with the top rank's 10% off); every skill under it 9 s.
    expect([jobCooldownOf("arcaneorb", 1), jobCooldownOf("arcaneorb", 5)]).toEqual([11_000, 9_900]);
    for (const id of FAMILY.slice(1)) expect([id, jobCooldownOf(id, 1)]).toEqual([id, 9_000]);
  });
});

describe("the orb", () => {
  test("rolls 5 units at 4 a second and hits each monster it passes three times, 200 ms apart", () => {
    const field = mage(withOrb("arcaneorb"));
    monsters(field, [{ x: 0, z: 2 }, { x: 0.5, z: 4 }, { x: 0, z: 7 }, { x: 3, z: 2 }]);
    askCast(field, "me", "arcaneorb", "cast", null);
    const events = run(field, 2000);
    const orb = orbOf(1);
    expect([orb.length, orb.speed, orb.hits, orb.gapMs]).toEqual([5, 4, 3, 200]);
    const byMonster = (id: number) => hits(events, "arcaneorb").filter((e) => e.monster === id).length;
    // On its path, both; past its end and off to the side, neither.
    expect([byMonster(100), byMonster(101), byMonster(102), byMonster(103)]).toEqual([3, 3, 0, 0]);
    expect(field.fighters.me.orb).toBeNull();
  });

  test("the cast tells phones where it rolls to and how wide it is", () => {
    const field = mage(withOrb("arcaneorb"));
    monsters(field, []);
    askCast(field, "me", "arcaneorb", "cast", null);
    const cast = run(field, STEP_MS).find((e) => e.kind === "cast" && e.skill === "arcaneorb");
    expect(cast?.kind === "cast" ? [cast.to?.x, cast.to?.z, cast.size] : null).toEqual([0, 5, 0.9]);
  });

  test("Orb Explosion: each monster touched bursts, hurting all round it, itself too", () => {
    const field = mage(withOrb("orbexplosion"));
    monsters(field, [{ x: 0, z: 2 }, { x: 1.3, z: 2 }]);
    askCast(field, "me", "arcaneorb", "cast", null);
    const events = run(field, 2000);
    // The first is touched and bursts; the burst reaches the second, 1.3 off the path and past the orb's touch (0.9).
    expect(hits(events, "orbexplosion").filter((e) => e.monster === 100)).toHaveLength(4);
    expect(hits(events, "orbexplosion").filter((e) => e.monster === 101)).toHaveLength(1);
    expect(hits(events, "orbexplosion").filter((e) => e.burst !== undefined).map((e) => e.monster)).toEqual([100]);
  });

  test("Chain Reaction: a monster a burst kills bursts again, once", () => {
    const field = mage(withOrb("chainreaction"));
    // The second dies to the first's burst and bursts on the third, which the orb never touches.
    monsters(field, [{ x: 0, z: 2 }, { x: 1.4, z: 2, hp: 1 }, { x: 2.7, z: 2 }]);
    askCast(field, "me", "arcaneorb", "cast", null);
    const events = run(field, 2000);
    expect(hits(events, "chainreaction").filter((e) => e.monster === 102)).toHaveLength(1);
    expect(field.monsters.some((m) => m.id === 101)).toBe(false);
  });
});

describe("the meteors", () => {
  test("both are aimed on the ground as Falling Star and Starfall are: the phone draws the aim and sends its spot", () => {
    for (const id of ["meteororb", "meteorshower"] as const) {
      expect(aimsCircle(id), id).toBe(true);
      expect(groundAimOf(id, 1), id).toEqual({ ...groundAimOf("fallingstar", 1), reach: 6 });
    }
  });

  test("Meteor Orb: a held aim, one star 2 units wide on the spot, 600 ms after the release", () => {
    const field = mage(withOrb("meteororb"));
    monsters(field, [{ x: 0, z: 4 }, { x: 0, z: 5.5 }, { x: 0, z: 7 }]);
    askCast(field, "me", "arcaneorb", "charge", null);
    run(field, 300);
    askCast(field, "me", "arcaneorb", "release", null, false, 300, { x: 0, z: 5 });
    const early = run(field, 400);
    expect(hits(early, "meteororb")).toHaveLength(0);
    const events = run(field, 600);
    expect(hits(events, "meteororb").map((e) => e.monster).sort()).toEqual([100, 101, 102]);
  });

  test("Meteor Shower: three stars along the aim, 300 ms apart, and a monster on the spot takes all three, a boss too", () => {
    // Its marks are a unit apart and its push is small, so the first two stars don't throw a free monster out of the
    // third's reach (Fable on #1025: at Starfall's step a monster just past the spot took two).
    for (const [kind, past] of [["slime", 0], ["slime", 0.3], ["slime", -0.3], ["bull", 0.3], [GIANT_BULL_KIND, 0.3]] as const) {
      const field = mage(withOrb("meteorshower"));
      monsters(field, [{ x: 0, z: 5 + past, kind, hp: 500_000 }]);
      askCast(field, "me", "arcaneorb", "charge", null);
      run(field, 300);
      askCast(field, "me", "arcaneorb", "release", null, false, 300, { x: 0, z: 5 });
      const fell = hits(run(field, 2000), "meteorshower");
      expect(fell.map((e) => e.at - fell[0].at), `${kind} ${past} past the spot`).toEqual([0, 300, 600]);
    }
    expect(starfall(1, "meteorshower").step).toBe(1);
  });
});

describe("the orb and the meteors beside the rest (Fable on #1025)", () => {
  test("a Meteor Orb and a Warp's wormhole cast one after the other both land: each has its own volley", () => {
    const learned: LearnedJobSkills = [{ id: "twinclaw", level: 5 }, { id: "blink", level: 5 }, { id: "warp", level: 5 }, { id: "groupheal", level: 5 }, { id: "arcaneorb", level: 5 }, { id: "meteororb", level: 5 }];
    for (const warpFirst of [true, false]) {
      const field = mage(learned);
      monsters(field, [{ x: 0, z: 0.5 }, { x: 0, z: 5 }]);
      const meteor = () => {
        askCast(field, "me", "arcaneorb", "charge", null);
        run(field, 300);
        askCast(field, "me", "arcaneorb", "release", null, false, 300, { x: 0, z: 5 });
      };
      const events: FieldEvent[] = [];
      if (warpFirst) {
        askCast(field, "me", "blink", "cast", null);
        events.push(...run(field, STEP_MS));
        meteor();
      } else {
        meteor();
        askCast(field, "me", "blink", "cast", null);
      }
      events.push(...run(field, 3000));
      expect(hits(events, "meteororb").length, `warp first: ${warpFirst}`).toBeGreaterThan(0);
      expect(hits(events, "warp").length, `warp first: ${warpFirst}`).toBeGreaterThan(1);
    }
  });

  test("the orb keeps a hand-picked lock where it is, as a rain does", () => {
    const field = mage(withOrb("arcaneorb"));
    // Locked on one straight ahead, past the orb's 5 units and within lock range (8): the orb rolls at it and hits the one on the way, which is
    // past the Mage's basic reach (4.5), so no swing of theirs moves the lock either.
    monsters(field, [{ x: 0, z: 4.8 }, { x: 0, z: 7 }]);
    field.fighters.me.lockedOn = 101;
    askCast(field, "me", "arcaneorb", "cast", null);
    expect(hits(run(field, 2000), "arcaneorb").filter((e) => e.monster === 100)).toHaveLength(3);
    expect(field.fighters.me.lockedOn).toBe(101);
  });

  test("a monster a burst kills bursts once, and the orb rolling on to it later doesn't burst it again", () => {
    const field = mage(withOrb("chainreaction"));
    // The first's burst kills the second, on the orb's path further on; the second's chain burst reaches the third.
    monsters(field, [{ x: 0, z: 1.5 }, { x: 0, z: 2.8, hp: 1 }, { x: 1.2, z: 3.4 }]);
    askCast(field, "me", "arcaneorb", "cast", null);
    const events = run(field, 2000);
    // The second dies to the first hit it takes, and is gone: its own burst's ring rides on the hit it lands on the third,
    // drawn where the second fell (CodeRabbit on #1025).
    expect(hits(events, "chainreaction").filter((e) => e.monster === 101)).toHaveLength(1);
    expect(hits(events, "chainreaction").filter((e) => e.monster === 102)).toHaveLength(1);
    const rings = hits(events, "chainreaction").filter((e) => e.burst !== undefined);
    expect(rings.map((e) => e.burstFrom)).toEqual([undefined, { x: 0, z: 2.8 }]);
  });

  test("the orb passes a monster still rising from the ground without touching it", () => {
    const field = mage(withOrb("orbexplosion"));
    monsters(field, [{ x: 0, z: 2, bornAt: T0 }]);
    askCast(field, "me", "arcaneorb", "cast", null);
    expect(hits(run(field, 2000), "orbexplosion")).toHaveLength(0);
  });

  test("an orb and a meteor already on their way land while their Mage is away; nothing new is cast (CodeRabbit on #1025)", () => {
    const field = mage(withOrb("orbexplosion"));
    monsters(field, [{ x: 0, z: 3 }]);
    askCast(field, "me", "arcaneorb", "cast", null);
    run(field, STEP_MS);
    field.fighters.me.away = true;
    expect(hits(run(field, 2000), "orbexplosion")).toHaveLength(4);
  });
});

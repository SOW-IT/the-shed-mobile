import "../test/openForest";
// The rest of the Mage's upgrades (Daniel, 8 Dec 2026; docs/plains/DESIGN.md
// "Plan: upgrades"): Warp and Nova Step from Blink, Sanctuary and Guardian
// Light from Group Heal. The tree, choosing and saving are in
// plainsUpgrades.test.ts, with Triple Claw and Fireball.
import { describe, expect, test } from "vitest";
import { addFighter, advance, askCast, BUMP_GUARD_MS, jobSkillRoll, maxHp, MONSTERS, dragFor, needsTarget, newField, newFighter, pullFor, slideStep, shieldLeft, STEP_MS, type Field, type FieldEvent, type Monster, type MonsterKind } from "./plains";
import { defenceOf, hitTaken } from "./plainsGear";
import { groundAimOf, isGroundAimed, stickGroundAim } from "./plainsGroundAim";
import {
  castAs,
  guardianLight,
  healCircle,
  isBlinkSkill,
  isChargeSkill,
  jobCooldownOf,
  jobDamageShare,
  jobDistance,
  jobRadius,
  jobSafeMs,
  jobSkillNumbers,
  jobSkillRow,
  JOB_SKILL_IDS,
  JOB_SKILL_TABLE,
  knownBefore,
  MAGE_BLINK_SHORTER,
  safeSeconds,
  sanctuaryCircle,
  SANCTUARY_MS,
  skillsOfJob,
  sustainedDps,
  UPGRADE_SET,
  upgradeFrom,
  upgradesOf,
  wormhole,
  type JobSkillId,
  type LearnedJobSkills,
} from "./plainsJobs";

const T0 = 1_000_000;
/** Within float noise of `n`: a spot a move lands on comes out 3.538900000000001. */
const about = (n: number, digits = 9) => expect.closeTo(n, digits) as number;
const BLINK: LearnedJobSkills = [{ id: "blink", level: 5 }];
const taking = (id: JobSkillId, level = 1): LearnedJobSkills => [{ id: upgradeFrom(id) ?? id, level: 5 }, { id, level }];

const mage = (learned: LearnedJobSkills, level = 20) => {
  const field = newField("forest1", T0, 11);
  addFighter(field, newFighter("me", { level, exp: 0 }, { x: 0, z: 0 }, T0, undefined, {}, [], "mage", learned));
  return field;
};

const friend = (field: Field, id: string, at: { x: number; z: number }, hp: number) => {
  addFighter(field, newFighter(id, { level: 20, exp: 0 }, at, T0));
  field.fighters[id].hp = hp;
  return field.fighters[id];
};

const monsters = (field: Field, spots: { x: number; z: number }[], kind: MonsterKind = "slime", patch: Partial<Monster> = {}) => {
  field.monsters = spots.map((at, n) => ({ id: 100 + n, kind, x: at.x, z: at.z, heading: 0, moving: false, hp: 5000, chasing: null, farSince: null, wanderTo: null, restUntil: Infinity, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: -Infinity, ...patch }));
  field.respawns = Array.from({ length: 30 }, () => Infinity);
  field.bossAt = null;
  return field.monsters;
};

const run = (field: Field, ms: number) => advance(field, field.now + ms);
const ofKind = <K extends FieldEvent["kind"]>(events: FieldEvent[], kind: K) => events.filter((e): e is Extract<FieldEvent, { kind: K }> => e.kind === kind);
const gap = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
/** Facing +z (heading 0), a press with the stick at rest. */
const press = (field: Field, skill: JobSkillId) => askCast(field, "me", skill, "cast", null);
const holdAndLetGo = (field: Field, skill: JobSkillId, spot?: { x: number; z: number }) => {
  askCast(field, "me", skill, "charge", null);
  const charged = run(field, 350);
  askCast(field, "me", skill, "release", null, false, 350, spot);
  return [...charged, ...run(field, STEP_MS)];
};

describe("which skills are the Mage's upgrades", () => {
  test("every Mage skill opens a pair (the other classes': their own tests)", () => {
    expect(upgradesOf("twinclaw")).toEqual(["tripleclaw", "fireball"]);
    expect(upgradesOf("blink")).toEqual(["warp", "novastep"]);
    expect(upgradesOf("groupheal")).toEqual(["sanctuary", "guardianlight"]);
    expect(skillsOfJob("mage")).toEqual(["twinclaw", "blink", "groupheal", "arcaneorb"]);
    expect(upgradesOf("arcaneorb")).toEqual(["meteororb", "orbexplosion"]);
  });

  test("Blink's upgrades are blinks; Sanctuary is held and aimed, Guardian Light a single press", () => {
    expect((["blink", "warp", "novastep"] as const).map(isBlinkSkill)).toEqual([true, true, true]);
    expect((["dodge", "dash", "sanctuary", "twinclaw"] as const).map(isBlinkSkill)).toEqual([false, false, false, false]);
    expect((["groupheal", "sanctuary", "guardianlight", "warp", "novastep"] as const).map(isChargeSkill)).toEqual([true, true, false, false, false]);
    expect((["warp", "novastep", "sanctuary", "guardianlight"] as const).map(needsTarget)).toEqual([false, false, false, false]);
  });

  test("they came in a second round: a phone on the first build with upgrades knows them by the skill they come from", () => {
    expect(UPGRADE_SET).toBeGreaterThanOrEqual(2);
    for (const id of ["warp", "novastep"] as const) {
      expect(knownBefore(id)).toBe("blink");
      expect(knownBefore(id, 1)).toBe("blink");
      expect(knownBefore(id, 2)).toBe(id);
    }
    for (const id of ["sanctuary", "guardianlight"] as const) {
      expect(knownBefore(id, 1)).toBe("groupheal");
      expect(knownBefore(id, UPGRADE_SET)).toBe(id);
    }
    // The first pair is known from round 1 on, and a class skill by any phone.
    expect(knownBefore("fireball", 1)).toBe("fireball");
    expect(knownBefore("fireball", 0)).toBe("twinclaw");
    expect(knownBefore("blink", 0)).toBe("blink");
    expect(knownBefore("dash", 0)).toBe("dash");
    expect(castAs({ jobSkills: taking("warp") }, "blink")).toBe("warp");
    expect(castAs({ jobSkills: taking("guardianlight") }, "groupheal")).toBe("guardianlight");
  });
});

describe("the numbers Daniel decided (8 Dec; rank 1 are his, written in the old ranks 1 to 10)", () => {
  // Since 17 Dec ranks go to 5: rank r reads old rank 2r, and an upgrade carries its skill's top-rank 10% more and 10% shorter cooldown at every rank.
  test("Warp: 3.54 units and 6 pulses of 12% in 1.67 units at rank 1 (old rank 2), to 3.85 units and 6 of 22% in 2.2 at rank 5, at Blink's rank-5 cooldown (Daniel's 5.0 units, 10% in 1.6; its distance 70% of that since 20 Dec)", () => {
    expect(JOB_SKILL_TABLE.warp.distance).toEqual([3.5, 0.03892]);
    expect(JOB_SKILL_TABLE.warp.damage[0]).toBe(0.1);
    expect(JOB_SKILL_TABLE.warp.radius[0]).toBe(1.6);
    expect(jobDistance("warp", 1)).toBe(3.5389);
    expect(jobDistance("warp", 5)).toBeCloseTo(3.85, 3);
    expect(wormhole(1)).toMatchObject({ ticks: 6, share: 0.1222, radius: 1.6667, firstMs: 300, everyMs: 400, lastsMs: 2300 });
    expect(wormhole(5).share).toBeCloseTo(0.22, 9);
    expect(wormhole(5).radius).toBeCloseTo(2.2, 3);
    for (let rank = 1; rank <= 5; rank++) expect(jobCooldownOf("warp", rank)).toBe(jobCooldownOf("blink", 5));
    expect(jobSkillNumbers("warp", 1)).toBe("3.5 units, a wormhole of 6 pulses of 12% damage in 1.7 units, 6.2 s cooldown");
    expect(jobSkillNumbers("warp", 5)).toBe("3.9 units, a wormhole of 6 pulses of 22% damage in 2.2 units, 6.2 s cooldown");
  });

  test("Nova Step: 3.54 units, 176% within 1.56 units and 0.43 s untouchable at rank 1, to 3.85 units, 264% within 2.0 and 0.7 s (Daniel's 150% within 1.5, 0.4 s; its distance 70% since 20 Dec)", () => {
    expect(JOB_SKILL_TABLE.novastep.damage).toEqual([1.5, 0.1]);
    expect(JOB_SKILL_TABLE.novastep.safeMs).toEqual([400, 33.3333]);
    expect(jobDistance("novastep", 1)).toBe(3.5389);
    expect(jobDistance("novastep", 5)).toBeCloseTo(3.85, 3);
    expect(jobDamageShare("novastep", 1)).toBe(1.76);
    expect(jobDamageShare("novastep", 5)).toBeCloseTo(2.64, 9);
    expect(jobRadius("novastep", 1)).toBe(1.5556);
    expect(jobRadius("novastep", 5)).toBeCloseTo(2, 3);
    expect(jobSafeMs("novastep", 1)).toBe(433.3333);
    expect(jobSafeMs("novastep", 5)).toBeCloseTo(700, 2);
    expect([1, 2, 3, 4, 5].map((rank) => safeSeconds("novastep", rank))).toEqual([0.43, 0.5, 0.57, 0.63, 0.7]);
    for (let rank = 1; rank <= 5; rank++) expect(jobCooldownOf("novastep", rank)).toBe(jobCooldownOf("blink", 5));
    expect(jobSkillNumbers("novastep", 1)).toBe("3.5 units, 176% damage in 1.6 units where you land, 0.43 s untouchable, 6.2 s cooldown");
    expect(jobSkillNumbers("novastep", 5)).toBe("3.9 units, 264% damage in 2.0 units where you land, 0.7 s untouchable, 6.2 s cooldown");
    // The skills that give no safe moment say so.
    expect(jobSafeMs("blink", 5)).toBe(0);
    expect(jobSafeMs("dodge", 1)).toBe(410);
  });

  // Old rank 10 was 20 and 40 in the plan: 24 and 48 is what the balance rule below needed ("about twice as long").
  test("Sanctuary: you 15 and others 30 a second for 6 s in 3.47 units at rank 1, up to 4.5 away, to 26 and 52 in 4.0 at rank 5 (Daniel's 12 and 24 in 3.4)", () => {
    expect(JOB_SKILL_TABLE.sanctuary.heal).toEqual([12, 1.3333]);
    expect(JOB_SKILL_TABLE.sanctuary.radius[0]).toBe(3.4);
    expect(sanctuaryCircle(1)).toMatchObject({ amount: 15, others: 30, radius: 3.4667, ticks: 6, firstMs: 500, everyMs: 1000, lastsMs: 6000 });
    expect(sanctuaryCircle(5)).toMatchObject({ amount: 26, others: 52, ticks: 6 });
    expect(sanctuaryCircle(5).radius).toBeCloseTo(4, 3);
    expect(SANCTUARY_MS).toBe(6000);
    // Every heal lands while the circle is there.
    expect(sanctuaryCircle(1).firstMs + 5 * sanctuaryCircle(1).everyMs).toBeLessThan(SANCTUARY_MS);
    for (let rank = 1; rank <= 5; rank++) {
      expect(jobCooldownOf("sanctuary", rank)).toBe(jobCooldownOf("groupheal", 5));
      if (rank > 1) expect(sanctuaryCircle(rank).amount).toBeGreaterThanOrEqual(sanctuaryCircle(rank - 1).amount);
    }
    expect(jobSkillNumbers("sanctuary", 1)).toBe("Heals you 15 HP and others 30 HP a second for 6 s in 3.5 units, up to 4.5 units away, 12.3 s cooldown");
    expect(jobSkillNumbers("sanctuary", 5)).toBe("Heals you 26 HP and others 52 HP a second for 6 s in 4.0 units, up to 4.5 units away, 12.3 s cooldown");
  });

  test("Guardian Light: you 66 and others 132 with a 26 HP shield for 5 s at rank 1, to 101 and 202 with 55 HP at rank 5 (Daniel's 56 and 112 with 20 HP)", () => {
    expect(JOB_SKILL_TABLE.guardianlight.heal).toEqual([56, 4]);
    expect(JOB_SKILL_TABLE.guardianlight.shield).toEqual([20, 3.3333]);
    expect(guardianLight(1)).toEqual({ radius: 3.4, amount: 66, others: 132, shield: 26, shieldMs: 5000 });
    expect(guardianLight(5)).toEqual({ radius: 3.4, amount: 101, others: 202, shield: 55, shieldMs: 5000 });
    for (let rank = 1; rank <= 5; rank++) expect(jobCooldownOf("guardianlight", rank)).toBe(jobCooldownOf("groupheal", 5));
    expect(jobSkillNumbers("guardianlight", 1)).toBe("Heals you 66 HP and others 132 HP in 3.4 units, with a 26 HP shield for 5 s, 12.3 s cooldown");
    expect(jobSkillNumbers("guardianlight", 5)).toBe("Heals you 101 HP and others 202 HP in 3.4 units, with a 55 HP shield for 5 s, 12.3 s cooldown");
  });

  test("Sanctuary is aimed by the stick alone, and lands on you with the stick at rest", () => {
    expect(isGroundAimed("sanctuary")).toBe(true);
    expect(isGroundAimed("guardianlight")).toBe(false);
    expect(groundAimOf("sanctuary", 1)).toEqual({ reach: 4.5, lockWins: false, bearingOnly: false, rest: "here" });
    expect(groundAimOf("arrowrain", 1)).toMatchObject({ lockWins: true, rest: "ahead" });
    expect(stickGroundAim(null, 0, 4.5, "here")).toEqual({ offset: { x: 0, z: 0 }, source: "default" });
    // A stick that has barely moved is at rest too.
    expect(stickGroundAim({ x: 0.1, z: 0 }, 0, 4.5, "here")).toEqual({ offset: { x: 0, z: 0 }, source: "default" });
    // Arrow Rain's rule is as it was: straight ahead at full reach.
    expect(stickGroundAim(null, 0, 5.5).offset.z).toBeCloseTo(5.5, 9);
    const full = stickGroundAim({ x: 1, z: 0 }, 0, 4.5, "here");
    expect(full.source).toBe("stick");
    expect(full.offset.x).toBeCloseTo(4.5, 9);
  });
});

/**
 * How long a party of two stands in a pack, for the rule "at the top rank in The
 * Highlands 3 a party of two stands in a pack about twice as long as with
 * today's top-rank Group Heal" (rank 10 then, rank 5 since 17 Dec). A model, as `sustainedDps` is one for damage:
 * a Mage and one other, both Lv. 27 (where a first upgrade is maxed) in the
 * best armour that level wears, standing in the map's mix of two hawks to a
 * bull. Each takes one bump every `everyMs`, the two half a beat apart. The
 * Mage heals as soon as it is ready and someone has lost a third of their HP.
 * The party stands until its first member falls.
 */
const PARTY_LEVEL = 27;
const ARMOUR = { helmet: "gilded-helmet", body: "gilded-plate" } as const;
const packHit = () => {
  const touch = (kind: MonsterKind) => (MONSTERS[kind].touch.min + MONSTERS[kind].touch.max) / 2;
  return hitTaken((2 * touch("hawk") + touch("bull")) / 3, 1, defenceOf(ARMOUR));
};

type Standing = { heal: "none" | "groupheal" | "sanctuary" | "guardianlight"; rank: number };

const stands = ({ heal, rank }: Standing, everyMs: number, mate: "warrior" | "archer" = "warrior") => {
  const top = { mage: maxHp(PARTY_LEVEL, "mage"), mate: maxHp(PARTY_LEVEL, mate) };
  const hp = { ...top };
  const shield = { mage: { left: 0, until: 0 }, mate: { left: 0, until: 0 } };
  const hit = packHit();
  let readyAt = 0;
  // Heals on their way: Group Heal's lands when its hold is full, Sanctuary's six a second apart.
  let due: { at: number; self: number; others: number }[] = [];
  for (let now = STEP_MS; now < 600_000; now += STEP_MS) {
    for (const who of ["mage", "mate"] as const) {
      if ((now + (who === "mate" ? everyMs / 2 : 0)) % everyMs !== 0) continue;
      const soaked = now < shield[who].until ? Math.min(shield[who].left, hit) : 0;
      shield[who].left -= soaked;
      hp[who] -= hit - soaked;
      if (hp[who] <= 0) return now / 1000;
    }
    for (const landed of due.filter((entry) => entry.at <= now)) {
      hp.mage = Math.min(top.mage, hp.mage + landed.self);
      hp.mate = Math.min(top.mate, hp.mate + landed.others);
    }
    due = due.filter((entry) => entry.at > now);
    const hurt = hp.mage <= (top.mage * 2) / 3 || hp.mate <= (top.mate * 2) / 3;
    if (heal === "none" || now < readyAt || !hurt) continue;
    if (heal === "groupheal") {
      const full = healCircle(rank, Infinity);
      const lands = now + (jobSkillRow("groupheal").fullMs ?? 0);
      due.push({ at: lands, self: full.amount, others: full.others });
      readyAt = lands + jobCooldownOf("groupheal", rank);
    } else if (heal === "sanctuary") {
      const circle = sanctuaryCircle(rank);
      const laid = now + (jobSkillRow("sanctuary").minHoldMs ?? 0);
      for (let n = 0; n < circle.ticks; n++) due.push({ at: laid + circle.firstMs + n * circle.everyMs, self: circle.amount, others: circle.others });
      readyAt = laid + jobCooldownOf("sanctuary", rank);
    } else {
      const light = guardianLight(rank);
      due.push({ at: now, self: light.amount, others: light.others });
      shield.mage = { left: light.shield, until: now + light.shieldMs };
      shield.mate = { left: light.shield, until: now + light.shieldMs };
      readyAt = now + jobCooldownOf("guardianlight", rank);
    }
  }
  return Infinity;
};

describe("Blink and its upgrades go 30% less far (Daniel, 20 Dec 2026)", () => {
  // Each one's distance before 20 Dec, written in the old ranks 1 to 10: Blink 3.5 units and 0.15 a rank, its upgrades 5 and 0.0556.
  const BEFORE = { blink: [3.5, 0.15], warp: [5, 0.0556], novastep: [5, 0.0556], singularity: [5, 0.0556], shockstep: [5, 0.0556] } as const;
  const before = (id: keyof typeof BEFORE, rank: number) => BEFORE[id][0] + BEFORE[id][1] * (rank * 2 - 1);

  test("every rank of each lands 70% as far as it did", () => {
    expect(MAGE_BLINK_SHORTER).toBe(0.7);
    for (const id of Object.keys(BEFORE) as (keyof typeof BEFORE)[]) {
      for (let rank = 1; rank <= 5; rank++) expect({ id, rank, distance: jobDistance(id, rank) }).toEqual({ id, rank, distance: about(0.7 * before(id, rank), 3) });
    }
    // Blink, the one Daniel named: 3.65 to 4.85 units before, 2.56 to 3.40 now.
    expect([1, 2, 3, 4, 5].map((rank) => jobDistance("blink", rank))).toEqual([2.555, 2.765, 2.975, 3.185, 3.395]);
  });

  test("they are every Mage skill that moves you, and nothing else of the Mage's is shorter", () => {
    // A row with a move time is one that moves its caster.
    const moves = JOB_SKILL_IDS.filter((id) => JOB_SKILL_TABLE[id].job === "mage" && jobSkillRow(id).moveMs !== undefined);
    expect(moves.sort()).toEqual(Object.keys(BEFORE).sort());
    expect(moves.every(isBlinkSkill)).toBe(true);
    // Arcane Orb's and its upgrades' distance is how far the orb rolls, not the Mage.
    for (const id of ["arcaneorb", "orbexplosion", "chainreaction"] as const) expect(jobDistance(id, 1)).toBe(5);
  });
});

describe("balance", () => {
  const today = sustainedDps("mage", 5);

  test("Blink's upgrades go a little further than Blink at rank 5, from rank 1, and add what Blink never had", () => {
    expect(jobDistance("blink", 5)).toBeCloseTo(3.395, 9);
    for (const id of upgradesOf("blink")) {
      expect(jobDistance(id, 1)).toBeGreaterThan(jobDistance("blink", 5));
      // Only a little: under half a unit more at rank 1, under one at rank 5.
      expect(jobDistance(id, 1) - jobDistance("blink", 5)).toBeLessThan(0.5);
      expect(jobDistance(id, 5) - jobDistance("blink", 5)).toBeLessThan(1);
      // Blink does no damage: over a fight a Mage with either does more than today from rank 1, and more each rank.
      expect(sustainedDps("mage", 5, { id, rank: 1 })).toBeGreaterThan(today);
      for (let rank = 2; rank <= 5; rank++) expect(sustainedDps("mage", 5, { id, rank })).toBeGreaterThan(sustainedDps("mage", 5, { id, rank: rank - 1 }));
    }
    expect(jobSafeMs("novastep", 1)).toBeGreaterThan(jobSafeMs("blink", 5));
  });

  test("the wormhole hurts only a little: a whole one at rank 5 is less than one Twin Claw", () => {
    expect(wormhole(1).ticks * wormhole(1).share).toBeCloseTo(0.7332, 9);
    expect(wormhole(5).ticks * wormhole(5).share).toBeCloseTo(1.32, 9);
    expect(wormhole(5).ticks * wormhole(5).share).toBeLessThan(2 * jobDamageShare("twinclaw", 5));
    // Triple Claw is still the Mage's main gain: neither of Blink's upgrades, maxed, lifts the Mage as much on one monster.
    const main = sustainedDps("mage", 5, { id: "tripleclaw", rank: 5 });
    for (const id of upgradesOf("blink")) expect(sustainedDps("mage", 5, { id, rank: 5 })).toBeLessThan(main);
  });

  test("Group Heal's upgrades heal more at rank 1 than Group Heal at rank 5, in one cast and over its cooldown", () => {
    const was = healCircle(5, Infinity);
    expect(was).toMatchObject({ amount: 57, others: 114 });
    const circle = sanctuaryCircle(1);
    expect(circle.ticks * circle.amount).toBeGreaterThan(was.amount);
    expect(circle.ticks * circle.others).toBeGreaterThan(was.others);
    const light = guardianLight(1);
    expect(light.amount).toBeGreaterThan(was.amount);
    expect(light.others).toBeGreaterThan(was.others);
    // The same cooldown as Group Heal at rank 5, with no second and a half of holding first.
    for (const id of upgradesOf("groupheal")) expect(jobCooldownOf(id, 1)).toBe(jobCooldownOf("groupheal", 5));
    // And they cover at least the ground Group Heal's full circle does.
    expect(circle.radius).toBeGreaterThanOrEqual(was.radius);
    expect(light.radius).toBeGreaterThanOrEqual(was.radius);
  });

  test("the pack's bump in The Highlands 3 on a Lv. 27 in gilded armour is 37 HP", () => {
    expect(packHit()).toBe(37);
    expect(maxHp(PARTY_LEVEL, "mage")).toBe(248);
    expect(maxHp(PARTY_LEVEL, "warrior")).toBe(388);
  });

  test("at rank 5 a party of two stands two to four times as long in a Highlands 3 pack as with Group Heal at rank 5", () => {
    // A bump on each every 2.5 s: what a pack of three lands on two who stand still.
    const everyMs = 2500;
    const none = stands({ heal: "none", rank: 0 }, everyMs);
    const groupHeal = stands({ heal: "groupheal", rank: 5 }, everyMs);
    expect(groupHeal).toBeGreaterThan(none);
    for (const heal of ["sanctuary", "guardianlight"] as const) {
      const top = stands({ heal, rank: 5 }, everyMs) / groupHeal;
      // About twice before the rank-5 bonus (17 Dec 2026): 10% more heal and shield, 10% more often, stretch it to 3 to 3.6.
      expect(top).toBeGreaterThan(1.6);
      expect(top).toBeLessThan(3.8);
      // Rank 1 keeps them up at least as long as Group Heal at rank 5 (it heals more a cast, above; the model counts whole bumps), and each rank no shorter than the last.
      expect(stands({ heal, rank: 1 }, everyMs)).toBeGreaterThanOrEqual(groupHeal);
      for (let rank = 2; rank <= 5; rank++) expect(stands({ heal, rank }, everyMs)).toBeGreaterThanOrEqual(stands({ heal, rank: rank - 1 }, everyMs));
    }
  });

  test("the same holds beside an Archer, and in a thicker pack the upgrades still help but can't hold it", () => {
    for (const heal of ["sanctuary", "guardianlight"] as const) {
      const beside = stands({ heal, rank: 5 }, 2500, "archer") / stands({ heal: "groupheal", rank: 5 }, 2500, "archer");
      expect(beside).toBeGreaterThan(1.6);
      expect(beside).toBeLessThan(3.3);
      const thick = stands({ heal, rank: 5 }, 1500) / stands({ heal: "groupheal", rank: 5 }, 1500);
      expect(thick).toBeGreaterThan(1);
      expect(thick).toBeLessThan(1.6);
    }
  });
});

describe("Warp in a map", () => {
  test("you land 3.54 units on at rank 1, and a wormhole opens where you left for six pulses, 400 ms apart", () => {
    const field = mage(taking("warp"));
    const [on, edge, off] = monsters(field, [{ x: 0.5, z: 0.5 }, { x: -1.5, z: 0 }, { x: 0, z: -2 }]);
    press(field, "warp");
    const cast = ofKind(run(field, STEP_MS), "cast");
    expect(cast).toMatchObject([{ skill: "warp", x: 0, z: 0, to: { x: 0, z: about(3.5389) }, spot: { x: 0, z: 0 }, size: 1.6667, lasts: 2300 }]);
    expect(field.fighters.me).toMatchObject({ x: 0, z: about(3.5389) });
    expect(field.fighters.me.readyAt.warp).toBe(field.now + jobCooldownOf("warp", 1));
    // Nothing for the first 300 ms, then a pulse every 400 ms.
    expect(ofKind(run(field, 250), "hit")).toHaveLength(0);
    const pulses: number[] = [];
    for (let n = 0; n < 6; n++) {
      const before = { ...on };
      const hits = ofKind(run(field, n === 0 ? 50 : 400), "hit");
      pulses.push(hits.length);
      expect(hits.every((hit) => hit.skill === "warp" && hit.by === "me")).toBe(true);
      // Pulse n rolls as hit n (`warp:n`); n - 1 matched only while the old curve's narrow rolls rounded alike.
      expect(hits.find((hit) => hit.monster === on.id)?.damage).toBe(jobSkillRoll(field.fighters.me, before, "warp", 1, n));
    }
    // The one outside its 1.67 units is never touched; the one on its edge is in it from the first pulse.
    expect(pulses.every((count) => count === 2)).toBe(true);
    expect(off.hp).toBe(5000);
    expect(edge.hp).toBeLessThan(5000);
    expect(ofKind(run(field, 1000), "hit")).toHaveLength(0);
    expect(field.fighters.me.volley).toBeNull();
  });

  test("each pulse drags the monsters on it towards its middle, never past it, and its hit says where to", () => {
    const field = mage(taking("warp"));
    const [far, near] = monsters(field, [{ x: 1.5, z: 0 }, { x: 0.3, z: 0 }]);
    press(field, "warp");
    run(field, STEP_MS);
    const hits = ofKind(run(field, 300), "hit");
    expect(hits.map((hit) => hit.pull)).toEqual([{ x: 0, z: 0 }, { x: 0, z: 0 }]);
    expect(hits.every((hit) => hit.pushedFrom === undefined)).toBe(true);
    // Toward (0, 0): 0.6 units for the far one, and only as far as the middle for the near one.
    expect(far.push).toMatchObject({ x: -1, z: 0, left: 0.6 });
    expect(near.push?.x).toBe(-1);
    expect(near.push?.left).toBeCloseTo(0.3, 9);
    // They turn on the Mage, 3.54 units off, and the wormhole keeps hauling them back: both are still on it when it closes.
    run(field, 2000);
    expect(gap(far, { x: 0, z: 0 })).toBeLessThan(1);
    expect(gap(near, { x: 0, z: 0 })).toBeLessThan(1);
  });

  test("a monster already at the middle stays there", () => {
    expect(pullFor({ x: 0, z: 0 }, { x: 0, z: 0 }, 0.6)).toBeNull();
    // On the phone a monster already at the middle gets a push that goes nowhere, not a hit's usual knockback.
    const still = dragFor({ x: 0, z: 0 }, { x: 0, z: 0 }, 0.6);
    expect(still).toMatchObject({ left: 0, speed: 0 });
    expect(slideStep({ x: 0, z: 0 }, still, 0.5, newField("forest1", T0, 11).map)).toEqual({ at: { x: 0, z: 0 }, push: null });
    expect(dragFor({ x: 0, z: 0 }, { x: 0, z: 2 }, 0.6)).toEqual(pullFor({ x: 0, z: 0 }, { x: 0, z: 2 }, 0.6));
    expect(pullFor({ x: 0, z: 0 }, { x: 0, z: 2 }, 0.6)).toMatchObject({ x: 0, z: -1, left: 0.6 });
    const field = mage(taking("warp"));
    const [middle] = monsters(field, [{ x: 0, z: 0 }]);
    press(field, "warp");
    run(field, STEP_MS);
    const [hit] = ofKind(run(field, 300), "hit");
    expect(hit.pull).toEqual({ x: 0, z: 0 });
    expect(middle.push).toBeNull();
    expect(middle).toMatchObject({ x: 0, z: 0 });
  });

  test("a boss takes the damage and is never dragged", () => {
    const field = mage(taking("warp"));
    const [boss] = monsters(field, [{ x: 1.2, z: 0 }], "giant-snail", { nextStompAt: Infinity });
    press(field, "warp");
    run(field, STEP_MS);
    const first = ofKind(run(field, 300), "hit");
    expect(first).toHaveLength(1);
    expect(first[0].pull).toBeUndefined();
    // Neither dragged in nor knocked out: the pulse leaves it where it stood.
    expect(boss.push).toBeNull();
    expect(boss).toMatchObject({ x: 1.2, z: 0 });
    const rest = ofKind(run(field, 2300), "hit");
    expect(rest).toHaveLength(5);
    expect(rest.every((hit) => hit.pull === undefined)).toBe(true);
    expect(boss.hp).toBeLessThan(5000);
  });

  test("a wider wormhole at rank 5 reaches a monster a rank-1 one misses, and hurts more", () => {
    const hurt = (level: number) => {
      const field = mage(taking("warp", level));
      const [wide] = monsters(field, [{ x: 2.1, z: 0 }]);
      press(field, "warp");
      run(field, 400);
      return 5000 - wide.hp;
    };
    expect(hurt(1)).toBe(0);
    expect(hurt(5)).toBeGreaterThan(0);
  });

  test("pressing Blink casts the Warp you took, and Blink itself is gone", () => {
    const field = mage(taking("warp"));
    monsters(field, []);
    press(field, "blink");
    expect(ofKind(run(field, STEP_MS), "cast")).toMatchObject([{ skill: "warp", to: { x: 0, z: about(3.5389) } }]);
    expect(field.fighters.me.readyAt.blink).toBeUndefined();
    // Not taken: it can't be cast, whatever the phone sends.
    const plain = mage(BLINK);
    press(plain, "warp");
    press(plain, "novastep");
    expect(ofKind(run(plain, STEP_MS), "cast")).toHaveLength(0);
  });
});

describe("Nova Step in a map", () => {
  test("you land 3.54 units on and burst there: at rank 1 every monster within 1.56 units takes 176%, the rest nothing", () => {
    const field = mage(taking("novastep"));
    const [close, edge, out, behind] = monsters(field, [{ x: 0.5, z: 3.5 }, { x: 0, z: 4.88 }, { x: 1.7, z: 3.5 }, { x: 0, z: 0.5 }]);
    press(field, "novastep");
    expect(ofKind(run(field, STEP_MS), "cast")).toMatchObject([{ skill: "novastep", x: 0, z: 0, to: { x: 0, z: about(3.5389) }, size: 1.5556 }]);
    expect(field.fighters.me).toMatchObject({ x: 0, z: about(3.5389) });
    const was = { ...close };
    const hits = ofKind(run(field, 100), "hit");
    expect(hits.map((hit) => hit.monster).sort()).toEqual([close.id, edge.id]);
    expect(hits.find((hit) => hit.monster === close.id)?.damage).toBe(jobSkillRoll(field.fighters.me, was, "novastep", 1, 1));
    expect(hits.every((hit) => hit.skill === "novastep")).toBe(true);
    // Pushed away from where the Mage landed.
    expect(close.push?.x).toBeGreaterThan(0);
    expect(out.hp).toBe(5000);
    expect(behind.hp).toBe(5000);
    expect(ofKind(run(field, 600), "hit")).toHaveLength(0);
  });

  test("the burst is where you landed, though you walk on before it lands (CodeRabbit on #859)", () => {
    const field = mage(taking("novastep"));
    // 1.51 units behind the landing point, 1.75 behind where the Mage has walked to by the burst.
    const [behind, ahead] = monsters(field, [{ x: 0, z: 2.0333 }, { x: 0, z: 5.3833 }]);
    press(field, "novastep");
    run(field, STEP_MS);
    field.fighters.me.z = 3.7833;
    const hits = ofKind(run(field, 100), "hit");
    expect(hits.map((hit) => hit.monster)).toEqual([behind.id]);
    // Pushed away from the landing point, not from the Mage.
    expect(behind.push?.z).toBeLessThan(0);
    expect(ahead.hp).toBe(5000);
  });

  test("nothing can touch you for 0.43 s after it at rank 1, and then it can", () => {
    const field = mage(taking("novastep"));
    // A monster right where the Mage lands, too tough to be pushed off by the burst.
    monsters(field, [{ x: 0, z: 3.6833 }], "giant-snail", { nextStompAt: Infinity });
    press(field, "novastep");
    const first = [...run(field, STEP_MS), ...run(field, 300)];
    expect(field.fighters.me.safe).toEqual({ from: T0 + STEP_MS, until: T0 + STEP_MS + 433.3333 });
    expect(ofKind(first, "hurt")).toHaveLength(0);
    field.monsters[0].x = 0;
    field.monsters[0].z = 3.6833;
    field.monsters[0].push = null;
    expect(ofKind(run(field, 300), "hurt").length).toBeGreaterThan(0);
  });

  test("Blink gives no such moment", () => {
    const field = mage(BLINK);
    monsters(field, [{ x: 0, z: 3.545 }], "giant-snail", { nextStompAt: Infinity });
    press(field, "blink");
    expect(ofKind([...run(field, STEP_MS), ...run(field, 100)], "hurt").length).toBeGreaterThan(0);
    expect(field.fighters.me.safe).toBeNull();
  });
});

describe("Sanctuary in a map", () => {
  test("hold, aim and let go: at rank 1 a circle on that spot heals you 15 and others 30 each second, six times", () => {
    const field = mage(taking("sanctuary"));
    monsters(field, []);
    field.fighters.me.hp = 10;
    const mate = friend(field, "mate", { x: 2, z: 3 }, 10);
    const away = friend(field, "away", { x: 2, z: 9 }, 10);
    const cast = ofKind(holdAndLetGo(field, "sanctuary", { x: 0, z: 3 }), "cast");
    expect(cast).toMatchObject([{ skill: "sanctuary", spot: { x: 0, z: 3 }, size: 3.4667, lasts: 6000 }]);
    expect(field.fighters.me.readyAt.sanctuary).toBe(field.now + jobCooldownOf("sanctuary", 1));
    // The first heal half a second after it is laid, then one a second.
    expect(ofKind(run(field, 450), "heal")).toHaveLength(0);
    const heals: FieldEvent[] = [];
    for (let n = 0; n < 6; n++) heals.push(...run(field, n === 0 ? 50 : 1000));
    const by = (id: string) => ofKind(heals, "heal").filter((heal) => heal.fighter === id).map((heal) => heal.healed);
    expect(by("me")).toEqual([15, 15, 15, 15, 15, 15]);
    expect(by("mate")).toEqual([30, 30, 30, 30, 30, 30]);
    expect(by("away")).toEqual([]);
    expect(field.fighters.me.hp).toBe(100);
    expect(mate.hp).toBe(190);
    expect(away.hp).toBe(10);
    expect(ofKind(heals, "heal").every((heal) => heal.by === "me")).toBe(true);
    // Then it is gone.
    expect(field.fighters.me.haven).toBeNull();
    expect(ofKind(run(field, 2000), "heal")).toHaveLength(0);
  });

  test("it stays where it was laid: someone who walks in is healed from then, and the Mage who walks out isn't", () => {
    const field = mage(taking("sanctuary"));
    monsters(field, []);
    field.fighters.me.hp = 10;
    const late = friend(field, "late", { x: 0, z: 12 }, 10);
    holdAndLetGo(field, "sanctuary", { x: 0, z: 3 });
    run(field, 1600);
    expect(field.fighters.me.hp).toBe(40);
    expect(late.hp).toBe(10);
    field.fighters.me.x = -8;
    late.z = 4;
    run(field, 4500);
    expect(field.fighters.me.hp).toBe(40);
    expect(late.hp).toBe(10 + 4 * 30);
  });

  test("it never heals past full HP, and a spot past 4.5 units is laid at 4.5", () => {
    const field = mage(taking("sanctuary"));
    monsters(field, []);
    const top = maxHp(20, "mage");
    field.fighters.me.hp = top - 5;
    holdAndLetGo(field, "sanctuary", { x: 0, z: 2 });
    const heals = ofKind(run(field, 6000), "heal");
    expect(heals.map((heal) => heal.healed)).toEqual([5]);
    expect(field.fighters.me.hp).toBe(top);
    const far = mage(taking("sanctuary"));
    monsters(far, []);
    const cast = ofKind(holdAndLetGo(far, "sanctuary", { x: 0, z: 30 }), "cast");
    expect(cast[0].spot?.x).toBeCloseTo(0, 9);
    expect(cast[0].spot?.z).toBeCloseTo(4.5, 9);
  });

  test("the lock doesn't aim it, and with no spot sent it is laid where the Mage stands", () => {
    const field = mage(taking("sanctuary"));
    const [locked] = monsters(field, [{ x: 3, z: 0 }]);
    field.fighters.me.lockedOn = locked.id;
    expect(ofKind(holdAndLetGo(field, "sanctuary", { x: -2, z: 0 }), "cast")[0].spot).toEqual({ x: -2, z: 0 });
    const plain = mage(taking("sanctuary"));
    monsters(plain, []);
    expect(ofKind(holdAndLetGo(plain, "sanctuary"), "cast")[0].spot).toEqual({ x: 0, z: 0 });
  });

  test("a phone that only knows Group Heal holds and lets go of it, and lays the Sanctuary at its feet", () => {
    const field = mage(taking("sanctuary"));
    monsters(field, []);
    field.fighters.me.hp = 10;
    const events = holdAndLetGo(field, "groupheal");
    expect(ofKind(events, "cast")).toMatchObject([{ skill: "sanctuary", spot: { x: 0, z: 0 } }]);
    run(field, 600);
    expect(field.fighters.me.hp).toBe(25);
  });

  test("let go too soon it isn't laid, and it ends when the Mage falls", () => {
    const field = mage(taking("sanctuary"));
    monsters(field, []);
    askCast(field, "me", "sanctuary", "charge", null);
    run(field, 100);
    askCast(field, "me", "sanctuary", "release", null, false, 100, { x: 0, z: 2 });
    expect(ofKind(run(field, STEP_MS), "cast")).toHaveLength(0);
    expect(field.fighters.me.haven ?? null).toBeNull();
    const fallen = mage(taking("sanctuary"));
    const mate = friend(fallen, "mate", { x: 0, z: 1 }, 10);
    holdAndLetGo(fallen, "sanctuary", { x: 0, z: 1 });
    fallen.fighters.me.hp = 1;
    monsters(fallen, [{ x: 0, z: 0.2 }]);
    const events = run(fallen, 3000);
    expect(ofKind(events, "died").map((died) => died.fighter)).toContain("me");
    expect(fallen.fighters.me.haven).toBeNull();
    expect(mate.hp).toBeLessThanOrEqual(10 + 30);
  });

  test("a Mage whose phone has gone quiet still heals from the Sanctuary already laid", () => {
    const field = mage(taking("sanctuary"));
    monsters(field, []);
    const mate = friend(field, "mate", { x: 0, z: 1 }, 10);
    holdAndLetGo(field, "sanctuary", { x: 0, z: 1 });
    field.fighters.me.away = true;
    run(field, 1600);
    expect(mate.hp).toBe(70);
  });
});

describe("Guardian Light in a map", () => {
  test("at rank 1 one press heals you 66 and others 132 within 3.4 units, and shields everyone it reaches for 26 HP", () => {
    const field = mage(taking("guardianlight"));
    monsters(field, []);
    field.fighters.me.hp = 10;
    const mate = friend(field, "mate", { x: 3, z: 0 }, 10);
    const away = friend(field, "away", { x: 3.6, z: 0 }, 10);
    press(field, "guardianlight");
    const events = run(field, STEP_MS);
    expect(ofKind(events, "cast")).toMatchObject([{ skill: "guardianlight", size: 3.4 }]);
    expect(ofKind(events, "heal").map((heal) => [heal.fighter, heal.healed])).toEqual([["me", 66], ["mate", 132]]);
    expect(field.fighters.me.hp).toBe(76);
    expect(mate.hp).toBe(142);
    expect(away.hp).toBe(10);
    expect([field.fighters.me, mate, away].map((f) => shieldLeft(f, field.now))).toEqual([26, 26, 0]);
    expect(field.fighters.me.readyAt.guardianlight).toBe(field.now + jobCooldownOf("guardianlight", 1));
  });

  test("the shield takes the hit before your HP does, says how much it took, and is used up", () => {
    const field = mage(taking("guardianlight", 5), 27);
    field.fighters.me.hp = 100;
    press(field, "guardianlight");
    run(field, STEP_MS);
    expect(field.fighters.me.hp).toBe(201);
    expect(shieldLeft(field.fighters.me, field.now)).toBe(55);
    // A bull beside the Mage bumps it: more than 55, so the shield takes 55 and the rest gets through.
    monsters(field, [{ x: 0, z: 0.3 }], "bull", { nextMoveAt: Infinity });
    const [hurt] = ofKind(run(field, STEP_MS), "hurt");
    expect(hurt.blocked).toBe(55);
    expect(hurt.damage).toBeGreaterThan(0);
    expect(field.fighters.me.hp).toBe(201 - hurt.damage);
    expect(shieldLeft(field.fighters.me, field.now)).toBe(0);
    expect(field.fighters.me.shield).toBeNull();
    // The next bump lands whole (its own roll: more than what got past the shield, nothing blocked).
    field.fighters.me.x = 0;
    field.fighters.me.z = 0;
    field.fighters.me.push = null;
    field.monsters[0].x = 0;
    field.monsters[0].z = 0.3;
    const [next] = ofKind(run(field, BUMP_GUARD_MS + STEP_MS), "hurt");
    expect(next.blocked).toBeUndefined();
    expect(next.damage).toBeGreaterThan(hurt.damage);
  });

  test("a small hit is taken whole by the shield: 0 damage, and the rest of the shield stays", () => {
    const field = mage(taking("guardianlight", 5), 27);
    press(field, "guardianlight");
    run(field, STEP_MS);
    const top = field.fighters.me.hp;
    // A Lv. 1 snail's bump on a Lv. 27 is a few HP.
    monsters(field, [{ x: 0, z: 0.3 }], "green-snail");
    const [hurt] = ofKind(run(field, STEP_MS), "hurt");
    expect(hurt.damage).toBe(0);
    expect(hurt.blocked).toBeGreaterThan(0);
    expect(field.fighters.me.hp).toBe(top);
    expect(shieldLeft(field.fighters.me, field.now)).toBe(55 - (hurt.blocked ?? 0));
  });

  test("the shield is gone after 5 s, and a second one replaces the first rather than adding to it", () => {
    const field = mage(taking("guardianlight"));
    monsters(field, []);
    press(field, "guardianlight");
    run(field, STEP_MS);
    run(field, 4900);
    expect(shieldLeft(field.fighters.me, field.now)).toBe(26);
    run(field, 100);
    expect(shieldLeft(field.fighters.me, field.now)).toBe(0);
    // Cast again while one is up (as two Mages would): still 26, timed from the second.
    field.fighters.me.readyAt = {};
    press(field, "guardianlight");
    run(field, STEP_MS);
    field.fighters.me.readyAt = {};
    run(field, 2000);
    press(field, "guardianlight");
    run(field, STEP_MS);
    expect(shieldLeft(field.fighters.me, field.now)).toBe(26);
    expect(field.fighters.me.shield?.until).toBe(field.now + 5000);
    // A rank-5 Mage's 55 HP shield is replaced by a rank-1 cast's 26, not kept (CodeRabbit on #859).
    field.fighters.me.readyAt = {};
    run(field, 1000);
    field.fighters.me.shield = { until: field.now + 4000, left: 55 };
    press(field, "guardianlight");
    run(field, STEP_MS);
    expect(field.fighters.me.shield).toEqual({ until: field.now + 5000, left: 26 });
    // A bump after its time is up finds no shield.
    run(field, 5000);
    monsters(field, [{ x: 0, z: 0.3 }]);
    const [hurt] = ofKind(run(field, STEP_MS), "hurt");
    expect(hurt.blocked).toBeUndefined();
    expect(field.fighters.me.shield).toBeNull();
  });

  test("a phone that only knows Group Heal holds and lets go of it: the letting go casts Guardian Light, once", () => {
    const field = mage(taking("guardianlight"));
    monsters(field, []);
    field.fighters.me.hp = 10;
    askCast(field, "me", "groupheal", "charge", null);
    expect(ofKind(run(field, 400), "cast")).toHaveLength(0);
    expect(field.fighters.me.charging).toBeNull();
    askCast(field, "me", "groupheal", "release", null, false, 400);
    expect(ofKind(run(field, STEP_MS), "cast")).toMatchObject([{ skill: "guardianlight" }]);
    expect(field.fighters.me.hp).toBe(76);
    // Letting go of nothing (a cancel) casts nothing, and it can't be cast again until its cooldown is over.
    askCast(field, "me", "groupheal", "cancel", null);
    askCast(field, "me", "groupheal", "release", null, false, 400);
    const again = run(field, STEP_MS);
    expect(ofKind(again, "cast")).toHaveLength(0);
  });

  test("the shield goes when you fall", () => {
    const field = mage(taking("guardianlight"));
    press(field, "guardianlight");
    run(field, STEP_MS);
    field.fighters.me.hp = 1;
    monsters(field, [{ x: 0, z: 0.3 }], "bull", { nextMoveAt: Infinity });
    expect(ofKind(run(field, STEP_MS), "died")).toHaveLength(1);
    expect(field.fighters.me.shield).toBeNull();
  });
});

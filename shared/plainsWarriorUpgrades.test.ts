import "../test/openForest";
// The Warrior's upgrades (Daniel, 8 Dec 2026; docs/plains/DESIGN.md "Plan:
// upgrades"): Crushing Blow and Whirlwind from Cleave, Stunning Charge and
// Trample from Charge, Fortress and War Cry from Iron Wall. The tree, choosing
// and saving are in plainsUpgrades.test.ts.
import { describe, expect, test } from "vitest";
import { addFighter, advance, askCast, jobSkillRoll, lockOn, maxHp, MONSTERS, newField, newFighter, STEP_MS, wallTaken, type Field, type FieldEvent, type Monster, type MonsterKind } from "./plains";
import { defenceOf, hitTaken } from "./plainsGear";
import {
  castAs,
  dazeMsOf,
  guardOf,
  healCircle,
  heldSwing,
  isChargeSkill,
  isGuardSkill,
  isHeldSwing,
  isRushSkill,
  JOB_SKILL_MAX,
  jobCooldownOf,
  jobDamageShare,
  jobDistance,
  jobSkillNumbers,
  jobSkillRow,
  JOBS,
  knownBefore,
  skillsOfJob,
  sustainedDps,
  UPGRADE_SET,
  upgradeFrom,
  upgradesOf,
  type JobSkillId,
  type LearnedJobSkills,
} from "./plainsJobs";

const T0 = 1_000_000;
const UPGRADES = ["crushingblow", "whirlwind", "stunningcharge", "trample", "fortress", "warcry"] as const;
const DAMAGING = ["crushingblow", "whirlwind", "stunningcharge", "trample"] as const;
const taking = (id: JobSkillId, level = 1): LearnedJobSkills => [{ id: upgradeFrom(id) ?? id, level: JOB_SKILL_MAX }, { id, level }];

const warrior = (learned: LearnedJobSkills, level = 20) => {
  const field = newField("forest1", T0, 11);
  addFighter(field, newFighter("me", { level, exp: 0 }, { x: 0, z: 0 }, T0, undefined, {}, [], "warrior", learned));
  return field;
};

const monsters = (field: Field, spots: { x: number; z: number }[], kind: MonsterKind = "slime", patch: Partial<Monster> = {}) => {
  field.monsters = spots.map((at, n) => ({ id: 100 + n, kind, x: at.x, z: at.z, heading: 0, moving: false, hp: 5000, chasing: null, farSince: null, wanderTo: null, restUntil: Infinity, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: -Infinity, ...patch }));
  field.respawns = Array.from({ length: 30 }, () => Infinity);
  field.bossAt = null;
  return field.monsters;
};

const run = (field: Field, ms: number) => advance(field, field.now + ms);
const ofKind = <K extends FieldEvent["kind"]>(events: FieldEvent[], kind: K) => events.filter((e): e is Extract<FieldEvent, { kind: K }> => e.kind === kind);
/** Facing +z (heading 0), a press with the stick at rest. */
const press = (field: Field, skill: JobSkillId) => askCast(field, "me", skill, "cast", null);
const holdAndLetGo = (field: Field, skill: JobSkillId, heldMs: number) => {
  askCast(field, "me", skill, "charge", null);
  const charged = run(field, heldMs);
  askCast(field, "me", skill, "release", null, false, heldMs);
  return [...charged, ...run(field, STEP_MS)];
};
const critTimes = 1 + JOBS.warrior.critChance * (JOBS.warrior.critMultiplier - 1);
/** One cast's damage on one monster, in weapon hits, crits counted, at the longest hold. */
const oneCast = (id: JobSkillId, rank: number) => (isHeldSwing(id) ? heldSwing(id, rank, Infinity).share : jobDamageShare(id, rank)) * critTimes;

describe("which skills are the Warrior's upgrades", () => {
  test("every Warrior skill opens a pair", () => {
    expect(skillsOfJob("warrior")).toEqual(["cleave", "rush", "ironwall", "leap"]);
    expect(upgradesOf("cleave")).toEqual(["crushingblow", "whirlwind"]);
    expect(upgradesOf("rush")).toEqual(["stunningcharge", "trample"]);
    expect(upgradesOf("ironwall")).toEqual(["fortress", "warcry"]);
    expect(upgradesOf("leap")).toEqual(["earthquake", "guardianleap"]);
  });

  test("Cleave's upgrades are held as it is; Charge's and Iron Wall's are pressed", () => {
    expect(UPGRADES.map(isChargeSkill)).toEqual([true, true, false, false, false, false]);
    expect((["cleave", "crushingblow", "whirlwind", "rush"] as const).map(isHeldSwing)).toEqual([true, true, true, false]);
    expect((["rush", "stunningcharge", "trample", "twinstab"] as const).map(isRushSkill)).toEqual([true, true, true, false]);
    expect((["ironwall", "fortress", "warcry", "dodge"] as const).map(isGuardSkill)).toEqual([true, true, true, false]);
  });

  test("they came in a fifth round: a phone that knows the fourth knows them by the skill they come from", () => {
    expect(UPGRADE_SET).toBeGreaterThanOrEqual(5);
    for (const id of UPGRADES) {
      const from = upgradeFrom(id);
      for (const set of [0, 1, 2, 3, 4]) expect(knownBefore(id, set)).toBe(from);
      expect(knownBefore(id, 5)).toBe(id);
      expect(castAs({ jobSkills: taking(id) }, from ?? id)).toBe(id);
    }
    expect(knownBefore("daggervolley", 4)).toBe("daggervolley");
  });
});

describe("the numbers Daniel decided (8 Dec; his rank 1 is old rank 1, before ranks went to 5)", () => {
  test("Crushing Blow: up to 507% at 9.3 s at rank 1 (old rank 2, with an upgrade's 10%), to 693% at 8.6 s at rank 5; Whirlwind: up to 401% within 3.1 units, to 528% within 3.6", () => {
    expect(jobSkillRow("crushingblow").damage?.[0]).toBe(4.4);
    expect(jobSkillRow("whirlwind").damage?.[0]).toBe(3.5);
    expect(jobSkillRow("whirlwind").radius?.[0]).toBe(3);
    expect([1, 2, 3, 4, 5].map((rank) => jobCooldownOf("crushingblow", rank))).toEqual([9300, 9100, 8900, 8700, 8600]);
    expect([1, 5].map((rank) => jobCooldownOf("whirlwind", rank))).toEqual([9300, 8600]);
    expect(jobSkillNumbers("crushingblow", 1)).toBe("Up to 507% damage on one monster, 9.3 s cooldown");
    expect(jobSkillNumbers("crushingblow", 5)).toBe("Up to 693% damage on one monster, 8.6 s cooldown");
    expect(jobSkillNumbers("whirlwind", 1)).toBe("Up to 401% damage all round you in 3.1 units, 9.3 s cooldown");
    expect(jobSkillNumbers("whirlwind", 5)).toBe("Up to 528% damage all round you in 3.6 units, 8.6 s cooldown");
    // The hold grows them as it grows Cleave: 60% of the blow at the shortest, and Whirlwind's circle from 1.8 units.
    expect(heldSwing("crushingblow", 1, 300)).toEqual({ reach: 2.8, share: 3.0433 });
    expect(heldSwing("whirlwind", 1, 300)).toEqual({ reach: 1.8, share: 2.4053 });
  });

  test("Stunning Charge: 323% and stunned 1.67 s at rank 1 (old rank 2, with an upgrade's 10%), to 440% and 3 s; Trample: 298% along 4.1 units, to 396% along 5; at Charge's rank-5 cooldown", () => {
    expect(jobSkillRow("stunningcharge").damage?.[0]).toBe(2.8);
    expect(jobSkillRow("stunningcharge").dazeMs?.[0]).toBe(1500);
    expect(jobSkillRow("trample").damage?.[0]).toBe(2.6);
    expect(jobSkillRow("trample").distance?.[0]).toBe(4);
    expect([1, 2, 3, 4, 5].map((rank) => dazeMsOf(rank))).toEqual([1667, 2000, 2333, 2667, 3000]);
    expect(jobSkillNumbers("stunningcharge", 1)).toBe("323% damage, stunned 1.67 s, 7.4 s cooldown");
    expect(jobSkillNumbers("stunningcharge", 5)).toBe("440% damage, stunned 3 s, 7.4 s cooldown");
    expect(jobSkillNumbers("trample", 1)).toBe("298% damage to every monster along 4.1 units, 7.4 s cooldown");
    expect(jobSkillNumbers("trample", 5)).toBe("396% damage to every monster along 5.0 units, 7.4 s cooldown");
    for (const id of ["stunningcharge", "trample"] as const) for (let rank = 1; rank <= 5; rank++) expect(jobCooldownOf(id, rank)).toBe(jobCooldownOf("rush", 5));
  });

  test("Fortress: 51% less for 10.5 s at rank 1 (old rank 2, with an upgrade's 10%), to 66% for 15.4 s, nothing knocks you back; War Cry: you 48% and others 29% within 3.1 units for 10.3 s, to 61%, 44%, 4 units and 13.2 s; at Iron Wall's rank-5 cooldown", () => {
    expect(jobSkillRow("fortress").cut?.[0]).toBe(0.45);
    expect(jobSkillRow("fortress").wallMs?.[0]).toBe(9000);
    expect(jobSkillRow("warcry").cut?.[0]).toBe(0.42);
    expect(jobSkillRow("warcry").othersCut?.[0]).toBe(0.25);
    expect(guardOf("fortress", 1)).toEqual({ cut: 0.5134, ms: 10511, steady: true, others: 0, radius: 0 });
    expect(guardOf("fortress", 5)).toMatchObject({ cut: 0.66, ms: 15400, steady: true });
    expect(guardOf("warcry", 1)).toEqual({ cut: 0.4778, ms: 10267, steady: false, others: 0.2934, radius: 3.1111 });
    expect(guardOf("warcry", 5)).toMatchObject({ cut: 0.605, ms: 13200, others: 0.44, radius: 4 });
    expect(jobSkillNumbers("fortress", 1)).toBe("51% less damage for 10.511 s, nothing knocks you back, 18.1 s cooldown");
    expect(jobSkillNumbers("warcry", 5)).toBe("61% less damage for you and 44% for every player within 4.0 units for 13.2 s, and the monsters there turn on you, 18.1 s cooldown");
    for (const id of ["fortress", "warcry"] as const) for (let rank = 1; rank <= 5; rank++) expect(jobCooldownOf(id, rank)).toBe(jobCooldownOf("ironwall", 5));
  });
});

/**
 * How long a party of two stands in a pack, for the rule "at the top rank in The
 * Highlands 3 a party of two stands in a pack about twice as long as with
 * Iron Wall at its top rank" (rank 10 when Daniel set it, 5 since). A model, as the Mage's is (plainsMageUpgrades
 * .test.ts): a Warrior and a Mage, both Lv. 27 in gilded armour, in the map's
 * mix of two hawks to a bull, bumped once each every `everyMs`, half a beat
 * apart. The Mage casts today's Group Heal at rank 5 whenever it is ready and
 * someone is down a third, and the Warrior casts their guard whenever it is
 * ready. While the Warrior holds the pack (`hold`, or a War Cry's taunt), every
 * bump lands on them. The party stands until its first member falls.
 */
const PARTY_LEVEL = 27;
const ARMOUR = { helmet: "gilded-helmet", body: "gilded-plate" } as const;
const packHit = () => {
  const touch = (kind: MonsterKind) => (MONSTERS[kind].touch.min + MONSTERS[kind].touch.max) / 2;
  return hitTaken((2 * touch("hawk") + touch("bull")) / 3, 1, defenceOf(ARMOUR));
};

const stands = (guard: { id: "ironwall" | "fortress" | "warcry"; rank: number }, everyMs: number, hold: boolean) => {
  const top = { warrior: maxHp(PARTY_LEVEL, "warrior"), mage: maxHp(PARTY_LEVEL, "mage") };
  const hp = { ...top };
  const walls: Record<"warrior" | "mage", { until: number; cut: number } | null> = { warrior: null, mage: null };
  const hit = packHit();
  const heal = healCircle(5, Infinity);
  const guarded = guardOf(guard.id, guard.rank);
  let guardAt = 0;
  let tauntUntil = 0;
  let healAt = 0;
  let due: number[] = [];
  for (let now = STEP_MS; now < 600_000; now += STEP_MS) {
    if (now >= guardAt) {
      walls.warrior = { until: now + guarded.ms, cut: guarded.cut };
      if (guard.id === "warcry") {
        walls.mage = { until: now + guarded.ms, cut: guarded.others };
        tauntUntil = now + guarded.ms;
      }
      guardAt = now + jobCooldownOf(guard.id, guard.rank);
    }
    for (const beat of ["warrior", "mage"] as const) {
      if ((now + (beat === "mage" ? everyMs / 2 : 0)) % everyMs !== 0) continue;
      const who = hold || now < tauntUntil ? "warrior" : beat;
      hp[who] -= wallTaken(hit, walls[who], now);
      if (hp[who] <= 0) return now / 1000;
    }
    for (const landed of due.filter((at) => at <= now)) {
      hp.mage = Math.min(top.mage, hp.mage + heal.amount);
      hp.warrior = Math.min(top.warrior, hp.warrior + heal.others);
      due = due.filter((at) => at !== landed);
    }
    const hurt = hp.mage <= (top.mage * 2) / 3 || hp.warrior <= (top.warrior * 2) / 3;
    if (now >= healAt && hurt) {
      const lands = now + (jobSkillRow("groupheal").fullMs ?? 0);
      due.push(lands);
      healAt = lands + jobCooldownOf("groupheal", 5);
    }
  }
  return Infinity;
};

describe("balance", () => {
  const today = sustainedDps("warrior", JOB_SKILL_MAX);

  test("rank 1 of each damaging upgrade beats rank 5 of its parent in one cast and over a fight, and each rank beats the last", () => {
    for (const id of DAMAGING) {
      const from = upgradeFrom(id) as JobSkillId;
      expect(oneCast(id, 1), id).toBeGreaterThan(oneCast(from, 5));
      expect(sustainedDps("warrior", 5, { id, rank: 1 }), id).toBeGreaterThan(today);
      for (let rank = 2; rank <= 5; rank++) expect(sustainedDps("warrior", 5, { id, rank })).toBeGreaterThan(sustainedDps("warrior", 5, { id, rank: rank - 1 }));
    }
  });

  test("a maxed Crushing Blow lifts the Warrior about 18% (Daniel: the Warrior needn't rise as much): within 3 points", () => {
    const gain = sustainedDps("warrior", 5, { id: "crushingblow", rank: 5 }) / today - 1;
    expect(gain).toBeGreaterThan(0.15);
    expect(gain).toBeLessThan(0.21);
    // Crushing Blow is the main gain on one monster: the area upgrades gain less there, on purpose.
    const main = sustainedDps("warrior", 5, { id: "crushingblow", rank: 5 });
    for (const id of DAMAGING.filter((upgrade) => upgrade !== "crushingblow")) expect(sustainedDps("warrior", 5, { id, rank: 5 }), id).toBeLessThan(main);
  });

  test("the order holds with every class's main upgrade maxed: Rogue, then the Warrior ahead of the Archer, the Mage and Archer close", () => {
    const maxed = {
      rogue: sustainedDps("rogue", 5, { id: "triplestab", rank: 5 }),
      warrior: sustainedDps("warrior", 5, { id: "crushingblow", rank: 5 }),
      archer: sustainedDps("archer", 5, { id: "tripleshot", rank: 5 }),
      mage: sustainedDps("mage", 5, { id: "tripleclaw", rank: 5 }),
    };
    expect(maxed.rogue).toBeGreaterThan(maxed.warrior);
    expect(maxed.warrior).toBeGreaterThan(maxed.archer);
    expect(maxed.archer).toBeGreaterThan(maxed.mage);
    const lead = maxed.warrior / maxed.archer - 1;
    // About 10% before the rank-5 bonus (17 Dec 2026), which lifts the Archer most: about 3% now.
    expect(lead).toBeGreaterThan(0.02);
    expect(lead).toBeLessThan(0.13);
    expect(maxed.archer / maxed.mage - 1).toBeLessThan(0.07);
    // Today's order is unchanged.
    expect(sustainedDps("rogue", 5)).toBeGreaterThan(today);
    expect(today).toBeGreaterThan(sustainedDps("archer", 5));
  });

  test("Iron Wall's upgrades guard more at rank 1 than Iron Wall at rank 5, for longer", () => {
    for (const id of ["fortress", "warcry"] as const) {
      expect(guardOf(id, 1).cut).toBeGreaterThan(guardOf("ironwall", 5).cut);
      expect(guardOf(id, 1).ms).toBeGreaterThan(guardOf("ironwall", 5).ms);
    }
    // Fortress is the biggest guard, at every rank.
    for (let rank = 1; rank <= 5; rank++) expect(guardOf("fortress", rank).cut).toBeGreaterThan(guardOf("warcry", rank).cut);
  });

  test("the pack's bump in The Highlands 3 on a Lv. 27 in gilded armour is 37 HP", () => {
    expect(packHit()).toBe(37);
    expect(maxHp(PARTY_LEVEL, "warrior")).toBe(388);
  });

  test("at rank 5 the party stands two to three times as long in a Highlands 3 pack as with Iron Wall at rank 5", () => {
    // Fortress is the Warrior's alone: the Warrior holds the pack. War Cry guards both, and turns the pack on the Warrior.
    const holding = stands({ id: "ironwall", rank: 5 }, 2500, true);
    const split = stands({ id: "ironwall", rank: 5 }, 2500, false);
    const fortress = stands({ id: "fortress", rank: 5 }, 2500, true) / holding;
    const warCry = stands({ id: "warcry", rank: 5 }, 2500, false) / split;
    // About twice before the rank-5 bonus (17 Dec 2026): 10% more guard, 10% more often, stretch it to about 3.
    for (const ratio of [fortress, warCry]) {
      expect(ratio).toBeGreaterThan(1.6);
      expect(ratio).toBeLessThan(3.3);
    }
    // Rank 1 keeps them up at least as long as Iron Wall at rank 5.
    expect(stands({ id: "fortress", rank: 1 }, 2500, true)).toBeGreaterThanOrEqual(holding);
    expect(stands({ id: "warcry", rank: 1 }, 2500, false)).toBeGreaterThanOrEqual(split);
    for (let rank = 2; rank <= 5; rank++) expect(stands({ id: "fortress", rank }, 2500, true)).toBeGreaterThanOrEqual(stands({ id: "fortress", rank: rank - 1 }, 2500, true));
  });
});

describe("Crushing Blow in a map", () => {
  test("hold and let go: one blow on the locked monster in front, none on those beside it, harder for the longer hold", () => {
    const blow = (heldMs: number) => {
      const field = warrior(taking("crushingblow"));
      const [near, locked, behind] = monsters(field, [{ x: 0.4, z: 1 }, { x: -0.3, z: 2.2 }, { x: 0, z: -1.5 }]);
      lockOn(field, "me", locked.id);
      const was = { ...locked };
      const events = [...holdAndLetGo(field, "crushingblow", heldMs), ...run(field, 500)];
      expect(ofKind(events, "cast")).toMatchObject([{ skill: "crushingblow", size: 2.8 }]);
      const hits = ofKind(events, "hit");
      expect(hits.map((hit) => [hit.monster, hit.skill])).toEqual([[locked.id, "crushingblow"]]);
      expect([near.hp, behind.hp]).toEqual([5000, 5000]);
      return { damage: hits[0].damage, full: jobSkillRoll(field.fighters.me, was, "crushingblow", 1, 1) };
    };
    // At the longest hold the blow is the full 507% roll (or its critical hit); at the shortest, 60% of that.
    const long = blow(1200);
    expect([long.full, Math.round(long.full * JOBS.warrior.critMultiplier)]).toContain(long.damage);
    expect(blow(300).damage).toBeLessThan(long.damage);
  });

  test("with no lock, the closest monster in front; with none in front, nothing, and the cooldown is spent", () => {
    const field = warrior(taking("crushingblow"));
    const [far, near] = monsters(field, [{ x: 0, z: 2.5 }, { x: 0.3, z: 1.2 }]);
    const hits = ofKind([...holdAndLetGo(field, "crushingblow", 1200), ...run(field, 500)], "hit");
    expect(hits.map((hit) => hit.monster)).toEqual([near.id]);
    expect(far.hp).toBe(5000);
  });
});

describe("Whirlwind in a map", () => {
  test("one hit on every monster all round, behind too, within the circle the hold grew; none past it", () => {
    const field = warrior(taking("whirlwind"));
    const [front, back, side, out] = monsters(field, [{ x: 0, z: 2 }, { x: 0, z: -2.5 }, { x: 2.8, z: 0 }, { x: 0, z: 3.3 }]);
    const events = [...holdAndLetGo(field, "whirlwind", 1200), ...run(field, 500)];
    expect(ofKind(events, "cast")).toMatchObject([{ skill: "whirlwind", size: 3.0667 }]);
    const hits = ofKind(events, "hit");
    expect(hits.map((hit) => hit.monster).sort()).toEqual([front.id, back.id, side.id]);
    expect(hits.every((hit) => hit.skill === "whirlwind")).toBe(true);
    expect(out.hp).toBe(5000);
  });

  test("the shortest hold reaches 1.8 units", () => {
    const field = warrior(taking("whirlwind"));
    const [near, mid] = monsters(field, [{ x: 0, z: -1.5 }, { x: 0, z: 2.5 }]);
    const hits = ofKind([...holdAndLetGo(field, "whirlwind", 300), ...run(field, 500)], "hit");
    expect(hits.map((hit) => hit.monster)).toEqual([near.id]);
    expect(mid.hp).toBe(5000);
  });
});

describe("Stunning Charge in a map", () => {
  test("rush into the first monster: it alone is hit, and it can't move or hurt anyone it touches for 1.67 s", () => {
    const field = warrior(taking("stunningcharge"));
    const [first, beside] = monsters(field, [{ x: 0, z: 1.5 }, { x: 0.8, z: 1.3 }], "slime", { chasing: "me", restUntil: 0 });
    press(field, "stunningcharge");
    const events = run(field, STEP_MS);
    const cast = ofKind(events, "cast");
    expect(cast).toMatchObject([{ skill: "stunningcharge", target: first.id }]);
    expect(ofKind(events, "hit").map((hit) => hit.monster)).toEqual([first.id]);
    expect(beside.hp).toBe(5000);
    expect(first.dazedUntil).toBe(cast[0].at + 1667);
    // Stand right against it: no bump while it is stunned.
    run(field, 600);
    const me = field.fighters.me;
    Object.assign(first, { x: me.x, z: me.z + 0.3, push: null });
    const at = { x: first.x, z: first.z };
    expect(ofKind(run(field, 500), "hurt")).toEqual([]);
    expect(first).toMatchObject(at);
    run(field, 600);
    expect(first.dazedUntil).toBeUndefined();
  });

  test("a boss takes the hit and is never stunned", () => {
    const field = warrior(taking("stunningcharge", 5));
    const [boss] = monsters(field, [{ x: 0, z: 1.5 }], "giant-snail", { nextStompAt: Infinity });
    press(field, "stunningcharge");
    expect(ofKind(run(field, STEP_MS), "hit")).toMatchObject([{ monster: boss.id, skill: "stunningcharge" }]);
    expect(boss.dazedUntil).toBeUndefined();
  });

  test("pressing Charge on a phone that knows only it casts the Stunning Charge taken", () => {
    const field = warrior(taking("stunningcharge"));
    const [first] = monsters(field, [{ x: 0, z: 1.5 }]);
    press(field, "rush");
    expect(ofKind(run(field, STEP_MS), "cast")).toMatchObject([{ skill: "stunningcharge", target: first.id }]);
    expect(first.dazedUntil).toBeGreaterThan(field.now);
  });
});

describe("Trample in a map", () => {
  test("rush 4.1 units on, right through the pack: every monster on the way is hit once, none off it, and no bump hurts", () => {
    const field = warrior(taking("trample"));
    const [a, b, c, off, past] = monsters(field, [{ x: 0, z: 1 }, { x: 0.6, z: 2.2 }, { x: -0.5, z: 3.6 }, { x: 2.5, z: 2 }, { x: 0, z: 6.5 }]);
    press(field, "trample");
    const events = [...run(field, STEP_MS), ...run(field, 600)];
    expect(ofKind(events, "cast")).toMatchObject([{ skill: "trample", to: { x: 0, z: 4.1111 } }]);
    const hits = ofKind(events, "hit");
    expect(hits.map((hit) => hit.monster).sort()).toEqual([a.id, b.id, c.id]);
    expect(hits.every((hit) => hit.skill === "trample")).toBe(true);
    expect([off.hp, past.hp]).toEqual([5000, 5000]);
    expect(field.fighters.me.z).toBeCloseTo(4.1111, 5);
    expect(ofKind(events, "hurt")).toEqual([]);
    expect(jobDistance("trample", 5)).toBeCloseTo(5, 3);
  });
});

describe("Trample's run (CodeRabbit on #867)", () => {
  test("each monster is hit as the Warrior reaches it, not when the run starts", () => {
    const field = warrior(taking("trample"));
    const [near, far] = monsters(field, [{ x: 0, z: 0.5 }, { x: 0, z: 3.5 }]);
    press(field, "trample");
    const start = run(field, STEP_MS);
    expect(ofKind(start, "hit").map((hit) => hit.monster)).toEqual([near.id]);
    expect(far.hp).toBe(5000);
    const rest = run(field, 600);
    expect(ofKind(rest, "hit").map((hit) => hit.monster)).toEqual([far.id]);
  });

  test("two reached in the same step are hit nearest first", () => {
    const field = warrior(taking("trample"));
    const [further, nearer] = monsters(field, [{ x: 0.3, z: 0.7 }, { x: -0.2, z: 0.2 }]);
    press(field, "trample");
    expect(ofKind(run(field, STEP_MS), "hit").map((hit) => hit.monster)).toEqual([nearer.id, further.id]);
  });

  test("one that steps into the way ahead during the run is hit too, once", () => {
    const field = warrior(taking("trample"));
    const [late] = monsters(field, [{ x: 3, z: 3 }]);
    press(field, "trample");
    run(field, STEP_MS);
    Object.assign(late, { x: 0.2, z: 3 });
    const hits = ofKind(run(field, 600), "hit");
    expect(hits.map((hit) => hit.monster)).toEqual([late.id]);
  });

  test("the way is 1 unit wide all along, its end too: no more, measured to the way itself", () => {
    const field = warrior(taking("trample"));
    // The run is from (0, 0) to (0, 4.11).
    const [wide, inside] = monsters(field, [{ x: 1, z: 4.8 }, { x: 0.6, z: 4.6 }]);
    press(field, "trample");
    const hits = ofKind([...run(field, STEP_MS), ...run(field, 600)], "hit");
    expect(hits.map((hit) => hit.monster)).toEqual([inside.id]);
    expect(wide.hp).toBe(5000);
  });
});

describe("Fortress in a map", () => {
  test("the guard cuts every bump by 51%, and nothing knocks the Warrior back while it lasts", () => {
    const field = warrior(taking("fortress"));
    monsters(field, []);
    press(field, "fortress");
    const cast = ofKind(run(field, STEP_MS), "cast");
    expect(cast).toMatchObject([{ skill: "fortress", lasts: 10511 }]);
    const me = field.fighters.me;
    expect(me.wall).toEqual({ until: cast[0].at + 10511, cut: 0.5134, steady: true });
    me.hp = 300;
    monsters(field, [{ x: 0, z: 0.2 }]);
    const hurt = ofKind(run(field, STEP_MS), "hurt");
    expect(hurt).toHaveLength(1);
    expect(me.push).toBeNull();
    expect(me).toMatchObject({ x: 0, z: 0 });
  });

  test("Iron Wall still lets a bump knock you back", () => {
    const field = warrior([{ id: "ironwall", level: 5 }]);
    monsters(field, []);
    press(field, "ironwall");
    run(field, STEP_MS);
    monsters(field, [{ x: 0, z: 0.2 }]);
    run(field, STEP_MS);
    expect(field.fighters.me.push).not.toBeNull();
  });
});

describe("War Cry in a map", () => {
  const withMates = () => {
    const field = warrior(taking("warcry"));
    addFighter(field, newFighter("near", { level: 20, exp: 0 }, { x: 2, z: 1 }, T0, undefined, {}, [], "mage", []));
    addFighter(field, newFighter("far", { level: 20, exp: 0 }, { x: 6, z: 0 }, T0, undefined, {}, [], "archer", []));
    return field;
  };

  test("you and every player within 3.1 units are guarded; those further aren't", () => {
    const field = withMates();
    monsters(field, []);
    press(field, "warcry");
    const cast = ofKind(run(field, STEP_MS), "cast");
    expect(cast).toMatchObject([{ skill: "warcry", lasts: 10267, size: 3.1111 }]);
    const until = cast[0].at + 10267;
    expect(field.fighters.me.wall).toEqual({ until, cut: 0.4778 });
    expect(field.fighters.near.wall).toEqual({ until, cut: 0.2934 });
    expect(field.fighters.far.wall).toBeNull();
  });

  test("a stronger guard already on someone stays", () => {
    const field = withMates();
    monsters(field, []);
    field.fighters.near.wall = { until: field.now + 20_000, cut: 0.5, steady: true };
    press(field, "warcry");
    run(field, STEP_MS);
    expect(field.fighters.near.wall).toMatchObject({ cut: 0.5, steady: true });
  });

  test("the monsters within it, a boss too, turn on the Warrior and stay on them, whoever else hits them, until the cry is over", () => {
    const field = withMates();
    const [slime, , out] = monsters(field, [{ x: 1.5, z: 1.5 }, { x: -2, z: 0 }, { x: 0, z: 5 }], "slime", { chasing: "near", restUntil: 0 });
    field.monsters[1] = { ...field.monsters[1], kind: "giant-snail", nextStompAt: Infinity };
    const boss = field.monsters[1];
    press(field, "warcry");
    const cast = ofKind(run(field, STEP_MS), "cast")[0];
    expect([slime.chasing, boss.chasing, out.chasing]).toEqual(["me", "me", "near"]);
    expect(slime.taunt).toEqual({ fighter: "me", until: cast.at + 10267 });
    // The Mage hits it: it stays on the Warrior.
    field.fighters.near.x = slime.x;
    field.fighters.near.z = slime.z - 1;
    field.fighters.near.heading = 0;
    field.fighters.near.input.attack = true;
    const hits = ofKind(run(field, 2000), "hit").filter((hit) => hit.by === "near" && hit.monster === slime.id);
    field.fighters.near.input.attack = false;
    expect(hits.length).toBeGreaterThan(0);
    expect(slime.chasing).toBe("me");
    run(field, 8400);
    expect(slime.taunt).toBeUndefined();
  });

  test("a monster held by the cry chases the Warrior however far they run, until the cry is over (CodeRabbit on #867)", () => {
    const field = warrior(taking("warcry", 5));
    const [slime] = monsters(field, [{ x: 1, z: 1 }], "slime", { chasing: null, restUntil: 0 });
    press(field, "warcry");
    run(field, STEP_MS);
    expect(slime.chasing).toBe("me");
    // Far past the chase's give-up distance, and longer than its give-up time.
    const me = field.fighters.me;
    for (let ms = 0; ms < 7000; ms += 500) {
      Object.assign(me, { x: slime.x + 12, z: slime.z, push: null });
      run(field, 500);
    }
    expect(slime.chasing).toBe("me");
    expect(slime.farSince).toBeNull();
  });
});

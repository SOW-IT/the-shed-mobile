// The Archer's upgrades (Daniel, 8 Dec 2026; docs/plains/DESIGN.md "Plan:
// upgrades"): Triple Shot and Piercing Arrow from Double Shot, Pinning Shot and
// Scatter Shot from Roll Shot, Arrow Storm and Falling Star from Arrow Rain. The
// tree, choosing and saving are in plainsUpgrades.test.ts.
import { describe, expect, test } from "vitest";
import { addFighter, advance, askCast, jobSkillRoll, newField, newFighter, pinned, STEP_MS, type Field, type FieldEvent, type Monster, type MonsterKind } from "./plains";
import { groundAimOf, isGroundAimed } from "./plainsGroundAim";
import {
  castAs,
  fallingStar,
  isChargeSkill,
  isRainSkill,
  isRollSkill,
  jobCooldownOf,
  jobDamageShare,
  jobDistance,
  jobRadius,
  jobSkillNumbers,
  jobSplashShare,
  JOB_SKILL_TABLE,
  knownBefore,
  pinMsOf,
  rainVolley,
  skillsOfJob,
  sustainedDps,
  UPGRADE_SET,
  upgradeFrom,
  upgradesOf,
  type JobSkillId,
  type LearnedJobSkills,
} from "./plainsJobs";

const T0 = 1_000_000;
const UPGRADES = ["tripleshot", "piercingarrow", "pinningshot", "scattershot", "arrowstorm", "fallingstar"] as const;
const taking = (id: JobSkillId, level = 1): LearnedJobSkills => [{ id: upgradeFrom(id) ?? id, level: 5 }, { id, level }];

const archer = (learned: LearnedJobSkills, level = 20) => {
  // The Plains 1 keeps the first layout: open ground round (0, 0), where The Forest 1 now has its thickets.
  const field = newField("plains1", T0, 11);
  addFighter(field, newFighter("me", { level, exp: 0 }, { x: 0, z: 0 }, T0, undefined, {}, [], "archer", learned));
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
const holdAndLetGo = (field: Field, skill: JobSkillId, heldMs: number, spot?: { x: number; z: number }) => {
  askCast(field, "me", skill, "charge", null);
  const charged = run(field, heldMs);
  askCast(field, "me", skill, "release", null, false, heldMs, spot);
  return [...charged, ...run(field, STEP_MS)];
};
/** One cast's damage share on one monster. */
const oneCast = (id: JobSkillId, rank: number) => {
  if (isRainSkill(id)) return rainVolley(rank, Infinity, id).ticks * jobDamageShare(id, rank);
  const hits = id === "tripleshot" ? 3 : id === "doubleshot" ? 2 : 1;
  return hits * jobDamageShare(id, rank);
};

describe("which skills are the Archer's upgrades", () => {
  test("every Archer skill opens a pair", () => {
    expect(skillsOfJob("archer")).toEqual(["doubleshot", "rollshot", "arrowrain", "hawkcompanion"]);
    expect(upgradesOf("hawkcompanion")).toEqual(["raptor", "scouthawk"]);
    expect(upgradesOf("doubleshot")).toEqual(["tripleshot", "piercingarrow"]);
    expect(upgradesOf("rollshot")).toEqual(["pinningshot", "scattershot"]);
    expect(upgradesOf("arrowrain")).toEqual(["arrowstorm", "fallingstar"]);
  });

  test("Roll Shot's upgrades roll; Arrow Rain's are held and aimed on the ground by the stick, the lock winning", () => {
    expect((["rollshot", "pinningshot", "scattershot", "doubleshot", "dodge"] as const).map(isRollSkill)).toEqual([true, true, true, false, false]);
    expect((["arrowstorm", "fallingstar", "tripleshot", "piercingarrow", "pinningshot", "scattershot"] as const).map(isChargeSkill)).toEqual([true, true, false, false, false, false]);
    for (const id of ["arrowstorm", "fallingstar"] as const) {
      expect(isGroundAimed(id)).toBe(true);
      expect(groundAimOf(id, 5)).toEqual(groundAimOf("arrowrain", 5));
    }
    expect(jobDistance("pinningshot", 1)).toBe(2.5);
    expect(jobDistance("scattershot", 5)).toBe(2.5);
  });

  test("they came in a third round: a phone that knows the second round knows them by the skill they come from", () => {
    expect(UPGRADE_SET).toBeGreaterThanOrEqual(3);
    for (const id of UPGRADES) {
      const from = upgradeFrom(id);
      expect(knownBefore(id)).toBe(from);
      expect(knownBefore(id, 1)).toBe(from);
      expect(knownBefore(id, 2)).toBe(from);
      expect(knownBefore(id, 3)).toBe(id);
      expect(castAs({ jobSkills: taking(id) }, from ?? id)).toBe(id);
    }
    // The Mage's are still known from their rounds.
    expect(knownBefore("warp", 2)).toBe("warp");
    expect(knownBefore("fireball", 1)).toBe("fireball");
  });
});

describe("the numbers Daniel decided (8 Dec; rank 1 are his, written in the old ranks 1 to 10)", () => {
  // Since 17 Dec ranks go to 5: rank r reads old rank 2r, and an upgrade carries its skill's top-rank 10% more and 10% shorter cooldown at every rank.
  test("Triple Shot: 3 x 126% at 5.3 s at rank 1 (old rank 2), to 3 x 163% at 4.6 s at rank 5 (Daniel's 3 x 110% at 6 s, to 148% at 5.1 s)", () => {
    expect(JOB_SKILL_TABLE.tripleshot.damage).toEqual([1.1, 0.042222]);
    expect(JOB_SKILL_TABLE.tripleshot.cooldownMs).toEqual([4615.4, -76.92]);
    expect(jobDamageShare("tripleshot", 1)).toBeCloseTo(1.2564, 9);
    expect(jobDamageShare("tripleshot", 5)).toBeCloseTo(1.628, 9);
    expect([1, 2, 3, 4, 5].map((rank) => jobSkillNumbers("tripleshot", rank).split(", ").at(-1))).toEqual(["5.3 s cooldown", "5.1 s cooldown", "5 s cooldown", "4.8 s cooldown", "4.6 s cooldown"]);
    expect(jobSkillNumbers("tripleshot", 1)).toBe("3 x 126% damage, 5.5 units away, 5.3 s cooldown");
    expect(jobSkillNumbers("tripleshot", 5)).toBe("3 x 163% damage, 5.5 units away, 4.6 s cooldown");
  });

  test("Piercing Arrow: 320% first and 138% behind at rank 1, to 418% and 275% at rank 5, at Double Shot's rank-5 cooldown (Daniel's 280% and 110%, to 380% and 250%)", () => {
    expect(JOB_SKILL_TABLE.piercingarrow.damage).toEqual([2.8, 0.11111]);
    expect(JOB_SKILL_TABLE.piercingarrow.splash).toEqual([1.1, 0.15556]);
    expect(jobDamageShare("piercingarrow", 1)).toBeCloseTo(3.2022, 9);
    expect(jobSplashShare("piercingarrow", 1)).toBeCloseTo(1.3812, 9);
    expect(jobDamageShare("piercingarrow", 5)).toBeCloseTo(4.18, 9);
    expect(jobSplashShare("piercingarrow", 5)).toBeCloseTo(2.75, 9);
    expect(jobSkillNumbers("piercingarrow", 1)).toBe("320% damage, 138% to those behind it in a line 5.5 units long, 4.9 s cooldown");
    expect(jobSkillNumbers("piercingarrow", 5)).toBe("418% damage, 275% to those behind it in a line 5.5 units long, 4.9 s cooldown");
  });

  test("Pinning Shot: 163% and pinned 1.67 s at rank 1, to 231% and 3 s; Scatter Shot: 150% each, to 209%; both at Roll Shot's rank-5 cooldown (Daniel's 140% and 1.5 s, 130%)", () => {
    expect(JOB_SKILL_TABLE.pinningshot.damage[0]).toBe(1.4);
    expect(JOB_SKILL_TABLE.pinningshot.pinMs).toEqual([1500, 166.6667]);
    expect(JOB_SKILL_TABLE.scattershot.damage[0]).toBe(1.3);
    expect(pinMsOf(1)).toBe(1667);
    expect(pinMsOf(5)).toBe(3000);
    expect(jobSkillNumbers("pinningshot", 1)).toBe("163% damage, 5.5 units away, pinned 1.67 s, 6.2 s cooldown");
    expect(jobSkillNumbers("pinningshot", 5)).toBe("231% damage, 5.5 units away, pinned 3 s, 6.2 s cooldown");
    expect(jobSkillNumbers("scattershot", 1)).toBe("150% damage each to up to 3 monsters, 5.5 units away, 6.2 s cooldown");
    expect(jobSkillNumbers("scattershot", 5)).toBe("209% damage each to up to 3 monsters, 5.5 units away, 6.2 s cooldown");
    for (const id of ["pinningshot", "scattershot"] as const) for (let rank = 1; rank <= 5; rank++) expect(jobCooldownOf(id, rank)).toBe(jobCooldownOf("rollshot", 5));
    for (let rank = 1; rank <= 5; rank++) expect(jobCooldownOf("piercingarrow", rank)).toBe(jobCooldownOf("doubleshot", 5));
  });

  test("Arrow Storm: up to 8 volleys of 52% in 2.47 units at rank 1, to 72% in 3.0; Falling Star: 464% in 1.64 units 0.8 s after, to 660% in 2.0 (Daniel's 45% in 2.4, 400% in 1.6)", () => {
    expect(JOB_SKILL_TABLE.arrowstorm.damage[0]).toBe(0.45);
    expect(JOB_SKILL_TABLE.arrowstorm.radius[0]).toBe(2.4);
    expect(JOB_SKILL_TABLE.fallingstar.damage[0]).toBe(4);
    expect(JOB_SKILL_TABLE.fallingstar.radius[0]).toBe(1.6);
    expect(rainVolley(1, Infinity, "arrowstorm")).toMatchObject({ ticks: 8, share: 0.5194, radius: 2.4667 });
    expect(rainVolley(1, 300, "arrowstorm").ticks).toBe(2);
    expect(rainVolley(5, Infinity, "arrowstorm").share).toBeCloseTo(0.715, 9);
    expect(jobRadius("arrowstorm", 5)).toBeCloseTo(3, 9);
    expect(fallingStar(1)).toEqual({ share: 4.6444, radius: 1.6444, landsMs: 800 });
    expect(fallingStar(5).share).toBeCloseTo(6.6, 9);
    expect(fallingStar(5).radius).toBeCloseTo(2, 9);
    for (const id of ["arrowstorm", "fallingstar"] as const) for (let rank = 1; rank <= 5; rank++) expect(jobCooldownOf(id, rank)).toBe(jobCooldownOf("arrowrain", 5));
    expect(jobSkillNumbers("arrowstorm", 1)).toBe("52% damage a volley, up to 8, in 2.5 units, 5.5 units away, 11.1 s cooldown");
    expect(jobSkillNumbers("fallingstar", 5)).toBe("660% damage in 2.0 units, 5.5 units away, lands after 0.8 s, 11.1 s cooldown");
  });
});

describe("balance", () => {
  const today = sustainedDps("archer", 5);

  test("rank 1 of each upgrade beats rank 5 of its parent in one cast and over a fight, and each rank beats the last", () => {
    for (const id of UPGRADES) {
      const from = upgradeFrom(id) as JobSkillId;
      expect(oneCast(id, 1), id).toBeGreaterThan(oneCast(from, 5));
      expect(sustainedDps("archer", 5, { id, rank: 1 }), id).toBeGreaterThan(today);
      for (let rank = 2; rank <= 5; rank++) expect(sustainedDps("archer", 5, { id, rank })).toBeGreaterThan(sustainedDps("archer", 5, { id, rank: rank - 1 }));
    }
  });

  test("a maxed Triple Shot lifts the Archer about 25%: within 3 points", () => {
    const gain = sustainedDps("archer", 5, { id: "tripleshot", rank: 5 }) / today - 1;
    expect(gain).toBeGreaterThan(0.22);
    expect(gain).toBeLessThan(0.28);
    // Triple Shot is the main gain on one monster: no other upgrade, maxed, lifts the Archer as much.
    const main = sustainedDps("archer", 5, { id: "tripleshot", rank: 5 });
    for (const id of UPGRADES.filter((upgrade) => upgrade !== "tripleshot")) expect(sustainedDps("archer", 5, { id, rank: 5 }), id).toBeLessThan(main);
  });

  test("the area upgrades gain less on one monster on purpose: Piercing Arrow less than Triple Shot at every rank", () => {
    for (let rank = 1; rank <= 5; rank++) expect(sustainedDps("archer", 5, { id: "piercingarrow", rank })).toBeLessThan(sustainedDps("archer", 5, { id: "tripleshot", rank }));
    // On a line of three, one Piercing Arrow at rank 5 (418% + 2 x 275%) outdoes a Triple Shot (3 x 163%).
    expect(jobDamageShare("piercingarrow", 5) + 2 * jobSplashShare("piercingarrow", 5)).toBeGreaterThan(oneCast("tripleshot", 5));
  });

  test("the order holds: maxed, the Archer stays ahead of the maxed Mage, within 7% (3% before the rank-5 bonus of 17 Dec 2026); today's order is unchanged", () => {
    const archerMaxed = sustainedDps("archer", 5, { id: "tripleshot", rank: 5 });
    const mageMaxed = sustainedDps("mage", 5, { id: "tripleclaw", rank: 5 });
    expect(archerMaxed).toBeGreaterThan(mageMaxed);
    expect(archerMaxed / mageMaxed - 1).toBeLessThan(0.07);
    expect(sustainedDps("rogue", 5)).toBeGreaterThan(sustainedDps("warrior", 5));
    expect(sustainedDps("warrior", 5)).toBeGreaterThan(today);
    expect(today).toBeGreaterThan(sustainedDps("mage", 5));
  });
});

describe("Triple Shot in a map", () => {
  test("three arrows at the monster in reach, 200 ms apart, each for 126% at rank 1", () => {
    const field = archer(taking("tripleshot"));
    const [slime] = monsters(field, [{ x: 0, z: 3 }]);
    press(field, "tripleshot");
    const cast = ofKind(run(field, STEP_MS), "cast");
    expect(cast).toMatchObject([{ skill: "tripleshot", target: slime.id }]);
    const was = { ...slime };
    const hits = ofKind(run(field, 900), "hit");
    expect(hits.map((hit) => hit.skill)).toEqual(["tripleshot", "tripleshot", "tripleshot"]);
    expect(hits[1].at - hits[0].at).toBe(200);
    expect(hits[2].at - hits[1].at).toBe(200);
    expect(hits[0].damage).toBe(jobSkillRoll(field.fighters.me, was, "tripleshot", 1, 1));
  });

  test("pressing Double Shot casts the Triple Shot you took", () => {
    const field = archer(taking("tripleshot"));
    monsters(field, [{ x: 0, z: 3 }]);
    press(field, "doubleshot");
    expect(ofKind(run(field, STEP_MS), "cast")).toMatchObject([{ skill: "tripleshot" }]);
    expect(ofKind(run(field, 900), "hit")).toHaveLength(3);
  });
});

describe("Piercing Arrow in a map", () => {
  test("one arrow through the line: the first takes 320%, each behind it 138% at rank 1, one off the line nothing", () => {
    const field = archer(taking("piercingarrow"));
    const [first, second, third, aside] = monsters(field, [{ x: 0, z: 2 }, { x: 0.3, z: 3.5 }, { x: -0.2, z: 5 }, { x: 2, z: 3 }]);
    press(field, "piercingarrow");
    run(field, STEP_MS);
    const was = { first: { ...first }, second: { ...second } };
    const events = run(field, 700);
    const hits = ofKind(events, "hit");
    expect(hits.map((hit) => hit.monster)).toEqual([first.id, second.id, third.id]);
    expect(hits.every((hit) => hit.skill === "piercingarrow")).toBe(true);
    expect(hits[0].damage).toBeGreaterThan(hits[1].damage);
    expect(hits[0].damage).toBe(jobSkillRoll(field.fighters.me, was.first, "piercingarrow", 1, 1));
    expect(aside.hp).toBe(5000);
    // One arrow is drawn, the whole length of the line.
    expect(ofKind(events, "shot")).toMatchObject([{ skill: "piercingarrow", from: { x: 0, z: 0 } }]);
    expect(ofKind(events, "shot")[0].to.z).toBeCloseTo(5.5, 1);
  });

  test("with nothing in reach it flies straight ahead and hits nothing", () => {
    const field = archer(taking("piercingarrow"));
    monsters(field, [{ x: 0, z: 9 }]);
    press(field, "piercingarrow");
    const events = [...run(field, STEP_MS), ...run(field, 700)];
    expect(ofKind(events, "hit")).toHaveLength(0);
    expect(ofKind(events, "shot")).toHaveLength(1);
  });
});

describe("Pinning Shot in a map", () => {
  test("you roll back 2.5 units and the arrow pins its target for 1.67 s at rank 1: it doesn't move, then it can", () => {
    const field = archer(taking("pinningshot"));
    const [slime] = monsters(field, [{ x: 0, z: 3 }]);
    press(field, "pinningshot");
    run(field, STEP_MS);
    const hits = ofKind(run(field, 400), "hit");
    expect(hits).toMatchObject([{ skill: "pinningshot", monster: slime.id }]);
    const pinnedAt = hits[0].at;
    expect(slime.pinnedUntil).toBe(pinnedAt + 1667);
    expect(slime.push).toBeNull();
    // It chases the Archer, but not while pinned.
    slime.chasing = "me";
    const at = { x: slime.x, z: slime.z };
    run(field, 1000);
    expect(field.fighters.me.z).toBeCloseTo(-2.5, 1);
    expect(slime).toMatchObject(at);
    expect(pinned(slime, field.now)).toBe(true);
    run(field, 1500);
    expect(pinned(slime, field.now)).toBe(false);
    expect(slime.pinnedUntil).toBeUndefined();
    expect(slime.z).toBeLessThan(at.z);
  });

  test("a pinned monster isn't knocked back by other hits either, and still hurts whoever stands beside it", () => {
    const field = archer(taking("pinningshot", 5));
    const [slime] = monsters(field, [{ x: 0, z: 3 }]);
    press(field, "pinningshot");
    run(field, STEP_MS);
    const [hit] = ofKind(run(field, 400), "hit");
    expect(slime.pinnedUntil).toBe(hit.at + 3000);
    const at = { x: slime.x, z: slime.z };
    // The Archer walks up beside it and is hurt; their basic shots don't move it.
    Object.assign(field.fighters.me, { x: 0, z: at.z - 0.3 });
    const events = run(field, 1500);
    expect(ofKind(events, "hurt").length).toBeGreaterThan(0);
    expect(slime).toMatchObject(at);
  });

  test("a monkey pinned mid-throw stays put while its coconut flies on (CodeRabbit on #864)", () => {
    const throwing = (pinnedUntil?: number) => {
      const field = archer(taking("pinningshot"));
      const [monkey] = monsters(field, [{ x: 0, z: 4 }], "monkey", { chasing: "me", ...(pinnedUntil === undefined ? {} : { pinnedUntil: T0 + pinnedUntil }) });
      monkey.move = { kind: "throw", at: field.now, from: { x: 0, z: 4 }, to: { x: 0, z: 0 } };
      run(field, 300);
      return { monkey, thrown: monkey.move !== null };
    };
    expect(throwing().monkey.z).toBeLessThan(4);
    const pinnedMonkey = throwing(5000);
    expect(pinnedMonkey.monkey).toMatchObject({ x: 0, z: 4, moving: false });
    expect(pinnedMonkey.thrown).toBe(true);
  });

  test("the pin keeps the time it began through later hits, and both go when it runs out", () => {
    const field = archer(taking("pinningshot", 5));
    const [slime] = monsters(field, [{ x: 0, z: 3 }]);
    press(field, "pinningshot");
    run(field, STEP_MS);
    const [hit] = ofKind(run(field, 400), "hit");
    expect(slime.pinnedAt).toBe(hit.at);
    // The Archer's basic shots land on it while it is pinned: the pin began when it did.
    field.fighters.me.input.attack = true;
    run(field, 1500);
    field.fighters.me.input.attack = false;
    expect(slime.hitAt).toBeGreaterThan(hit.at);
    expect(slime.pinnedAt).toBe(hit.at);
    run(field, 2000);
    expect(slime.pinnedUntil).toBeUndefined();
    expect(slime.pinnedAt).toBeUndefined();
  });

  test("a boss takes the hit and is never pinned", () => {
    const field = archer(taking("pinningshot", 5));
    const [boss] = monsters(field, [{ x: 0, z: 3 }], "giant-snail", { nextStompAt: Infinity });
    press(field, "pinningshot");
    run(field, STEP_MS);
    expect(ofKind(run(field, 400), "hit")).toHaveLength(1);
    expect(boss.hp).toBeLessThan(5000);
    expect(boss.pinnedUntil).toBeUndefined();
  });
});

describe("Scatter Shot in a map", () => {
  test("you roll back and three arrows go, one each at up to three monsters in front", () => {
    const field = archer(taking("scattershot"));
    const [a, b, c, d, behind] = monsters(field, [{ x: 0, z: 2 }, { x: 1.5, z: 3 }, { x: -1.5, z: 3 }, { x: 0, z: 4.5 }, { x: 0, z: -6 }]);
    press(field, "scattershot");
    run(field, STEP_MS);
    const events = run(field, 400);
    const hits = ofKind(events, "hit");
    expect(hits).toHaveLength(3);
    expect(hits.every((hit) => hit.skill === "scattershot")).toBe(true);
    // The one it was cast at, then the closest.
    expect(hits.map((hit) => hit.monster).sort()).toEqual([a.id, b.id, c.id]);
    expect(d.hp).toBe(5000);
    expect(behind.hp).toBe(5000);
    expect(ofKind(events, "shot")).toHaveLength(0);
  });

  test("with one monster in front, it takes one arrow and the other two fly on", () => {
    const field = archer(taking("scattershot"));
    const [one] = monsters(field, [{ x: 0, z: 3 }]);
    press(field, "scattershot");
    run(field, STEP_MS);
    const events = run(field, 400);
    expect(ofKind(events, "hit")).toMatchObject([{ monster: one.id, skill: "scattershot" }]);
    expect(one.hp).toBe(5000 - ofKind(events, "hit")[0].damage);
    expect(ofKind(events, "shot")).toHaveLength(2);
  });
});

describe("Arrow Storm in a map", () => {
  test("a full hold rains eight volleys on the spot, 2.47 units wide at rank 1, reaching what an Arrow Rain's circle at rank 5 wouldn't", () => {
    const field = archer(taking("arrowstorm"));
    const [middle, wide] = monsters(field, [{ x: 0, z: 4 }, { x: 2.2, z: 4 }]);
    const cast = ofKind(holdAndLetGo(field, "arrowstorm", 1500, { x: 0, z: 4 }), "cast");
    expect(cast).toMatchObject([{ skill: "arrowstorm", spot: { x: 0, z: 4 }, size: 2.4667 }]);
    const hits = ofKind(run(field, 4000), "hit");
    expect(hits.filter((hit) => hit.monster === middle.id)).toHaveLength(8);
    // The one on the edge is in it from the first volley (the volleys push it about, out and back in).
    expect(hits[0].at).toBe(hits[1].at);
    expect(hits.filter((hit) => hit.monster === wide.id).length).toBeGreaterThan(4);
    expect(hits.every((hit) => hit.skill === "arrowstorm")).toBe(true);
    expect(jobRadius("arrowrain", 5)).toBeLessThan(2.2);
  });

  test("a short hold is a short storm", () => {
    const field = archer(taking("arrowstorm"));
    const [middle] = monsters(field, [{ x: 0, z: 4 }]);
    holdAndLetGo(field, "arrowstorm", 350, { x: 0, z: 4 });
    expect(ofKind(run(field, 4000), "hit").filter((hit) => hit.monster === middle.id)).toHaveLength(2);
  });
});

describe("Falling Star in a map", () => {
  test("one great arrow lands 0.8 s after you let go, on every monster within 1.64 units of the mark at rank 1, and nothing before", () => {
    const field = archer(taking("fallingstar"));
    const [middle, edge, out] = monsters(field, [{ x: 0, z: 4 }, { x: 1.4, z: 4 }, { x: 0, z: 6 }]);
    const cast = ofKind(holdAndLetGo(field, "fallingstar", 350, { x: 0, z: 4 }), "cast");
    expect(cast).toMatchObject([{ skill: "fallingstar", spot: { x: 0, z: 4 }, size: 1.6444, lasts: 800 }]);
    const was = { ...middle };
    expect(ofKind(run(field, 700), "hit")).toHaveLength(0);
    const hits = ofKind(run(field, 200), "hit");
    expect(hits.map((hit) => hit.monster).sort()).toEqual([middle.id, edge.id]);
    expect(hits.every((hit) => hit.skill === "fallingstar")).toBe(true);
    expect(hits.find((hit) => hit.monster === middle.id)?.damage).toBe(jobSkillRoll(field.fighters.me, was, "fallingstar", 1, 0));
    expect(out.hp).toBe(5000);
    expect(ofKind(run(field, 2000), "hit")).toHaveLength(0);
    expect(field.fighters.me.volley).toBeNull();
  });

  test("it lands 0.8 s after the release however far ahead the Archer's phone runs (CodeRabbit on #864)", () => {
    const field = archer(taking("fallingstar"));
    field.fighters.me.lead = 300;
    monsters(field, [{ x: 0, z: 4 }]);
    holdAndLetGo(field, "fallingstar", 350, { x: 0, z: 4 });
    expect(ofKind(run(field, 700), "hit")).toHaveLength(0);
    expect(ofKind(run(field, 200), "hit")).toHaveLength(1);
  });

  test("pressing Arrow Rain on a phone that knows only it casts the Falling Star taken", () => {
    const field = archer(taking("fallingstar"));
    monsters(field, [{ x: 0, z: 4 }]);
    const cast = ofKind(holdAndLetGo(field, "arrowrain", 400, { x: 0, z: 4 }), "cast");
    expect(cast).toMatchObject([{ skill: "fallingstar" }]);
    expect(ofKind(run(field, 900), "hit")).toMatchObject([{ skill: "fallingstar" }]);
  });
});

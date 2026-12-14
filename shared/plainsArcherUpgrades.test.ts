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
const taking = (id: JobSkillId, level = 1): LearnedJobSkills => [{ id: upgradeFrom(id) ?? id, level: 10 }, { id, level }];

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
    expect(skillsOfJob("archer")).toEqual(["doubleshot", "rollshot", "arrowrain"]);
    expect(upgradesOf("doubleshot")).toEqual(["tripleshot", "piercingarrow"]);
    expect(upgradesOf("rollshot")).toEqual(["pinningshot", "scattershot"]);
    expect(upgradesOf("arrowrain")).toEqual(["arrowstorm", "fallingstar"]);
  });

  test("Roll Shot's upgrades roll; Arrow Rain's are held and aimed on the ground by the stick, the lock winning", () => {
    expect((["rollshot", "pinningshot", "scattershot", "doubleshot", "dodge"] as const).map(isRollSkill)).toEqual([true, true, true, false, false]);
    expect((["arrowstorm", "fallingstar", "tripleshot", "piercingarrow", "pinningshot", "scattershot"] as const).map(isChargeSkill)).toEqual([true, true, false, false, false, false]);
    for (const id of ["arrowstorm", "fallingstar"] as const) {
      expect(isGroundAimed(id)).toBe(true);
      expect(groundAimOf(id, 10)).toEqual(groundAimOf("arrowrain", 10));
    }
    expect(jobDistance("pinningshot", 1)).toBe(2.5);
    expect(jobDistance("scattershot", 10)).toBe(2.5);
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

describe("the numbers Daniel decided (8 Dec; rank 1 are his)", () => {
  test("Triple Shot: 3 x 110% at 6 s, to 3 x 148% at 5.1 s (0.1 s less a rank)", () => {
    expect(jobDamageShare("tripleshot", 1)).toBeCloseTo(1.1, 9);
    expect(jobDamageShare("tripleshot", 10)).toBeCloseTo(1.48, 3);
    expect([1, 2, 5, 10].map((rank) => jobSkillNumbers("tripleshot", rank).split(", ").at(-1))).toEqual(["6 s cooldown", "5.9 s cooldown", "5.6 s cooldown", "5.1 s cooldown"]);
    expect(jobSkillNumbers("tripleshot", 1)).toBe("3 x 110% damage, 5.5 units away, 6 s cooldown");
    expect(jobSkillNumbers("tripleshot", 10)).toBe("3 x 148% damage, 5.5 units away, 5.1 s cooldown");
  });

  test("Piercing Arrow: 280% first and 110% behind, to 380% and 250%, at Double Shot's rank-10 cooldown", () => {
    expect(jobDamageShare("piercingarrow", 1)).toBeCloseTo(2.8, 9);
    expect(jobSplashShare("piercingarrow", 1)).toBeCloseTo(1.1, 9);
    expect(jobDamageShare("piercingarrow", 10)).toBeCloseTo(3.8, 3);
    expect(jobSplashShare("piercingarrow", 10)).toBeCloseTo(2.5, 3);
    expect(jobSkillNumbers("piercingarrow", 1)).toBe("280% damage, 110% to those behind it in a line 5.5 units long, 5.5 s cooldown");
    expect(jobSkillNumbers("piercingarrow", 10)).toBe("380% damage, 250% to those behind it in a line 5.5 units long, 5.5 s cooldown");
  });

  test("Pinning Shot: 140% and pinned 1.5 s, to 210% and 3 s; Scatter Shot: 130% each, to 190%; both at Roll Shot's rank-10 cooldown", () => {
    expect(pinMsOf(1)).toBe(1500);
    expect(pinMsOf(10)).toBe(3000);
    expect(jobSkillNumbers("pinningshot", 1)).toBe("140% damage, 5.5 units away, pinned 1.5 s, 6.9 s cooldown");
    expect(jobSkillNumbers("pinningshot", 10)).toBe("210% damage, 5.5 units away, pinned 3 s, 6.9 s cooldown");
    expect(jobSkillNumbers("scattershot", 1)).toBe("130% damage each to up to 3 monsters, 5.5 units away, 6.9 s cooldown");
    expect(jobSkillNumbers("scattershot", 10)).toBe("190% damage each to up to 3 monsters, 5.5 units away, 6.9 s cooldown");
    for (const id of ["pinningshot", "scattershot"] as const) for (let rank = 1; rank <= 10; rank++) expect(jobCooldownOf(id, rank)).toBe(jobCooldownOf("rollshot", 10));
    for (let rank = 1; rank <= 10; rank++) expect(jobCooldownOf("piercingarrow", rank)).toBe(jobCooldownOf("doubleshot", 10));
  });

  test("Arrow Storm: up to 8 volleys of 45% in 2.4 units, to 65% in 3.0; Falling Star: 400% in 1.6 units 0.8 s after, to 600% in 2.0", () => {
    expect(rainVolley(1, Infinity, "arrowstorm")).toMatchObject({ ticks: 8, share: 0.45, radius: 2.4 });
    expect(rainVolley(1, 300, "arrowstorm").ticks).toBe(2);
    expect(rainVolley(10, Infinity, "arrowstorm").share).toBeCloseTo(0.65, 3);
    expect(jobRadius("arrowstorm", 10)).toBeCloseTo(3, 3);
    expect(fallingStar(1)).toEqual({ share: 4, radius: 1.6, landsMs: 800 });
    expect(fallingStar(10).share).toBeCloseTo(6, 3);
    expect(fallingStar(10).radius).toBeCloseTo(2, 3);
    for (const id of ["arrowstorm", "fallingstar"] as const) for (let rank = 1; rank <= 10; rank++) expect(jobCooldownOf(id, rank)).toBe(jobCooldownOf("arrowrain", 10));
    expect(jobSkillNumbers("arrowstorm", 1)).toBe("45% damage a volley, up to 8, in 2.4 units, 5.5 units away, 12.4 s cooldown");
    expect(jobSkillNumbers("fallingstar", 10)).toBe("600% damage in 2.0 units, 5.5 units away, lands after 0.8 s, 12.4 s cooldown");
  });
});

describe("balance", () => {
  const today = sustainedDps("archer", 10);

  test("rank 1 of each upgrade beats rank 10 of its parent in one cast and over a fight, and each rank beats the last", () => {
    for (const id of UPGRADES) {
      const from = upgradeFrom(id) as JobSkillId;
      expect(oneCast(id, 1), id).toBeGreaterThan(oneCast(from, 10));
      expect(sustainedDps("archer", 10, { id, rank: 1 }), id).toBeGreaterThan(today);
      for (let rank = 2; rank <= 10; rank++) expect(sustainedDps("archer", 10, { id, rank })).toBeGreaterThan(sustainedDps("archer", 10, { id, rank: rank - 1 }));
    }
  });

  test("a maxed Triple Shot lifts the Archer about 25%: within 3 points", () => {
    const gain = sustainedDps("archer", 10, { id: "tripleshot", rank: 10 }) / today - 1;
    expect(gain).toBeGreaterThan(0.22);
    expect(gain).toBeLessThan(0.28);
    // Triple Shot is the main gain on one monster: no other upgrade, maxed, lifts the Archer as much.
    const main = sustainedDps("archer", 10, { id: "tripleshot", rank: 10 });
    for (const id of UPGRADES.filter((upgrade) => upgrade !== "tripleshot")) expect(sustainedDps("archer", 10, { id, rank: 10 }), id).toBeLessThan(main);
  });

  test("the area upgrades gain less on one monster on purpose: Piercing Arrow less than Triple Shot at every rank", () => {
    for (let rank = 1; rank <= 10; rank++) expect(sustainedDps("archer", 10, { id: "piercingarrow", rank })).toBeLessThan(sustainedDps("archer", 10, { id: "tripleshot", rank }));
    // On a line of three, one Piercing Arrow at rank 10 (380% + 2 x 250%) outdoes a Triple Shot (3 x 148%).
    expect(jobDamageShare("piercingarrow", 10) + 2 * jobSplashShare("piercingarrow", 10)).toBeGreaterThan(oneCast("tripleshot", 10));
  });

  test("the order holds: maxed, the Archer stays ahead of the maxed Mage, within 3%; today's order is unchanged", () => {
    const archerMaxed = sustainedDps("archer", 10, { id: "tripleshot", rank: 10 });
    const mageMaxed = sustainedDps("mage", 10, { id: "tripleclaw", rank: 10 });
    expect(archerMaxed).toBeGreaterThan(mageMaxed);
    expect(archerMaxed / mageMaxed - 1).toBeLessThan(0.03);
    expect(sustainedDps("rogue", 10)).toBeGreaterThan(sustainedDps("warrior", 10));
    expect(sustainedDps("warrior", 10)).toBeGreaterThan(today);
    expect(today).toBeGreaterThan(sustainedDps("mage", 10));
  });
});

describe("Triple Shot in a map", () => {
  test("three arrows at the monster in reach, 200 ms apart, each for 110%", () => {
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
  test("one arrow through the line: the first takes 280%, each behind it 110%, one off the line nothing", () => {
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
  test("you roll back 2.5 units and the arrow pins its target for 1.5 s: it doesn't move, then it can", () => {
    const field = archer(taking("pinningshot"));
    const [slime] = monsters(field, [{ x: 0, z: 3 }]);
    press(field, "pinningshot");
    run(field, STEP_MS);
    const hits = ofKind(run(field, 400), "hit");
    expect(hits).toMatchObject([{ skill: "pinningshot", monster: slime.id }]);
    const pinnedAt = hits[0].at;
    expect(slime.pinnedUntil).toBe(pinnedAt + 1500);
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
    const field = archer(taking("pinningshot", 10));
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
    const field = archer(taking("pinningshot", 10));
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
    const field = archer(taking("pinningshot", 10));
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
  test("a full hold rains eight volleys on the spot, 2.4 units wide, reaching what an Arrow Rain's circle wouldn't", () => {
    const field = archer(taking("arrowstorm"));
    const [middle, wide] = monsters(field, [{ x: 0, z: 4 }, { x: 2.2, z: 4 }]);
    const cast = ofKind(holdAndLetGo(field, "arrowstorm", 1500, { x: 0, z: 4 }), "cast");
    expect(cast).toMatchObject([{ skill: "arrowstorm", spot: { x: 0, z: 4 }, size: 2.4 }]);
    const hits = ofKind(run(field, 4000), "hit");
    expect(hits.filter((hit) => hit.monster === middle.id)).toHaveLength(8);
    // The one on the edge is in it from the first volley (the volleys push it about, out and back in).
    expect(hits[0].at).toBe(hits[1].at);
    expect(hits.filter((hit) => hit.monster === wide.id).length).toBeGreaterThan(4);
    expect(hits.every((hit) => hit.skill === "arrowstorm")).toBe(true);
    expect(jobRadius("arrowrain", 10)).toBeLessThan(2.2);
  });

  test("a short hold is a short storm", () => {
    const field = archer(taking("arrowstorm"));
    const [middle] = monsters(field, [{ x: 0, z: 4 }]);
    holdAndLetGo(field, "arrowstorm", 350, { x: 0, z: 4 });
    expect(ofKind(run(field, 4000), "hit").filter((hit) => hit.monster === middle.id)).toHaveLength(2);
  });
});

describe("Falling Star in a map", () => {
  test("one great arrow lands 0.8 s after you let go, on every monster within 1.6 units of the mark, and nothing before", () => {
    const field = archer(taking("fallingstar"));
    const [middle, edge, out] = monsters(field, [{ x: 0, z: 4 }, { x: 1.4, z: 4 }, { x: 0, z: 6 }]);
    const cast = ofKind(holdAndLetGo(field, "fallingstar", 350, { x: 0, z: 4 }), "cast");
    expect(cast).toMatchObject([{ skill: "fallingstar", spot: { x: 0, z: 4 }, size: 1.6, lasts: 800 }]);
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

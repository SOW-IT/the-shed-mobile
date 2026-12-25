// The Archer's fourth skill (docs/plains/plans/skills-layer3.md, section 4; PR 8 of the skills rework): Hawk Companion,
// from Lv. 20, with Raptor and Scout Hawk under it and Sky Hunter and Eagle Eye under those. The room's messages to
// older phones are in plainsRoom.test.ts ("the eleventh round").
import { describe, expect, test } from "vitest";
import { addFighter, advance, askCast, GIANT_BULL_KIND, newField, newFighter, setJob, type Field, type FieldEvent, type MonsterKind } from "./plains";
import { canRaiseJobSkill, hawkOf, HAWK_LEASH, JOBS, jobCooldownOf, jobPointsToSpend, jobSkillRow, JOB_SKILL_MAX, knownBefore, opensAtOf, skillLineDps, topThreeDps, unknownTo, upgradesOf, type JobSkillId, type LearnedJobSkills } from "./plainsJobs";

const T0 = 1_000_000;
const THREE: LearnedJobSkills = [{ id: "doubleshot", level: 5 }, { id: "rollshot", level: 5 }, { id: "arrowrain", level: 5 }];
const FAMILY = ["hawkcompanion", "raptor", "scouthawk", "skyhunter", "eagleeye"] as const;

const archer = (learned: LearnedJobSkills, level = 45, field = newField("plains1", T0, 11)) => {
  // The Plains 1 keeps open ground round (0, 0).
  addFighter(field, newFighter("me", { level, exp: 0 }, { x: 0, z: 0 }, T0, undefined, {}, [], "archer", learned));
  return field;
};
const monsters = (field: Field, spots: { x: number; z: number; hp?: number; kind?: MonsterKind }[]) => {
  field.monsters = spots.map((at, n) => ({ id: 100 + n, kind: at.kind ?? "slime", x: at.x, z: at.z, heading: 0, moving: false, hp: at.hp ?? 500_000, chasing: null, farSince: null, wanderTo: null, restUntil: Infinity, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: -Infinity }));
  field.respawns = Array.from({ length: 30 }, () => Infinity);
  field.bossAt = null;
  return field.monsters;
};
const run = (field: Field, ms: number) => advance(field, field.now + ms);
type Hit = Extract<FieldEvent, { kind: "hit" }>;
const hits = (events: FieldEvent[], skill: JobSkillId) => events.filter((e): e is Hit => e.kind === "hit" && e.skill === skill);
const withHawk = (id: JobSkillId, level = 1): LearnedJobSkills => {
  const path: JobSkillId[] = id === "hawkcompanion" ? [] : id === "raptor" || id === "scouthawk" ? [id] : [id === "skyhunter" ? "raptor" : "scouthawk", id];
  return [...THREE, { id: "hawkcompanion", level: id === "hawkcompanion" ? level : JOB_SKILL_MAX }, ...path.map((p) => ({ id: p, level: p === id ? level : JOB_SKILL_MAX }))];
};
/** The Archer shoots `monster` with Double Shot, so it is the one they hit last. */
const shoot = (field: Field, monster: number) => {
  field.fighters.me.lockedOn = monster;
  askCast(field, "me", "doubleshot", "cast", null);
};
/** Calls the hawk and shoots `monster`; returns the events of the next `ms`. */
const callAndShoot = (field: Field, skill: JobSkillId, monster: number, ms: number) => {
  askCast(field, "me", skill, "cast", null);
  run(field, 100);
  shoot(field, monster);
  return run(field, ms);
};

describe("the Archer's fourth skill in the tree", () => {
  test("Hawk Companion is a fourth class skill from Lv. 20, with a pair under it and one under each of those, in the eleventh round", () => {
    expect(jobSkillRow("hawkcompanion").set).toBe(11);
    for (const id of FAMILY) expect(opensAtOf(id), id).toBe(20);
    expect(upgradesOf("hawkcompanion")).toEqual(["raptor", "scouthawk"]);
    expect(upgradesOf("raptor")).toEqual(["skyhunter"]);
    expect(upgradesOf("scouthawk")).toEqual(["eagleeye"]);
    const some: LearnedJobSkills = [{ id: "doubleshot", level: 5 }, { id: "rollshot", level: 3 }, { id: "arrowrain", level: 3 }];
    expect(canRaiseJobSkill(19, "archer", some, "hawkcompanion")).toBe(false);
    expect(canRaiseJobSkill(20, "archer", some, "hawkcompanion")).toBe(true);
    expect(jobPointsToSpend(75, "archer", THREE)).toBe(53);
  });

  test("older phones are told nothing of it: it has no skill above it to go by", () => {
    for (const id of FAMILY) {
      expect(unknownTo(id, 10), id).toBe(true);
      expect(unknownTo(id, 11), id).toBe(false);
    }
    expect(knownBefore("hawkcompanion", 1)).toBe("hawkcompanion");
  });

  test("the plan's numbers: 10 s of pecks at 25% to 35%, Raptor 12 s, Sky Hunter's dive every fourth, Scout Hawk and Eagle Eye marking 10% more", () => {
    expect([hawkOf(1).ms, hawkOf(1).pecks, hawkOf(1).share, hawkOf(5).share]).toEqual([10_000, 10, 0.25, 0.385]);
    expect([hawkOf(1, "raptor").ms, hawkOf(1, "scouthawk").ms, hawkOf(1, "skyhunter").ms, hawkOf(1, "eagleeye").ms]).toEqual([12_000, 12_000, 12_000, 14_000]);
    expect([hawkOf(1, "skyhunter").diveEvery, hawkOf(1, "skyhunter").diveStunMs]).toEqual([4, 500]);
    expect([hawkOf(1, "scouthawk").spot, hawkOf(1, "eagleeye").spot, hawkOf(1, "eagleeye").marks, hawkOf(1, "eagleeye").markMs]).toEqual([0.1, 0.1, 3, 4000]);
    // The plan's 20 s (18 at the top); its upgrades carry the top rank's 10% off: 18 s, Sky Hunter's 22 s 19.8.
    expect([jobCooldownOf("hawkcompanion", 1), jobCooldownOf("hawkcompanion", 5)]).toEqual([20_000, 18_000]);
    expect(FAMILY.slice(1).map((id) => jobCooldownOf(id, 1))).toEqual([18_000, 18_000, 19_800, 18_000]);
  });

  test("each layer beats the one above it at rank 1, the upgrades Hawk Companion at rank 5, the layer 3s their upgrade at rank 5", () => {
    const dps = (id: JobSkillId, rank: number) => skillLineDps("archer", id, rank).dps;
    for (const [low, high] of [["hawkcompanion", "raptor"], ["hawkcompanion", "scouthawk"], ["raptor", "skyhunter"], ["scouthawk", "eagleeye"]] as const) expect(dps(high, 1), `${high} over ${low}`).toBeGreaterThan(dps(low, 5));
  });

  test("the model counts a mark on all the Archer's damage on its monster for as long as it holds there (Fable on #1026)", () => {
    const crits = 1 + JOBS.archer.critChance * (JOBS.archer.critMultiplier - 1);
    // All their damage: their best three-skill build, layer 3s in (PR 9).
    const all = topThreeDps("archer");
    for (const [id, heldMs] of [["eagleeye", 14_000], ["scouthawk", 11_000]] as const) {
      const hawk = hawkOf(5, id);
      const pecks = hawk.pecks * hawk.share * crits;
      const expected = ((pecks + hawk.spot * (all * (heldMs / 1000) + pecks)) * 1000) / jobCooldownOf(id, 5);
      expect(skillLineDps("archer", id, 5).dps, id).toBeCloseTo(expected, 6);
    }
  });
});

describe("the hawk", () => {
  test("pecks the monster its Archer hit last once a second for 10 s, then leaves", () => {
    const field = archer(withHawk("hawkcompanion"));
    monsters(field, [{ x: 0, z: 3 }, { x: 2, z: 3 }]);
    const events = callAndShoot(field, "hawkcompanion", 100, 10_500);
    const pecks = hits(events, "hawkcompanion");
    expect(pecks.map((e) => e.monster)).toEqual(Array.from({ length: 10 }, () => 100));
    // A second apart, from a second after the call.
    expect(pecks.map((e) => e.at - pecks[0].at)).toEqual(Array.from({ length: 10 }, (_, n) => n * 1000));
    expect(field.fighters.me.hawk).toBeNull();
  });

  test("follows its Archer from target to target", () => {
    const field = archer(withHawk("hawkcompanion"));
    monsters(field, [{ x: 0, z: 3 }, { x: 2, z: 3 }]);
    const first = callAndShoot(field, "hawkcompanion", 100, 3000);
    expect(new Set(hits(first, "hawkcompanion").map((e) => e.monster))).toEqual(new Set([100]));
    field.fighters.me.lockedOn = 101;
    field.fighters.me.input.attack = true;
    run(field, 1500);
    field.fighters.me.input.attack = false;
    const later = hits(run(field, 3000), "hawkcompanion");
    expect(later.length).toBeGreaterThan(0);
    expect(new Set(later.map((e) => e.monster))).toEqual(new Set([101]));
  });

  test("waits, pecking nothing, while what its Archer hit last is out of its leash, and leaves at its time all the same", () => {
    const field = archer(withHawk("hawkcompanion"));
    monsters(field, [{ x: 0, z: 3 }]);
    askCast(field, "me", "hawkcompanion", "cast", null);
    // Nothing hit yet: no peck.
    expect(hits(run(field, 2500), "hawkcompanion")).toHaveLength(0);
    shoot(field, 100);
    run(field, 1000);
    // Carried off past the leash, and no longer after the Archer.
    Object.assign(field.monsters[0], { z: HAWK_LEASH + 1, chasing: null, push: null });
    expect(hits(run(field, 3000), "hawkcompanion")).toHaveLength(0);
    expect(field.fighters.me.hawk?.on).toBeNull();
    run(field, 4000);
    expect(field.fighters.me.hawk).toBeNull();
  });

  test("a peck neither pushes nor stuns its monster", () => {
    const field = archer(withHawk("hawkcompanion"));
    const [slime] = monsters(field, [{ x: 0, z: 3 }]);
    callAndShoot(field, "hawkcompanion", 100, 1500);
    // Past the arrows' stun and push.
    run(field, 400);
    const peckAt = field.fighters.me.hawk?.next ?? Infinity;
    const before = { x: slime.x, z: slime.z, stun: slime.stunUntil };
    const events = run(field, peckAt - field.now + 20);
    expect(hits(events, "hawkcompanion")).toHaveLength(1);
    expect([slime.x, slime.z, slime.stunUntil]).toEqual([before.x, before.z, before.stun]);
    expect(slime.push).toBeNull();
  });

  test("stays its time while its Archer is away; leaves when they die or stop being an Archer", () => {
    const away = archer(withHawk("hawkcompanion"));
    monsters(away, [{ x: 0, z: 3 }]);
    callAndShoot(away, "hawkcompanion", 100, 1000);
    away.fighters.me.away = true;
    expect(hits(run(away, 3000), "hawkcompanion").length).toBeGreaterThanOrEqual(3);

    const changed = archer(withHawk("hawkcompanion"));
    monsters(changed, [{ x: 0, z: 3 }]);
    callAndShoot(changed, "hawkcompanion", 100, 1500);
    setJob(changed, "me", "mage", [{ id: "twinclaw", level: 1 }]);
    expect(changed.fighters.me.hawk).toBeNull();
    expect(hits(run(changed, 3000), "hawkcompanion")).toHaveLength(0);
  });

  test("stays on the boss its Archer shoots while their rain falls on the adds (Fable on #1026)", () => {
    const field = archer(withHawk("hawkcompanion"));
    // The boss straight ahead, three adds off to the side under the rain, all within the leash.
    const [boss, ...adds] = monsters(field, [{ x: -2.5, z: 3, kind: GIANT_BULL_KIND }, { x: 3, z: 3 }, { x: 3, z: 3 }, { x: 3, z: 3 }]);
    // Held where they stand, under the rain, not walking off at the Archer.
    for (const m of adds) m.stunUntil = Infinity;
    callAndShoot(field, "hawkcompanion", boss.id, 1500);
    field.fighters.me.lockedOn = null;
    askCast(field, "me", "arrowrain", "charge", null);
    // A full hold: the widest, longest rain.
    run(field, 1500);
    askCast(field, "me", "arrowrain", "release", null, false, 1500, { x: 3, z: 3 });
    run(field, 50);
    // The adds gathered where it lands, before it does.
    const rain = field.fighters.me.volley;
    expect(rain).not.toBeNull();
    adds.forEach((m, n) => Object.assign(m, { x: (rain?.x ?? 3) + (n - 1) * 0.3, z: rain?.z ?? 3 }));
    const events = run(field, 6000);
    expect(hits(events, "arrowrain").filter((e) => adds.some((m) => m.id === e.monster)).length, "the rain fell on the adds").toBeGreaterThanOrEqual(3);
    const pecks = hits(events, "hawkcompanion");
    expect(pecks.length).toBeGreaterThanOrEqual(5);
    expect(pecks.map((e) => e.monster)).toEqual(pecks.map(() => boss.id));
  });

  test("a new hawk starts from its Archer's next hit, not one before the call; a death forgets it too", () => {
    const field = archer(withHawk("hawkcompanion"));
    const [slime] = monsters(field, [{ x: 0, z: 3 }]);
    shoot(field, slime.id);
    run(field, 1000);
    field.fighters.me.lockedOn = null;
    askCast(field, "me", "hawkcompanion", "cast", null);
    expect(hits(run(field, 3000), "hawkcompanion")).toHaveLength(0);
    expect(field.fighters.me.hawk?.on).toBeNull();

    // A basic arrow (Double Shot is cooling down).
    field.fighters.me.lockedOn = slime.id;
    field.fighters.me.input.attack = true;
    run(field, 2000);
    field.fighters.me.input.attack = false;
    expect(field.fighters.me.lastHit?.id).toBe(slime.id);
    // A snake's poison takes the last of their HP.
    Object.assign(field.fighters.me, { hp: 1, poison: { monster: slime.id, kind: "scorpion", left: 4, next: field.now } });
    run(field, 100);
    expect(field.fighters.me.dead).toBe(true);
    expect(field.fighters.me.lastHit ?? null).toBeNull();
  });
});

describe("the hawk's upgrades", () => {
  test("Sky Hunter: every fourth peck is a dive, harder, stunning its monster half a second; a boss isn't stunned", () => {
    const field = archer(withHawk("skyhunter"));
    const [slime] = monsters(field, [{ x: 0, z: 3 }]);
    const events = callAndShoot(field, "skyhunter", 100, 12_500);
    const pecks = hits(events, "skyhunter");
    expect(pecks).toHaveLength(12);
    expect(pecks.map((e) => e.dive === true)).toEqual(Array.from({ length: 12 }, (_, n) => n % 4 === 3));
    const dive = pecks[3];
    expect(dive.damage).toBeGreaterThan(pecks[2].damage * 1.4);
    expect(slime.stunUntil).toBeGreaterThanOrEqual(pecks[11].at + 500);
    // Phones draw the stun from `dazedUntil` (a boss's stays unset, below): just after a dive, it is set to the stun's end.
    const again = archer(withHawk("skyhunter"));
    const [next] = monsters(again, [{ x: 0, z: 3 }]);
    let dove = callAndShoot(again, "skyhunter", 100, 50);
    for (let n = 0; n < 200 && !hits(dove, "skyhunter").some((e) => e.dive === true); n++) dove = run(again, 50);
    expect(next.dazedUntil).toBe(next.stunUntil);
    expect(next.dazedUntil).toBeGreaterThan(again.now);

    const boss = archer(withHawk("skyhunter"));
    const [bull] = monsters(boss, [{ x: 0, z: 3, kind: GIANT_BULL_KIND }]);
    callAndShoot(boss, "skyhunter", 100, 12_500);
    expect(bull.stunUntil).toBeLessThan(boss.now - 200);
    expect(bull.dazedUntil).toBeUndefined();
  });

  test("Scout Hawk marks what it pecks: everyone's hits on it do 10% more while it holds", () => {
    const field = archer(withHawk("scouthawk"));
    const [slime] = monsters(field, [{ x: 0, z: 3 }]);
    callAndShoot(field, "scouthawk", 100, 2500);
    expect(slime.spotted?.more).toBe(0.1);
    expect(slime.spotted?.until).toBeGreaterThan(field.now);
    // The same arrow on two like monsters, one marked: the marked takes a tenth more.
    const marked = archer(THREE);
    const plain = archer(THREE);
    const [a] = monsters(marked, [{ x: 0, z: 3 }]);
    monsters(plain, [{ x: 0, z: 3 }]);
    a.spotted = { by: "someone", until: Infinity, more: 0.1 };
    shoot(marked, 100);
    shoot(plain, 100);
    const [onMarked, onPlain] = [hits(run(marked, 1000), "doubleshot")[0], hits(run(plain, 1000), "doubleshot")[0]];
    expect(onMarked.damage).toBe(Math.round(onPlain.damage * 1.1));
  });

  test("Eagle Eye marks every monster its Archer hits for 4 s, the last three at once", () => {
    const field = archer(withHawk("eagleeye"));
    const ms = monsters(field, [{ x: -2, z: 3 }, { x: -0.7, z: 3 }, { x: 0.7, z: 3 }, { x: 2, z: 3 }]);
    askCast(field, "me", "eagleeye", "cast", null);
    run(field, 100);
    for (const m of ms) {
      field.fighters.me.lockedOn = m.id;
      field.fighters.me.input.attack = true;
      for (let n = 0; n < 40 && (m.spotted === undefined || m.spotted.until <= field.now); n++) run(field, 50);
      field.fighters.me.input.attack = false;
    }
    const markedNow = ms.filter((m) => m.spotted !== undefined && m.spotted.until > field.now).map((m) => m.id);
    expect(markedNow).toEqual([101, 102, 103]);
    expect(field.fighters.me.hawk?.marked).toEqual([103, 102, 101]);
    // Each for 4 s from its last hit.
    const last = ms[3].spotted?.until ?? field.now;
    run(field, last - field.now + 50);
    expect(ms[3].spotted?.until).toBeLessThanOrEqual(field.now);
  });

  test("Eagle Eye: a rain's hits mark too, but never let go the monster the hawk pecks; the marks leave with the hawk", () => {
    const field = archer(withHawk("eagleeye"));
    const [boss, ...adds] = monsters(field, [{ x: -2.5, z: 3, kind: GIANT_BULL_KIND }, { x: 3, z: 3 }, { x: 3, z: 3 }, { x: 3, z: 3 }]);
    // Held where they stand, under the rain, not walking off at the Archer.
    for (const m of adds) m.stunUntil = Infinity;
    callAndShoot(field, "eagleeye", boss.id, 1500);
    field.fighters.me.lockedOn = null;
    askCast(field, "me", "arrowrain", "charge", null);
    // A full hold: the widest, longest rain.
    run(field, 1500);
    askCast(field, "me", "arrowrain", "release", null, false, 1500, { x: 3, z: 3 });
    run(field, 50);
    // The adds gathered where it lands, before it does.
    const rain = field.fighters.me.volley;
    expect(rain).not.toBeNull();
    adds.forEach((m, n) => Object.assign(m, { x: (rain?.x ?? 3) + (n - 1) * 0.3, z: rain?.z ?? 3 }));
    // The first volley, while the boss's mark from its arrows still holds.
    const rained = run(field, 700);
    expect(new Set(hits(rained, "arrowrain").map((e) => e.monster)).size, "the rain hit all three adds").toBe(3);
    expect(boss.spotted?.until, "the boss keeps its mark").toBeGreaterThan(field.now);
    expect(adds.filter((m) => m.spotted !== undefined && m.spotted.until > field.now).length).toBe(2);
    // A new call takes the old hawk's marks with it, so no more than three are ever held (CodeRabbit on #1026).
    const again = archer(withHawk("eagleeye"));
    const four = monsters(again, [{ x: -2, z: 3 }, { x: -0.7, z: 3 }, { x: 0.7, z: 3 }, { x: 2, z: 3 }]);
    askCast(again, "me", "eagleeye", "cast", null);
    run(again, 600);
    for (const m of four.slice(0, 3)) m.spotted = { by: "me", until: again.now + 4000, more: 0.1 };
    const old = again.fighters.me.hawk;
    if (old) old.marked = [102, 101, 100];
    again.fighters.me.readyAt = {};
    askCast(again, "me", "eagleeye", "cast", null);
    run(again, 100);
    expect(again.fighters.me.hawk).not.toBe(old);
    expect(four.filter((m) => m.spotted !== undefined && m.spotted.until > again.now)).toHaveLength(0);
    // The hawk's time up (brought on here): every mark it laid ends with it, though each had 4 s to run.
    const flying = field.fighters.me.hawk;
    if (flying) flying.until = field.now + 200;
    run(field, 300);
    expect(field.fighters.me.hawk ?? null).toBeNull();
    expect([boss, ...adds].every((m) => m.spotted === undefined || m.spotted.until <= field.now)).toBe(true);
  });
});

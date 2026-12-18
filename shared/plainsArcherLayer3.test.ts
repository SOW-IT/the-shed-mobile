// The Archer's layer 3 (docs/plains/plans/skills-layer3.md, section 3; PR 4 of the skills rework): one skill under each
// upgrade, opened at that upgrade's rank 5, in its place on the ring. The room's messages to older phones are in
// plainsRoom.test.ts ("the seventh round of upgrades").
import { describe, expect, test } from "vitest";
import { addFighter, advance, askCast, newField, newFighter, pinned, STEP_MS, type Field, type FieldEvent, type Monster, type MonsterKind } from "./plains";
import { groundAimOf } from "./plainsGroundAim";
import {
  atRank,
  castAs,
  hushMsOf,
  isLayer3,
  jobCooldownOf,
  jobDamageShare,
  jobSkillNumbers,
  jobSkillRow,
  JOB_SKILL_MAX,
  jobSlotsOf,
  jobSplashShare,
  knownBefore,
  nailOf,
  skillLineDps,
  starfall,
  starfallMarks,
  stormWall,
  STORM_WALL_HITS,
  UPGRADE_SET,
  upgradeFrom,
  upgradesOf,
  type JobSkillId,
  type LearnedJobSkills,
} from "./plainsJobs";

const T0 = 1_000_000;
const LAYER3 = ["deadeye", "ballistabolt", "nailingshot", "suppressingfire", "stormwall", "starfall"] as const;
type Layer3 = (typeof LAYER3)[number];
const UPGRADE_OF: Record<Layer3, JobSkillId> = { deadeye: "tripleshot", ballistabolt: "piercingarrow", nailingshot: "pinningshot", suppressingfire: "scattershot", stormwall: "arrowstorm", starfall: "fallingstar" };
/** The class skill, its upgrade at rank 5, and the layer 3 at `level`. */
const taking = (id: Layer3, level = 1): LearnedJobSkills => {
  const upgrade = UPGRADE_OF[id];
  return [{ id: upgradeFrom(upgrade) ?? upgrade, level: JOB_SKILL_MAX }, { id: upgrade, level: JOB_SKILL_MAX }, { id, level }];
};

const archer = (learned: LearnedJobSkills, id = "me", at = { x: 0, z: 0 }, field = newField("plains1", T0, 11)) => {
  // The Plains 1 keeps open ground round (0, 0).
  addFighter(field, newFighter(id, { level: 30, exp: 0 }, at, T0, undefined, {}, [], "archer", learned));
  return field;
};
const monsters = (field: Field, spots: { x: number; z: number }[], kind: MonsterKind = "slime", patch: Partial<Monster> = {}) => {
  field.monsters = spots.map((at, n) => ({ id: 100 + n, kind, x: at.x, z: at.z, heading: 0, moving: false, hp: 50_000, chasing: null, farSince: null, wanderTo: null, restUntil: Infinity, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: -Infinity, ...patch }));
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

describe("the Archer's layer 3 in the tree", () => {
  test("one under each upgrade, in the seventh round", () => {
    for (const id of LAYER3) {
      expect(upgradeFrom(id), id).toBe(UPGRADE_OF[id]);
      expect(upgradesOf(UPGRADE_OF[id]), id).toEqual([id]);
      expect(isLayer3(id), id).toBe(true);
      expect(jobSkillRow(id).set, id).toBe(7);
      expect(jobSkillRow(id).job, id).toBe("archer");
    }
    expect(UPGRADE_SET).toBeGreaterThanOrEqual(7);
  });

  test("the plan's numbers, rank 1 to rank 5, before the 10% each carries from its upgrade's rank 5", () => {
    const at = (id: Layer3, key: "damage" | "splash" | "reach" | "pinMs" | "nailed" | "hushMs" | "length" | "radius", rank: number) => atRank(jobSkillRow(id)[key], rank);
    const both = (id: Layer3, key: Parameters<typeof at>[1]) => [at(id, key, 1), at(id, key, 5)];
    expect([both("deadeye", "damage"), both("deadeye", "reach"), jobSkillRow("deadeye").sureCrit]).toEqual([[1.5, 1.55], [7, 7], 3]);
    expect([both("ballistabolt", "damage"), both("ballistabolt", "splash"), both("ballistabolt", "reach"), jobSkillRow("ballistabolt").knockback]).toEqual([[4, 4.4], [2.6, 2.9], [7, 7], 1.5]);
    expect([both("nailingshot", "damage"), both("nailingshot", "pinMs"), both("nailingshot", "nailed")]).toEqual([[2.3, 2.5], [3000, 3500], [0.06, 0.1]]);
    expect([both("suppressingfire", "damage"), both("suppressingfire", "hushMs"), jobSkillRow("suppressingfire").fan]).toEqual([[2.1, 2.3], [2000, 3000], 3]);
    // The plan's lane is 6 x 1.6 → 7 long: `radius` is half its depth.
    expect([both("stormwall", "damage"), both("stormwall", "length"), both("stormwall", "radius"), jobSkillRow("stormwall").pulses, jobSkillRow("stormwall").knockback]).toEqual([[0.8, 0.9], [6, 7], [0.8, 0.8], 8, 0.15]);
    expect([both("starfall", "damage"), both("starfall", "radius"), jobSkillRow("starfall").pulses, jobSkillRow("starfall").gapMs]).toEqual([[2.1, 2.3], [1.8, 1.8], 3, 500]);
    // Cooldowns as the plan writes them (with `longerCooldown`), before the 10% shorter: Deadeye's 5.8 s, the rest their upgrade's at rank 5.
    expect([jobCooldownOf("deadeye", 1), jobCooldownOf("deadeye", 5)]).toEqual([5200, 5200]);
    for (const id of ["ballistabolt", "nailingshot", "suppressingfire", "stormwall", "starfall"] as const) expect(jobCooldownOf(id, 1), id).toBe(jobCooldownOf(UPGRADE_OF[id], 5));
  });

  test("the Skills window's lines", () => {
    expect(LAYER3.map((id) => jobSkillNumbers(id, 1))).toEqual([
      "3 x 165% damage, 7 units away, the last always critical, 5.2 s cooldown",
      "440% damage, 286% to those behind it in a line 7 units long, the first knocked back 1.5 units, 4.9 s cooldown",
      "253% damage, 5.5 units away, pinned 3 s, your hits on it 7% more meanwhile, 6.2 s cooldown",
      "231% damage each to up to 3 monsters, 5.5 units away, no moves for 2 s, 6.2 s cooldown",
      "88% damage a volley, up to 8 volleys, on a wall 6.0 by 1.6 units, 5.5 units away, pushed 0.15 units away from you, 11.1 s cooldown",
      "3 x 231% damage in 1.8 units, 0.5 s apart, 5.5 units away, the first after 0.8 s, 11.1 s cooldown",
    ]);
    expect(LAYER3.map((id) => jobSkillNumbers(id, 5))).toEqual([
      "3 x 171% damage, 7 units away, the last always critical, 5.2 s cooldown",
      "484% damage, 319% to those behind it in a line 7 units long, the first knocked back 1.5 units, 4.9 s cooldown",
      "275% damage, 5.5 units away, pinned 3.5 s, your hits on it 11% more meanwhile, 6.2 s cooldown",
      "253% damage each to up to 3 monsters, 5.5 units away, no moves for 3 s, 6.2 s cooldown",
      "99% damage a volley, up to 8 volleys, on a wall 7.0 by 1.6 units, 5.5 units away, pushed 0.15 units away from you, 11.1 s cooldown",
      "3 x 253% damage in 1.8 units, 0.5 s apart, 5.5 units away, the first after 0.8 s, 11.1 s cooldown",
    ]);
  });

  test("a press of the class skill, or of the upgrade (an older phone's), casts the layer 3, which takes the ring", () => {
    for (const id of LAYER3) {
      const learned = taking(id);
      const skill = upgradeFrom(UPGRADE_OF[id]) ?? id;
      expect(castAs({ jobSkills: learned }, skill), id).toBe(id);
      expect(castAs({ jobSkills: learned }, UPGRADE_OF[id]), id).toBe(id);
      expect(jobSlotsOf(learned), id).toEqual([id]);
    }
  });

  test("a phone that can't draw the seventh round is told the upgrade, and one before upgrades the class skill", () => {
    for (const id of LAYER3) {
      expect(knownBefore(id, 6), id).toBe(UPGRADE_OF[id]);
      expect(knownBefore(id, 0), id).toBe(upgradeFrom(UPGRADE_OF[id]));
      expect(knownBefore(id, 7), id).toBe(id);
    }
  });

  test("Storm Wall and Starfall are aimed on the ground as their upgrades are", () => {
    for (const id of ["stormwall", "starfall"] as const) expect(groundAimOf(id, 1), id).toEqual(groundAimOf(UPGRADE_OF[id], 5));
  });
});

describe("each layer 3 at rank 1 beats its upgrade at rank 5", () => {
  /** One cast's damage on one monster, in weapon hits, sure crits and Nailing Shot's extra left out. */
  const oneCast = (id: JobSkillId, rank: number) => jobDamageShare(id, rank) * (jobSkillRow(id).pulses ?? jobSkillRow(id).hitsAtMs?.length ?? 1);
  test.each(LAYER3)("%s, in one cast and over a fight", (id) => {
    expect(oneCast(id, 1)).toBeGreaterThan(oneCast(UPGRADE_OF[id], JOB_SKILL_MAX));
    expect(skillLineDps("archer", id, 1).dps).toBeGreaterThan(skillLineDps("archer", UPGRADE_OF[id], JOB_SKILL_MAX).dps);
  });
});

describe("Deadeye", () => {
  test("three arrows from further off than Triple Shot's reach, the last always a critical hit", () => {
    for (let seed = 0; seed < 6; seed++) {
      const field = archer(taking("deadeye"));
      field.fighters.me.id = "me";
      const [far] = monsters(field, [{ x: 0, z: 6.6 + seed * 0.05 }]);
      press(field, "deadeye");
      const hits = ofKind(run(field, 900), "hit").filter((hit) => hit.skill === "deadeye");
      expect(hits, `at ${far.z}`).toHaveLength(3);
      expect(hits[2].crit, `at ${far.z}`).toBe(true);
      // The phone golds the sure crit alone, whatever the first two rolled (Fable on #1017).
      expect(hits.map((hit) => hit.sure === true), `at ${far.z}`).toEqual([false, false, true]);
    }
  });

  test("Triple Shot doesn't reach that far", () => {
    const field = archer([{ id: "doubleshot", level: 5 }, { id: "tripleshot", level: 5 }]);
    monsters(field, [{ x: 0, z: 6.6 }]);
    press(field, "tripleshot");
    expect(ofKind(run(field, 900), "hit")).toHaveLength(0);
  });
});

describe("Ballista Bolt", () => {
  test("every monster in its line: the first takes the most and is knocked well back, those behind take less and go only a Piercing Arrow's way", () => {
    const field = archer(taking("ballistabolt"));
    const [first, behind] = monsters(field, [{ x: 0, z: 3 }, { x: 0, z: 5 }]);
    press(field, "ballistabolt");
    const hits = ofKind(run(field, 500), "hit");
    expect(hits.map((hit) => hit.monster)).toEqual([first.id, behind.id]);
    expect(hits[0].damage).toBeGreaterThan(hits[1].damage);
    expect(jobDamageShare("ballistabolt", 1) / jobSplashShare("ballistabolt", 1)).toBeCloseTo(4 / 2.6, 6);
    run(field, 600);
    expect(first.z - 3).toBeGreaterThan(1.2);
    expect(behind.z - 5).toBeLessThan(0.6);
  });
});

describe("Nailing Shot", () => {
  test("it holds its target 3 s, and the Archer's own hits on it do more meanwhile", () => {
    const field = archer(taking("nailingshot"));
    const [slime] = monsters(field, [{ x: 0, z: 3 }]);
    press(field, "nailingshot");
    run(field, 500);
    expect(pinned(slime, field.now)).toBe(true);
    expect(slime.nailed).toMatchObject({ by: "me", more: nailOf(1).more });
    expect(nailOf(1)).toEqual({ more: 0.066, ms: 3000 });
    expect(slime.pinnedUntil).toBe(slime.nailed?.until);
    run(field, 3000);
    expect(slime.nailed).toBeUndefined();
    expect(slime.pinnedUntil).toBeUndefined();
  });

  /** The same Nailing Shot, then the same basic arrows from `by`, with the nail left on or taken off. */
  const arrowsAfter = (by: "me" | "other", kept: boolean) => {
    const field = archer(taking("nailingshot", 5));
    archer([], "other", { x: 0, z: -0.5 }, field);
    const [slime] = monsters(field, [{ x: 0, z: 3 }]);
    press(field, "nailingshot");
    run(field, 500);
    if (!kept) delete slime.nailed;
    // Back where both started, facing it, so each arrow is the same.
    for (const id of ["me", "other"]) Object.assign(field.fighters[id], { x: 0, z: id === "me" ? 0 : -0.5, heading: 0, push: null });
    field.fighters[by].input.attack = true;
    return ofKind(run(field, 2000), "hit").filter((hit) => hit.by === by && hit.skill === undefined);
  };

  test("the extra is the Archer's own arrow times 1 + the nail's share, rounded; another player's arrows take none", () => {
    const [nailed] = arrowsAfter("me", true);
    const [plain] = arrowsAfter("me", false);
    expect(nailed.damage).toBe(Math.max(1, Math.round(plain.damage * (1 + nailOf(5).more))));
    expect(nailOf(5).more).toBe(0.11);
    expect(arrowsAfter("other", true).map((hit) => hit.damage)).toEqual(arrowsAfter("other", false).map((hit) => hit.damage));
  });

  test("a boss is never nailed down, but takes the extra all the same", () => {
    const field = archer(taking("nailingshot"));
    const [boss] = monsters(field, [{ x: 0, z: 3 }], "giant-snail", { nextStompAt: Infinity });
    press(field, "nailingshot");
    run(field, 500);
    expect(boss.pinnedUntil).toBeUndefined();
    expect(boss.nailed?.by).toBe("me");
  });
});

describe("Suppressing Fire", () => {
  test("up to three monsters in front, each kept from starting a move for 2 s; a move under way goes on", () => {
    const field = archer(taking("suppressingfire"));
    const spots = [{ x: 0, z: 3 }, { x: 1, z: 3.5 }, { x: -1, z: 3.5 }];
    const bulls = monsters(field, spots, "bull", { nextMoveAt: 0 });
    press(field, "suppressingfire");
    run(field, STEP_MS);
    const hits = ofKind(run(field, 300), "hit").filter((hit) => hit.skill === "suppressingfire");
    expect(new Set(hits.map((hit) => hit.monster)).size).toBe(3);
    for (const bull of bulls) {
      expect(bull.hushedUntil, `${bull.id}`).toBe(hits[0].at + hushMsOf(1));
      expect(bull.nextMoveAt, `${bull.id}`).toBeGreaterThanOrEqual(bull.hushedUntil ?? Infinity);
    }
  });

  test("a monster already mid-move when held finishes it, then starts no other until the hold is over (Fable on #1017)", () => {
    const field = archer(taking("suppressingfire"));
    // Far enough that its charge is still under way when the arrow lands.
    const [bull] = monsters(field, [{ x: 0, z: 5 }], "bull", { nextMoveAt: 0, chasing: "me" });
    while (!bull.move && field.now < T0 + 5000) run(field, STEP_MS);
    expect(bull.move, "the bull starts its charge").toBeTruthy();
    const first = bull.move;
    press(field, "suppressingfire");
    run(field, 300);
    expect(bull.hushedUntil ?? 0).toBeGreaterThan(field.now);
    expect(bull.move, "the charge under way goes on").toBe(first);
    // Stretched past any monster's own gap between moves (the bull's is 2 to 4.8 s), so only the hold can keep the next
    // move back: the gap set when the charge ends would otherwise start it inside the hold.
    bull.hushedUntil = field.now + 10_000;
    const until = bull.hushedUntil;
    // Its charge ends inside the hold: the next move's time it sets waits for the hold, and none starts before.
    while (bull.move === first && field.now < until) run(field, STEP_MS);
    expect(bull.move, "the charge ended inside the hold").not.toBe(first);
    expect(bull.nextMoveAt ?? 0).toBeGreaterThanOrEqual(until);
    while (field.now < until) {
      run(field, STEP_MS);
      expect(bull.move ?? null, `no move at ${field.now - T0} ms, inside the hold`).toBeNull();
    }
  });

  test("a bull chasing the Archer in reach of its charge doesn't start one while held, and can once it's over", () => {
    const field = archer(taking("suppressingfire"));
    // Its charge would be due just after the arrow lands (200 ms in).
    const [bull] = monsters(field, [{ x: 0, z: 3 }], "bull", { nextMoveAt: T0 + 250, chasing: "me" });
    press(field, "suppressingfire");
    run(field, 400);
    expect(bull.move ?? null).toBeNull();
    const until = bull.hushedUntil ?? 0;
    expect(until).toBeGreaterThan(field.now);
    let started: number | null = null;
    while (field.now < until + 6000 && started === null) {
      run(field, STEP_MS);
      if (bull.move && started === null) started = field.now;
    }
    if (started !== null) expect(started).toBeGreaterThanOrEqual(until);
    expect(bull.hushedUntil).toBeUndefined();
  });

  test("a boss is never held", () => {
    const field = archer(taking("suppressingfire"));
    const [boss] = monsters(field, [{ x: 0, z: 3 }], "giant-snail", { nextStompAt: 0 });
    press(field, "suppressingfire");
    run(field, 400);
    expect(boss.hp).toBeLessThan(50_000);
    expect(boss.hushedUntil).toBeUndefined();
  });
});

describe("Storm Wall", () => {
  test("eight volleys on a wall across the aim: what stands on it is hit and pushed away from the Archer; what's past its end isn't hit", () => {
    const field = archer(taking("stormwall"));
    // Aimed 4 ahead: the wall runs along x at z = 4, 6 long and 1.6 deep.
    const [onNear, onFar, pastEnd] = monsters(field, [{ x: 2, z: 3.6 }, { x: -2, z: 4.4 }, { x: 3.6, z: 4 }]);
    for (const m of [onNear, onFar, pastEnd]) m.push = null;
    const events = [...holdAndLetGo(field, "stormwall", 300, { x: 0, z: 4 }), ...run(field, stormWall(1).lastsMs + 200)];
    const hits = ofKind(events, "hit").filter((hit) => hit.skill === "stormwall");
    expect(hits.filter((hit) => hit.monster === pastEnd.id)).toHaveLength(0);
    expect(hits.some((hit) => hit.monster === onNear.id)).toBe(true);
    expect(hits.some((hit) => hit.monster === onFar.id)).toBe(true);
    // Pushed away from the Archer (+z here) whichever side of the middle line they stand on, from a point on their
    // Archer's side square to the wall (which the phone is told).
    expect(onNear.z).toBeGreaterThan(3.6);
    expect(onFar.z).toBeGreaterThan(4.4);
    const first = hits.find((hit) => hit.monster === onNear.id);
    expect(first?.pushedFrom?.x).toBeCloseTo(2, 6);
    expect(first?.pushedFrom?.z).toBeCloseTo(2.6, 6);
  });

  test("a monster walking at the Archer through the wall is held in it: a slime takes most of the volleys, a bull nearly all (Fable on #1017)", () => {
    // What `STORM_WALL_HITS` (7) stands for: the room's count on a free monster, not a pinned one. Measured: a slime takes
    // 5 to 7, a bull or a boar 7 or 8, wherever in the wall it starts.
    const takes = (kind: MonsterKind, z: number) => {
      const field = archer(taking("stormwall"));
      const [m] = monsters(field, [{ x: 0.5, z }], kind, { chasing: "me", restUntil: 0, heading: Math.PI, nextMoveAt: Infinity, nextStompAt: Infinity });
      const events = [...holdAndLetGo(field, "stormwall", 300, { x: 0, z: 4 }), ...run(field, stormWall(1).lastsMs + 200)];
      return ofKind(events, "hit").filter((hit) => hit.monster === m.id && hit.skill === "stormwall").length;
    };
    const slimes = [4, 4.6, 5.5].map((z) => takes("slime", z));
    const bulls = [4, 4.6, 5.5].map((z) => takes("bull", z));
    for (const n of slimes) expect(n).toBeGreaterThanOrEqual(5);
    for (const n of bulls) expect(n).toBeGreaterThanOrEqual(7);
    const mean = [...slimes, ...bulls].reduce((sum, n) => sum + n, 0) / (slimes.length + bulls.length);
    expect(Math.abs(mean - STORM_WALL_HITS)).toBeLessThanOrEqual(0.5);
  });

  test("one held on the wall takes all eight volleys", () => {
    const field = archer(taking("stormwall"));
    const [held] = monsters(field, [{ x: 0, z: 4 }], "slime", { pinnedUntil: Infinity });
    const events = [...holdAndLetGo(field, "stormwall", 300, { x: 0, z: 4 }), ...run(field, stormWall(1).lastsMs + 200)];
    expect(ofKind(events, "hit").filter((hit) => hit.monster === held.id && hit.skill === "stormwall")).toHaveLength(8);
  });
});

describe("Starfall", () => {
  test("three marks along the aim, the middle on the spot, one step apart", () => {
    expect(starfallMarks({ x: 0, z: 4 }, 0, 3)).toEqual([{ x: 0, z: 2.5 }, { x: 0, z: 4 }, { x: 0, z: 5.5 }]);
    expect(starfallMarks({ x: 4, z: 0 }, Math.PI / 2, 3)).toEqual([{ x: 2.5, z: 0 }, { x: 4, z: 0 }, { x: 5.5, z: 0 }]);
    expect(starfall(1)).toMatchObject({ stars: 3, landsMs: 800, gapMs: 500, lastsMs: 1800 });
  });

  test("a monster on the middle mark takes all three, 0.8 s, 1.3 s and 1.8 s after the release; one past the last mark's reach takes none", () => {
    const field = archer(taking("starfall"));
    const [middle, past] = monsters(field, [{ x: 0, z: 4 }, { x: 0, z: 7.6 }], "slime", { pinnedUntil: Infinity });
    const events = [...holdAndLetGo(field, "starfall", 300, { x: 0, z: 4 }), ...run(field, 2000)];
    const released = ofKind(events, "cast").find((cast) => cast.skill === "starfall")?.at ?? NaN;
    const hits = ofKind(events, "hit").filter((hit) => hit.skill === "starfall");
    expect(hits.filter((hit) => hit.monster === middle.id).map((hit) => hit.at - released)).toEqual([800, 1300, 1800]);
    expect(hits.filter((hit) => hit.monster === past.id)).toHaveLength(0);
  });
});

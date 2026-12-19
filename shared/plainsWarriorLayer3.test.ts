// The Warrior's layer 3 (docs/plains/plans/skills-layer3.md, PR 6): Stagger Blow, Tempest, Juggernaut, Battering Ram,
// Thornwall and Rallying Cry, one under each of the Warrior's upgrades. Their numbers are the plan's (Tempest's rank 5,
// which the plan doesn't give, and its six hits are decided without Daniel); the Warrior stays inside the 15% rule
// (plainsTreePower.test.ts). Older phones: plainsRoom.test.ts ("the ninth round: the Warrior's layer 3").
import { describe, expect, test } from "vitest";
import { addFighter, advance, askCast, HEAP_MS, newField, newFighter, STEP_MS, type Field, type FieldEvent, type Monster, type MonsterKind } from "./plains";
import {
  carryOf,
  castAs,
  dazeMsOf,
  guardOf,
  isLayer3,
  JOB_SKILL_MAX,
  jobCooldownOf,
  jobSkillRow,
  knownBefore,
  rallyOf,
  skillLineDps,
  staggerOf,
  SURE_SWING_MS,
  tempestOf,
  thornsOf,
  UPGRADE_SET,
  upgradeFrom,
  upgradesOf,
  type JobSkillId,
  type LearnedJobSkills,
} from "./plainsJobs";

const T0 = 1_000_000;
const LAYER3 = ["staggerblow", "tempest", "juggernaut", "batteringram", "thornwall", "rallyingcry"] as const;
type Layer3 = (typeof LAYER3)[number];
const UPGRADE_OF: Record<Layer3, JobSkillId> = { staggerblow: "crushingblow", tempest: "whirlwind", juggernaut: "stunningcharge", batteringram: "trample", thornwall: "fortress", rallyingcry: "warcry" };
/** The class skill, its upgrade at rank 5, and the layer 3 at `level`. */
const taking = (id: Layer3, level = 1): LearnedJobSkills => {
  const upgrade = UPGRADE_OF[id];
  return [{ id: upgradeFrom(upgrade) ?? upgrade, level: JOB_SKILL_MAX }, { id: upgrade, level: JOB_SKILL_MAX }, { id, level }];
};

const warrior = (learned: LearnedJobSkills, id = "me", at = { x: 0, z: 0 }, field = newField("plains1", T0, 11)) => {
  // The Plains 1 keeps open ground round (0, 0).
  addFighter(field, newFighter(id, { level: 30, exp: 0 }, at, T0, undefined, {}, [], "warrior", learned));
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
const press = (field: Field, skill: JobSkillId, id = "me") => askCast(field, id, skill, "cast", null);
const holdAndLetGo = (field: Field, skill: JobSkillId, heldMs: number) => {
  askCast(field, "me", skill, "charge", null);
  const charged = run(field, heldMs);
  askCast(field, "me", skill, "release", null, false, heldMs);
  return [...charged, ...run(field, STEP_MS)];
};
const distance = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

describe("the Warrior's layer 3 in the tree", () => {
  test("one under each upgrade, in the ninth round", () => {
    for (const id of LAYER3) {
      expect(upgradesOf(UPGRADE_OF[id]), id).toEqual([id]);
      expect(isLayer3(id), id).toBe(true);
      expect(jobSkillRow(id).set, id).toBe(9);
      expect(jobSkillRow(id).job, id).toBe("warrior");
    }
    expect(UPGRADE_SET).toBe(9);
  });

  test("each damage line's rank 1 beats its upgrade's rank 5", () => {
    const line = (id: JobSkillId, rank: number) => skillLineDps("warrior", id, rank).dps;
    for (const id of ["staggerblow", "tempest", "juggernaut", "batteringram"] as const) {
      expect(line(id, 1), id).toBeGreaterThan(line(UPGRADE_OF[id], JOB_SKILL_MAX));
      expect(line(id, JOB_SKILL_MAX), id).toBeGreaterThan(line(id, 1));
    }
  });

  test("each keeps its upgrade's cooldown at rank 5", () => {
    for (const id of LAYER3) expect(jobCooldownOf(id, 1), id).toBe(jobCooldownOf(UPGRADE_OF[id], JOB_SKILL_MAX));
  });

  test("a press of the class skill, or of the upgrade (an older phone's), casts the layer 3", () => {
    for (const id of LAYER3) {
      const upgrade = UPGRADE_OF[id];
      const skill = upgradeFrom(upgrade) ?? upgrade;
      expect(castAs({ jobSkills: taking(id) }, skill), id).toBe(id);
      expect(castAs({ jobSkills: taking(id) }, upgrade), id).toBe(id);
    }
  });

  test("a phone that can't draw the ninth round is told the upgrade, and one before upgrades the class skill", () => {
    for (const id of LAYER3) {
      expect(knownBefore(id, 8), id).toBe(UPGRADE_OF[id]);
      expect(knownBefore(id, 3), id).toBe(upgradeFrom(UPGRADE_OF[id]));
    }
  });
});

describe("Stagger Blow", () => {
  test("a bull mid-charge is stopped, and starts no move for 2 s; the hit says it was staggered", () => {
    const field = warrior(taking("staggerblow"));
    // In the blow's reach, its charge winding up as the Warrior lets go.
    const [bull] = monsters(field, [{ x: 0, z: 2.2 }], "bull", { nextMoveAt: T0 + 1100, chasing: "me" });
    askCast(field, "me", "cleave", "charge", null);
    while (!bull.move && field.now < T0 + 5000) run(field, STEP_MS);
    expect(bull.move, "the bull winds up its charge").toBeTruthy();
    askCast(field, "me", "cleave", "release", null, false, field.now - T0);
    const events = [...run(field, STEP_MS), ...run(field, 400)];
    const hit = ofKind(events, "hit").find((e) => e.monster === bull.id);
    expect(hit).toMatchObject({ skill: "staggerblow", staggered: true });
    expect(bull.move ?? null).toBeNull();
    const until = bull.hushedUntil ?? 0;
    expect(until).toBe((hit?.at ?? 0) + staggerOf(1).ms);
    expect(staggerOf(1)).toEqual({ ms: 2000, boss: 1000 });
    while (field.now < until) {
      run(field, STEP_MS);
      expect(bull.move ?? null, `no move at ${field.now - T0} ms`).toBeNull();
    }
  });

  test("a boss is staggered too, for half as long", () => {
    const field = warrior(taking("staggerblow", JOB_SKILL_MAX));
    const [boss] = monsters(field, [{ x: 0, z: 2 }], "giant-snail", { nextStompAt: 0 });
    const events = holdAndLetGo(field, "cleave", 1200);
    events.push(...run(field, 400));
    const hit = ofKind(events, "hit").find((e) => e.monster === boss.id);
    expect(hit?.skill).toBe("staggerblow");
    expect(staggerOf(JOB_SKILL_MAX)).toEqual({ ms: 3000, boss: 1500 });
    expect(boss.hushedUntil).toBe((hit?.at ?? 0) + 1500);
  });
});

describe("Tempest", () => {
  test("held: a hit on every monster round the Warrior as it starts and every 0.4 s, six at most; letting go starts its cooldown", () => {
    const field = warrior(taking("tempest"));
    const [near, out] = monsters(field, [{ x: 0, z: 2 }, { x: 0, z: 4.5 }]);
    askCast(field, "me", "cleave", "charge", null);
    const held = run(field, 3000);
    expect(ofKind(held, "hit").filter((hit) => hit.monster === near.id && hit.skill === "tempest")).toHaveLength(tempestOf(1).hits);
    expect(tempestOf(1)).toMatchObject({ everyMs: 400, hits: 6, radius: 3.8, pace: 0.5 });
    expect(out.hp).toBe(50_000);
    const me = field.fighters.me;
    expect(me.readyAt.tempest ?? 0).toBeLessThanOrEqual(field.now);
    const letGo = field.now;
    askCast(field, "me", "cleave", "release", null, false, 3000);
    run(field, STEP_MS);
    expect(me.readyAt.tempest ?? 0).toBeGreaterThanOrEqual(letGo + jobCooldownOf("tempest", 1));
    expect(me.readyAt.tempest ?? 0).toBeLessThanOrEqual(letGo + STEP_MS + jobCooldownOf("tempest", 1));
    expect(me.charging).toBeNull();
  });

  test("let go after 1 s: three hits, then none", () => {
    const field = warrior(taking("tempest"));
    const [near] = monsters(field, [{ x: 0, z: 2 }]);
    const events = [...holdAndLetGo(field, "cleave", 1000), ...run(field, 2000)];
    expect(ofKind(events, "hit").filter((hit) => hit.monster === near.id)).toHaveLength(3);
  });

  test("the Warrior walks at half their pace while they hold it, where every other held skill roots them", () => {
    const walked = (skill: "cleave" | null, learned: LearnedJobSkills) => {
      const field = warrior(learned);
      monsters(field, []);
      const me = field.fighters.me;
      if (skill) askCast(field, "me", skill, "charge", null);
      run(field, STEP_MS);
      const from = { x: me.x, z: me.z };
      me.input.stick = { x: 1, z: 0 };
      run(field, 500);
      return distance(me, from);
    };
    expect(walked("cleave", taking("tempest")) / walked(null, taking("tempest"))).toBeCloseTo(0.5, 2);
    expect(walked("cleave", taking("staggerblow"))).toBe(0);
  });

  test("the hits follow the Warrior as they walk: a monster they walk up to is hit once in reach", () => {
    const field = warrior(taking("tempest"));
    const [far] = monsters(field, [{ x: 5, z: 0 }]);
    const me = field.fighters.me;
    askCast(field, "me", "cleave", "charge", null);
    me.input.stick = { x: 1, z: 0 };
    const events = run(field, 2100);
    const hits = ofKind(events, "hit").filter((hit) => hit.monster === far.id);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.length).toBeLessThan(6);
  });
});

describe("Juggernaut", () => {
  test("a rush into the first monster, stunned 3 s; the Warrior's next swing on it within 2 s is a sure critical hit, which spends it", () => {
    const field = warrior(taking("juggernaut"));
    const [slime] = monsters(field, [{ x: 0, z: 1.5 }]);
    press(field, "rush");
    const events = [...run(field, STEP_MS), ...run(field, 500)];
    const rush = ofKind(events, "hit").find((hit) => hit.skill === "juggernaut");
    expect(rush?.monster).toBe(slime.id);
    expect(slime.dazedUntil).toBe((rush?.at ?? 0) + dazeMsOf(1, "juggernaut"));
    expect(dazeMsOf(1, "juggernaut")).toBe(3000);
    const me = field.fighters.me;
    expect(me.sureSwing?.monster).toBe(slime.id);
    me.input.attack = true;
    const swings = ofKind(run(field, 1500), "hit").filter((hit) => hit.skill === undefined && hit.monster === slime.id);
    expect(swings.length).toBeGreaterThanOrEqual(1);
    expect(swings[0]).toMatchObject({ crit: true, sure: true });
    expect(swings.filter((hit) => hit.sure)).toHaveLength(1);
    expect(me.sureSwing ?? null).toBeNull();
  });

  test("the sure swing waits for its monster: a swing on another doesn't spend it, and it's gone 2 s after the rush", () => {
    const field = warrior(taking("juggernaut"));
    const [slime, other] = monsters(field, [{ x: 0, z: 1.5 }, { x: 0, z: -9 }]);
    press(field, "rush");
    run(field, 600);
    const me = field.fighters.me;
    const until = me.sureSwing?.until ?? 0;
    expect(until).toBeGreaterThan(field.now);
    expect(until).toBeLessThanOrEqual(T0 + 1000 + SURE_SWING_MS);
    // The stunned one put out of reach, another in front: the swings on it are plain.
    slime.x = 9;
    other.x = me.x;
    other.z = me.z + 1.2;
    me.input.attack = true;
    const onOther = ofKind(run(field, 600), "hit").filter((hit) => hit.monster === other.id && hit.skill === undefined);
    expect(onOther.length).toBeGreaterThan(0);
    expect(onOther.some((hit) => hit.sure)).toBe(false);
    expect(me.sureSwing?.monster).toBe(slime.id);
    // Back in front once its time is up: plain too.
    me.input.attack = false;
    run(field, Math.max(0, until - field.now) + STEP_MS);
    other.x = 9;
    slime.x = me.x;
    slime.z = me.z + 1.2;
    me.input.attack = true;
    const late = ofKind(run(field, 600), "hit").filter((hit) => hit.monster === slime.id);
    expect(late.length).toBeGreaterThan(0);
    expect(late.some((hit) => hit.sure)).toBe(false);
  });

  test("a boss takes the hit and is never stunned", () => {
    const field = warrior(taking("juggernaut"));
    const [boss] = monsters(field, [{ x: 0, z: 1.5 }], "giant-snail");
    press(field, "rush");
    run(field, 600);
    expect(boss.hp).toBeLessThan(50_000);
    expect(boss.dazedUntil).toBeUndefined();
  });
});

describe("Battering Ram", () => {
  test("every monster in the way is hit and carried along: they land in a heap just ahead of where the Warrior stops", () => {
    const field = warrior(taking("batteringram"));
    const carried = monsters(field, [{ x: 0, z: 1.2 }, { x: 0.4, z: 2.4 }, { x: -0.4, z: 3.4 }]);
    press(field, "rush");
    const events = [...run(field, STEP_MS), ...run(field, 700)];
    const me = field.fighters.me;
    expect(distance(me, { x: 0, z: 0 })).toBeGreaterThan(4.5);
    const hits = ofKind(events, "hit").filter((hit) => hit.skill === "batteringram");
    expect(hits.map((hit) => hit.monster)).toEqual(carried.map((m) => m.id));
    for (const m of carried) {
      expect(distance(m, me), `${m.id} by the Warrior`).toBeLessThan(1.6);
      expect(m.z, `${m.id} ahead of them`).toBeGreaterThan(me.z - 0.6);
    }
  });

  test("the first takes the whole hit, each after it 75% of that", () => {
    expect(carryOf(1)).toEqual({ most: 4, share: 0.75 });
    expect(carryOf(JOB_SKILL_MAX)).toEqual({ most: 6, share: 0.75 });
    const field = warrior(taking("batteringram"));
    const [first, second] = monsters(field, [{ x: 0, z: 1.2 }, { x: 0, z: 2.6 }]);
    press(field, "rush");
    const hits = ofKind([...run(field, STEP_MS), ...run(field, 700)], "hit");
    const on = (m: Monster) => hits.find((hit) => hit.monster === m.id);
    // Sizes are the weapon's roll at each share, crits aside: the second is about three quarters of the first.
    const [a, b] = [on(first), on(second)];
    const ratio = (b?.damage ?? 0) / (b?.crit ? 1.5 : 1) / ((a?.damage ?? 1) / (a?.crit ? 1.5 : 1));
    expect(ratio).toBeGreaterThan(0.55);
    expect(ratio).toBeLessThan(0.95);
  });

  test("it carries four at rank 1: the fifth and sixth are knocked aside, as Trample does", () => {
    const field = warrior(taking("batteringram"));
    const six = monsters(field, [0.9, 1.6, 2.3, 3.0, 3.7, 4.4].map((z) => ({ x: 0, z })));
    press(field, "rush");
    run(field, STEP_MS);
    run(field, 700);
    const me = field.fighters.me;
    const near = six.filter((m) => distance(m, me) < 1.6);
    expect(near.map((m) => m.id)).toEqual(six.slice(0, 4).map((m) => m.id));
  });

  test("a boss is hit, not carried; the heap stays still a moment after landing", () => {
    const field = warrior(taking("batteringram"));
    const [boss] = monsters(field, [{ x: 0, z: 1.5 }], "giant-snail");
    const at = { x: boss.x, z: boss.z };
    press(field, "rush");
    run(field, STEP_MS);
    run(field, 700);
    expect(boss.hp).toBeLessThan(50_000);
    expect(distance(boss, field.fighters.me), "left behind, not carried").toBeGreaterThan(2);
    expect(distance(boss, at)).toBeLessThan(distance(field.fighters.me, { x: 0, z: 0 }));
    expect(HEAP_MS).toBe(500);
  });
});

describe("Thornwall", () => {
  test("a monster that touches the Warrior is hurt back, a number with no push; Fortress hurts nothing", () => {
    const thorns = (learned: LearnedJobSkills) => {
      const field = warrior(learned);
      const [slime] = monsters(field, [{ x: 0, z: 0.5 }], "slime", { chasing: "me", restUntil: 0 });
      press(field, "ironwall");
      const events = [...run(field, STEP_MS), ...run(field, 3000)];
      return { slime, events, field };
    };
    const { slime, events, field } = thorns(taking("thornwall"));
    const hurts = ofKind(events, "hurt").filter((e) => e.fighter === "me");
    const back = ofKind(events, "hit").filter((hit) => hit.skill === "thornwall");
    expect(hurts.length).toBeGreaterThan(0);
    expect(back).toHaveLength(hurts.length);
    expect(back.every((hit) => hit.monster === slime.id && hit.burn === true)).toBe(true);
    expect(field.fighters.me.wall).toMatchObject({ steady: true, thorns: thornsOf(1) });
    expect(guardOf("thornwall", 1).ms).toBe(Math.round(14000 * 1.1));
    const fortress = thorns([{ id: "ironwall", level: JOB_SKILL_MAX }, { id: "fortress", level: JOB_SKILL_MAX }]);
    expect(ofKind(fortress.events, "hit")).toHaveLength(0);
  });
});

describe("Rallying Cry", () => {
  test("another player near the Warrior is guarded, hits harder and walks quicker while it lasts; the Warrior only guarded; the monsters near turn on the Warrior", () => {
    const field = warrior(taking("rallyingcry"));
    warrior([], "ally", { x: 2, z: 0 }, field);
    warrior([], "far", { x: 8, z: 0 }, field);
    const [slime] = monsters(field, [{ x: 0, z: 3 }], "slime", { chasing: "ally" });
    press(field, "ironwall");
    run(field, STEP_MS);
    const { ally, far, me } = field.fighters;
    const more = rallyOf(1);
    expect(more).toBeCloseTo(0.1 * 1.1, 5);
    expect(ally.rally).toMatchObject({ more, by: "me" });
    expect(ally.wall?.cut).toBeCloseTo(guardOf("rallyingcry", 1).others, 5);
    expect(far.rally ?? null).toBeNull();
    expect(me.rally ?? null).toBeNull();
    expect(slime.chasing).toBe("me");
    // Walks quicker: half a second's stick against the same without.
    const from = { x: ally.x, z: ally.z };
    ally.input.stick = { x: 0, z: -1 };
    far.input.stick = { x: 0, z: -1 };
    const farFrom = { x: far.x, z: far.z };
    run(field, 500);
    expect(distance(ally, from) / distance(far, farFrom)).toBeCloseTo(1 + more, 2);
  });

  test("a rallied swing does its share more than the same swing without", () => {
    const swing = (rallied: boolean) => {
      const field = warrior([], "me");
      const [slime] = monsters(field, [{ x: 0, z: 1.2 }]);
      if (rallied) field.fighters.me.rally = { until: Infinity, more: 0.2, by: "other" };
      field.fighters.me.input.attack = true;
      return ofKind(run(field, 800), "hit").find((hit) => hit.monster === slime.id);
    };
    const [plain, rallied] = [swing(false), swing(true)];
    expect(plain?.crit).toBe(rallied?.crit);
    expect((rallied?.damage ?? 0) / (plain?.damage ?? 1)).toBeCloseTo(1.2, 1);
  });
});

import "../test/openMeadow";
import { describe, expect, onTestFinished, test } from "vitest";
import {
  addFighter,
  advance,
  DASH_MS,
  askCast,
  askDrink,
  hitAtMs,
  HIT_AT_MS,
  isCrit,
  jobSkillRoll,
  maxHp,
  newField,
  newFighter,
  PIERCE_CHARGE_MS,
  PLAINS,
  STEP_MS,
  steer,
  SWING_MS,
  swingMs,
  swordRoll,
  trampling,
  walkSpeed,
  walkStep,
  type FieldEvent,
} from "./plains";
import { BARE } from "./plainsGear";
import {
  basicNumbers,
  jobArticle,
  JOB_SKILL_IDS,
  jobSkillNumbers,
  loosesOnce,
  JOB_BASIC_BLURBS,
  critChanceOf,
  critMultiplierOf,
  hpMultiplier,
  isJob,
  JOB_IDS,
  JOB_MIN_LEVEL,
  JOB_RESET_COINS,
  jobOf,
  jobPoints,
  jobPointsLeft,
  jobPointsSpent,
  JOBS,
  learnedJobSkillsOf,
  swingSpeedOf,
  walkMultiplier,
  type JobSkillSpec,
} from "./plainsJobs";
import { beginnerPoints, pointsLeft } from "./plainsSkills";
import { FARMER, JOSH_QUEK, NPC, WALK_SPEED, WILFRED } from "./world";

const ofKind = <K extends FieldEvent["kind"]>(events: readonly FieldEvent[], kind: K) =>
  events.filter((e): e is Extract<FieldEvent, { kind: K }> => e.kind === kind);

describe("job catalogue", () => {
  test("lists the four classes with their NPCs, weapons and requirements", () => {
    expect(JOB_IDS).toEqual(["mage", "archer", "rogue", "warrior"]);
    expect(JOB_MIN_LEVEL).toBe(10);
    expect(JOB_RESET_COINS).toBe(200);
    expect(JOBS.archer).toMatchObject({ name: "Archer", npc: FARMER.id, weapon: "bow" });
    expect(JOBS.rogue).toMatchObject({ name: "Rogue", npc: WILFRED.id, weapon: "dagger" });
    expect(JOBS.warrior).toMatchObject({ name: "Warrior", npc: JOSH_QUEK.id, weapon: "greatsword" });
    expect(JOBS.mage).toMatchObject({ name: "Mage", npc: NPC.id, weapon: "staff" });
    expect(isJob("rogue")).toBe(true);
    expect(isJob("paladin")).toBe(false);
    expect(jobOf("mage")).toBe("mage");
    expect(jobOf("nope")).toBeUndefined();
    expect(jobOf(undefined)).toBeUndefined();
  });
});

describe("beginner and job skill points", () => {
  test("beginner points cap at 10 from levels 1 to 10", () => {
    expect(beginnerPoints(0)).toBe(1);
    expect(beginnerPoints(1)).toBe(1);
    expect(beginnerPoints(9)).toBe(9);
    expect(beginnerPoints(10)).toBe(10);
    expect(beginnerPoints(15)).toBe(10);
    expect(beginnerPoints(18)).toBe(10);
    expect(pointsLeft(18, [{ id: "heavy", level: 3 }, { id: "dash", level: 3 }, { id: "pierce", level: 3 }])).toBe(1);
  });

  test("job points start at 3 at level 10 and bank while staying a beginner", () => {
    expect(jobPoints(1)).toBe(0);
    expect(jobPoints(9)).toBe(0);
    expect(jobPoints(9.9)).toBe(0);
    expect(jobPoints(10)).toBe(3);
    expect(jobPoints(15)).toBe(8);
    expect(jobPoints(18)).toBe(11);
  });

  test("learnedJobSkillsOf keeps only valid skills belonging to the profile's class", () => {
    const catalogue: Record<string, JobSkillSpec> = {
      fireball: { job: "mage", maxLevel: 3 },
      blink: { job: "mage", maxLevel: 2 },
      backstab: { job: "rogue", maxLevel: 3 },
    };
    const raw = [
      null,
      "fireball",
      { id: "fireball", level: 2.9 },
      { id: "fireball", level: 3 },
      { id: "blink", level: 9 },
      { id: "backstab", level: 2 },
      { id: "unknown", level: 1 },
      { id: "blink", level: 0 },
    ];
    expect(learnedJobSkillsOf(raw, "mage", catalogue)).toEqual([
      { id: "fireball", level: 2 },
      { id: "blink", level: 2 },
    ]);
    expect(learnedJobSkillsOf(raw, "rogue", catalogue)).toEqual([{ id: "backstab", level: 2 }]);
    expect(learnedJobSkillsOf(raw, undefined, catalogue)).toEqual([]);
    expect(learnedJobSkillsOf(raw, "mage")).toEqual([{ id: "blink", level: 5 }]);
    const learned = learnedJobSkillsOf(raw, "mage", catalogue);
    expect(jobPointsSpent(learned)).toBe(4);
    expect(jobPointsLeft(10, learned)).toBe(0);
    expect(jobPointsLeft(15, learned)).toBe(4);
  });
});

describe("class HP multipliers", () => {
  test("scales and rounds maxHp by class while keeping undefined unchanged", () => {
    expect(hpMultiplier(undefined)).toBe(1);
    expect(hpMultiplier("warrior")).toBe(1.25);
    expect(hpMultiplier("mage")).toBe(0.8);
    expect(hpMultiplier("archer")).toBe(0.85);
    expect(hpMultiplier("rogue")).toBe(0.85);
    expect(maxHp(10)).toBe(140);
    expect(maxHp(10, "warrior")).toBe(175);
    expect(maxHp(10, "mage")).toBe(112);
    expect(maxHp(10, "archer")).toBe(119);
    expect(maxHp(10, "rogue")).toBe(119);
    expect(maxHp(15, "warrior")).toBe(238);
    expect(maxHp(15, "mage")).toBe(152);
    expect(maxHp(15, "archer")).toBe(162);
    expect(maxHp(15, "rogue")).toBe(162);
  });

  test("newFighter, level up and potions respect class maxHp", () => {
    const start = 10_000;
    const field = newField("plains1", start, 7);
    const warrior = newFighter("w", { level: 10, exp: 0 }, { x: 0, z: 0 }, start, BARE, { "red-potion": 2 }, [], "warrior");
    expect(warrior.hp).toBe(175);
    warrior.hp = 160;
    addFighter(field, warrior);
    askDrink(field, "w", "red-potion");
    const drank = ofKind(advance(field, start + STEP_MS), "drink");
    expect(drank).toEqual([{ kind: "drink", fighter: "w", potion: "red-potion", healed: 15, left: 1 }]);
    expect(warrior.hp).toBe(175);
  });
});

describe("crits", () => {
  test("every class crits for x1.5: Mage and Warrior 5%, Archer 7%, Rogue 15%; a beginner never does", () => {
    expect(critChanceOf(undefined)).toBe(0);
    expect(critMultiplierOf(undefined)).toBe(1);
    const rates = { mage: 0.05, warrior: 0.05, archer: 0.07, rogue: 0.15 } as const;
    for (const job of JOB_IDS) {
      expect(critChanceOf(job)).toBe(rates[job]);
      expect(critMultiplierOf(job)).toBe(1.5);
      let landed = 0;
      for (let hp = 1; hp <= 4000; hp++) if (isCrit({ id: "a", job }, { id: 1, hp }, "sword")) landed += 1;
      expect(Math.abs(landed / 4000 - rates[job])).toBeLessThan(0.02);
    }
  });

  test("the Rogue crits deterministically at roughly 15% with x1.5 damage", () => {

    let crits = 0;
    const total = 2000;
    let firstCritHp: number | null = null;
    let firstPlainHp: number | null = null;
    for (let hp = 1; hp <= total; hp++) {
      const m = { id: 1, kind: "green-snail" as const, hp };
      expect(isCrit({ id: "a" }, m, "sword")).toBe(false);
      const hit = isCrit({ id: "a", job: "rogue" }, m, "sword");
      expect(isCrit({ id: "a", job: "rogue" }, m, "sword")).toBe(hit);
      if (hit) {
        crits += 1;
        firstCritHp ??= hp;
      } else {
        firstPlainHp ??= hp;
      }
    }
    expect(crits / total).toBeGreaterThan(0.11);
    expect(crits / total).toBeLessThan(0.19);
    expect(firstCritHp).not.toBeNull();
    expect(firstPlainHp).not.toBeNull();
    if (firstCritHp === null || firstPlainHp === null) throw new Error("missing crit/plain sample");

    const critMonster = { id: 1, kind: "green-snail" as const, hp: firstCritHp };
    const plainMonster = { id: 1, kind: "green-snail" as const, hp: firstPlainHp };
    const baseCrit = swordRoll({ id: "a", level: 10 }, critMonster);
    expect(swordRoll({ id: "a", level: 10, job: "rogue" }, critMonster)).toBe(Math.round(baseCrit * 1.5));
    expect(swordRoll({ id: "a", level: 10, job: "rogue" }, plainMonster)).toBe(swordRoll({ id: "a", level: 10 }, plainMonster));
  });

  test("rogue basic swing and skills emit crit flag on hit events when critting", () => {
    const findHp = (prefix: string, wantCrit: boolean) => {
      for (let hp = 100; hp < 500; hp++) {
        if (isCrit({ id: "r", job: "rogue" }, { id: 1, hp }, prefix) === wantCrit) return hp;
      }
      throw new Error(`no hp found for ${prefix}`);
    };

    const start = 10_000;
    const critSwingHp = findHp("sword", true);
    const field1 = newField("plains1", start, 5);
    const rogue1 = newFighter("r", { level: 10, exp: 0 }, { x: 0, z: 0 }, start, BARE, {}, [{ id: "heavy", level: 1 }, { id: "pierce", level: 1 }], "rogue");
    addFighter(field1, rogue1);
    field1.monsters = [{ id: 1, kind: "stump", x: 0, z: 1, heading: 0, moving: false, hp: critSwingHp, chasing: null, farSince: null, wanderTo: null, restUntil: 999_999, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: 0 }];
    field1.respawns = [];
    steer(field1, "r", { attack: true });
    const swingHits = ofKind(advance(field1, start + hitAtMs("rogue") + 2 * STEP_MS), "hit");
    expect(swingHits).toHaveLength(1);
    expect(swingHits[0].crit).toBe(true);
    expect(swingHits[0].damage).toBe(swordRoll(rogue1, { id: 1, kind: "stump", hp: critSwingHp }));

    const plainSwingHp = findHp("sword", false);
    const field2 = newField("plains1", start, 5);
    const rogue2 = newFighter("r", { level: 10, exp: 0 }, { x: 0, z: 0 }, start, BARE, {}, [], "rogue");
    addFighter(field2, rogue2);
    field2.monsters = [{ id: 1, kind: "stump", x: 0, z: 1, heading: 0, moving: false, hp: plainSwingHp, chasing: null, farSince: null, wanderTo: null, restUntil: 999_999, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: 0 }];
    field2.respawns = [];
    steer(field2, "r", { attack: true });
    const plainHits = ofKind(advance(field2, start + hitAtMs("rogue") + 2 * STEP_MS), "hit");
    expect(plainHits).toHaveLength(1);
    expect("crit" in plainHits[0]).toBe(false);

    const critFanHp = findHp("fanofknives:1", true);
    const field3 = newField("plains1", start, 5);
    const rogue3 = newFighter("r", { level: 10, exp: 0 }, { x: 0, z: 0 }, start, BARE, {}, [], "rogue", [{ id: "fanofknives", level: 2 }]);
    addFighter(field3, rogue3);
    field3.monsters = [{ id: 1, kind: "stump", x: 0, z: 1, heading: 0, moving: false, hp: critFanHp, chasing: null, farSince: null, wanderTo: null, restUntil: 999_999, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: 0 }];
    field3.respawns = [];
    askCast(field3, "r", "fanofknives", "cast", null);
    const fanHits = ofKind(advance(field3, start + 600), "hit");
    expect(fanHits).toHaveLength(1);
    expect(fanHits[0].crit).toBe(true);
    expect(fanHits[0].skill).toBe("fanofknives");
    expect(fanHits[0].damage).toBe(jobSkillRoll(rogue3, { id: 1, kind: "stump", hp: critFanHp }, "fanofknives", 2, 1));
  });
});

describe("rogue swing speed and walk speed", () => {
  test("scales swing duration, landing time and walk speed for rogue only", () => {
    expect(swingSpeedOf(undefined)).toBe(1);
    expect(swingSpeedOf("rogue")).toBe(1.2);
    expect(swingMs(undefined)).toBe(SWING_MS);
    expect(hitAtMs(undefined)).toBe(HIT_AT_MS);
    expect(swingMs("rogue")).toBe(600);
    expect(hitAtMs("rogue")).toBe(261);
    expect(walkMultiplier(undefined)).toBe(1);
    expect(walkMultiplier("rogue")).toBe(1.15);
    expect(walkSpeed("rogue")).toBeCloseTo(WALK_SPEED * 1.15);
    expect(walkStep({ x: 0, z: 0 }, { x: 1, z: 0 }, 1, "plains1", "rogue")?.x).toBeCloseTo(WALK_SPEED * 1.15);
  });

  test("rogue lands swings sooner and walks 15% further in the sim", () => {
    const start = 10_000;
    const walkField = newField("plains1", start, 1);
    const plain = newFighter("p", { level: 10, exp: 0 }, { x: 0, z: 0 }, start);
    const rogue = newFighter("r", { level: 10, exp: 0 }, { x: 0, z: 2 }, start, BARE, {}, [], "rogue");
    addFighter(walkField, plain);
    addFighter(walkField, rogue);
    walkField.monsters = [];
    walkField.respawns = Array.from({ length: 20 }, () => Infinity);
    steer(walkField, "p", { stick: { x: 1, z: 0 } });
    steer(walkField, "r", { stick: { x: 1, z: 0 } });
    advance(walkField, start + 1000);
    expect(rogue.x / plain.x).toBeCloseTo(1.15, 5);

    const swingField = newField("plains1", start, 1);
    const p2 = newFighter("p", { level: 10, exp: 0 }, { x: 0, z: 0 }, start);
    const r2 = newFighter("r", { level: 10, exp: 0 }, { x: 0, z: 0 }, start, BARE, {}, [], "rogue");
    addFighter(swingField, p2);
    addFighter(swingField, r2);
    swingField.monsters = [{ id: 1, kind: "slime", x: 0, z: 1, heading: 0, moving: false, hp: 5000, chasing: null, farSince: null, wanderTo: null, restUntil: 999_999, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: 0 }];
    swingField.respawns = [];
    steer(swingField, "p", { attack: true });
    steer(swingField, "r", { attack: true });
    const swingsStarted = { p: new Set<number>(), r: new Set<number>() };
    const hits = [];
    for (let at = start + 50; at <= start + 4000; at += 50) {
      hits.push(...ofKind(advance(swingField, at), "hit"));
      if (p2.swingAt !== null) swingsStarted.p.add(p2.swingAt);
      if (r2.swingAt !== null) swingsStarted.r.add(r2.swingAt);
    }
    const rogueTimes = hits.filter((h) => h.by === "r").map((h) => h.at - start);
    const plainTimes = hits.filter((h) => h.by === "p").map((h) => h.at - start);
    expect(rogueTimes[0]).toBeLessThan(plainTimes[0]);
    expect(swingsStarted.r.size).toBeGreaterThan(swingsStarted.p.size);
  });
});

describe("deploy safety: beginner fight replay matches the 7 Dec numbers (damage-scaled knockback, 1.3x skill cooldowns) byte-for-byte, with Dash at 2.5 units over 300 ms", () => {
  test("a fighter with no job produces identical positions, stats and events", () => {
    const start = 10_000;
    const { monsters: listed, alone } = PLAINS.plains1;
    PLAINS.plains1.monsters = ["green-snail"];
    PLAINS.plains1.alone = undefined;
    onTestFinished(() => {
      PLAINS.plains1.monsters = listed;
      PLAINS.plains1.alone = alone;
    });
    const field = newField("plains1", start, 42);
    // One green snail short of Lv. 2 (92 since the levelling review, a snail 3 EXP; was 80 and 2).
    const me = newFighter("me", { level: 1, exp: 70 }, { x: 0, z: 0 }, start, BARE, { "red-potion": 2 }, [
      { id: "heavy", level: 2 },
      { id: "dash", level: 1 },
      { id: "pierce", level: 1 },
    ]);
    addFighter(field, me);
    field.monsters = [
      { id: 1, kind: "green-snail", x: 0, z: 1.0, heading: 0, moving: false, hp: 24, chasing: null, farSince: null, wanderTo: null, restUntil: 999_999, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: 0 },
      { id: 2, kind: "green-snail", x: 0.4, z: 1.3, heading: 0, moving: false, hp: 24, chasing: null, farSince: null, wanderTo: null, restUntil: 999_999, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: 0 },
    ];
    field.respawns = [];
    field.nextId = 3;

    const events: FieldEvent[] = [];
    const step = (ms: number) => {
      events.push(...advance(field, field.now + ms));
    };

    steer(field, "me", { stick: { x: 1, z: 0 }, attack: false });
    step(400);
    const afterEast = { x: me.x, z: me.z, heading: me.heading };
    steer(field, "me", { stick: { x: -1, z: 0 }, attack: false });
    step(400);
    steer(field, "me", { stick: { x: 0, z: 1 }, attack: true });
    step(STEP_MS);
    steer(field, "me", { stick: null, attack: true });
    step(4 * SWING_MS);
    steer(field, "me", { attack: false });
    if (me.hp < 50) {
      askDrink(field, "me", "red-potion");
      step(STEP_MS);
    }
    askCast(field, "me", "heavy", "cast", { x: 0.4, z: 1.3 });
    step(1300);
    askCast(field, "me", "dash", "cast", { x: 1, z: 0 });
    step(DASH_MS + STEP_MS);
    askCast(field, "me", "pierce", "charge", null);
    step(PIERCE_CHARGE_MS + STEP_MS);
    askCast(field, "me", "pierce", "release", { x: 0, z: 1 });
    step(300);

    const replay = JSON.stringify({
      afterEast,
      me: { x: me.x, z: me.z, heading: me.heading, level: me.level, exp: me.exp, hp: me.hp, dead: me.dead, nextSwingAt: me.nextSwingAt, potions: me.potions },
      monsters: field.monsters.map((m) => ({ id: m.id, kind: m.kind, x: m.x, z: m.z, hp: m.hp })),
      events,
    });
    const preChange = JSON.stringify({
      afterEast: { x: 0.88, z: 0, heading: 1.5707963267948966 },
      me: { x: 2.284893709789312, z: 1.979563203196524, heading: 0, level: 1, exp: 70, hp: 42, dead: false, nextSwingAt: 14850, potions: { "red-potion": 1 } },
      monsters: [
        { id: 1, kind: "green-snail", x: 0.858186107136081, z: -0.2109948823884547, hp: 2 },
        { id: 2, kind: "green-snail", x: 1.0889060570369906, z: -0.20651041406009293, hp: 7 },
        // The ones that filled the map beside those two: 3, not 6, since one person gets 5 (23 Dec 2026). The fight is the same.
        { id: 3, kind: "green-snail", x: -2.181753635041548, z: -5.970987117767198, hp: 24 },
        { id: 4, kind: "green-snail", x: 10.992120588923898, z: -1.785347788770909, hp: 24 },
        { id: 5, kind: "green-snail", x: -3.744643806641261, z: 6.1503374868703125, hp: 24 },
      ],
      events: [
        { kind: "hit", monster: 1, by: "me", damage: 6, x: 0, z: 1, at: 11200, left: 18 },
        { kind: "hit", monster: 2, by: "me", damage: 8, x: 0.4, z: 1.3, at: 12000, left: 16 },
        { kind: "hurt", fighter: "me", damage: 9 },
        { kind: "hit", monster: 1, by: "me", damage: 8, x: 1.234343463895049e-17, z: 0.6041999999999995, at: 12800, left: 10 },
        { kind: "miss", fighter: "me" },
        { kind: "drink", fighter: "me", potion: "red-potion", healed: 9, left: 1 },
        { kind: "hit", monster: 1, by: "me", damage: 8, x: 2.0788614275705903e-17, z: 0.3333999999999992, at: 14400, left: 2 },
        { kind: "cast", fighter: "me", skill: "heavy", at: 14450, x: 5.894161563318949e-17, z: -0.89, heading: 0.2984989315861793 },
        { kind: "hurt", fighter: "me", damage: 8 },
        { kind: "hit", monster: 2, by: "me", damage: 9, x: 0.03511591140384934, z: -0.730572442292003, at: 15000, skill: "heavy", left: 7 },
        { kind: "cast", fighter: "me", skill: "dash", at: 15650, x: -0.21510629021068745, z: -1.8665906429573218, heading: 1.5707963267948966, to: { x: 2.2848937097893125, z: -1.8665906429573216 } },
        { kind: "cast", fighter: "me", skill: "pierce", at: 16450, x: 2.284893709789312, z: -1.8665906429573218, heading: 0, to: { x: 2.284893709789312, z: 2.1334093570426784 }, target: null },
      ],
    });
    expect(replay).toBe(preChange);
  });

  test("class names take the right article", () => {
    expect(jobArticle("archer")).toBe("an Archer");
    expect(jobArticle("mage")).toBe("a Mage");
  });
});

describe("the Class tab's Moves card copy", () => {
  test("each class's basic attack reads its rank-1 numbers from the tables", () => {
    expect(basicNumbers("mage")).toBe("116% damage, 4.5 units away, 5% critical hits for 150%, every 1.2 s");
    expect(basicNumbers("archer")).toBe("115% damage, 5.5 units away, 7% critical hits for 150%, every 1.5 s");
    expect(basicNumbers("rogue")).toBe("100% damage, 15% critical hits for 150%, every 0.6 s");
    expect(basicNumbers("warrior")).toBe("150% damage, 2 units, 5% critical hits for 150%, every 1.1 s");
  });

  test("every class has a line on what its basic attack does", () => {
    for (const job of JOB_IDS) expect(JOB_BASIC_BLURBS[job].length).toBeGreaterThan(10);
  });

  test("every class skill says its numbers at every rank, ending with its cooldown", () => {
    for (const id of JOB_SKILL_IDS) {
      for (const rank of [1, 2, 3, 4, 5]) {
        const said = jobSkillNumbers(id, rank);
        expect(said, id).toMatch(/\d.*, [\d.]+ s cooldown$/);
        expect(said, id).not.toMatch(/NaN|undefined|null|Infinity|object/);
      }
    }
  });

  test("Trample and Battering Ram run monsters down until their run ends, and no other skill does", () => {
    const run = (skill: "trample" | "batteringram" | "rush") => ({ skill, at: 1000, moveMs: 400 });
    expect([1000, 1399, 1400].map((now) => trampling(run("trample"), now))).toEqual([true, true, false]);
    expect(trampling(run("batteringram"), 1200)).toBe(true);
    expect(trampling(run("rush"), 1200)).toBe(false);
    expect(trampling(null, 1200)).toBe(false);
  });

  test("a line shot or a fan leaves the bow once, and a repeated shot doesn't", () => {
    expect((["piercingarrow", "ballistabolt", "scattershot", "suppressingfire", "doubleshot", "tripleshot"] as const).map(loosesOnce)).toEqual([true, true, true, true, false, false]);
  });
});

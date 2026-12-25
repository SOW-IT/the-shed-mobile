import { describe, expect, test } from "vitest";
import { addFighter, advance, askCast, lockOn, maxHp, newField, newFighter, setJob, type Field, type FieldEvent, type MonsterKind } from "./plains";
import {
  canRaiseMastery,
  classLearnedOf,
  isLayer3,
  jobCooldownOf,
  JOB_SKILL_IDS,
  JOB_SKILL_MAX,
  JOB_SKILL_TABLE,
  jobPointsToSpend,
  jobSkillsWaiting,
  jobSlotsOf,
  learnedCooldownOf,
  masteredOf,
  masteryState,
  oldUnits,
  pathReset,
  raisedJobSkill,
  rootOf,
  treeName,
  upgradeFrom,
  type Job,
  type LearnedJobSkills,
} from "./plainsJobs";
import { isMasteryId, LEECH_EVERY_MS, MASTERIES, MASTERY_IDS, MASTERY_LEVEL, masteryLines, masteryOver, masteryPower, masteryRow, type MasteryId } from "./plainsMasteries";

const T0 = 1_000_000;

const pathTo = (id: MasteryId, rank: number): LearnedJobSkills => {
  const third = MASTERIES[id].from;
  const up = upgradeFrom(third);
  if (!up) throw new Error("a mastery grows from a layer 3");
  const ranks = [rootOf(third), up, third].map((skill) => ({ id: skill, level: JOB_SKILL_MAX }));
  return rank > 0 ? [...ranks, { id, level: rank }] : ranks;
};

const at = (id: MasteryId, rank: number, kind: MonsterKind = "track-cricket") => {
  const field = newField("plains1", T0, 12);
  addFighter(field, newFighter("me", { level: 75, exp: 0 }, { x: 0, z: 0 }, T0, undefined, {}, [], masteryRow(id).job, pathTo(id, rank)));
  field.monsters = [{ ...field.monsters[0], id: 100, kind, x: 0, z: 1, heading: 0, moving: false, hp: 5_000_000, top: 10_000_000, chasing: null, wanderTo: null, restUntil: Infinity, stunUntil: Infinity, bornAt: -Infinity, damage: {} }];
  field.respawns = Array.from({ length: 30 }, () => Infinity);
  field.bossAt = null;
  return field;
};
type Hit = Extract<FieldEvent, { kind: "hit" }>;
const hits = (events: FieldEvent[]) => events.filter((e): e is Hit => e.kind === "hit");
const heals = (events: FieldEvent[]) => events.flatMap((e) => (e.kind === "heal" ? [e] : []));
const cast = (field: Field, id: MasteryId, ms = 1500, z = 1) => {
  field.monsters[0].z = z;
  lockOn(field, "me", 100);
  askCast(field, "me", MASTERIES[id].from, "cast", null);
  return advance(field, field.now + ms);
};

describe("the fourth layer in the tree", () => {
  test("every layer 3 has one, of its class, with a name of its own", () => {
    const thirds = JOB_SKILL_IDS.filter(isLayer3);
    expect(MASTERY_IDS).toHaveLength(thirds.length);
    for (const third of thirds) {
      const id = masteryOver(third);
      if (!id) throw new Error(`${third} has no layer 4`);
      expect(masteryRow(id).job).toBe(JOB_SKILL_TABLE[third].job);
    }
    const names = [...JOB_SKILL_IDS, ...MASTERY_IDS].map(treeName);
    expect(new Set(names).size).toBe(names.length);
    expect(isMasteryId("twinclaw")).toBe(false);
  });

  test("it opens at Lv. 70 with the layer 3 under it full, and takes five points", () => {
    const ready = pathTo("endlessclaws", 0);
    const short = ready.map((entry) => (entry.id === "clawbarrage" ? { ...entry, level: 4 } : entry));
    expect(masteryState(short, "endlessclaws")).toBe("locked");
    expect(masteryState(ready, "endlessclaws")).toBe("open");
    expect(masteryState(ready, "sunfire")).toBe("closed");
    expect(canRaiseMastery(MASTERY_LEVEL - 1, "mage", ready, "endlessclaws")).toBe(false);
    expect(canRaiseMastery(MASTERY_LEVEL, "mage", ready, "endlessclaws")).toBe(true);
    expect(canRaiseMastery(MASTERY_LEVEL, "mage", short, "endlessclaws")).toBe(false);
    expect(canRaiseMastery(MASTERY_LEVEL, "archer", ready, "endlessclaws")).toBe(false);
    let learned = ready;
    for (let n = 0; n < 6; n++) learned = raisedJobSkill(learned, "endlessclaws");
    expect(masteryState(learned, "endlessclaws")).toBe("taken");
    expect(learned.at(-1)).toEqual({ id: "endlessclaws", level: JOB_SKILL_MAX });
    expect(canRaiseMastery(75, "mage", learned, "endlessclaws")).toBe(false);
  });

  test("the badge counts its ranks from Lv. 70, so the points past Lv. 67 have something to buy", () => {
    const paths: Record<Job, MasteryId[]> = {
      mage: ["endlessclaws", "blackhole", "holyring", "cataclysm"],
      archer: ["perfectaim", "ironnail", "hurricane", "stormtalon"],
      rogue: ["hundredcuts", "twilight", "razorwind", "eclipse"],
      warrior: ["titanbreaker", "fulltilt", "livingfortress", "worldender"],
    };
    for (const [job, ids] of Object.entries(paths) as [Job, MasteryId[]][]) {
      const full = ids.flatMap((id) => pathTo(id, 0));
      expect(jobPointsToSpend(69, job, full), job).toBe(0);
      expect(jobSkillsWaiting(69, job, full), job).toBe(0);
      expect(jobSkillsWaiting(70, job, full), job).toBe(3);
      expect(jobPointsToSpend(75, job, full), job).toBe(8);
    }
  });

  test("it is read back only with its layer 3 full, and older apps' lists leave it out", () => {
    const learned = pathTo("sunfire", 3);
    expect(classLearnedOf(undefined, undefined, "mage", learned)).toEqual(learned);
    expect(classLearnedOf(undefined, undefined, "mage", learned.map((entry) => (entry.id === "pyroblast" ? { ...entry, level: 2 } : entry))).some(({ id }) => id === "sunfire")).toBe(false);
    const { jobSkills, jobUpgrades } = oldUnits(learned);
    expect([...jobSkills, ...jobUpgrades].map(({ id }) => id)).toEqual(["twinclaw", "fireball", "pyroblast"]);
    expect(jobSlotsOf(learned)).toEqual(["pyroblast"]);
  });

  test("switching a path takes it too, for 50 coins a layer", () => {
    const learned = pathTo("sunfire", 3);
    expect(pathReset(learned, "sunfire")).toMatchObject({ coins: 50, points: 3, gone: ["sunfire"] });
    expect(pathReset(learned, "pyroblast")).toMatchObject({ coins: 100, points: 8 });
    expect(pathReset(learned, "fireball")).toMatchObject({ coins: 150, points: 13, learned: [{ id: "twinclaw", level: 5 }] });
    expect(pathReset(pathTo("sunfire", 0), "sunfire")).toBeNull();
  });
});

describe("what it does in the room", () => {
  test("every one says what it gives, growing each rank", () => {
    for (const id of MASTERY_IDS) {
      expect(masteryLines(id, 1).length, id).toBeGreaterThan(1);
      expect(masteryLines(id, 1), id).not.toEqual(masteryLines(id, 5));
    }
    expect(masteryLines("endlessclaws", 5)).toEqual(["15% more damage", "30% more again below 35% health"]);
  });

  test("more damage always, and more again on the wounded, the fresh or a boss", () => {
    const on = (id: MasteryId, health: number, boss = false) => Math.round(masteryPower({ id, rank: 5 }, { health, boss }) * 100);
    expect([on("perfectaim", 0.5), on("perfectaim", 0.2)]).toEqual([115, 145]);
    expect([on("silentend", 0.5), on("silentend", 1)]).toEqual([115, 145]);
    expect([on("titanbreaker", 0.5), on("titanbreaker", 0.5, true)]).toEqual([115, 135]);
  });

  test("a hit of its skill does more, and a basic hit doesn't", () => {
    const first = (rank: number) => hits(cast(at("endlessclaws", rank), "endlessclaws")).filter((e) => e.skill === "clawbarrage")[0].damage;
    expect(first(5) / first(0)).toBeCloseTo(1.15, 2);
    expect(masteredOf(pathTo("endlessclaws", 5), undefined)).toBeNull();
    expect(masteredOf(pathTo("endlessclaws", 5), "blink")).toBeNull();
    expect(masteredOf(undefined, "clawbarrage")).toBeNull();
    expect(masteredOf([], "heavy")).toBeNull();
  });

  test("the room counts a monster's health and whether it is a boss", () => {
    const first = (id: MasteryId, rank: number, health: number, kind?: MonsterKind) => {
      const field = at(id, rank, kind);
      field.monsters[0].hp = (field.monsters[0].top ?? 0) * health;
      if (!JOB_SKILL_TABLE[MASTERIES[id].from].charge) return hits(cast(field, id))[0].damage;
      lockOn(field, "me", 100);
      askCast(field, "me", MASTERIES[id].from, "charge", null);
      advance(field, field.now + 350);
      askCast(field, "me", MASTERIES[id].from, "release", null, false, 350);
      return hits(advance(field, field.now + 1500))[0].damage;
    };
    const more = (id: MasteryId, health: number, kind?: MonsterKind) => first(id, 5, health, kind) / first(id, 0, health, kind);
    expect(more("endlessclaws", 0.2)).toBeCloseTo(1.45, 2);
    expect(more("ironnail", 0.95)).toBeCloseTo(1.45, 2);
    expect(more("titanbreaker", 0.5, "great-yeti")).toBeCloseTo(1.35, 2);
  });

  test("a heal on cast comes at most every five seconds, however short the cooldown", () => {
    const field = at("twilight", 5);
    field.fighters.me.hp = 50;
    const healed: number[] = [];
    for (let n = 0; n < 5; n++) healed.push(heals(cast(field, "twilight", 2000)).length);
    expect(healed).toEqual([1, 0, 0, 1, 0]);
  });

  test("Holy Ring heals round the circle you lay", () => {
    const field = at("holyring", 5);
    addFighter(field, newFighter("there", { level: 75, exp: 0 }, { x: 7, z: 0 }, T0));
    for (const f of Object.values(field.fighters)) f.hp = 50;
    askCast(field, "me", "hallowedground", "charge", null);
    advance(field, field.now + 350);
    askCast(field, "me", "hallowedground", "release", { x: 4, z: 0 }, false, 350, { x: 4, z: 0 });
    expect(heals(advance(field, field.now + 100)).map((e) => e.fighter)).toContain("there");
  });

  test("haste shortens the cooldown the room and the phone both count", () => {
    const learned = pathTo("farsight", 5);
    const plain = jobCooldownOf("eagleeye", 5);
    expect(learnedCooldownOf(learned, "eagleeye", 5)).toBe(Math.round(plain * 0.9));
    expect(learnedCooldownOf([], "eagleeye", 5)).toBe(plain);
    const field = at("farsight", 5);
    cast(field, "farsight", 100);
    expect((field.fighters.me.readyAt.eagleeye ?? 0) - T0).toBeLessThan(plain);
  });

  test("a leech's hits heal, a little at a time and never past the top", () => {
    const spinning = at("razorwind", 5);
    spinning.fighters.me.hp = 100;
    const healed = heals(cast(spinning, "razorwind", 1300));
    expect(healed[0].healed).toBe(Math.round(maxHp(75, "rogue") * 0.02));
    expect(healed.length).toBeGreaterThan(1);
    expect(healed.length).toBeLessThanOrEqual(Math.ceil(1300 / LEECH_EVERY_MS));
    const full = at("razorwind", 5);
    expect(heals(cast(full, "razorwind"))).toEqual([]);
  });

  test("mending heals the caster and anyone near as it is cast", () => {
    const field = at("battlehymn", 5);
    addFighter(field, newFighter("mate", { level: 75, exp: 0 }, { x: 1, z: 0 }, T0));
    addFighter(field, newFighter("far", { level: 75, exp: 0 }, { x: 12, z: 0 }, T0));
    for (const f of Object.values(field.fighters)) f.hp = 50;
    const healed = heals(cast(field, "battlehymn", 100));
    expect(healed.map((e) => e.fighter).sort()).toEqual(["mate", "me"]);
    expect(new Set(healed.map((e) => e.healed))).toEqual(new Set([Math.round(maxHp(75, "warrior") * 0.1)]));
  });

  test("Never Fall heals where you land, not where you leapt from", () => {
    const field = at("neverfall", 5);
    addFighter(field, newFighter("mate", { level: 75, exp: 0 }, { x: 4.5, z: 0 }, T0));
    addFighter(field, newFighter("behind", { level: 75, exp: 0 }, { x: -3.8, z: 0 }, T0));
    for (const f of Object.values(field.fighters)) f.hp = 200;
    askCast(field, "me", "laststand", "charge", null);
    advance(field, field.now + 350);
    askCast(field, "me", "laststand", "release", { x: 4, z: 0 }, false, 350, { x: 4, z: 0 });
    const healed = heals(advance(field, field.now + 1000)).map((e) => e.fighter);
    expect(healed).toContain("mate");
    expect(healed).toContain("me");
    expect(healed).not.toContain("behind");
  });

  test("Storm Step heals round where you blink to", () => {
    const field = at("stormstep", 5);
    field.fighters.me.hp = 100;
    expect(heals(cast(field, "stormstep", 300)).map((e) => [e.fighter, e.healed])).toEqual([["me", Math.round(maxHp(75, "mage") * 0.1)]]);
  });

  test("a rank to come is shown beside the one you have", () => {
    expect(masteryLines("endlessclaws", 1, 2)).toEqual(["3% → 6% more damage", "6% → 12% more again below 35% health"]);
    expect(masteryLines("endlessclaws", 0, 1)).toEqual(["3% more damage", "6% more again below 35% health"]);
  });

  test("changing class drops it", () => {
    const field = at("battlehymn", 5);
    setJob(field, "me", undefined);
    expect(masteredOf(field.fighters.me.jobSkills, "rallyingcry")).toBeNull();
  });
});

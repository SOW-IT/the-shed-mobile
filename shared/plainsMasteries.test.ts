import { describe, expect, test } from "vitest";
import { addFighter, advance, askCast, lockOn, maxHp, newField, newFighter, setJob, type Field, type FieldEvent, type Monster, type MonsterKind } from "./plains";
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
import { BLESS_MS, EMBER_EVERY_MS, EXPOSE_MS, LEECH_EVERY_MS, MASTERIES, MASTERY_IDS, masteriesOver, masteryLines, masteryPower, masteryRow, type MasteryId } from "./plainsMasteries";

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

const beside = (field: Field, id: number, x: number) => {
  const monster = { ...field.monsters[0], id, x, damage: {} };
  field.monsters.push(monster);
  return monster;
};

describe("the fourth layer in the tree", () => {
  test("every layer 3 has two, of its class, that help in different ways, each with a name of its own", () => {
    const thirds = JOB_SKILL_IDS.filter(isLayer3);
    expect(MASTERY_IDS).toHaveLength(thirds.length * 2);
    for (const third of thirds) {
      const [one, other] = masteriesOver(third);
      expect([one, other].map((id) => masteryRow(id).job)).toEqual([JOB_SKILL_TABLE[third].job, JOB_SKILL_TABLE[third].job]);
      expect(masteryRow(one).perks, third).not.toEqual(masteryRow(other).perks);
    }
    const names = [...JOB_SKILL_IDS, ...MASTERY_IDS].map(treeName);
    expect(new Set(names).size).toBe(names.length);
  });

  test("both open with the layer 3 above them full, and choosing one closes the other", () => {
    const ready = pathTo("emberclaws", 0);
    const short = ready.map((entry) => (entry.id === "clawbarrage" ? { ...entry, level: 4 } : entry));
    expect([masteryState(short, "emberclaws"), masteryState(ready, "emberclaws"), masteryState(ready, "rendingclaws"), masteryState(ready, "wildfire")]).toEqual(["locked", "open", "open", "closed"]);
    expect([canRaiseMastery(22, "mage", ready, "emberclaws"), canRaiseMastery(23, "mage", ready, "emberclaws"), canRaiseMastery(23, "archer", ready, "emberclaws")]).toEqual([false, true, false]);
    const chosen = raisedJobSkill(ready, "emberclaws");
    expect([masteryState(chosen, "emberclaws"), masteryState(chosen, "rendingclaws")]).toEqual(["taken", "closed"]);
    expect(canRaiseMastery(75, "mage", chosen, "rendingclaws")).toBe(false);
    expect(canRaiseMastery(75, "mage", pathTo("emberclaws", 5), "emberclaws")).toBe(false);
  });

  test("the badge counts one of each pair, so the points past Lv. 67 have something to buy", () => {
    const paths: Record<Job, MasteryId[]> = {
      mage: ["emberclaws", "eventhorizon", "healinglight", "skybreaker"],
      archer: ["heartseeker", "shrapnel", "monsoon", "apexhunter"],
      rogue: ["relentless", "duskveil", "redharvest", "duet"],
      warrior: ["sunder", "unstoppable", "bramble", "landslide"],
    };
    for (const [job, ids] of Object.entries(paths) as [Job, MasteryId[]][]) {
      const full = ids.flatMap((id) => pathTo(id, 0));
      expect([67, 68, 70].map((level) => jobSkillsWaiting(level, job, full)), job).toEqual([0, 1, 3]);
      expect(jobPointsToSpend(75, job, full), job).toBe(8);
    }
  });

  test("it is read back only with its layer 3 full, one of a pair, and ranks in the old masteries come back as points", () => {
    const learned = pathTo("wildfire", 3);
    const read = (ranks: LearnedJobSkills) => classLearnedOf(undefined, undefined, "mage", ranks);
    expect(read(learned)).toEqual(learned);
    expect(read([...learned, { id: "whiteflame", level: 2 }])).toEqual(learned);
    expect(read(learned.map((entry) => (entry.id === "pyroblast" ? { ...entry, level: 2 } : entry))).some(({ id }) => id === "wildfire")).toBe(false);
    expect(read([...pathTo("wildfire", 0), { id: "sunfire", level: 4 }])).toEqual(pathTo("wildfire", 0));
    expect(Object.values(oldUnits(learned)).flat().map(({ id }) => id)).toEqual(["twinclaw", "fireball", "pyroblast"]);
    expect(jobSlotsOf(learned)).toEqual(["pyroblast"]);
  });

  test("switching a path takes it too, for 50 coins a layer", () => {
    const learned = pathTo("whiteflame", 3);
    expect(pathReset(learned, "whiteflame")).toMatchObject({ coins: 50, points: 3, gone: ["whiteflame"] });
    expect(pathReset(learned, "pyroblast")).toMatchObject({ coins: 100, points: 8 });
    expect(pathReset(learned, "fireball")).toMatchObject({ coins: 150, points: 13, learned: [{ id: "twinclaw", level: 5 }] });
    expect(pathReset(learned, "wildfire")).toBeNull();
  });
});

describe("what it does in the room", () => {
  test("every one says what it gives, and what the next rank adds", () => {
    for (const id of MASTERY_IDS) expect(masteryLines(id, 1), id).not.toEqual(masteryLines(id, 5));
    expect(masteryLines("rendingclaws", 0, 1)).toEqual(["3% more damage", "6% more again below 35% health"]);
    expect(masteryLines("emberclaws", 1, 2)).toEqual(["3% → 6% more damage", "Burns for 3% → 6% of the hit over 3 s"]);
  });

  test.each([
    ["heartseeker", { health: 0.2 }, 145],
    ["heartseeker", {}, 115],
    ["coldopen", { health: 1 }, 145],
    ["giantslayer", { boss: true }, 135],
    ["duet", { beside: 0 }, 135],
    ["duet", {}, 115],
    ["darkhost", { beside: 2 }, 135],
    ["darkhost", { beside: 9 }, 145],
  ] as const)("%s on %o does %i%%", (id, target, percent) => {
    expect(Math.round(masteryPower({ id, rank: 5 }, { health: 0.5, boss: false, beside: 1, ...target }) * 100)).toBe(percent);
  });

  test("its skill's hits do more, other casts and basic hits don't", () => {
    const first = (rank: number) => hits(cast(at("emberclaws", rank), "emberclaws")).filter((e) => e.skill === "clawbarrage")[0].damage;
    expect(first(5) / first(0)).toBeCloseTo(1.15, 2);
    expect([undefined, "blink", "heavy"].map((skill) => masteredOf(pathTo("emberclaws", 5), skill as "blink"))).toEqual([null, null, null]);
    expect(masteredOf(undefined, "clawbarrage")).toBeNull();
  });

  test("the room counts who stands beside the monster", () => {
    const first = (crowd: number[]) => {
      const field = at("thunderclap", 5);
      crowd.forEach((x, n) => beside(field, 200 + n, x));
      return hits(cast(field, "thunderclap", 1500, 3)).filter((e) => e.monster === 100)[0].damage;
    };
    expect(first([1.2, -1.2]) / first([6, -6])).toBeCloseTo(1.35 / 1.15, 2);
  });

  test("a burn hurts for three seconds after the last hit, without the skill's own bonuses, and stops with the monster", () => {
    const field = at("emberclaws", 5);
    const landed = hits(cast(field, "emberclaws", 2000 + 3 * EMBER_EVERY_MS));
    const sum = (list: Hit[]) => list.reduce((total, e) => total + e.damage, 0);
    const burnt = landed.filter((e) => e.burn);
    expect(burnt.every((e) => e.skill === undefined)).toBe(true);
    expect(burnt).toHaveLength(3);
    expect(sum(burnt) / sum(landed.filter((e) => e.skill === "clawbarrage"))).toBeCloseTo(0.15, 3);
    const gone = at("emberclaws", 5);
    cast(gone, "emberclaws", 900);
    gone.monsters = [];
    expect(hits(advance(gone, gone.now + 2000))).toEqual([]);
    expect(gone.fighters.me.embers).toEqual([]);
  });

  test("a burn keeps to its three seconds while the monster is out of reach", () => {
    const field = at("emberclaws", 5);
    field.fighters.me.embers = [{ monster: 100, next: T0, left: 3, damage: 10 }];
    field.monsters[0].sealed = true;
    expect(hits(advance(field, T0 + 4000))).toEqual([]);
    expect(field.fighters.me.embers).toEqual([]);
  });

  test("a burn carries no nail's or mark's bonus, and a skill with a splash hits only one monster", () => {
    const field = at("deepwound", 5);
    Object.assign(field.monsters[0], { nailed: { by: "me", until: Infinity, more: 0.5 }, spotted: { by: "me", until: Infinity, more: 0.5 }, exposed: { until: Infinity, more: 0.5 } });
    field.fighters.me.embers = [{ monster: 100, next: T0, left: 1, damage: 100 }];
    expect(hits(advance(field, T0 + 500)).map((e) => e.damage)).toEqual([100]);
    for (const id of MASTERY_IDS.filter((one) => masteryRow(one).perks.includes("splash"))) {
      const crowd = at(id, 0);
      beside(crowd, 200, 1);
      beside(crowd, 201, -1);
      expect(new Set(hits(cast(crowd, id)).map((e) => e.monster)), id).toEqual(new Set([100]));
    }
  });

  test("a burn and a splash neither fill the ultimate meter nor tear a barb out", () => {
    const field = at("shrapnel", 5);
    const near = beside(field, 200, 2);
    for (const m of field.monsters) m.barb = { by: "me", until: Infinity, more: 1 } as Monster["barb"];
    field.fighters.me.embers = [{ monster: 200, next: T0, left: 3, damage: 10 }];
    advance(field, T0 + 3500);
    expect(field.fighters.me.ult ?? 0).toBe(0);
    const landed = hits(cast(field, "shrapnel"));
    expect(landed.filter((e) => e.monster === 200).every((e) => e.burn === true)).toBe(true);
    expect(near.barb).toBeDefined();
  });

  test("a splash hurts what stands beside the monster, and nothing further", () => {
    const field = at("shrapnel", 5);
    beside(field, 200, 2);
    beside(field, 201, 6);
    const landed = hits(cast(field, "shrapnel"));
    const nail = landed.filter((e) => e.skill === "nailingshot" && e.monster === 100)[0];
    const near = landed.filter((e) => e.monster === 200 && e.burn)[0];
    expect(near.damage / nail.damage).toBeCloseTo(0.3, 1);
    expect(landed.some((e) => e.monster === 201)).toBe(false);
  });

  test("a marked monster takes more from everyone for a while", () => {
    const field = at("huntersmark", 5);
    cast(field, "huntersmark", 400);
    const [target] = field.monsters;
    expect(target.exposed?.more).toBeCloseTo(0.08);
    expect((target.exposed?.until ?? 0) - field.now).toBeLessThanOrEqual(EXPOSE_MS);
    const swing = (marked: boolean) => {
      const plain = at("huntersmark", 0);
      if (marked) plain.monsters[0].exposed = { until: Infinity, more: 0.5 };
      return hits(cast(plain, "huntersmark"))[0].damage;
    };
    expect(swing(true) / swing(false)).toBeCloseTo(1.5, 2);
  });

  test("a kill with it heals", () => {
    const field = at("reaper", 5);
    Object.assign(field.monsters[0], { hp: 1 });
    field.fighters.me.hp = 50;
    expect(heals(cast(field, "reaper")).map((e) => e.healed)).toContain(Math.round(maxHp(75, "rogue") * 0.06));
  });

  test("a leech's hits heal, a little at a time and never past the top", () => {
    const field = at("redharvest", 5);
    field.fighters.me.hp = 100;
    const healed = heals(cast(field, "redharvest", 1300));
    expect(healed[0].healed).toBe(Math.round(maxHp(75, "rogue") * 0.02));
    expect(healed.length).toBeGreaterThan(1);
    expect(healed.length).toBeLessThanOrEqual(Math.ceil(1300 / LEECH_EVERY_MS));
    expect(heals(cast(at("redharvest", 5), "redharvest"))).toEqual([]);
  });

  test("haste shortens the cooldown the room and the phone both count", () => {
    const learned = pathTo("watchfuleye", 5);
    expect(learnedCooldownOf(learned, "eagleeye", 5)).toBe(Math.round(jobCooldownOf("eagleeye", 5) * 0.9));
    const field = at("watchfuleye", 5);
    cast(field, "watchfuleye", 100);
    expect((field.fighters.me.readyAt.eagleeye ?? 0) - T0 - 50).toBe(learnedCooldownOf(learned, "eagleeye", 5));
  });

  test("a heal, a shield or a guard on casting reaches everyone near, at most every five seconds", () => {
    const party = (id: MasteryId) => {
      const field = at(id, 5);
      for (const [name, x] of [["mate", 1], ["far", 12]] as const) addFighter(field, newFighter(name, { level: 75, exp: 0 }, { x, z: 0 }, T0));
      for (const f of Object.values(field.fighters)) f.hp = 50;
      return field;
    };
    const tenth = (job: Job) => Math.round(maxHp(75, job) * 0.1);
    const mended = party("nightbreath");
    expect(heals(cast(mended, "nightbreath", 100)).map((e) => [e.fighter, e.healed]).sort()).toEqual([["mate", tenth("rogue")], ["me", tenth("rogue")]]);
    const again = [0, 1, 2, 3].map(() => heals(cast(mended, "nightbreath", 2000)).length > 0);
    expect(again).toEqual([false, false, false, true]);
    const shielded = party("shieldwall");
    cast(shielded, "shieldwall", 100);
    expect(shielded.fighters.mate.shield).toEqual({ until: T0 + 50 + BLESS_MS, left: tenth("warrior") });
    expect(shielded.fighters.far.shield).toBeNull();
    const guarded = party("shroud");
    guarded.fighters.mate.wall = { until: T0 + 9000, cut: 0.5 };
    cast(guarded, "shroud", 100);
    expect(guarded.fighters.me.wall?.cut).toBeCloseTo(0.15);
    expect(guarded.fighters.mate.wall?.cut).toBe(0.5);
  });

  test("Healing Light heals round the circle you lay, Heroic Landing where you land", () => {
    const aimed = (id: MasteryId, mate: number) => {
      const field = at(id, 5);
      addFighter(field, newFighter("there", { level: 75, exp: 0 }, { x: mate, z: 0 }, T0));
      for (const f of Object.values(field.fighters)) f.hp = 200;
      askCast(field, "me", MASTERIES[id].from, "charge", null);
      advance(field, field.now + 350);
      askCast(field, "me", MASTERIES[id].from, "release", { x: 4, z: 0 }, false, 350, { x: 4, z: 0 });
      return heals(advance(field, field.now + 1000)).map((e) => e.fighter);
    };
    expect(aimed("healinglight", 7)).toContain("there");
    expect(aimed("heroiclanding", 4.5)).toContain("there");
    expect(aimed("heroiclanding", -3.8)).not.toContain("there");
  });

  test("changing class drops it", () => {
    const field = at("warsong", 5);
    setJob(field, "me", undefined);
    expect(masteredOf(field.fighters.me.jobSkills, "rallyingcry")).toBeNull();
  });
});

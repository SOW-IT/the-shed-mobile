import { describe, expect, test } from "vitest";
import { basicDps, GIANT_SNAIL_KIND, HUNTING_MAPS, isBossKind, MONSTERS, PLAINS, treePower, type MonsterKind } from "./plains";
import { isIdol, isIdolArm } from "./plainsDungeon";
import { BARE, GEAR, GEAR_IDS, swordDamage, type GearId, type GearSpec } from "./plainsGear";
import { basicShareOf, critChanceOf, critMultiplierOf, JOB_IDS, JOB_MIN_LEVEL, type Job } from "./plainsJobs";

/**
 * Basic hits to kill a monster of your level (Daniel, 10 Dec 2026: "I'm still doing around 100-200 per basic attack at
 * lvl50 to monsters that are lvl47 and it takes around 20 hits to kill them ... it should be around 5-10 hits instead
 * of 20"). Monster HP grows about 6.6% a level from Lv. 20; a weapon's +1 a level fell behind, so a Lv. 47 scorpion
 * took 21 to 36 basic hits. This reads the real weapons, classes and monsters, so a new monster, weapon or HP change
 * that lets the curve drift again fails here. 5 to 10 is the aim, not a hard limit (Daniel, 11 Dec: "exact numbers dont
 * have to be between 5-10"): the average class is held to it, each class and a monster 3 below to 4 to 12.
 *
 * The average build: the best sword a shop sells for your level (from Lv. 10, your class's), the class's basic attack
 * with its expected critical hits; before Lv. 10 a Beginner's swing. From 17 Dec 2026 monster HP also grows with the
 * tree's power (`treePower`, docs/plains/plans/skills-layer3.md), which the skills make up: a "hit" here is a basic hit
 * times the tree's power at your level, what a basic hit was worth in a fight before. A monster "of your level" is the toughest
 * regular one (no bosses) of the highest level at or below yours.
 */
type Build = Job | "beginner";

const bestWeapon = (level: number, build: Build): GearId => {
  const fits = GEAR_IDS.filter((id) => {
    const spec: GearSpec = GEAR[id];
    if (spec.slot !== "sword" || spec.level > level) return false;
    return build === "beginner" ? spec.job === undefined : spec.job === build;
  });
  return fits.reduce((best, id) => (GEAR[id].level > GEAR[best].level ? id : best));
};

const basicHit = (level: number, build: Build) => {
  const { min, max } = swordDamage(level, bestWeapon(level, build));
  const job = build === "beginner" ? undefined : build;
  return ((min + max) / 2) * basicShareOf(job) * (1 + critChanceOf(job) * (critMultiplierOf(job) - 1));
};
/** Each class's basic hits on the lobster at Lv. 30 (the doc had 1.7, 2.3, 2.3 and 2.6 for the tree of all ten PRs). */
const LOBSTER_HITS = { mage: 2.2, archer: 2.2, rogue: 2.4, warrior: 1.7 };
const fightHit = (level: number, build: Build) => basicHit(level, build) * treePower(level);

const REGULAR = (Object.keys(MONSTERS) as MonsterKind[]).filter((kind) => !isBossKind(kind));
const foeOf = (level: number): MonsterKind =>
  REGULAR.filter((kind) => MONSTERS[kind].level <= level).reduce((a, b) => {
    const [x, y] = [MONSTERS[a], MONSTERS[b]];
    return y.level > x.level || (y.level === x.level && y.hp > x.hp) ? b : a;
  });

const buildsAt = (level: number): Build[] => (level < JOB_MIN_LEVEL ? ["beginner"] : [...JOB_IDS]);
const hitsToKill = (level: number, build: Build, foe: MonsterKind) => Math.ceil(MONSTERS[foe].hp / fightHit(level, build));
const averageHits = (level: number, foe: MonsterKind) => {
  const builds = buildsAt(level);
  return builds.reduce((sum, build) => sum + hitsToKill(level, build, foe), 0) / builds.length;
};

describe("basic hits to kill a monster around your level", () => {
  test("the yardstick: a Lv. 47 player fights the scorpion, a Lv. 50 one the glow-worm (The Caverns 1), a Lv. 35 one the stone golem, with the Lv. 40, 50 and 30 weapons; from Lv. 52 the sand worm, The Caverns' pale newt at 53 and crystal crab at 56, the vulture at 57, the boulder bug from 58, the cave wisp at 61 and the spiderling from 63, with the Lv. 60 weapon from 60; The Metro 1's tunnel rat from 66, The Metro 2's lamp moth at 68 and drain eel from 69, with the Lv. 70 weapon from 70; The Metro 3's track cricket at 71 and rust centipede from 72", () => {
    expect([5, 15, 25, 35, 47, 50, 52, 53, 56, 57, 58, 61, 63, 65, 66, 67, 68, 69, 70, 71, 72, 73].map(foeOf)).toEqual(["red-snail", "ribboned-pig", "bat", "stone-golem", "scorpion", "glow-worm", "sand-worm", "pale-newt", "crystal-crab", "vulture", "boulder-bug", "cave-wisp", "spiderling", "spiderling", "tunnel-rat", "tunnel-rat", "lamp-moth", "drain-eel", "drain-eel", "track-cricket", "rust-centipede", "rust-centipede"]);
    expect([5, 15, 35, 47, 50, 59, 60, 69, 70].map((level) => bestWeapon(level, level < JOB_MIN_LEVEL ? "beginner" : "warrior"))).toEqual(["bronze-sword", "apprentice-greatsword", "champion-greatsword", "warlord-greatsword", "dragonslayer-greatsword", "dragonslayer-greatsword", "sunforged-greatsword", "sunforged-greatsword", "railsteel-greatsword"]);
  });

  test.each([5, 15, 25, 35, 47, 50, 52, 55, 57, 60, 65, 66, 67, 68, 69, 70, 71, 72, 73])("Lv. %i: every class kills a monster of its level in 4 to 12 basic hits", (level) => {
    for (const build of buildsAt(level)) {
      const hits = hitsToKill(level, build, foeOf(level));
      expect(hits, `${build} on a ${foeOf(level)}`).toBeGreaterThanOrEqual(4);
      expect(hits, `${build} on a ${foeOf(level)}`).toBeLessThanOrEqual(12);
    }
  });

  test.each([15, 25, 35, 47, 50, 55, 60, 65, 70, 73])("Lv. %i: a monster 3 levels below takes 4 to 12 basic hits for every class", (level) => {
    for (const build of buildsAt(level)) {
      const hits = hitsToKill(level, build, foeOf(level - 3));
      expect(hits, build).toBeGreaterThanOrEqual(4);
      expect(hits, build).toBeLessThanOrEqual(12);
    }
  });

  // Lv. 10 is the one level below: the class weapon you just got makes a mushroom 4 or 5 hits (4.75 on average), as before.
  // To the top of the highest map's band, 73 with The Metro 3: the cap is 75 from 15 Dec, and each Metro map takes this
  // further by itself (docs/plains/plans/metro.md).
  const topBand = Math.max(...HUNTING_MAPS.map((map) => PLAINS[map].recommended[1] ?? 0));
  test("at every level from 11 to the top of the highest map, 75, the average class kills a monster of its level in 5 to 10 basic hits", () => {
    expect(topBand).toBe(75);
    for (let level = JOB_MIN_LEVEL + 1; level <= topBand; level++) {
      const hits = averageHits(level, foeOf(level));
      expect(hits, `Lv. ${level}`).toBeGreaterThanOrEqual(5);
      expect(hits, `Lv. ${level}`).toBeLessThanOrEqual(10);
    }
  });

  // The Giant Snail is left out: it is the class quest's, met alone at Lv. 10, and takes 30.
  test("a boss takes 50 to 100 average weapon hits at its own level, and the Sand Wyrm between the Great Yeti and the Golem King (Daniel, 13 Dec: \"sand wyrm should be suggested scaling similar to the other bosses\")", () => {
    const hits = (boss: MonsterKind) => {
      const { level, hp } = MONSTERS[boss];
      const { min, max } = swordDamage(level, bestWeapon(level, "warrior"));
      // Less a hundredth: the Giant Monkey sat at 100.0 hits, and its HP grown and rounded is 100.003.
      return Math.ceil(hp / (((min + max) / 2) * treePower(level)) - 0.01);
    };
    const bosses = (Object.keys(MONSTERS) as MonsterKind[]).filter((kind) => isBossKind(kind) && kind !== GIANT_SNAIL_KIND && !isIdol(kind) && !isIdolArm(kind));
    expect(Object.fromEntries(bosses.map((boss) => [boss, hits(boss)]))).toEqual({ "giant-monkey": 100, "giant-bull": 87, "golem-king": 67, "great-yeti": 52, "sand-wyrm": 59, "crystal-spider": 60, "runaway-engine": 52 });
    for (const boss of bosses) {
      expect(hits(boss), boss).toBeGreaterThanOrEqual(50);
      expect(hits(boss), boss).toBeLessThanOrEqual(100);
    }
  });

  test("the Sand Wyrm at Lv. 63 on basic attacks that all land: 30 to 75 seconds alone, about 12 for a party of one of each class", () => {
    const dps = JOB_IDS.map((job) => basicDps({ level: 63, job, gear: { ...BARE, sword: bestWeapon(63, job) } }) * treePower(63));
    const { hp } = MONSTERS["sand-wyrm"];
    for (const each of dps) {
      expect(hp / each).toBeGreaterThan(30);
      expect(hp / each).toBeLessThan(75);
    }
    expect(hp / dps.reduce((a, b) => a + b, 0)).toBeGreaterThan(10);
    expect(hp / dps.reduce((a, b) => a + b, 0)).toBeLessThan(14);
  });

  test("the curve: a hit is (weapon + 2 a level) x 1.05 a level from Lv. 1 (round 3 Q1), so Lv. 75's weapon hits about 9,700", () => {
    const { min, max } = GEAR["starter-sword"].damage ?? { min: 0, max: 0 };
    expect(swordDamage(1)).toEqual({ min, max });
    const warlord = GEAR["warlord-greatsword"].damage ?? { min: 0, max: 0 };
    expect(swordDamage(40, "warlord-greatsword")).toEqual({ min: Math.round((warlord.min + 2 * 39) * 1.05 ** 39), max: Math.round((warlord.max + 2 * 39) * 1.05 ** 39) });
    const top = swordDamage(75, bestWeapon(75, "warrior"));
    expect((top.min + top.max) / 2).toBeGreaterThan(9000);
    expect((top.min + top.max) / 2).toBeLessThan(10500);
  });

  test("Daniel's case, the Lv. 30 against the Lv. 16 lobster (\"let the lvl 30 kill in 2 hits\", settled as it is at 7:18pm): basic attacks alone, under 2.5 hits for the average class", () => {
    const hits = Object.fromEntries(JOB_IDS.map((job) => [job, Math.round((MONSTERS.lobster.hp / basicHit(30, job)) * 10) / 10]));
    expect(hits).toEqual(LOBSTER_HITS);
    expect(Object.values(hits).reduce((a, b) => a + b, 0) / JOB_IDS.length).toBeLessThan(2.5);
  });

  test("Daniel's own case from 10 Dec, a Lv. 50 on a Lv. 47 scorpion, at the new curve: a basic hit of about 2,000 to 3,500, and the scorpion still 5 to 10 hits", () => {
    for (const job of JOB_IDS) {
      expect(basicHit(50, job), job).toBeGreaterThan(2000);
      expect(basicHit(50, job), job).toBeLessThan(3500);
      expect(MONSTERS.scorpion.hp / fightHit(50, job), job).toBeGreaterThan(4);
      expect(MONSTERS.scorpion.hp / fightHit(50, job), job).toBeLessThan(12);
    }
  });
});

import { describe, expect, test } from "vitest";
import { acceptClaim, basicDps, GIANT_SNAIL_KIND, HUNTING_MAPS, isBossKind, isMiniKind, mapMonsterKinds, MONSTERS, MONSTERS_BEFORE, PLAINS, treePower, type MiniKind, type MonsterKind } from "./plains";
import { isIdolArm, isLastBoss } from "./plainsDungeon";
import { BARE, GEAR, GEAR_IDS, killExpShare, swordDamage, WEAPONS_BEFORE, type GearId, type GearSpec } from "./plainsGear";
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
/** Each class's basic hits on the lobster at Lv. 30 (2.2, 2.2, 2.4 and 1.7 before the stronger weapons of 23 Dec 2026). */
const LOBSTER_HITS = { mage: 2.3, archer: 2.3, rogue: 2.6, warrior: 1.8 };
/** Every monster's HP as it was on 23 Dec 2026, before the weapons got stronger (Daniel: "let monster stay the same"). */
const HP_ON_23_DEC: Partial<Record<Exclude<MonsterKind, MiniKind>, number>> = {
  "green-snail": 24, sprout: 42, "blue-snail": 58, ladybug: 79, hedgehog: 139, "leaf-pile": 263, "red-snail": 109, stump: 191, mushroom: 341, pinecone: 386, slime: 455,
  "horned-mushroom": 558, "blue-slime": 798, monkey: 1096, "tree-frog": 1263, snake: 1470, crab: 670, pig: 837, "ribboned-pig": 954,
  lobster: 1141, deer: 1626, boar: 2295, hawk: 1698, bull: 3927, "giant-snail": 2027, "giant-monkey": 16817,
  "giant-bull": 33786, bat: 2711, skeleton: 3118, mummy: 4597, "stone-golem": 6135, "golem-king": 53950,
  "mountain-goat": 7958, wolf: 9124, eagle: 11945, yeti: 17944, "great-yeti": 108324, scorpion: 20117,
  "sand-worm": 23407, vulture: 43444, "sand-wyrm": 373048, "glow-worm": 20423, mole: 21703, "pale-newt": 26440,
  "crystal-crab": 38318, "boulder-bug": 46878, "cave-wisp": 60845, spiderling: 69636, "crystal-spider": 446261,
  "tunnel-rat": 85241, "lamp-moth": 90726, "drain-eel": 96006, "track-cricket": 122965, "rust-centipede": 130650,
  "suitcase-mimic": 133445, "clockwork-porter": 138706, "fuse-sprite": 147525, "runaway-engine": 751825,
  "cloud-lamb": 122965, "sky-ray": 133445, thunderhead: 147525,
  // The Terraces' came after, on the same curve.
  "blossom-hare": 7485, "stray-kite": 7958, "lantern-keeper": 8484, "drum-panda": 9124, "tile-gecko": 10209, "petal-mantis": 12225, "paper-dragon": 84995,
  "paper-parasol": 9851, dango: 11138, "snow-penguin": 13269, snowman: 16185,
  thistle: 2040, haggis: 2886, cairn: 4237,
  tumbleweed: 21402, glowcap: 29944, "prickly-pear": 33490, "quartz-tortoise": 52074, "dust-devil": 64978, stalagmite: 80009,
  pigeon: 88012, "mop-bucket": 98533, "sky-jelly": 107938,
  scarab: 4538, gargoyle: 4990, asp: 5627,
  bagpipe: 1969, "canopic-jar": 4400, jackal: 5273,
  "snow-fox": 14589, antlion: 20926,
  pangolin: 55344, "cave-toad": 74809,
  wildcat: 2750, marmot: 10038, firefly: 20681,
  "cave-slug": 33983, raccoon: 107938, "sky-snail": 128185,
  "ice-beetle": 10345, "spanner-crab": 132457, "sky-koi": 139697,
  squirrel: 670, ushabti: 6998, ptarmigan: 8439, "snow-yak": 19381,
};
const fightHit = (level: number, build: Build) => basicHit(level, build) * treePower(level);

const REGULAR = (Object.keys(MONSTERS) as MonsterKind[]).filter((kind) => !isBossKind(kind) && !isMiniKind(kind));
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
  test("stronger weapons leave every monster's HP as it was (Daniel, 23 Dec 2026: \"let monster stay the same\")", () => {
    expect(Object.fromEntries((Object.keys(MONSTERS) as MonsterKind[]).filter((kind) => !isMiniKind(kind) && !isLastBoss(kind) && !isIdolArm(kind)).map((kind) => [kind, MONSTERS[kind].hp]))).toEqual(HP_ON_23_DEC);
  });

  test("a monster's EXP moves by 35% of what its fight got shorter or longer, from Lv. 20, bosses too (Daniel, 23 Dec 2026: \"make the monsters in the higher level give less exp scale based on how fast they are killed\"; 24 Dec: \"let the exp not reduce as much so that it is still 30ish hours\"): the weapons of 31 Dec 2026 hit softer than those before 23 Dec, so it gives a little more", () => {
    expect([1, 10, 19, 20, 30, 40, 50, 60, 70].map((level) => Math.round((killExpShare(level) - 1) * 100) + 0)).toEqual([0, 0, 0, 1, 2, 2, 1, 1, 0]);
    for (const [kind, { level, exp }] of Object.entries(MONSTERS)) expect(exp, kind).toBe(Math.round(MONSTERS_BEFORE[kind as MonsterKind].exp * killExpShare(level)));
    const byLevel = [...REGULAR].sort((a, b) => MONSTERS[a].level - MONSTERS[b].level).map((kind) => MONSTERS[kind].exp);
    expect(byLevel).toEqual([...byLevel].sort((a, b) => a - b));
  });

  test("a room still on the EXP from before the cut is paid in full, on every map and for every monster (Convex deploys before the room)", () => {
    for (const map of HUNTING_MAPS) {
      // Such a room has no mini bosses either.
      for (const kind of mapMonsterKinds(map).filter((each) => !isMiniKind(each))) {
        const { exp } = MONSTERS_BEFORE[kind];
        const saved = { level: 1, exp: 0, batch: 0, credit: 5, creditAt: 0 };
        expect(acceptClaim(map, saved, { batch: 1, exp, kills: 1, killsBy: { [kind]: 1 }, spoils: {}, died: false }, 0).gained, `${map} ${kind}`).toBe(exp);
      }
    }
  });

  test("every weapon tier has its row in `WEAPONS_BEFORE`: a new tier needs one, or its level's monsters keep the last tier's HP and lose EXP for its whole gain (Fable on #1061)", () => {
    const tiers = GEAR_IDS.filter((id) => GEAR[id].slot === "sword").map((id) => GEAR[id].level);
    expect(WEAPONS_BEFORE.map(({ from }) => from)).toEqual([...new Set(tiers)]);
  });

  test("the yardstick: a Lv. 47 player fights the scorpion, a Lv. 50 one the tumbleweed (The Desert 1), a Lv. 35 one the blossom hare, with the Lv. 40, 50 and 30 weapons; from Lv. 52 the sand worm, The Caverns' pale newt at 53 and crystal crab at 56, the vulture at 57, the boulder bug from 58, the cave wisp at 61, the spiderling from 63 and the stalagmite at 65, with the Lv. 60 weapon from 60; The Metro 1's tunnel rat at 66 and pigeon at 67, The Metro 2's lamp moth at 68 and mop bucket at 69, The Cloudtop's sky jelly at 70 with the Lv. 70 weapon; The Metro 3's track cricket at 71 and rust centipede from 72; The Metro 4's suitcase mimic at 73", () => {
    expect([5, 15, 25, 35, 47, 50, 52, 53, 56, 57, 58, 61, 63, 65, 66, 67, 68, 69, 70, 71, 72, 73].map(foeOf)).toEqual(["red-snail", "ribboned-pig", "haggis", "blossom-hare", "scorpion", "tumbleweed", "sand-worm", "pale-newt", "crystal-crab", "vulture", "boulder-bug", "cave-wisp", "spiderling", "stalagmite", "tunnel-rat", "pigeon", "lamp-moth", "mop-bucket", "sky-jelly", "track-cricket", "rust-centipede", "suitcase-mimic"]);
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
  test("at every level from 11 to the top of the highest map, 75, the average class kills a monster of its level in 5 to 10 basic hits, 10.5 at Lv. 26 and 27 since the weapons of 31 Dec 2026", () => {
    expect(topBand).toBe(75);
    for (let level = JOB_MIN_LEVEL + 1; level <= topBand; level++) {
      const hits = averageHits(level, foeOf(level));
      expect(hits, `Lv. ${level}`).toBeGreaterThanOrEqual(5);
      expect(hits, `Lv. ${level}`).toBeLessThanOrEqual(level === 26 || level === 27 ? 10.5 : 10);
    }
  });

  // The Giant Snail is left out: it is the class quest's, met alone at Lv. 10, and takes 30.
  test("a boss takes 53 to 100 average weapon hits at its own level (52 to 100 until 23 Dec 2026, 42 to 100 until 31 Dec: the weapons changed and the bosses stayed, \"let monster stay the same\"), the Sand Wyrm about as many as the Great Yeti (Daniel, 13 Dec: \"sand wyrm should be suggested scaling similar to the other bosses\")", () => {
    const hits = (boss: MonsterKind) => {
      const { level, hp } = MONSTERS[boss];
      const { min, max } = swordDamage(level, bestWeapon(level, "warrior"));
      // Less a hundredth: the Giant Monkey sat at 100.0 hits, and its HP grown and rounded is 100.003.
      return Math.ceil(hp / (((min + max) / 2) * treePower(level)) - 0.01);
    };
    const bosses = (Object.keys(MONSTERS) as MonsterKind[]).filter((kind) => isBossKind(kind) && kind !== GIANT_SNAIL_KIND && !isLastBoss(kind) && !isIdolArm(kind));
    expect(Object.fromEntries(bosses.map((boss) => [boss, hits(boss)]))).toEqual({ "giant-monkey": 100, "giant-bull": 90, "golem-king": 70, "great-yeti": 54, "sand-wyrm": 61, "crystal-spider": 61, "runaway-engine": 53, "paper-dragon": 59 });
  });

  test("the Sand Wyrm at Lv. 63 on basic attacks that all land: 30 to 80 seconds alone, about 12 for a party of one of each class (30 to 75 and 12 until the stronger weapons of 23 Dec 2026, 25 to 65 and 9 until 31 Dec)", () => {
    const dps = JOB_IDS.map((job) => basicDps({ level: 63, job, gear: { ...BARE, sword: bestWeapon(63, job) } }) * treePower(63));
    const { hp } = MONSTERS["sand-wyrm"];
    for (const each of dps) {
      expect(hp / each).toBeGreaterThan(30);
      expect(hp / each).toBeLessThan(80);
    }
    expect(hp / dps.reduce((a, b) => a + b, 0)).toBeGreaterThan(11);
    expect(hp / dps.reduce((a, b) => a + b, 0)).toBeLessThan(13);
  });

  test("the curve: a hit is (weapon + 2 a level) x 1.05 a level from Lv. 1 (round 3 Q1), so Lv. 75's weapon hits about 9,600 (9,700 before 23 Dec 2026, 12,100 until 31 Dec)", () => {
    const { min, max } = GEAR["starter-sword"].damage ?? { min: 0, max: 0 };
    expect(swordDamage(1)).toEqual({ min, max });
    const warlord = GEAR["warlord-greatsword"].damage ?? { min: 0, max: 0 };
    expect(swordDamage(40, "warlord-greatsword")).toEqual({ min: Math.round((warlord.min + 2 * 39) * 1.05 ** 39), max: Math.round((warlord.max + 2 * 39) * 1.05 ** 39) });
    const top = swordDamage(75, bestWeapon(75, "warrior"));
    expect((top.min + top.max) / 2).toBeGreaterThan(9300);
    expect((top.min + top.max) / 2).toBeLessThan(9900);
  });

  test("Daniel's case, the Lv. 30 against the Lv. 16 lobster (\"let the lvl 30 kill in 2 hits\", settled as it is at 7:18pm): basic attacks alone, under 2.5 hits for the average class", () => {
    const hits = Object.fromEntries(JOB_IDS.map((job) => [job, Math.round((MONSTERS.lobster.hp / basicHit(30, job)) * 10) / 10]));
    expect(hits).toEqual(LOBSTER_HITS);
    expect(Object.values(hits).reduce((a, b) => a + b, 0) / JOB_IDS.length).toBeLessThan(2.5);
  });

  test("Daniel's own case from 10 Dec, a Lv. 50 on a Lv. 47 scorpion, at the new curve: a basic hit of about 1,900 to 2,900, and the scorpion 5 to 7.5 hits (2,300 to 3,500 and 4 to 6.5 from 24 to 31 Dec 2026)", () => {
    for (const job of JOB_IDS) {
      expect(basicHit(50, job), job).toBeGreaterThan(1900);
      expect(basicHit(50, job), job).toBeLessThan(2900);
      expect(MONSTERS.scorpion.hp / fightHit(50, job), job).toBeGreaterThan(5);
      expect(MONSTERS.scorpion.hp / fightHit(50, job), job).toBeLessThan(7.5);
    }
  });
});

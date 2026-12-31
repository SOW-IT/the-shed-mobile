import { describe, expect, test } from "vitest";
import {
  isMiniKind,
  basicTargets,
  HUNTING_MAPS,
  GIANT_SNAIL_KIND,
  isBossKind,
  arrivalSpot,
  atSignpost,
  claimAim,
  HEAVY_HIT_MS,
  HEAVY_MS,
  SWORD_REACH,
  SIGNPOST_REACH,
  PLAINS_MAPS,
  artOf,
  caveOf,
  edgesOf,
  gaitLift,
  gaitPace,
  progressTotal,
  questCount,
  questProgress,
  questProgressText,
  questReady,
  questTargets,
  questTargetsOf,
  questCountOf,
  questOthers,
  questAccepted,
  settledProgress,
  tooLowFor,
  tooLowNotice,
  isPlainsMap,
  questExp,
  questBarShare,
  QUEST_PAID_FLOOR,
  questKillExp,
  questLevel,
  questBefore,
  questGoal,
  questMark,
  questOpen,
  questsOn,
  QUESTS,
  QUEST_IDS,
  SPOILS,
  spoilPrice,
  expToNext,
  levelToEnter,
  monsterExp,
  walkStep,
  isQuestId,
  questsAfterKills,
  QUEST_GOALS_BEFORE,
  questTargetsBefore,
  acceptClaim,
  addFighter,
  advance,
  BUMP_GUARD_MS,
  CHECKPOINT_MS,
  deathPenalty,
  gainExp,
  GIVE_UP_MS,
  HIT_AT_MS,
  HIT_STUN_MS,
  KNOCKBACK,
  MAX_LEVEL,
  maxHp,
  mayTeleport,
  TELEPORT_CALM_MS,
  monsterCount,
  MONSTER_STRENGTH,
  GENTLE_UP_TO,
  strengthOf,
  MONSTERS,
  MONSTERS_BEFORE,
  newField,
  newFighter,
  NOTHING_PENDING,
  pendingAfter,
  PLAINS,
  recommendedLabel,
  askDrink,
  RESPAWN_MS,
  saveDue,
  steer,
  removeFighter,
  STEP_MS,
  SWING_MS,
  type Field,
  type FieldEvent,
  type Monster,
  type MonsterKind,
  type SpoilId,
  type PlainsMap,
  type Kills,
  type QuestId,
  type QuestState,
  LOCK_RANGE,
  KNOCK_MS,
  PORTAL_STAND_MS,
  SPAWN_MS,
  spawning,
  lockOn,
  setAutoLock,
  HIT_STOP_MS,
  HIT_KNOCKBACK,
  knockFor,
  hitPush,
  knockScale,
  topHp,
  hpKnownBefore,
  scaledPush,
  MAX_LEAD_MS,
  MAX_REWIND_MS,
  reportTouch,
  setLead,
  setRewind,
  slideStep,
  swordRoll,
  touchRoll,
  TOUCH_TRUST_MS,
  PIERCE_MS,
} from "./plains";
import { BARE, gearDropsAt } from "./plainsGear";
import { DRINK_GAP_MS, type Potions } from "./plainsPotions";
import { WALK_SPEED } from "./world";

const T0 = 1_000_000;

const fieldWith = (people: string[] = ["me"], seed = 7) => {
  const field = newField("plains1", T0, seed);
  for (const id of people) addFighter(field, newFighter(id, { level: 1, exp: 0 }, { x: 0, z: 0 }, T0));
  return field;
};

const only = (field: Field, at: { x: number; z: number }, patch: Partial<Monster> = {}) => {
  field.monsters = [{ ...field.monsters[0], kind: "green-snail", x: at.x, z: at.z, hp: MONSTERS["green-snail"].hp, chasing: null, farSince: null, wanderTo: null, restUntil: Infinity, damage: {}, bornAt: -Infinity, ...patch }];
  field.respawns = [Infinity, ...Array.from({ length: 20 }, () => Infinity)];
  return field.monsters[0];
};

const run = (field: Field, ms: number) => advance(field, field.now + ms);
const ofKind = <K extends FieldEvent["kind"]>(events: FieldEvent[], kind: K) => events.filter((e): e is Extract<FieldEvent, { kind: K }> => e.kind === kind);

describe("levels and EXP", () => {
  test("the EXP bar: 74 at Lv. 1, 1.29 times a level and 1.71 times into a new map to Lv. 10's 1,704, then 1.12 times a level to 30 and 1.09 times a level to 75, where it stops (the levelling review, Daniel 6 Dec; cap 50 on 8 Dec, 65 on 13 Dec, 75 on 15 Dec; 20% smaller to Lv. 30 and 15 hours from 30 to 50 on 9 Dec)", () => {
    const bars = Array.from({ length: MAX_LEVEL - 1 }, (_, i) => expToNext(i + 1));
    expect(MAX_LEVEL).toBe(75);
    expect(bars.slice(0, 10)).toEqual([74, 95, 163, 210, 271, 464, 599, 772, 1321, 1704]);
    expect(bars.slice(10, 29)).toEqual([1908, 2137, 2394, 2681, 3003, 3363, 3767, 4219, 4725, 5292, 5927, 6639, 7435, 8328, 9327, 10446, 11700, 13104, 14676]);
    expect(bars.slice(29, 49)).toEqual([16437, 17917, 19529, 21287, 23203, 25291, 27567, 30048, 32752, 35700, 38913, 42415, 46233, 50393, 54929, 59873, 65261, 71135, 77537, 84515]);
    expect(bars.slice(49, 64)).toEqual([92121, 100412, 109449, 119300, 130037, 141740, 154497, 168401, 183557, 200078, 218085, 237712, 259106, 282426, 307844]);
    expect(bars.slice(64)).toEqual([335550, 365750, 398667, 434547, 473656, 516286, 562751, 613399, 668605, 728779]);
    // The bigger step is the first level of each map below Lv. 10, where the monsters' EXP jumps.
    const newMap = new Set((["plains2", "plains3", "forest1"] as const).map(levelToEnter));
    expect([...newMap]).toEqual([3, 6, 9]);
    for (let i = 1; i < 10; i++) expect(bars[i] / bars[i - 1]).toBeCloseTo(newMap.has(i + 1) ? 1.71 : 1.29, 1);
    for (let i = 10; i < bars.length; i++) expect(bars[i] / bars[i - 1]).toBeCloseTo(i < 30 ? 1.12 : 1.09, 2);
    expect(bars.slice(0, 9).reduce((a, b) => a + b, 0)).toBe(3969);
    expect(bars.slice(9, 29).reduce((a, b) => a + b, 0)).toBe(122775);
    expect(bars.slice(29, 49).reduce((a, b) => a + b, 0)).toBe(840935);
    expect(bars.slice(49, 64).reduce((a, b) => a + b, 0)).toBe(2704765);
    expect(bars.slice(64).reduce((a, b) => a + b, 0)).toBe(5097990);
    expect(expToNext(MAX_LEVEL)).toBe(0);
    expect(expToNext(0)).toBe(74);
    expect(gainExp({ level: 1, exp: 0 }, 3969)).toEqual({ level: 10, exp: 0, levels: 9 });
    expect(gainExp({ level: 1, exp: 0 }, 14793)).toEqual({ level: 15, exp: 0, levels: 14 });
    expect(gainExp({ level: 15, exp: 0 }, 3003 + 500)).toEqual({ level: 16, exp: 500, levels: 1 });
    expect(gainExp({ level: 29, exp: 0 }, 14676)).toEqual({ level: 30, exp: 0, levels: 1 });
    expect(gainExp({ level: 30, exp: 0 }, 500)).toEqual({ level: 30, exp: 500, levels: 0 });
    expect(gainExp({ level: 49, exp: 0 }, 84515)).toEqual({ level: 50, exp: 0, levels: 1 });
    // The old cap saved no EXP at Lv. 50: those rows start on an empty bar and fill it.
    expect(gainExp({ level: 50, exp: 0 }, 500)).toEqual({ level: 50, exp: 500, levels: 0 });
    // The old cap saved no EXP at Lv. 65 either.
    expect(gainExp({ level: 64, exp: 0 }, 307844 + 900)).toEqual({ level: 65, exp: 900, levels: 1 });
    expect(gainExp({ level: 65, exp: 0 }, 500)).toEqual({ level: 65, exp: 500, levels: 0 });
    // At the cap EXP is dropped, not kept for a later one.
    expect(gainExp({ level: 74, exp: 0 }, 728779 + 900)).toEqual({ level: MAX_LEVEL, exp: 0, levels: 1 });
    expect(gainExp({ level: MAX_LEVEL, exp: 0 }, 500)).toEqual({ level: MAX_LEVEL, exp: 0, levels: 0 });
  });

  test("one batch can carry you over a level with the rest left over", () => {
    expect(gainExp({ level: 1, exp: 64 }, 20)).toEqual({ level: 2, exp: 10, levels: 1 });
  });

  test("saved EXP past the new bar for your level carries over into the next levels", () => {
    expect(settledProgress({ level: 3, exp: 230 })).toEqual({ level: 4, exp: 67 });
    expect(settledProgress({ level: 7, exp: 979 })).toEqual({ level: 8, exp: 380 });
    expect(settledProgress({ level: 9, exp: 900 })).toEqual({ level: 9, exp: 900 });
    expect(settledProgress({ level: 9, exp: 1700 })).toEqual({ level: 10, exp: 379 });
    expect(settledProgress({ level: 10, exp: 0 })).toEqual({ level: 10, exp: 0 });
    expect(settledProgress({ level: 14, exp: 99999 })).toEqual({ level: 29, exp: 43 });
    // The 6 Dec curve's smaller bars from Lv. 11 move someone at Lv. 13 with 5,000 EXP (of 6,360 then) up to 14.
    expect(settledProgress({ level: 13, exp: 5000 })).toEqual({ level: 14, exp: 2606 });
    // Lv. 15 under the old cap saved no EXP, so the cap going up leaves them at 15 with an empty bar.
    expect(settledProgress({ level: 15, exp: 0 })).toEqual({ level: 15, exp: 0 });
    expect(settledProgress({ level: 20, exp: 5 })).toEqual({ level: 20, exp: 5 });
    expect(settledProgress({ level: 31, exp: 5 })).toEqual({ level: 31, exp: 5 });
    expect(settledProgress({ level: 50, exp: 0 })).toEqual({ level: 50, exp: 0 });
    expect(settledProgress({ level: 51, exp: 5 })).toEqual({ level: 51, exp: 5 });
    expect(settledProgress({ level: 65, exp: 0 })).toEqual({ level: 65, exp: 0 });
    expect(settledProgress({ level: 66, exp: 5 })).toEqual({ level: 66, exp: 5 });
    expect(settledProgress({ level: 76, exp: 5 })).toEqual({ level: MAX_LEVEL, exp: 0 });
    expect(settledProgress({ level: 0, exp: 5 })).toEqual({ level: 1, exp: 5 });
  });

  test("a smaller bar moves nobody down: EXP saved under an earlier curve past its new bar carries into the next levels, all of it kept below the cap (the levelling review, 6 Dec; bars 20% smaller to Lv. 30 and more from 31, 9 Dec)", () => {
    // The bars before the review (80 × 1.44^(L − 1)). A saved Lv. 1-9 profile holds less than its old bar.
    const before = Array.from({ length: 14 }, (_, i) => Math.round(80 * 1.44 ** i));
    expect(before.slice(0, 9)).toEqual([80, 115, 166, 239, 344, 495, 713, 1027, 1479]);
    const cap50 = [
      92, 119, 204, 263, 339, 580, 749, 966, 1651, 2130, 2386, 2672, 2992, 3352, 3754, 4204, 4709, 5274, 5907, 6615, 7409, 8298, 9294, 10410, 11659, 13058, 14625, 16380, 18345,
      20547, 23012, 25774, 28866, 32330, 36210, 40555, 45422, 50873, 56977, 63815, 71472, 80049, 89655, 100414, 112463, 125959, 141074, 158003, 176963,
    ];
    for (const bars of [before, cap50]) {
      for (let level = 1; level <= bars.length; level++) {
        const old = bars[level - 1];
        const now = expToNext(level);
        for (const exp of [0, Math.floor(old / 2), old - 1]) {
          const settled = settledProgress({ level, exp });
          expect(settled.level, `Lv. ${level} with ${exp}`).toBeGreaterThanOrEqual(level);
          if (exp < now) expect(settled).toEqual({ level, exp });
          // Past the new, smaller bar: it carries over, so they are a level up with the rest, as when a quest pays out.
          else if (settled.level < MAX_LEVEL) {
            let crossed = 0;
            for (let at = level; at < settled.level; at++) crossed += expToNext(at);
            expect(crossed + settled.exp, `Lv. ${level} with ${exp}`).toBe(exp);
            expect(settled.exp, `Lv. ${level} with ${exp}`).toBeLessThan(expToNext(settled.level));
            // Lv. 49's old bar is two of today's and a little, now that Lv. 50 isn't the top.
            if (bars === cap50) expect(settled.level, `Lv. ${level} with ${exp}`).toBe(level + (level === 49 && exp === old - 1 ? 2 : 1));
          } else expect(settled).toEqual({ level: MAX_LEVEL, exp: 0 });
        }
      }
    }
    for (let level = 1; level <= cap50.length; level++) expect(expToNext(level), `Lv. ${level}`).toBeLessThan(cap50[level - 1]);
    expect(settledProgress({ level: 5, exp: 338 })).toEqual({ level: 6, exp: 67 });
    expect(settledProgress({ level: 9, exp: 1650 })).toEqual({ level: 10, exp: 329 });
    expect(settledProgress({ level: 30, exp: 20546 })).toEqual({ level: 31, exp: 4109 });
    expect(settledProgress({ level: 13, exp: 6359 })).toEqual({ level: 15, exp: 1284 });
    expect(settledProgress({ level: 30, exp: 16398 })).toEqual({ level: 30, exp: 16398 });
    expect(settledProgress({ level: 49, exp: 176962 })).toEqual({ level: 51, exp: 326 });
  });

  test("a monster's EXP comes from its level alone: 4 at Lv. 1, about 23% more a level to 25 at Lv. 10, then 10% more a level, 2.5% less of it each level from Lv. 21 (Daniel, 6 Dec; 25% more on 7 Dec; 10 Dec: kills got quicker, \"letting them give less exp\")", () => {
    expect(Array.from({ length: 50 }, (_, i) => monsterExp(i + 1))).toEqual([
      4, 5, 6, 7, 9, 11, 13, 16, 20, 25, 28, 30, 33, 37, 40, 44, 49, 54, 59, 65, 70, 75, 80, 86, 92, 99, 106, 114, 122, 131,
      141, 151, 162, 174, 187, 201, 215, 231, 248, 266, 286, 307, 329, 353, 379, 407, 436, 468, 503, 539,
    ]);
    for (let level = 2; level <= MAX_LEVEL; level++) expect(monsterExp(level)).toBeGreaterThan(monsterExp(level - 1));
    expect(monsterExp(0)).toBeGreaterThanOrEqual(1);
  });

  test("every monster's EXP is monsterExp of its level but the bosses', which pay by their HP (Daniel, 6 and 9 Dec) and the mini bosses', before the cut of 23 Dec 2026 (`killExpShare`, plainsDamageCurve.test.ts)", () => {
    for (const [kind, spec] of Object.entries(MONSTERS_BEFORE)) if (!isBossKind(kind as MonsterKind) && !isMiniKind(kind as MonsterKind)) expect(spec.exp, kind).toBe(monsterExp(spec.level));
    expect(Object.fromEntries(Object.entries(MONSTERS_BEFORE).filter(([kind]) => !isMiniKind(kind as MonsterKind)).map(([kind, spec]) => [kind, spec.exp]))).toEqual({
      "green-snail": 4,
      sprout: 5,
      "blue-snail": 6,
      ladybug: 7,
      "red-snail": 9,
      hedgehog: 11,
      stump: 13,
      "leaf-pile": 16,
      pinecone: 25,
      "tree-frog": 49,
      mushroom: 20,
      slime: 28,
      "horned-mushroom": 30,
      "blue-slime": 37,
      monkey: 44,
      snake: 54,
      crab: 33,
      pig: 37,
      "ribboned-pig": 40,
      lobster: 44,
      deer: 59,
      boar: 70,
      thistle: 75,
      hawk: 80,
      haggis: 92,
      bull: 99,
      cairn: 106,
      tumbleweed: 539,
      glowcap: 715,
      "prickly-pear": 768,
      "quartz-tortoise": 1018,
      "dust-devil": 1259,
      stalagmite: 1556,
      pigeon: 1792,
      "mop-bucket": 2064,
      "sky-jelly": 2215,
      scarab: 122,
      gargoyle: 141,
      asp: 162,
      bagpipe: 65,
      "canopic-jar": 114,
      jackal: 151,
      "snow-fox": 353,
      antlion: 468,
      pangolin: 1093,
      "cave-toad": 1450,
      wildcat: 86,
      marmot: 248,
      firefly: 539,
      "cave-slug": 768,
      raccoon: 2215,
      "sky-snail": 2551,
      "ice-beetle": 266,
      "spanner-crab": 2737,
      "sky-koi": 2938,
      squirrel: 33,
      ushabti: 187,
      ptarmigan: 215,
      "snow-yak": 436,
      "giant-snail": 190,
      "giant-monkey": 580,
      "giant-bull": 830,
      bat: 86,
      skeleton: 99,
      mummy: 131,
      "stone-golem": 174,
      "golem-king": 1490,
      "mountain-goat": 201,
      wolf: 231,
      eagle: 307,
      "snow-penguin": 329,
      snowman: 379,
      yeti: 407,
      "great-yeti": 2420,
      scorpion: 436,
      "sand-worm": 621,
      vulture: 884,
      "sand-wyrm": 7600,
      "glow-worm": 503,
      mole: 579,
      "pale-newt": 667,
      "crystal-crab": 824,
      "boulder-bug": 949,
      "cave-wisp": 1173,
      "spiderling": 1351,
      "crystal-spider": 8600,
      "tunnel-rat": 1670,
      "lamp-moth": 1923,
      "drain-eel": 2064,
      "track-cricket": 2377,
      "rust-centipede": 2551,
      "suitcase-mimic": 2737,
      "clockwork-porter": 2938,
      "cloud-lamb": 2377,
      "sky-ray": 2737,
      thunderhead: 3152,
      "fuse-sprite": 3152,
      "runaway-engine": 14400,
      "paper-dragon": 1900,
      "blossom-hare": 187,
      "stray-kite": 201,
      "lantern-keeper": 215,
      "drum-panda": 231,
      "paper-parasol": 248,
      "tile-gecko": 266,
      dango: 286,
      "petal-mantis": 307,
      "idol-slam": 0,
      "idol-sweep": 0,
      "idol-fire": 0,
      "idol-frost": 0,
      "idol-mend": 0,
      "idol-call": 0,
      "temple-idol": 0,
      "temple-idol-angry": 0,
      "cellar-kettle": 0,
      "quarry-lantern": 0,
      "quarry-lantern-blue": 0,
    });
    expect(MONSTERS[GIANT_SNAIL_KIND].exp).toBeGreaterThan(5 * monsterExp(MONSTERS[GIANT_SNAIL_KIND].level));
  });

  test("HP is 50 at level 1 and 10 more a level", () => {
    expect(maxHp(1)).toBe(50);
    expect(maxHp(3)).toBe(70);
  });

  test("dying takes half the EXP towards the next level and never a level", () => {
    expect(deathPenalty({ level: 3, exp: 131 })).toEqual({ level: 3, exp: 66, lost: 65 });
    expect(deathPenalty({ level: 2, exp: 0 })).toEqual({ level: 2, exp: 0, lost: 0 });
  });

  test("a monster's numbers are its own level's, whoever fights it: no 5% less a level on a monster above you, no 8% harder from it, no bonus for outlevelling it (docs/plains/plans/skills-layer3.md, round 2 Q3, round 3 Q2)", () => {
    const fighter = (level: number) => ({ id: "me", level, hp: 100, gear: BARE });
    // The same roll on a monster 10 levels above you as on one 10 below: the hash reads who, what and the monster's HP.
    const above = { id: 7, kind: "slime" as const, hp: 300 };
    const below = { id: 7, kind: "green-snail" as const, hp: 300 };
    expect(swordRoll(fighter(1), above)).toBe(swordRoll(fighter(1), below));
    expect(touchRoll(fighter(1), { id: 7, kind: "slime" })).toBe(touchRoll(fighter(21), { id: 7, kind: "slime" }));
  });

  test("monster touches and moves hit 15% harder than their table says; your Defence comes off after (round 2 Q5)", () => {
    expect(MONSTER_STRENGTH).toBe(1.15);
    const me = { id: "me", level: 30, hp: 90, gear: BARE };
    const { min, max } = MONSTERS.slime.touch;
    for (let id = 1; id <= 40; id++) {
      const hit = touchRoll({ ...me, id: `me${id}` }, { id, kind: "slime" });
      expect(hit).toBeGreaterThanOrEqual(Math.round(min * MONSTER_STRENGTH));
      expect(hit).toBeLessThanOrEqual(Math.round(max * MONSTER_STRENGTH));
    }
  });

  test("monsters up to Lv. 3 hit as hard as their table says, as before 17 Dec; from the red snail on, 15% harder (Daniel, 18 Dec)", () => {
    expect(GENTLE_UP_TO).toBe(3);
    const kinds = Object.keys(MONSTERS) as MonsterKind[];
    const gentle = kinds.filter((kind) => MONSTERS[kind].level <= GENTLE_UP_TO);
    expect(gentle).toEqual(["green-snail", "sprout", "blue-snail", "big-green-snail", "big-blue-snail"]);
    for (const kind of kinds) expect(strengthOf(kind)).toBe(gentle.includes(kind) ? 1 : MONSTER_STRENGTH);
    expect(strengthOf("red-snail")).toBe(1.15);
    // A bare Lv. 1 takes exactly the table's range from either snail: what a new player's first minutes always felt like.
    for (const kind of gentle) {
      const { min, max } = MONSTERS_BEFORE[kind].touch;
      const hits = Array.from({ length: 60 }, (_, id) => touchRoll({ id: `new${id}`, level: 1, hp: maxHp(1), gear: BARE }, { id, kind }));
      expect(Math.min(...hits)).toBe(min);
      expect(Math.max(...hits)).toBe(max);
    }
    // Every monster on Plains 1 is one of them.
    expect(PLAINS.plains1.monsters.every((kind) => gentle.includes(kind))).toBe(true);
  });

  test("the portal shows the map's recommended levels", () => {
    expect(recommendedLabel("plains1")).toBe("Lv. 1-3");
    expect(recommendedLabel("forest1")).toBe("Lv. 9-12");
    expect(recommendedLabel("forest2")).toBe("Lv. 12-15");
    expect(recommendedLabel("forest3")).toBe("Lv. 15-18");
  });

  test("a portal warns you when its map's lowest recommended level is above yours", () => {
    expect(tooLowFor(8, "forest1")).toBe(true);
    expect(tooLowFor(9, "forest1")).toBe(false);
    expect(tooLowFor(11, "forest2")).toBe(true);
    expect(tooLowFor(12, "forest2")).toBe(false);
    expect(tooLowFor(14, "forest3")).toBe(true);
    expect(tooLowFor(15, "forest3")).toBe(false);
    expect(tooLowFor(5, "plains3")).toBe(true);
    expect(tooLowFor(6, "plains3")).toBe(false);
    expect(tooLowFor(1, "plains1")).toBe(false);
    expect(tooLowFor(1, "garden")).toBe(false);
  });
});

describe("snails", () => {
  test("5 for one person, 8 for two, 11 for three, then 6 plus 2 a person, at most 20 (Daniel, 23 Dec 2026); The Plains 1 holds 9 alone, its kinds' least and 3 more", () => {
    expect([1, 2, 3, 4, 6, 20].map((people) => monsterCount(people))).toEqual([5, 8, 11, 14, 18, 20]);
    // An empty room counts as one person's.
    expect(monsterCount(0)).toBe(5);
    expect(fieldWith().monsters).toHaveLength(9);
  });

  test("they spawn away from everyone", () => {
    const field = fieldWith();
    for (const m of field.monsters) expect(Math.hypot(m.x, m.z)).toBeGreaterThanOrEqual(5);
  });

  test("they wander and don't chase someone standing close by", () => {
    const field = fieldWith();
    const snail = only(field, { x: 2, z: 0 }, { restUntil: T0 });
    run(field, 10_000);
    expect(snail.chasing).toBeNull();
  });

  test("a hit makes it chase whoever hit it, slower than you walk, so you can get away", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    me.heading = Math.PI / 2;
    const snail = only(field, { x: 1.2, z: 0 });
    me.input.attack = true;
    run(field, HIT_AT_MS + STEP_MS);
    me.input.attack = false;
    expect(snail.chasing).toBe("me");
    me.x = -6;
    run(field, HIT_STUN_MS);
    const before = snail.x;
    run(field, 1000);
    expect(before - snail.x).toBeCloseTo(MONSTERS["green-snail"].chaseSpeed, 1);
    expect(MONSTERS["green-snail"].chaseSpeed).toBeLessThan(WALK_SPEED);
  });

  test("it gives up 5 seconds after you're more than 8 steps away, keeping its HP", () => {
    const field = fieldWith();
    const snail = only(field, { x: 0, z: 0 }, { chasing: "me", hp: 10 });
    Object.assign(field.fighters.me, { x: 11, z: 9 });
    const held = (ms: number) => {
      for (let t = 0; t < ms; t += STEP_MS) {
        Object.assign(snail, { x: 0, z: 0 });
        run(field, STEP_MS);
      }
    };
    held(GIVE_UP_MS - STEP_MS);
    expect(snail.chasing).toBe("me");
    held(2 * STEP_MS);
    expect(snail.chasing).toBeNull();
    expect(snail.hp).toBe(10);
  });

  test("a dead snail is replaced 4 seconds later", () => {
    const field = fieldWith();
    const before = field.monsters.length;
    const me = field.fighters.me;
    me.heading = 0;
    const first = field.monsters[0];
    Object.assign(first, { x: 0, z: 1, hp: 1, restUntil: Infinity, bornAt: -Infinity });
    for (const m of field.monsters.slice(1)) Object.assign(m, { x: 10, z: -8, restUntil: Infinity });
    me.input.attack = true;
    const events = run(field, HIT_AT_MS + STEP_MS);
    me.input.attack = false;
    expect(ofKind(events, "kill")).toHaveLength(1);
    expect(field.monsters).toHaveLength(before - 1);
    run(field, RESPAWN_MS - STEP_MS);
    expect(field.monsters).toHaveLength(before - 1);
    run(field, 2 * STEP_MS);
    expect(field.monsters).toHaveLength(before);
    const fresh = field.monsters[field.monsters.length - 1];
    expect(spawning(field, fresh)).toBe(true);
    Object.assign(fresh, { x: me.x, z: me.z + 0.5 });
    me.input.attack = true;
    expect(ofKind(run(field, SWING_MS), "hit")).toHaveLength(0);
    expect(me.hp).toBe(maxHp(1));
    me.input.attack = false;
    run(field, SPAWN_MS);
    expect(spawning(field, fresh)).toBe(false);
  });
});

describe("fighting", () => {
  test("holding attack swings every 0.6 s, kills a green snail and gives 4 EXP", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    const snail = only(field, { x: 0, z: 0.8 });
    me.input.attack = true;
    const swings = run(field, 2 * SWING_MS);
    expect(ofKind(swings, "hit").map((hit) => hit.by)).toEqual(["me", "me"]);
    const events = [...swings, ...run(field, 8000)];
    const hits = ofKind(events, "hit");
    expect(hits.length).toBeGreaterThanOrEqual(3);
    for (const hit of hits) expect(hit.damage).toBeGreaterThanOrEqual(6);
    for (const hit of hits) expect(hit.damage).toBeLessThanOrEqual(9);
    expect(ofKind(events, "kill")).toMatchObject([{ monster: snail.id, exp: { me: 4 } }]);
    expect(me.exp).toBe(4);
  });

  test("a basic attack's targets, for the room and the phone's first knockback: the sword's one, an arc's all, a ranged one's nearest", () => {
    const at = (id: number, x: number, z: number) => ({ id, x, z, bornAt: -60_000 });
    const near = at(1, 0, 1);
    const side = at(2, 0.9, 0.9);
    const behind = at(3, 0, -1.2);
    const far = at(4, 0, 4);
    const monsters = [far, behind, side, near];
    const aimer = { x: 0, z: 0, heading: 0, lockedOn: null };
    expect(basicTargets(0, aimer, monsters)).toEqual({ targets: [near], knock: HIT_KNOCKBACK });
    expect(basicTargets(0, aimer, monsters, "warrior").targets).toEqual(expect.arrayContaining([near, side]));
    expect(basicTargets(0, aimer, monsters, "warrior").targets).not.toContain(behind);
    expect(basicTargets(0, aimer, monsters, "mage")).toMatchObject({ targets: [near] });
    expect(basicTargets(0, aimer, monsters, "mage").knock).toBeLessThan(HIT_KNOCKBACK);
    expect(basicTargets(0, { ...aimer, lockedOn: far.id }, monsters, "archer").targets).toEqual([far]);
    expect(basicTargets(0, aimer, [behind, far], "rogue").targets).toEqual([]);
  });

  test("nothing behind you or out of reach is hit", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    me.heading = 0;
    only(field, { x: 0, z: -1 });
    me.input.attack = true;
    expect(ofKind(run(field, SWING_MS), "hit")).toHaveLength(0);
    only(field, { x: 0, z: 1.6 });
    expect(ofKind(run(field, SWING_MS), "hit")).toHaveLength(0);
  });

  test("bumping into a snail hurts and pushes you back a step, but your swing carries on, and it doesn't make the snail chase", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    me.heading = Math.PI / 2;
    const snail = only(field, { x: 3, z: 0 }, { damage: {} });
    me.input.attack = true;
    run(field, STEP_MS);
    const started = me.swingAt;
    expect(started).not.toBeNull();
    snail.x = 0.4;
    const events = run(field, STEP_MS);
    const [hurt] = ofKind(events, "hurt");
    expect(hurt.damage).toBeGreaterThanOrEqual(8);
    expect(hurt.damage).toBeLessThanOrEqual(10);
    expect(me.hp).toBe(50 - hurt.damage);
    expect(me.x).toBeGreaterThan(-KNOCKBACK);
    run(field, KNOCK_MS);
    expect(me.x).toBeCloseTo(-KNOCKBACK, 5);
    expect(me.swingAt).toBe(started);
    expect(snail.chasing).toBeNull();
    me.input.attack = false;
    snail.x = me.x + 0.3;
    expect(ofKind(run(field, BUMP_GUARD_MS - 2 * STEP_MS), "hurt")).toHaveLength(0);
  });

  test("while you swing you stay put, and the stick only turns you", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    only(field, { x: 6, z: 6 });
    me.input.attack = true;
    run(field, STEP_MS);
    me.input.attack = false;
    steer(field, "me", { stick: { x: 1, z: 0 } });
    run(field, STEP_MS * 3);
    expect({ x: me.x, z: me.z, walking: me.walking }).toEqual({ x: 0, z: 0, walking: false });
    expect(me.heading).toBeCloseTo(Math.PI / 2);
    run(field, SWING_MS);
    expect(me.x).toBeGreaterThan(0);
  });

  test("locking on keeps you facing the snail whichever way you walk, until it's gone or far away", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    const snail = only(field, { x: 0, z: 3 });
    lockOn(field, "me", 999);
    expect(me.lockedOn).toBeNull();
    lockOn(field, "me", snail.id);
    steer(field, "me", { stick: { x: 1, z: 0 } });
    run(field, STEP_MS * 4);
    expect(me.x).toBeGreaterThan(0);
    expect(me.heading).toBeCloseTo(Math.atan2(snail.x - me.x, snail.z - me.z));
    snail.x = LOCK_RANGE + 2;
    run(field, STEP_MS);
    expect(me.lockedOn).toBeNull();
    lockOn(field, "me", snail.id);
    lockOn(field, "me", null);
    expect(me.lockedOn).toBeNull();
  });

  test("a locked-on snail in reach is the one you hit, and hitting one locks on unless auto-lock is off", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    me.heading = 0;
    const snail = only(field, { x: 0, z: 1 });
    me.input.attack = true;
    run(field, HIT_AT_MS + STEP_MS);
    expect(me.lockedOn).toBe(snail.id);
    const other = only(field, { x: 0, z: 1 });
    setAutoLock(field, "me", false);
    me.lockedOn = null;
    run(field, SWING_MS + HIT_AT_MS);
    expect(other.hitAt).toBeGreaterThan(0);
    expect(me.lockedOn).toBeNull();
    const behind = only(field, { x: 0, z: -1 });
    lockOn(field, "me", behind.id);
    expect(ofKind(run(field, SWING_MS), "hit").map((hit) => hit.monster)).toEqual([behind.id]);
    setAutoLock(field, "nobody", true);
    lockOn(field, "nobody", behind.id);
  });

  test("a locked-on snail that is still fading in can't be hit", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    me.heading = 0;
    const snail = only(field, { x: 0, z: 1 }, { bornAt: field.now });
    lockOn(field, "me", snail.id);
    me.input.attack = true;
    expect(ofKind(run(field, HIT_AT_MS + STEP_MS), "hit")).toHaveLength(0);
    expect(me.lockedOn).toBe(snail.id);
  });

  test("holding attack starts the next swing the moment the last one ends", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    only(field, { x: 6, z: 6 });
    me.input.attack = true;
    run(field, STEP_MS);
    const first = field.now;
    expect(me.swingAt).toBe(first);
    run(field, SWING_MS);
    expect(me.swingAt).toBe(first + SWING_MS);
    me.input.attack = false;
    run(field, SWING_MS);
    expect(me.swingAt).toBeNull();
  });

  test("the stick walks you no faster than walking speed, whichever way it points", () => {
    for (const stick of [{ x: 1, z: 0.5 }, { x: 1, z: 1 }, { x: 0.3, z: 0.4 }]) {
      const field = fieldWith();
      const me = field.fighters.me;
      only(field, { x: 8, z: 8 });
      steer(field, "me", { stick });
      run(field, 1000);
      expect(Math.hypot(me.x, me.z), JSON.stringify(stick)).toBeCloseTo(WALK_SPEED * Math.min(1, Math.hypot(stick.x, stick.z)), 5);
    }
  });

  test("a bump on the step the portal wait would end keeps you in the field", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    const pad = PLAINS.plains1.portals[0];
    const snail = only(field, { x: 0, z: 0 });
    Object.assign(me, { x: pad.x, z: pad.z });
    expect(ofKind(run(field, PORTAL_STAND_MS), "portal")).toHaveLength(0);
    Object.assign(snail, { x: me.x + 0.4, z: me.z });
    const events = run(field, STEP_MS);
    expect(ofKind(events, "hurt")).toHaveLength(1);
    expect(ofKind(events, "portal")).toHaveLength(0);
  });

  test("standing on the portal for 1.5 seconds takes you back, and a bump there starts the wait again", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    const pad = PLAINS.plains1.portals[0];
    only(field, { x: 0, z: 0 });
    Object.assign(me, { x: pad.x, z: pad.z });
    expect(ofKind(run(field, PORTAL_STAND_MS - STEP_MS), "portal")).toHaveLength(0);
    const snail = field.monsters[0];
    Object.assign(snail, { x: me.x + 0.4, z: me.z });
    run(field, STEP_MS);
    Object.assign(snail, { x: 0, z: 0 });
    Object.assign(me, { x: pad.x, z: pad.z, push: null });
    expect(ofKind(run(field, PORTAL_STAND_MS - 2 * STEP_MS), "portal")).toHaveLength(0);
    expect(ofKind(run(field, 2 * STEP_MS), "portal")).toEqual([{ kind: "portal", fighter: "me", to: "garden" }]);
    me.x = 0;
    run(field, STEP_MS);
    expect(me.portalSince).toBeNull();
  });

  test("a portal counts down at any level (Daniel, 6 Dec, Q89)", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    const pad = PLAINS.plains1.portals.find((p) => p.to === "plains2");
    if (!pad) throw new Error("no portal to The Plains 2");
    only(field, { x: 0, z: 0 });
    Object.assign(me, { x: pad.x, z: pad.z, level: 2 });
    expect(tooLowFor(me.level, "plains2")).toBe(true);
    expect(ofKind(run(field, PORTAL_STAND_MS + STEP_MS), "portal")).toEqual([{ kind: "portal", fighter: "me", to: "plains2" }]);
  });

  test("tooLowFor shuts each map to anyone under its lowest recommended level, never the Garden", () => {
    for (const map of PLAINS_MAPS) {
      const need = PLAINS[map].recommended[0];
      if (need > 1) expect(tooLowFor(need - 1, map), map).toBe(true);
      expect(tooLowFor(need, map), map).toBe(false);
      expect(tooLowNotice(map)).toBe(`Reach Lv. ${need} to go to ${PLAINS[map].title}.`);
    }
    expect(tooLowFor(1, "garden")).toBe(false);
  });

  test("HP never comes back by itself in a map", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    only(field, { x: 10, z: 8 });
    me.hp = 40;
    run(field, 60_000);
    expect(me.hp).toBe(40);
  });

  test("a level up fills your HP", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    me.exp = 72;
    me.hp = 10;
    only(field, { x: 0, z: 1 }, { hp: 1 });
    me.input.attack = true;
    const events = run(field, SWING_MS);
    expect(ofKind(events, "level")).toEqual([{ kind: "level", fighter: "me", level: 2 }]);
    expect(me.hp).toBe(60);
    expect(me.exp).toBe(2);
  });

  test("dying halves the EXP towards the next level and snails stop chasing", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    me.exp = 31;
    me.hp = 3;
    const snail = only(field, { x: 0.3, z: 0 }, { chasing: "me" });
    const events = run(field, STEP_MS);
    expect(ofKind(events, "died")).toEqual([{ kind: "died", fighter: "me", lost: 15 }]);
    expect(me).toMatchObject({ dead: true, hp: 0, exp: 16 });
    expect(snail.chasing).toBeNull();
  });

  test("EXP is shared by damage and the spoil goes to whoever did the most", () => {
    const field = fieldWith(["a", "b"], 1);
    const snail = only(field, { x: 5, z: 5 }, { hp: 1, damage: { a: 15, b: 8 } });
    const a = field.fighters.a;
    Object.assign(a, { x: 5, z: 4, heading: 0 });
    Object.assign(field.fighters.b, { x: -8, z: -8 });
    let spoils: FieldEvent[] = [];
    let killedAt = { x: snail.x, z: snail.z };
    for (let seed = 1; seed < 400 && spoils.length === 0; seed++) {
      field.seed = seed;
      const copy: Field = structuredClone(field);
      copy.fighters.a.input.attack = true;
      const events = run(copy, HIT_AT_MS + STEP_MS);
      const kill = ofKind(events, "kill")[0];
      expect(kill.exp).toEqual({ a: 3, b: 1 });
      killedAt = { x: kill.x, z: kill.z };
      spoils = ofKind(events, "spoil");
    }
    expect(spoils).toMatchObject([{ item: "green-snail-shell", to: "a", ...killedAt }]);
  });

  test("dropped gear comes from the monster's level window and flies from where it died", () => {
    const field = fieldWith(["a", "b"], 1);
    const snail = only(field, { x: 5, z: 5 }, { hp: 1, damage: { a: 15, b: 8 } });
    Object.assign(field.fighters.a, { x: 5, z: 4, heading: 0 });
    Object.assign(field.fighters.b, { x: -8, z: -8 });
    let drops: FieldEvent[] = [];
    for (let seed = 1; seed < 40_000 && drops.length === 0; seed++) {
      field.seed = seed;
      const copy: Field = structuredClone(field);
      copy.fighters.a.input.attack = true;
      drops = ofKind(run(copy, HIT_AT_MS + STEP_MS), "gear");
    }
    expect(drops).toMatchObject([{ kind: "gear", to: "a", x: snail.x, z: snail.z }]);
    expect(gearDropsAt(1, undefined)).toContain((drops[0] as Extract<FieldEvent, { kind: "gear" }>).item);
  });

  test("about 1 kill in 200 drops gear, and only to the killer", () => {
    const field = fieldWith(["a", "b"], 1);
    only(field, { x: 5, z: 5 }, { hp: 1, damage: { a: 0, b: 40 } });
    Object.assign(field.fighters.a, { x: 5, z: 4, heading: 0 });
    Object.assign(field.fighters.b, { x: -8, z: -8 });
    const kills = 6000;
    const drops: FieldEvent[] = [];
    for (let seed = 1; seed <= kills; seed++) {
      field.seed = seed;
      const copy: Field = structuredClone(field);
      copy.fighters.a.input.attack = true;
      drops.push(...ofKind(run(copy, HIT_AT_MS + STEP_MS), "gear"));
    }
    expect(drops.length).toBeGreaterThan(kills / 200 / 2);
    expect(drops.length).toBeLessThan((kills / 200) * 2);
    for (const drop of drops) expect(drop).toMatchObject({ to: "a" });
  });

  test("a better sword hits harder and armour takes Defence off a snail's touch", () => {
    const field = newField("plains1", T0, 7);
    addFighter(field, newFighter("me", { level: 1, exp: 0 }, { x: 0, z: 0 }, T0, { sword: "steel-sword", helmet: "leather-cap", body: "padded-tunic" }));
    const me = field.fighters.me;
    only(field, { x: 0, z: 1 }, { hp: 999 });
    me.input.attack = true;
    const hits = ofKind(run(field, 6 * SWING_MS), "hit");
    expect(hits.length).toBeGreaterThan(0);
    for (const hit of hits) expect(hit.damage).toBeGreaterThanOrEqual(18);
    me.input.attack = false;
    const touches: number[] = [];
    for (let i = 0; i < 20; i++) {
      Object.assign(me, { hp: 50, guardUntil: field.now, push: null, x: 0, z: 0 });
      only(field, { x: 0, z: 0.3 });
      touches.push(...ofKind(run(field, STEP_MS), "hurt").map((h) => h.damage));
    }
    expect(touches.length).toBeGreaterThan(0);
    for (const d of touches) expect(d).toBeGreaterThanOrEqual(5);
    for (const d of touches) expect(d).toBeLessThanOrEqual(7);
  });

  test("the phone predicts the same hits with gear as the room deals", () => {
    const snail = { id: 3, kind: "green-snail" as const, hp: 999 };
    const geared = { id: "me", level: 1, hp: 50, gear: { sword: "steel-sword", helmet: "leather-cap", body: "padded-tunic" } };
    const bare = { id: "me", level: 1, hp: 50 };
    expect(swordRoll(geared, snail)).toBeGreaterThanOrEqual(18);
    expect(swordRoll(bare, snail)).toBeLessThanOrEqual(9);
    expect(touchRoll(geared, snail)).toBe(Math.max(1, touchRoll(bare, snail) - 3));
    expect(swordRoll({ ...bare, gear: { sword: "made-up" } }, snail)).toBe(swordRoll(bare, snail));
  });

  test("someone who died before the kill gets no EXP, no kill and no spoil from it", () => {
    const field = fieldWith(["a", "b"], 1);
    const snail = only(field, { x: 5, z: 5 }, { hp: 1, damage: { a: 8, b: 15 } });
    Object.assign(field.fighters.a, { x: 5, z: 4, heading: 0 });
    Object.assign(field.fighters.b, { x: -8, z: -8, dead: true, hp: 0 });
    let spoils: FieldEvent[] = [];
    for (let seed = 1; seed < 400 && spoils.length === 0; seed++) {
      field.seed = seed;
      const copy: Field = structuredClone(field);
      copy.fighters.a.input.attack = true;
      const events = run(copy, HIT_AT_MS + STEP_MS);
      expect(ofKind(events, "kill")).toMatchObject([{ monster: snail.id }]);
      expect(ofKind(events, "kill")[0].exp).toEqual({ a: MONSTERS["green-snail"].exp });
      expect(pendingAfter(NOTHING_PENDING, events, "b")).toEqual(NOTHING_PENDING);
      expect(copy.fighters.b.exp).toBe(0);
      spoils = ofKind(events, "spoil");
    }
    expect(spoils).toMatchObject([{ item: "green-snail-shell", to: "a" }]);
  });

  test("steering changes only a living fighter's input", () => {
    const field = fieldWith();
    steer(field, "me", { attack: true });
    expect(field.fighters.me.input).toEqual({ stick: null, walkTo: null, attack: true });
    field.fighters.me.dead = true;
    steer(field, "me", { stick: { x: 1, z: 0 } });
    steer(field, "nobody", { attack: true });
    expect(field.fighters.me.input.stick).toBeNull();
  });

  test("a fighter who leaves is dropped, and snails chasing them go back to wandering", () => {
    const field = fieldWith(["me", "other"]);
    const snail = only(field, { x: 3, z: 3 }, { chasing: "other" });
    removeFighter(field, "other");
    expect(Object.keys(field.fighters)).toEqual(["me"]);
    expect(snail.chasing).toBeNull();
  });

  test("the same seed plays out the same on every device", () => {
    const one = fieldWith(["me"], 42);
    const two = fieldWith(["me"], 42);
    for (const f of [one, two]) f.fighters.me.input.stick = { x: 1, z: 0.5 };
    run(one, 8000);
    run(two, 8000);
    expect(one).toEqual(two);
  });
});

describe("lag", () => {
  const trusting = () => {
    const field = fieldWith();
    const me = field.fighters.me;
    me.reportsTouch = true;
    return { field, me };
  };

  test("a phone that reports touches is only hurt by a snail it saw reach it", () => {
    const { field, me } = trusting();
    const snail = only(field, { x: 0.4, z: 0 });
    expect(ofKind(run(field, TOUCH_TRUST_MS - STEP_MS), "hurt")).toHaveLength(0);
    reportTouch(field, "me", snail.id);
    const [hurt] = ofKind(run(field, STEP_MS), "hurt");
    expect(hurt).toEqual({ kind: "hurt", fighter: "me", damage: touchRoll({ id: "me", level: 1, hp: 50 }, snail) });
    expect(me.hp).toBe(50 - hurt.damage);
  });

  test("a snail the phone never saw reach it can't be reported, but one that stays on you hurts after a second anyway", () => {
    const { field, me } = trusting();
    const snail = only(field, { x: 5, z: 0 });
    run(field, 500);
    reportTouch(field, "me", snail.id);
    expect(ofKind(run(field, STEP_MS), "hurt")).toHaveLength(0);
    snail.x = 0.4;
    expect(ofKind(run(field, TOUCH_TRUST_MS - STEP_MS), "hurt")).toHaveLength(0);
    expect(ofKind(run(field, 2 * STEP_MS), "hurt")).toHaveLength(1);
    expect(me.guardUntil).toBeGreaterThan(field.now);
  });

  test("a touch report is checked against where the snail was as far back as the phone sees", () => {
    const { field } = trusting();
    setRewind(field, "me", 300);
    const snail = only(field, { x: 0.4, z: 0 });
    run(field, 200);
    snail.x = 3;
    run(field, 200);
    reportTouch(field, "me", snail.id);
    expect(ofKind(run(field, STEP_MS), "hurt")).toHaveLength(1);
  });

  test("a swing hits the snail where the phone saw it, not where it has moved to since", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    me.heading = 0;
    const snail = only(field, { x: 0, z: 1 });
    run(field, 400);
    setRewind(field, "me", 400);
    me.input.attack = true;
    run(field, STEP_MS);
    snail.z = 2.5;
    const [hit] = ofKind(run(field, HIT_AT_MS), "hit");
    expect(hit).toMatchObject({ monster: snail.id, by: "me" });
  });

  test("a swing that hits nothing says so, so the phone can take back its guess", () => {
    const field = fieldWith();
    field.fighters.me.input.attack = true;
    only(field, { x: 6, z: 6 });
    expect(ofKind(run(field, SWING_MS), "miss")).toEqual([{ kind: "miss", fighter: "me" }]);
  });

  test("with 150 ms of lag each way, a swing at a snail in reach on the phone lands in the room, from where the phone showed you", () => {
    // The room's copy of you trails the phone by the lag; the snails it rewinds, you it didn't (Daniel, 4 Dec).
    const lag = 150;
    const trailing = WALK_SPEED * (lag / 1000) * 2;
    for (const edge of [0.2, 0.5, 0.9]) {
      const field = fieldWith();
      const me = field.fighters.me;
      me.heading = 0;
      me.z = -trailing;
      const snail = only(field, { x: 0, z: SWORD_REACH * edge });
      run(field, 400);
      setRewind(field, "me", 2 * lag);
      claimAim(field, "me", { x: 0, z: 0, heading: 0 });
      me.input.attack = true;
      const events = run(field, HIT_AT_MS + STEP_MS);
      expect(ofKind(events, "hit").map((h) => h.monster)).toEqual([snail.id]);
      expect(field.refused).toEqual([]);
    }
  });

  test("an aim further from the room's copy than the slack is ignored and logged: the swing comes from the room's copy", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    me.heading = 0;
    only(field, { x: 0, z: 6 });
    claimAim(field, "me", { x: 0, z: 6 - 0.5, heading: 0 });
    me.input.attack = true;
    expect(ofKind(run(field, HIT_AT_MS + STEP_MS), "miss")).toHaveLength(1);
    expect(field.refused.join("\n")).toMatch(/over 1\.5[\s\S]*nothing in reach/);
  });

  test("how far back the room looks is capped", () => {
    const field = fieldWith();
    setRewind(field, "me", 5000);
    expect(field.fighters.me.rewind).toBe(MAX_REWIND_MS);
    setRewind(field, "me", Number.NaN);
    expect(field.fighters.me.rewind).toBe(MAX_REWIND_MS);
  });

  test("a swing led by the phone's round trip lands that much sooner, so the answer is back by the hit frame", () => {
    const plain = fieldWith();
    only(plain, { x: 0, z: 1 });
    plain.fighters.me.input.attack = true;
    expect(ofKind(run(plain, HIT_AT_MS), "hit")).toHaveLength(0);
    expect(ofKind(run(plain, STEP_MS), "hit")).toHaveLength(1);

    const led = fieldWith();
    const me = led.fighters.me;
    only(led, { x: 0, z: 1 });
    setLead(led, "me", 200);
    me.input.attack = true;
    run(led, STEP_MS);
    const started = me.swingAt;
    expect(ofKind(run(led, HIT_AT_MS - 200 - STEP_MS), "hit")).toHaveLength(0);
    expect(ofKind(run(led, STEP_MS), "hit")).toHaveLength(1);
    expect(me.swingAt).toBe(started);
    me.input.attack = false;
    run(led, SWING_MS - HIT_AT_MS + 200 - STEP_MS);
    expect(me.swingAt).toBe(started);
    run(led, STEP_MS);
    expect(me.swingAt).toBeNull();
  });

  test("holding attack with a lead keeps one swing every 0.8 s", () => {
    const field = fieldWith();
    only(field, { x: 0, z: 1 }, { hp: 10_000 });
    setLead(field, "me", 250);
    field.fighters.me.input.attack = true;
    const landed: number[] = [];
    for (let step = 0; step < (4 * SWING_MS) / STEP_MS; step++) {
      const events = run(field, STEP_MS);
      if (ofKind(events, "hit").length + ofKind(events, "miss").length > 0) landed.push(field.now - T0);
    }
    expect(landed).toEqual([150, 150 + SWING_MS, 150 + 2 * SWING_MS, 150 + 3 * SWING_MS]);
  });

  test("a led swing looks back only as far as the phone draws behind, not the round trip it already made up", () => {
    const lead = 250;
    const swingWith = (movedBeforeSwing: number) => {
      const field = fieldWith();
      const me = field.fighters.me;
      me.heading = 0;
      const snail = only(field, { x: 0, z: 1 });
      run(field, 600 - movedBeforeSwing);
      snail.z = 2.5;
      run(field, movedBeforeSwing);
      setRewind(field, "me", 400);
      setLead(field, "me", lead);
      me.input.attack = true;
      return run(field, STEP_MS + HIT_AT_MS - lead);
    };
    expect(ofKind(swingWith(0), "hit")).toHaveLength(1);
    expect(ofKind(swingWith(200), "miss")).toHaveLength(1);
  });

  test("the lead is capped so a swing always keeps some windup in the room", () => {
    const field = fieldWith();
    setLead(field, "me", 5000);
    expect(field.fighters.me.lead).toBe(MAX_LEAD_MS);
    expect(MAX_LEAD_MS).toBeLessThan(HIT_AT_MS);
    setLead(field, "me", Number.NaN);
    expect(field.fighters.me.lead).toBe(MAX_LEAD_MS);
    setLead(field, "me", -40);
    expect(field.fighters.me.lead).toBe(0);
  });

  test("a hit says how much HP the snail has left, so its bar can drop with the number", () => {
    const field = fieldWith();
    const snail = only(field, { x: 0, z: 1 });
    field.fighters.me.input.attack = true;
    const [hit] = ofKind(run(field, HIT_AT_MS + STEP_MS), "hit");
    expect(hit.left).toBe(snail.hp);
    expect(hit.left).toBe(MONSTERS["green-snail"].hp - hit.damage);
  });

  test("the damage a swing does is the one the phone works out for itself", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    const snail = only(field, { x: 0, z: 1 });
    const expected = swordRoll(me, snail);
    me.input.attack = true;
    const [hit] = ofKind(run(field, HIT_AT_MS + STEP_MS), "hit");
    expect(hit.damage).toBe(expected);
  });

  test("a hit snail holds still for the hit-stop, then slides the full knockback", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    const snail = only(field, { x: 0, z: 1 });
    me.input.attack = true;
    run(field, HIT_AT_MS + STEP_MS);
    expect(snail.hitAt).toBe(field.now);
    me.input.attack = false;
    const push = HIT_KNOCKBACK * knockScale(me.level, "green-snail", MONSTERS["green-snail"].hp - snail.hp);
    expect(snail.z).toBe(1);
    run(field, STEP_MS);
    expect(snail.z - 1).toBeCloseTo((push * (2 * STEP_MS - HIT_STOP_MS)) / KNOCK_MS, 5);
    run(field, KNOCK_MS);
    expect(snail.z).toBeCloseTo(1 + push, 5);
  });

  test("one slide step waits out the hit-stop before moving", () => {
    const push = knockFor({ x: 0, z: 0 }, { x: 0, z: 1 }, 0, 1, 50);
    const first = slideStep({ x: 0, z: 1 }, push, 0.05, "plains1");
    expect(first.at).toEqual({ x: 0, z: 1 });
    if (!first.push) throw new Error("the push ended early");
    const second = slideStep(first.at, first.push, 0.1, "plains1");
    expect(second.at.z).toBeCloseTo(1.5, 5);
    if (!second.push) throw new Error("the push ended early");
    expect(slideStep(second.at, second.push, 1, "plains1").push).toBeNull();
  });
});

describe("what Convex accepts", () => {
  const saved = { level: 1, exp: 0, credit: 60, creditAt: T0, batch: 0 };

  test("a fair minute of kills is taken as sent", () => {
    const after = acceptClaim("plains1", saved, { batch: 1, exp: 60, kills: 30, spoils: { "green-snail-shell": 1 }, died: false }, T0 + 60_000);
    expect(after).toMatchObject({ level: 1, exp: 60, kills: 30, gained: 60, spoils: { "green-snail-shell": 1 } });
    expect(acceptClaim("plains1", { ...saved, exp: 24 }, { batch: 1, exp: 60, kills: 30, spoils: {}, died: false }, T0 + 60_000)).toMatchObject({ level: 2, exp: 10 });
  });

  test("more kills than the map could give in the time are cut to what it could", () => {
    const after = acceptClaim("plains1", { ...saved, credit: 0 }, { batch: 1, exp: 9999, kills: 9999, spoils: { "green-snail-shell": 9999 }, died: false }, T0 + 30_000);
    expect(after.kills).toBe(PLAINS.plains1.maxKillsPerMinute / 2);
    expect(after.gained).toBe(30 * MONSTERS["big-green-snail"].exp);
    expect(after.spoils).toEqual({ "green-snail-shell": 30 });
  });

  test("credit stops building after 10 minutes", () => {
    const after = acceptClaim("plains1", { ...saved, credit: 0 }, { batch: 1, exp: 99_999, kills: 99_999, spoils: {}, died: false }, T0 + 3_600_000);
    expect(after.kills).toBe(600);
  });

  test("a death in the batch takes half of what's left towards the next level", () => {
    const after = acceptClaim("plains1", { ...saved, exp: 20 }, { batch: 1, exp: 10, kills: 5, spoils: {}, died: true }, T0 + 60_000);
    expect(after).toMatchObject({ level: 1, exp: 15, lost: 15 });
  });

  test("leaving early costs no EXP any more: an older app's fled claim is saved in full (Daniel, 4 Dec)", () => {
    const fled = { batch: 1, kills: 5, spoils: {}, died: false, fled: true };
    expect(acceptClaim("plains1", { ...saved, exp: 40 }, { ...fled, exp: 0, kills: 0 }, T0 + 60_000)).toMatchObject({ level: 1, exp: 40, lost: 0 });
    expect(acceptClaim("plains1", { ...saved, exp: 40 }, { ...fled, exp: 10 }, T0 + 60_000)).toMatchObject({ level: 1, exp: 50, lost: 0 });
    expect(acceptClaim("plains1", { ...saved, exp: 64 }, { ...fled, exp: 20, kills: 10 }, T0 + 60_000)).toMatchObject({ level: 2, exp: 10, lost: 0 });
  });

  test("a room still on the numbers before the levelling review has its claims taken whole on every map (Convex deploys first)", () => {
    // Each map's best EXP a kill before the review: no map's went down, so no old-room ceiling is needed.
    const before: Record<PlainsMap, number> = { plains1: 2, plains2: 7, plains3: 15, forest1: 22, forest2: 28, forest3: 40, beach1: 29, beach2: 35, highlands1: 57, highlands2: 69, highlands3: 92, ruins1: 115, ruins2: 168, ruins3: 2110, mountains1: 361, mountains2: 528, mountains3: 4600, desert1: 1369, desert2: 2205, desert3: 18900, outpost: 0, caverns1: 503, caverns2: 667, caverns3: 949, caverns4: 8600, cavecamp: 0, metro1: 1, metro2: 1, metro3: 1, metro4: 1, cloudtop: 1, temple: 0, cellar: 0, quarry: 0, terraces1: 0, terraces2: 0, terraces3: 0, terraces4: 0, cloudtop2: 1, cloudtop3: 1 };
    for (const map of PLAINS_MAPS) {
      const kills = 10;
      const after = acceptClaim(map, { level: 20, exp: 0, credit: kills, creditAt: T0, batch: 0 }, { batch: 1, exp: kills * before[map], kills, spoils: {}, died: false }, T0);
      expect(after.gained).toBe(kills * before[map]);
    }
  });

  test("unknown spoils are dropped", () => {
    const after = acceptClaim("plains1", saved, { batch: 1, exp: 2, kills: 1, spoils: { "gold-bar": 5 } as Partial<Record<SpoilId, number>>, died: false }, T0 + 60_000);
    expect(after.spoils).toEqual({});
  });
});

describe("what Convex accepts for dropped gear", () => {
  const saved = { level: 1, exp: 0, credit: 60, creditAt: T0, batch: 0 };

  test("no more gear than kills, and only gear a monster can drop", () => {
    const after = acceptClaim("plains1", saved, { batch: 1, exp: 4, kills: 2, spoils: {}, gear: { "bronze-sword": 5, "steel-plate": 1 }, died: false }, T0 + 60_000);
    expect(after.gear).toEqual({ "bronze-sword": 2 });
    expect(acceptClaim("plains1", saved, { batch: 1, exp: 4, kills: 3, spoils: {}, gear: { "leather-cap": 1, "bronze-mail": 1, "starter-sword": 1, "steel-helmet": 1 }, died: false }, T0 + 60_000).gear).toEqual({ "leather-cap": 1, "bronze-mail": 1 });
    expect(acceptClaim("plains1", saved, { batch: 1, exp: 4, kills: 2, spoils: {}, died: false }, T0 + 60_000).gear).toEqual({});
  });
});

describe("when the phone saves", () => {
  const kill = (exp: Record<string, number>): FieldEvent => ({ kind: "kill", monster: 1, monsterKind: "green-snail", x: 0, z: 0, exp });

  test("it adds up its own kills, EXP and spoils, and ignores other people's", () => {
    const events: FieldEvent[] = [
      kill({ me: 2 }),
      kill({ other: 2 }),
      { kind: "spoil", item: "green-snail-shell", to: "me", x: 0, z: 0 },
      { kind: "spoil", item: "green-snail-shell", to: "other", x: 0, z: 0 },
      { kind: "hurt", fighter: "me", damage: 4 },
    ];
    expect(pendingAfter(NOTHING_PENDING, events, "me")).toEqual({ exp: 2, kills: 1, killsBy: { "green-snail": 1 }, spoils: { "green-snail-shell": 1 }, gear: {}, potions: {}, levelled: false, died: false, fled: false });
  });

  test("it keeps the swords dropped for it", () => {
    const events: FieldEvent[] = [
      { kind: "gear", item: "bronze-sword", to: "me", x: 0, z: 0 },
      { kind: "gear", item: "bronze-sword", to: "other", x: 0, z: 0 },
    ];
    expect(pendingAfter(NOTHING_PENDING, events, "me").gear).toEqual({ "bronze-sword": 1 });
  });

  test("a level up or a death saves at once; kills wait for the minute", () => {
    expect(saveDue(pendingAfter(NOTHING_PENDING, [{ kind: "level", fighter: "me", level: 2 }], "me"), T0, T0)).toBe(true);
    expect(saveDue(pendingAfter(NOTHING_PENDING, [{ kind: "died", fighter: "me", lost: 3 }], "me"), T0, T0)).toBe(true);
    const killed = pendingAfter(NOTHING_PENDING, [kill({ me: 2 })], "me");
    expect(saveDue(killed, T0, T0 + CHECKPOINT_MS - 1)).toBe(false);
    expect(saveDue(killed, T0, T0 + CHECKPOINT_MS)).toBe(true);
    expect(saveDue(NOTHING_PENDING, T0, T0 + 10 * CHECKPOINT_MS)).toBe(false);
  });
});

describe("quests", () => {
  test("kills count toward accepted quests for their own monster only, cap at the goal and stay ready until claimed", () => {
    expect(questsAfterKills({}, { crab: 5 })).toEqual({ quests: {}, ready: [] });
    const started = { "pinch-and-oink": { kills: 12, killsBy: { crab: 9, pig: 3 }, acceptedAt: 1 } };
    expect(questsAfterKills(started, {})).toEqual({ quests: started, ready: [] });
    expect(questsAfterKills(started, { "ribboned-pig": 9 })).toEqual({ quests: started, ready: [] });
    expect(questsAfterKills(started, { crab: 1 })).toEqual({ quests: { "pinch-and-oink": { kills: 13, killsBy: { crab: 10, pig: 3 }, acceptedAt: 1, progress: { crab: 10, pig: 3 }, goal: QUESTS["pinch-and-oink"].goal } }, ready: [] });
    const reached = questsAfterKills(started, { crab: 4, pig: 2 });
    expect(reached).toEqual({ quests: { "pinch-and-oink": { kills: 15, killsBy: { crab: 10, pig: 5 }, acceptedAt: 1, progress: { crab: 10, pig: 5 }, goal: QUESTS["pinch-and-oink"].goal } }, ready: ["pinch-and-oink"] });
    expect(questReady("pinch-and-oink", reached.quests["pinch-and-oink"])).toBe(true);
    expect(questsAfterKills(reached.quests, { crab: 4 })).toEqual({ quests: reached.quests, ready: [] });
    expect(questReady("pinch-and-oink", { kills: 15, killsBy: { crab: 10, pig: 5 }, acceptedAt: 1, doneAt: 3 })).toBe(false);
    expect(isQuestId("snail-trouble")).toBe(true);
    expect(isQuestId("toString")).toBe(false);
    expect(isQuestId(5)).toBe(false);
  });

  test("a save's kills count only toward quests of the map they were made on: hedgehogs in The Plains 3 don't move The Plains 2's quest", () => {
    const quests = { "still-feeling-blue": { kills: 0, acceptedAt: 1, progress: { ladybug: 0, "red-snail": 0, hedgehog: 0 } }, stumped: { kills: 0, acceptedAt: 1, progress: { hedgehog: 0, stump: 0, "leaf-pile": 0 } } };
    const after = questsAfterKills(quests, { hedgehog: 2 }, undefined, "plains3");
    expect(after.quests["still-feeling-blue"]).toBe(quests["still-feeling-blue"]);
    expect(after.quests.stumped).toMatchObject({ progress: { hedgehog: 2, stump: 0, "leaf-pile": 0 } });
    expect(questsAfterKills(quests, { hedgehog: 2 }).quests["still-feeling-blue"]).toMatchObject({ progress: { ladybug: 0, "red-snail": 0, hedgehog: 2 } });
  });

  test("every map has three quests; each asks for two or three of its monsters, grows, and pays no coins", () => {
    for (const map of ["plains1", "plains2", "plains3", "forest1"] as const) {
      const [first, next, last] = questsOn(map);
      expect(questsOn(map)).toHaveLength(3);
      expect(questBefore(next)).toBe(first);
      expect(questBefore(last)).toBe(next);
      for (const id of questsOn(map)) expect([2, 3]).toContain(questTargets(id).length);
      expect(questCount(next)).toBeGreaterThan(questCount(first));
      expect(questCount(last)).toBeGreaterThan(questCount(next));
      for (const id of questsOn(map)) {
        expect(QUESTS[id].coins).toBe(0);
        for (const [kind] of questTargets(id)) expect(PLAINS[map].monsters).toContain(kind);
      }
    }
    expect(QUESTS["more-snail-trouble"]).toMatchObject({ goal: { "green-snail": 5, sprout: 14, "blue-snail": 5 }, coins: 0 });
    expect(QUESTS["still-feeling-blue"]).toMatchObject({ title: "Red alert", goal: { ladybug: 7, "red-snail": 17, hedgehog: 6 } });
    expect(QUESTS["stumped-for-good"]).toMatchObject({ title: "Mushrooming", goal: { stump: 10, "leaf-pile": 10, mushroom: 25 } });
    expect(questGoal("more-snail-trouble")).toBe("Beat 5 green snails, 14 sprouts and 5 blue snails in The Plains 1");
    expect(questGoal("still-stumped")).toBe("Beat 7 stumps, 17 leaf piles and 6 mushrooms in The Plains 3");
  });

  test("a quest taken before its goal changed (31 Dec 2026) counts what was beaten toward the new goal in proportion, never fewer kills in all than its share, and one that was ready stays ready", () => {
    expect(QUEST_GOALS_BEFORE["still-feeling-blue"]).toEqual({ "blue-snail": 20, "red-snail": 10 });
    expect(questProgress("still-feeling-blue", { kills: 15, killsBy: { "blue-snail": 10, "red-snail": 5 }, acceptedAt: 0 }, {})).toEqual({ ladybug: 4, "red-snail": 8, hedgehog: 3 });
    expect(questProgress("still-feeling-blue", { kills: 15, acceptedAt: 0 }, {})).toEqual({ ladybug: 4, "red-snail": 8, hedgehog: 3 });
    expect(questProgress("still-feeling-blue", { kills: 24, acceptedAt: 0 }, {})).toEqual({ ladybug: 5, "red-snail": 11, hedgehog: 4 });
    expect(questProgress("snail-trouble", { kills: 6, acceptedAt: 0 }, {})).toEqual({ "green-snail": 4, sprout: 1, "blue-snail": 1 });
    expect(questProgress("snail-trouble", { kills: 1, acceptedAt: 0 }, {})).toEqual({ "green-snail": 1, sprout: 0, "blue-snail": 0 });
    expect(questProgress("snail-trouble", { kills: 11, acceptedAt: 0 }, {})).toEqual({ "green-snail": 6, sprout: 3, "blue-snail": 2 });
    expect(questReady("still-feeling-blue", { kills: 30, killsBy: { "blue-snail": 20, "red-snail": 10 }, acceptedAt: 0 })).toBe(true);
    expect(questReady("still-feeling-blue", { kills: 29, killsBy: { "blue-snail": 20, "red-snail": 9 }, acceptedAt: 0 })).toBe(false);
    expect(questProgress("pinch-and-oink", { kills: 9, killsBy: { crab: 6, pig: 3 }, acceptedAt: 0 }, {})).toEqual({ crab: 6, pig: 3 });
    expect(questTargetsBefore("snail-trouble")).toEqual([["green-snail", 12]]);
    expect(questTargetsBefore("pinch-and-oink")).toBeNull();
  });

  test("a save keeps an older app's view of a changed quest in kills and killsBy, by its old goal and in step with the new, full only once the new one is met; the new progress goes in progress", () => {
    const old = { kills: 15, killsBy: { "blue-snail": 10, "red-snail": 5 }, acceptedAt: 0 };
    const next = questsAfterKills({ "still-feeling-blue": old }, { "red-snail": 3, hedgehog: 3 }, undefined, "plains2", []).quests["still-feeling-blue"];
    expect(next).toEqual({ kills: 21, killsBy: { "blue-snail": 14, "red-snail": 7 }, acceptedAt: 0, progress: { ladybug: 4, "red-snail": 11, hedgehog: 6 }, goal: QUESTS["still-feeling-blue"].goal, oldGoal: true });
    const done = questsAfterKills({ "still-feeling-blue": next ?? old }, { ladybug: 3, "red-snail": 6 }, undefined, "plains2", []);
    expect(done.ready).toEqual(["still-feeling-blue"]);
    expect(done.quests["still-feeling-blue"]).toMatchObject({ kills: 30, killsBy: { "blue-snail": 20, "red-snail": 10 }, progress: { ladybug: 7, "red-snail": 17, hedgehog: 6 } });
  });

  test("a quest changed again after #1294 carries progress saved under its saved goal over by share, and a save from before #1294 by the goal released then", () => {
    const between = { kills: 8, killsBy: { "track-cricket": 5, "rust-centipede": 2 }, acceptedAt: 0, progress: { "track-cricket": 6, "rust-centipede": 2 }, goal: { "track-cricket": 11, "rust-centipede": 4 } };
    expect(questProgress("leap-of-faith", between, {})).toEqual({ "track-cricket": 6, "rust-centipede": 2 });
    const next = questsAfterKills({ "leap-of-faith": between }, { raccoon: 3, "track-cricket": 2, "rust-centipede": 2 }, undefined, "metro3", []);
    expect(next.ready).toEqual(["leap-of-faith"]);
    expect(next.quests["leap-of-faith"]).toEqual({ kills: 15, killsBy: { "track-cricket": 10, "rust-centipede": 5 }, acceptedAt: 0, progress: { raccoon: 9, "track-cricket": 3, "rust-centipede": 3 }, goal: QUESTS["leap-of-faith"].goal });
    const beach = questsAfterKills({ "snip-snap": { kills: 15, killsBy: { crab: 10, pig: 5 }, acceptedAt: 0 } }, { crab: 1 }, undefined, "beach1", []).quests["snip-snap"];
    expect(beach).toEqual({ kills: 16, killsBy: { crab: 11, pig: 5 }, acceptedAt: 0, progress: { crab: 9, pig: 7 }, goal: QUESTS["snip-snap"].goal, oldGoal: true });
    const fromApp1294 = { kills: 15, killsBy: { crab: 10, pig: 5 }, acceptedAt: 0, progress: { crab: 10, pig: 5 }, goal: { crab: 20, pig: 10 } };
    expect(questProgress("snip-snap", fromApp1294, {})).toEqual({ crab: 10, pig: 5 });
    const carried = questsAfterKills({ "snip-snap": fromApp1294 }, { crab: 1 }, undefined, "beach1", []).quests["snip-snap"];
    expect(carried).toEqual({ kills: 16, killsBy: { crab: 11, pig: 5 }, acceptedAt: 0, progress: { crab: 9, pig: 7 }, goal: QUESTS["snip-snap"].goal });
    const finished = questsAfterKills({ "snip-snap": carried ?? fromApp1294 }, { crab: 6, pig: 8 }, undefined, "beach1", []);
    expect(finished.ready).toEqual(["snip-snap"]);
    expect(questReady("snip-snap", finished.quests["snip-snap"])).toBe(true);
  });

  test("a quest saves the goal its progress is measured against, so the app shows and counts a taken quest by that goal even after a later release changes it", () => {
    const goal = QUESTS["still-feeling-blue"].goal;
    expect(questAccepted("still-feeling-blue", 5, true)).toEqual({ kills: 0, acceptedAt: 5, progress: { ladybug: 0, "red-snail": 0, hedgehog: 0 }, goal });
    const later = { kills: 6, acceptedAt: 0, progress: { ladybug: 2, hedgehog: 4 }, goal: { ladybug: 4, hedgehog: 4 } };
    expect(questTargetsOf("still-feeling-blue", later)).toEqual([["ladybug", 4], ["hedgehog", 4]]);
    expect(questCountOf("still-feeling-blue", later)).toBe(8);
    expect(questGoal("still-feeling-blue", later)).toBe("Beat 4 ladybugs and 4 hedgehogs in The Plains 2");
    expect(questProgress("still-feeling-blue", later, { ladybug: 1 })).toEqual({ ladybug: 3, hedgehog: 4 });
    expect(questProgressText("still-feeling-blue", { ladybug: 3, hedgehog: 4 }, later)).toBe("3 / 4 ladybugs, 4 / 4 hedgehogs");
    expect(questReady("still-feeling-blue", later, { ladybug: 1 })).toBe(false);
    expect(questReady("still-feeling-blue", later, { ladybug: 2 })).toBe(true);
    const carried = questsAfterKills({ "still-feeling-blue": later }, { "red-snail": 1 }, undefined, "plains2", []).quests["still-feeling-blue"];
    expect(carried).toMatchObject({ progress: { ladybug: 5, "red-snail": 14, hedgehog: 5 }, goal });
    expect(questsAfterKills({ "still-feeling-blue": { ...later, progress: { ladybug: 4, hedgehog: 4 } } }, {}, undefined, "plains2", []).quests["still-feeling-blue"]).toMatchObject({ progress: { ladybug: 4, hedgehog: 4 } });
    const moved = questsAfterKills({ "still-feeling-blue": { kills: 0, acceptedAt: 0, progress: { ladybug: 0, "red-snail": 0, hedgehog: 0, "blue-snail": 0 }, goal: { ...goal, "blue-snail": 10 } } }, { "blue-snail": 8 }, undefined, "plains2", []);
    expect(moved.quests["still-feeling-blue"]).toMatchObject({ progress: { ladybug: 6, "red-snail": 0, hedgehog: 0 }, goal });
  });

  test("the monsters a quest used to ask for count only for someone whose app still shows that goal", () => {
    const beaten = (quest: QuestState) => questsAfterKills({ "still-feeling-blue": quest }, { "blue-snail": 30 }, undefined, "plains2", []);
    const shown = beaten(questAccepted("still-feeling-blue", 0, true));
    expect(shown.ready).toEqual([]);
    expect(shown.quests["still-feeling-blue"]).toMatchObject({ kills: 0 });
    const older = questAccepted("still-feeling-blue", 0);
    expect(older.oldGoal).toBe(true);
    const some = questsAfterKills({ "still-feeling-blue": older }, { "blue-snail": 15 }, undefined, "plains2", []).quests["still-feeling-blue"];
    expect(some?.oldGoal).toBe(true);
    expect(beaten(some ?? older).ready).toEqual(["still-feeling-blue"]);
    expect(beaten({ kills: 0, acceptedAt: 0 })).toMatchObject({ ready: ["still-feeling-blue"], quests: { "still-feeling-blue": { oldGoal: true } } });
  });

  test("a card that asks for 12 green snails can be finished with green snails alone, in one go or one at a time", () => {
    const older = questAccepted("snail-trouble", 0);
    expect(questsAfterKills({ "snail-trouble": older }, { "green-snail": 12 }, undefined, "plains1", []).ready).toEqual(["snail-trouble"]);
    let quest: QuestState = older;
    for (let i = 0; i < 12; i++) quest = questsAfterKills({ "snail-trouble": quest }, { "green-snail": 1 }, undefined, "plains1", []).quests["snail-trouble"] ?? quest;
    expect(questReady("snail-trouble", quest)).toBe(true);
    const newer = questsAfterKills({ "snail-trouble": questAccepted("snail-trouble", 0, true) }, { "green-snail": 12 }, undefined, "plains1", []);
    expect(newer.ready).toEqual([]);
    expect(newer.quests["snail-trouble"]?.progress).toEqual({ "green-snail": 7, sprout: 0, "blue-snail": 0 });
  });

  test("every quest whose goal climbed can still be finished by beating just what its older card asks for", () => {
    for (const [id, goal] of Object.entries(QUEST_GOALS_BEFORE) as [QuestId, Kills][]) {
      let quest: QuestState = questAccepted(id, 0);
      for (let round = 0; round < 3 && !questReady(id, quest); round++) quest = questsAfterKills({ [id]: quest }, goal, undefined, QUESTS[id].map, []).quests[id] ?? quest;
      expect(questReady(id, quest), id).toBe(true);
    }
  });

  test("kills carried over spread one at a time to the largest shares left", () => {
    expect(questProgress("snail-trouble", { kills: 5, acceptedAt: 0 }, {})).toEqual({ "green-snail": 3, sprout: 1, "blue-snail": 1 });
  });

  test("a quest's monsters keep their order when Convex hands the saved goal back in A to Z order", () => {
    const saved = { kills: 0, acceptedAt: 0, progress: {}, goal: { "blue-snail": 2, "green-snail": 7, sprout: 3 } };
    expect(questGoal("snail-trouble", saved)).toBe(questGoal("snail-trouble"));
    const changed = { ...saved, goal: { hedgehog: 1, "blue-snail": 2, mushroom: 1, "green-snail": 7, "red-snail": 1 } };
    expect(questTargetsOf("snail-trouble", changed).map(([kind]) => kind)).toEqual(["green-snail", "blue-snail", ...(["hedgehog", "mushroom", "red-snail"] as const).toSorted((a, b) => MONSTERS[a].level - MONSTERS[b].level)]);
  });

  test("a saved goal naming a monster this app doesn't know is shown as other monsters and counted from the saved progress, so it never looks ready before it is", () => {
    const saved = { kills: 3, acceptedAt: 0, progress: { ladybug: 7, "moon-moth": 3 }, goal: { ladybug: 7, "moon-moth": 5 } };
    expect(questTargetsOf("still-feeling-blue", saved)).toEqual([["ladybug", 7]]);
    expect(questOthers("still-feeling-blue", saved)).toEqual({ got: 3, need: 5 });
    expect(questGoal("still-feeling-blue", saved)).toBe("Beat 7 ladybugs and 5 other monsters in The Plains 2");
    expect(questProgressText("still-feeling-blue", questProgress("still-feeling-blue", saved, {}) ?? {}, saved)).toBe("7 / 7 ladybugs, 3 / 5 other monsters");
    expect(questReady("still-feeling-blue", saved, { ladybug: 9 })).toBe(false);
    expect(questReady("still-feeling-blue", { ...saved, progress: { ladybug: 7, "moon-moth": 5 } })).toBe(true);
    const onlyUnknown = { kills: 0, acceptedAt: 0, goal: { "moon-moth": 5 } };
    expect(questTargetsOf("still-feeling-blue", onlyUnknown)).toEqual([]);
    expect(questOthers("still-feeling-blue", onlyUnknown)).toEqual({ got: 0, need: 5 });
    expect(questGoal("still-feeling-blue", onlyUnknown)).toBe("Beat 5 other monsters in The Plains 2");
    expect(questReady("still-feeling-blue", onlyUnknown)).toBe(false);
    expect(questOthers("still-feeling-blue", { ...onlyUnknown, doneAt: 1 })).toEqual({ got: 5, need: 5 });
    expect(questOthers("still-feeling-blue", undefined)).toBeNull();
    expect(questOthers("still-feeling-blue", { kills: 0, acceptedAt: 0, goal: QUESTS["still-feeling-blue"].goal })).toBeNull();
  });

  test("a save with no goal is measured against the bundled goal, and a finished quest shows its saved goal met", () => {
    const bare = { kills: 4, killsBy: { crab: 3, pig: 1 }, acceptedAt: 0 };
    expect(questTargetsOf("pinch-and-oink", bare)).toEqual(questTargets("pinch-and-oink"));
    expect(questGoal("pinch-and-oink", bare)).toBe(questGoal("pinch-and-oink"));
    expect(questProgress("pinch-and-oink", bare, {})).toEqual({ crab: 3, pig: 1 });
    const finished = { kills: 8, acceptedAt: 0, doneAt: 9, progress: { ladybug: 4, hedgehog: 4 }, goal: { ladybug: 4, hedgehog: 4 } };
    expect(questProgress("still-feeling-blue", finished, {})).toEqual({ ladybug: 4, hedgehog: 4 });
    expect(questReady("still-feeling-blue", finished)).toBe(false);
    expect(questsAfterKills({ "still-feeling-blue": finished }, { ladybug: 5 }, undefined, "plains2", []).quests["still-feeling-blue"]).toBe(finished);
  });

  test("kills of a monster that used to live on a map, from a room older than the move, still count there: toward the quest by the same share, as kills for EXP and for their gear (31 Dec 2026)", () => {
    const quests = { "still-stumped": { kills: 0, acceptedAt: 0 } };
    expect(questsAfterKills(quests, { "red-snail": 3 }, undefined, "plains3", []).quests["still-stumped"]).toMatchObject({ progress: { stump: 3, "leaf-pile": 0, mushroom: 0 } });
    const saved = { level: 8, exp: 0, credit: 30, creditAt: 0, batch: 0 };
    expect(acceptClaim("plains3", saved, { batch: 1, exp: 30, kills: 3, killsBy: { "red-snail": 3 }, spoils: {}, died: false }, 0).killsBy).toEqual({ "red-snail": 3 });
    const desert = { level: 58, exp: 0, credit: 30, creditAt: 0, batch: 0 };
    expect(acceptClaim("desert3", desert, { batch: 1, exp: 500, kills: 1, killsBy: { "sand-worm": 1 }, spoils: {}, gear: { "dragonscale-helmet": 1 }, died: false }, 0)).toMatchObject({ killsBy: { "sand-worm": 1 }, gear: { "dragonscale-helmet": 1 } });
  });

  test("an app that can't see a monster a quest asks for counts its other kills on that map toward it, after the ones it can see", () => {
    const quests = { stumped: { kills: 0, acceptedAt: 0 } };
    const shown = questsAfterKills(quests, { stump: 10 }, undefined, "plains3", ["hedgehog", "leaf-pile"]);
    expect(shown.ready).toEqual(["stumped"]);
    expect(shown.quests.stumped).toMatchObject({ progress: { hedgehog: 6, stump: 2, "leaf-pile": 2 } });
    expect(questsAfterKills({ stumped: questAccepted("stumped", 0, true) }, { stump: 10 }, undefined, "plains3", []).quests.stumped).toMatchObject({ progress: { hedgehog: 0, stump: 2, "leaf-pile": 0 } });
    expect(questsAfterKills(quests, { stump: 10 }, undefined, "plains3").ready).toEqual(["stumped"]);
    expect(questsAfterKills(quests, { stump: 3 }, undefined, "plains3", ["hedgehog"]).quests.stumped).toMatchObject({ progress: { hedgehog: 1, stump: 2, "leaf-pile": 0 } });
  });

  test("quest EXP is a share of the bar at the map's middle level on every map: 90% at Lv. 1 tapering to 35%, 20% more for each follow-up, to the nearest 5, a bump on top of 8 to 53 kills' worth (at most 52) (Daniel, 6 Dec, Q92; 7 Dec: all maps by level; 8 Dec: \"for exp, instead of 30% just do around 20% more than before\"; 15 Dec: \"overall let quests give more exp, and taper off at 35% instead of lower before\", from 72% toward 24% and at most 39 kills' worth)", () => {
    const table: Record<PlainsMap, number[]> = {
      plains1: [95, 95, 95],
      plains2: [190, 210, 210],
      plains3: [470, 560, 599],
      forest1: [1180, 1415, 1695],
      forest2: [1595, 1915, 2300],
      forest3: [2130, 2560, 3070],
      beach1: [1595, 1915, 2300],
      beach2: [1935, 2320, 2785],
      highlands1: [2880, 3455, 4145],
      highlands2: [3815, 4575, 5490],
      highlands3: [4840, 5810, 6970],
      ruins1: [4695, 5635, 6765, 8115],
      ruins2: [6125, 7350, 8815, 10580],
      ruins3: [8050, 9660, 11590, 13910],
      mountains1: [10970, 13165, 15800, 18960],
      mountains2: [14845, 17815, 21375, 25655],
      mountains3: [20955, 25145, 30175, 36210],
      desert1: [29580, 35495, 42595, 51115, 61340],
      desert2: [45515, 54615, 65540, 78645, 94375],
      desert3: [70025, 84035, 100840, 121005, 145210],
      outpost: [],
      caverns1: [29580, 35495, 42595],
      caverns2: [38305, 45970, 55160, 66195, 79435],
      caverns3: [58940, 70730, 84875, 101850, 122220],
      caverns4: [90685, 108825, 130590, 156705, 188050],
      cavecamp: [],
      metro1: [128010, 153615, 184340],
      metro2: [152090, 182510, 219010],
      metro3: [196965, 236355, 283625],
      metro4: [255075, 306085, 367305],
      cloudtop: [196965, 236355, 283625],
      temple: [],
      cellar: [],
      quarry: [],
      terraces1: [9965, 11960, 14350],
      terraces2: [11215, 13460, 16150],
      terraces3: [12620, 15140, 18170],
      terraces4: [15255, 18305, 21965],
      cloudtop2: [214690, 257630, 309155],
      cloudtop3: [255075, 306085, 367305],
    };
    for (const map of PLAINS_MAPS) expect(questsOn(map).map(questExp), map).toEqual(table[map]);
    expect(questBarShare(1)).toBeCloseTo(0.9, 6);
    expect(questBarShare(3)).toBeCloseTo(0.7625, 6);
    expect(questBarShare(8)).toBeCloseTo(0.604, 3);
    expect(questBarShare(19)).toBeCloseTo(0.4875, 3);
    expect(questBarShare(100)).toBeCloseTo(0.381, 3);
    expect(questBarShare(1e9)).toBeCloseTo(0.35, 6);
    for (let level = 2; level <= 100; level++) {
      expect(questBarShare(level), `Lv. ${level}`).toBeLessThan(questBarShare(level - 1));
      expect(questBarShare(level), `Lv. ${level}`).toBeGreaterThan(0.35);
    }
    for (let level = 2; level < 30; level++) expect(expToNext(level) * questBarShare(level), `Lv. ${level}`).toBeGreaterThan(expToNext(level - 1) * questBarShare(level - 1));
    for (const map of HUNTING_MAPS.filter((map) => questLevel(map) < MAX_LEVEL)) {
      const bar = expToNext(questLevel(map));
      const formula = Math.min(bar, Math.max(QUEST_PAID_FLOOR * bar, Math.min((bar / 0.8) * questBarShare(questLevel(map)), 52 * questKillExp(map))));
      expect(Math.abs(questExp(questsOn(map)[0]) - formula), map).toBeLessThanOrEqual(3);
      expect(questExp(questsOn(map)[0]) / questKillExp(map), map).toBeGreaterThan(8);
    }
    expect(questLevel("plains1")).toBe(2);
    expect(questLevel("forest1")).toBe(10);
    expect(questLevel("forest2")).toBe(13);
    // The branches beside the road: The Highlands 3, the Beach, The Caverns beside The Desert, and The Blossom Terraces beside The Ruins 3 and The Mountains.
    const mainRoad = HUNTING_MAPS.filter((map) => map !== "highlands3" && !map.startsWith("beach") && !map.startsWith("cloudtop") && !map.startsWith("caverns") && !map.startsWith("terraces"));
    const firsts = mainRoad.map((map) => questExp(questsOn(map)[0]));
    for (let i = 1; i < firsts.length; i++) expect(firsts[i], mainRoad[i]).toBeGreaterThan(firsts[i - 1]);
    expect(questExp("pinch-and-oink")).toBeGreaterThan(questExp("into-the-woods"));
    expect(questExp("pretty-in-pink")).toBeGreaterThan(questExp("pinch-and-oink"));
    for (const id of QUEST_IDS) expect(questExp(id)).toBeGreaterThan(0);
  });

  test("what a quest really pays of the bar at its map's middle level: a first quest at least 35% on every map, and no quest more than one bar (Daniel, 15 Dec: \"taper off at 35%\"; Fable on #974: the kill cap paid The Desert 3 21% and Snail trouble 105%)", () => {
    expect(QUEST_PAID_FLOOR).toBe(0.35);
    const paid = (id: QuestId) => questExp(id) / expToNext(questLevel(QUESTS[id].map));
    for (const map of HUNTING_MAPS) {
      const here = questsOn(map);
      expect(paid(here[0]), map).toBeGreaterThanOrEqual(0.35 - 0.0001);
      for (const id of here) expect(paid(id), id).toBeLessThanOrEqual(1);
    }
    // The floor holds the top maps: every first quest from The Mountains 3 up is 35% of its bar, to the nearest 5.
    for (const map of ["mountains3", "desert1", "desert2", "desert3", "caverns1", "caverns2", "caverns3", "caverns4", "metro1"] as const) expect(paid(questsOn(map)[0]), map).toBeCloseTo(0.35, 3);
    // The one-bar cap holds The Plains 1 to 3 only: Snail trouble pays one bar, not 105%.
    expect(QUEST_IDS.filter((id) => paid(id) === 1)).toEqual(["snail-trouble", "more-snail-trouble", "still-feeling-blue", "snail-season", "deep-blue", "stumped-for-good"]);
  });

  test("a follow-up opens only once its first quest is claimed, not merely ready", () => {
    expect(questOpen("snail-trouble", {})).toBe(true);
    expect(questOpen("more-snail-trouble", {})).toBe(false);
    expect(questOpen("more-snail-trouble", { "snail-trouble": { kills: 3, acceptedAt: 1 } })).toBe(false);
    expect(questOpen("more-snail-trouble", { "snail-trouble": { kills: 12, acceptedAt: 1 } })).toBe(false);
    expect(questOpen("more-snail-trouble", { "snail-trouble": { kills: 12, acceptedAt: 1, doneAt: 2 } })).toBe(true);
  });

  test("a signpost's mark is gold until accepted, grey in progress, ready at the goal, gold for the follow-up, then gone", () => {
    expect(questMark({}, "plains1")).toBe("gold");
    expect(questMark({ "snail-trouble": { kills: 3, acceptedAt: 1 } }, "plains1")).toBe("grey");
    expect(questMark({ "snail-trouble": { kills: 12, acceptedAt: 1 } }, "plains1")).toBe("ready");
    expect(questMark({ "snail-trouble": { kills: 10, acceptedAt: 1, progress: { "green-snail": 7, sprout: 3, "blue-snail": 0 } } }, "plains1", { "blue-snail": 2 })).toBe("ready");
    expect(questMark({ "snail-trouble": { kills: 12, acceptedAt: 1, doneAt: 2 } }, "plains1")).toBe("gold");
    const both = { "snail-trouble": { kills: 12, acceptedAt: 1, doneAt: 2 }, "more-snail-trouble": { kills: 5, acceptedAt: 3 } };
    expect(questMark(both, "plains1")).toBe("grey");
    expect(questMark({ ...both, "more-snail-trouble": { kills: 24, acceptedAt: 3 } }, "plains1")).toBe("ready");
    const two = { ...both, "more-snail-trouble": { kills: 24, acceptedAt: 3, doneAt: 4 } };
    expect(questMark(two, "plains1")).toBe("gold");
    expect(questMark({ ...two, "snail-season": { kills: 40, acceptedAt: 5, doneAt: 6 } }, "plains1")).toBeNull();
    expect(questMark(both, "plains2")).toBe("gold");
  });

  test("atSignpost checks reach to that map's signpost", () => {
    const sign = PLAINS.plains1.signpost;
    expect(sign).toBeDefined();
    if (!sign) return;
    expect(atSignpost("plains1", sign)).toBe(true);
    expect(atSignpost("plains1", { x: sign.x + SIGNPOST_REACH, z: sign.z })).toBe(true);
    expect(atSignpost("plains1", { x: sign.x + SIGNPOST_REACH + 0.05, z: sign.z })).toBe(false);
    expect(atSignpost("plains1", PLAINS.plains1.start)).toBe(false);
  });
});

describe("The Plains 2 and 3", () => {
  test("monsters have the agreed numbers, and spoils sell for 1 coin on maps under Lv. 30 and 2 from there (Daniel, 10 Dec: \"everything up to lvl 30 area should be 1 coin drops and from lvl 30 to 60 it should be 2 coins\")", () => {
    // The HP as agreed; MONSTERS grows it with the 17 Dec curve (`monsterHp`).
    expect(MONSTERS_BEFORE["blue-snail"]).toMatchObject({ level: 3, hp: 45, touch: { min: 11, max: 13 }, exp: 6 });
    expect(MONSTERS_BEFORE["red-snail"]).toMatchObject({ level: 5, hp: 70, touch: { min: 15, max: 18 }, exp: 9 });
    expect(MONSTERS_BEFORE.stump).toMatchObject({ level: 7, hp: 110, touch: { min: 20, max: 24 }, exp: 13 });
    expect(MONSTERS.stump.chaseSpeed).toBeLessThan(MONSTERS["green-snail"].chaseSpeed);
    for (const id of ["green-snail-shell", "blue-snail-shell", "red-snail-shell", "tree-branch"] as const) expect(spoilPrice(id)).toBe(1);
    for (const spec of Object.values(MONSTERS)) expect(Object.hasOwn(SPOILS, spec.spoil.id)).toBe(true);
    for (const map of PLAINS_MAPS) for (const kind of PLAINS[map].monsters) expect(spoilPrice(MONSTERS[kind].spoil.id), `${map} ${kind}`).toBeGreaterThanOrEqual(PLAINS[map].recommended[0] < 30 ? 1 : 2);
  });

  test("each map's monsters and recommended levels", () => {
    expect(PLAINS.plains2).toMatchObject({ recommended: [3, 6] });
    expect(new Set(PLAINS.plains2.monsters)).toEqual(new Set(["blue-snail", "ladybug", "red-snail", "hedgehog"]));
    expect(PLAINS.plains3).toMatchObject({ recommended: [6, 9] });
    expect(new Set(PLAINS.plains3.monsters)).toEqual(new Set(["stump", "leaf-pile", "hedgehog", "mushroom"]));
    expect(recommendedLabel("plains2")).toBe("Lv. 3-6");
    expect(isPlainsMap("plains3")).toBe(true);
  });

  test("edge portals join the maps both ways, and each map's signpost, near where you arrive, has that map's own quests", () => {
    expect(PLAINS.plains1.portals.map((p) => p.to)).toEqual(["garden", "plains2"]);
    expect(PLAINS.plains2.portals.map((p) => p.to)).toEqual(["plains1", "plains3"]);
    for (const map of HUNTING_MAPS) {
      const sign = PLAINS[map].signpost;
      expect(sign?.quests).toBe(map);
      expect(sign && Math.hypot(sign.x - PLAINS[map].start.x, sign.z - PLAINS[map].start.z)).toBeLessThan(3.5);
    }
  });

  test("you arrive beside the portal you came through, not on it", () => {
    const back = arrivalSpot("plains2", "plains3");
    const portal = PLAINS.plains2.portals.find((p) => p.to === "plains3") ?? { x: Infinity, z: Infinity };
    const gap = Math.hypot(back.x - portal.x, back.z - portal.z);
    expect(gap).toBeGreaterThan(1);
    expect(gap).toBeLessThan(2.5);
    expect(arrivalSpot("plains2", "garden")).toEqual(PLAINS.plains2.start);
    expect(arrivalSpot("plains1", undefined)).toEqual(PLAINS.plains1.start);
  });

  test("a kill in The Plains 2 counts by kind, and Convex keeps only kinds that live in that map", () => {
    const events: FieldEvent[] = [
      { kind: "kill", monster: 1, monsterKind: "blue-snail", x: 0, z: 0, exp: { me: 4 } },
      { kind: "kill", monster: 2, monsterKind: "red-snail", x: 0, z: 0, exp: { me: 7 } },
      { kind: "kill", monster: 3, monsterKind: "blue-snail", x: 0, z: 0, exp: { me: 4 } },
    ];
    expect(pendingAfter(NOTHING_PENDING, events, "me")).toMatchObject({ kills: 3, exp: 15, killsBy: { "blue-snail": 2, "red-snail": 1 } });
    const saved = { level: 3, exp: 0, credit: 40, creditAt: T0, batch: 0 };
    const after = acceptClaim("plains2", saved, { batch: 1, exp: 15, kills: 3, killsBy: { "blue-snail": 2, "red-snail": 5, stump: 1 }, spoils: {}, died: false }, T0);
    expect(after.killsBy).toEqual({ "blue-snail": 2, "red-snail": 1 });
    expect(after.gained).toBe(15);
    expect(acceptClaim("plains2", saved, { batch: 1, exp: 15, kills: 3, spoils: {}, died: false }, T0).killsBy).toEqual({});
    expect(acceptClaim("plains1", saved, { batch: 1, exp: 4, kills: 2, spoils: {}, died: false }, T0).killsBy).toEqual({});
    expect(acceptClaim("plains1", saved, { batch: 1, exp: 4, kills: 2, killsBy: { "green-snail": 1, sprout: 1 }, spoils: {}, died: false }, T0).killsBy).toEqual({ "green-snail": 1, sprout: 1 });
  });

  test("a map's EXP cap follows its own monsters, and only gear near its monsters' levels drops", () => {
    const saved = { level: 1, exp: 0, credit: 60, creditAt: T0, batch: 0 };
    // The best kill of each map: The Plains 1's is its mini boss.
    expect(acceptClaim("plains1", saved, { batch: 1, exp: 100, kills: 2, spoils: {}, died: false }, T0).gained).toBe(2 * MONSTERS["big-green-snail"].exp);
    // The Plains 3's best kill is its Giant Snail (20).
    expect(acceptClaim("plains3", saved, { batch: 1, exp: 1000, kills: 2, spoils: {}, died: false }, T0).gained).toBe(2 * MONSTERS[GIANT_SNAIL_KIND].exp);
    expect(acceptClaim("plains2", saved, { batch: 1, exp: 8, kills: 2, spoils: {}, gear: { "steel-sword": 1, "iron-sword": 1 }, died: false }, T0).gear).toEqual({ "steel-sword": 1, "iron-sword": 1 });
    expect(acceptClaim("plains1", saved, { batch: 1, exp: 8, kills: 2, spoils: {}, gear: { "bronze-sword": 1, "steel-sword": 1 }, died: false }, T0).gear).toEqual({ "bronze-sword": 1 });
  });

  test("a Plains 3 kill drops gear from the stump's level window", () => {
    const field = newField("plains3", T0, 3);
    addFighter(field, newFighter("me", { level: 7, exp: 0 }, { x: 0, z: 0 }, T0));
    only(field, { x: 0, z: 1 }, { kind: "stump", hp: 1 });
    Object.assign(field.fighters.me, { heading: 0 });
    let drops: FieldEvent[] = [];
    for (let i = 0; i < 6000 && drops.length === 0; i++) {
      const copy = structuredClone(field);
      copy.seed = i;
      copy.fighters.me.input.attack = true;
      drops = ofKind(run(copy, HIT_AT_MS + STEP_MS), "gear");
    }
    expect(drops[0]).toMatchObject({ kind: "gear", to: "me" });
    expect(gearDropsAt(MONSTERS.stump.level, undefined)).toContain((drops[0] as Extract<FieldEvent, { kind: "gear" }>).item);
  });
});

describe("one walking step", () => {
  test("follows the stick at walking speed, stays on the map, and ignores a stick inside the dead zone", () => {
    expect(walkStep({ x: 0, z: 0 }, { x: 0.05, z: 0 }, 0.05, "plains1")).toBeNull();
    expect(walkStep({ x: 0, z: 0 }, { x: 1, z: 0 }, 1, "plains1")?.x).toBeCloseTo(WALK_SPEED);
    expect(walkStep({ x: 0, z: 0 }, { x: 0, z: 1 }, 1000, "plains1")?.z).toBeLessThan(1000);
  });
});

describe("potions", () => {
  const withPotions = (red: number) => {
    const field = newField("plains1", T0, 7);
    addFighter(field, newFighter("me", { level: 1, exp: 0 }, { x: 0, z: 0 }, T0, undefined, { "red-potion": red }));
    only(field, { x: 10, z: 8 });
    return { field, me: field.fighters.me };
  };

  test("a red potion heals 30 HP, never past your most, and counts down", () => {
    const { field, me } = withPotions(3);
    me.hp = 5;
    askDrink(field, "me", "red-potion");
    expect(ofKind(run(field, STEP_MS), "drink")).toEqual([{ kind: "drink", fighter: "me", potion: "red-potion", healed: 30, left: 2 }]);
    expect(me.hp).toBe(35);
    run(field, DRINK_GAP_MS);
    askDrink(field, "me", "red-potion");
    expect(ofKind(run(field, STEP_MS), "drink")).toEqual([{ kind: "drink", fighter: "me", potion: "red-potion", healed: maxHp(1) - 35, left: 1 }]);
    expect(me.hp).toBe(maxHp(1));
    expect(me.potions).toEqual({ "red-potion": 1 });
  });

  test("half a second between drinks, and none at full HP, when dead or with none left", () => {
    const { field, me } = withPotions(1);
    askDrink(field, "me", "red-potion");
    expect(ofKind(run(field, STEP_MS), "drink")).toHaveLength(0);
    me.hp = 1;
    askDrink(field, "me", "red-potion");
    expect(ofKind(run(field, STEP_MS), "drink")).toHaveLength(1);
    me.hp = 1;
    askDrink(field, "me", "red-potion");
    expect(ofKind(run(field, STEP_MS), "drink")).toHaveLength(0);
    run(field, DRINK_GAP_MS);
    askDrink(field, "me", "red-potion");
    expect(ofKind(run(field, STEP_MS), "drink")).toHaveLength(0);
    expect(me.hp).toBe(1);
    const other = withPotions(5);
    other.me.hp = 0;
    other.me.dead = true;
    askDrink(other.field, "me", "red-potion");
    expect(ofKind(run(other.field, STEP_MS), "drink")).toHaveLength(0);
  });

  test("a greater potion heals 75 and a mega potion 150, never past your most, each counting down its own kind", () => {
    const field = newField("plains1", T0, 7);
    addFighter(field, newFighter("me", { level: 20, exp: 0 }, { x: 0, z: 0 }, T0, undefined, { "greater-potion": 4, "mega-potion": 2 }));
    only(field, { x: 10, z: 8 });
    const me = field.fighters.me;
    me.hp = 40;
    askDrink(field, "me", "greater-potion");
    expect(ofKind(run(field, STEP_MS), "drink")).toEqual([{ kind: "drink", fighter: "me", potion: "greater-potion", healed: 75, left: 3 }]);
    expect(me.hp).toBe(115);
    run(field, DRINK_GAP_MS);
    me.hp = maxHp(20) - 80;
    askDrink(field, "me", "mega-potion");
    expect(ofKind(run(field, STEP_MS), "drink")).toEqual([{ kind: "drink", fighter: "me", potion: "mega-potion", healed: 80, left: 1 }]);
    expect(me.hp).toBe(maxHp(20));
    expect(me.potions).toEqual({ "greater-potion": 3, "mega-potion": 1 });
  });

  test("the half second between drinks holds across kinds", () => {
    const field = newField("plains1", T0, 7);
    addFighter(field, newFighter("me", { level: 20, exp: 0 }, { x: 0, z: 0 }, T0, undefined, { "red-potion": 2, "mega-potion": 2 }));
    only(field, { x: 10, z: 8 });
    const me = field.fighters.me;
    me.hp = 10;
    askDrink(field, "me", "red-potion");
    expect(ofKind(run(field, STEP_MS), "drink")).toHaveLength(1);
    askDrink(field, "me", "mega-potion");
    expect(ofKind(run(field, STEP_MS), "drink")).toHaveLength(0);
    expect(me.hp).toBe(40);
    expect(me.potions).toEqual({ "red-potion": 1, "mega-potion": 2 });
    run(field, DRINK_GAP_MS);
    askDrink(field, "me", "mega-potion");
    expect(ofKind(run(field, STEP_MS), "drink")).toEqual([{ kind: "drink", fighter: "me", potion: "mega-potion", healed: 150, left: 1 }]);
  });

  test("a blue potion does nothing until there is MP", () => {
    const field = newField("plains1", T0, 7);
    addFighter(field, newFighter("me", { level: 1, exp: 0 }, { x: 0, z: 0 }, T0, undefined, { "blue-potion": 4 }));
    field.fighters.me.hp = 1;
    askDrink(field, "me", "blue-potion");
    expect(ofKind(run(field, STEP_MS), "drink")).toHaveLength(0);
  });

  test("drinking keeps you walking", () => {
    const { field, me } = withPotions(2);
    me.hp = 10;
    steer(field, "me", { stick: { x: 1, z: 0 } });
    askDrink(field, "me", "red-potion");
    run(field, 500);
    expect(me.hp).toBe(40);
    expect(me.x).toBeGreaterThan(0.5);
  });

  test("potions drunk go in the next save, and alone they wait for the checkpoint", () => {
    const drank = pendingAfter(NOTHING_PENDING, [{ kind: "drink", fighter: "me", potion: "red-potion", healed: 50, left: 4 }, { kind: "drink", fighter: "b", potion: "red-potion", healed: 50, left: 4 }], "me");
    expect(drank.potions).toEqual({ "red-potion": 1 });
    const mixed = pendingAfter(drank, [{ kind: "drink", fighter: "me", potion: "greater-potion", healed: 75, left: 3 }, { kind: "drink", fighter: "me", potion: "mega-potion", healed: 150, left: 1 }, { kind: "drink", fighter: "me", potion: "greater-potion", healed: 75, left: 2 }], "me");
    expect(mixed.potions).toEqual({ "red-potion": 1, "greater-potion": 2, "mega-potion": 1 });
    expect(saveDue(drank, T0, T0 + CHECKPOINT_MS - 1)).toBe(false);
    expect(saveDue({ ...drank, kills: 1, gear: { "iron-sword": 1 } }, T0, T0 + 1)).toBe(true);
    expect(saveDue(drank, T0, T0 + CHECKPOINT_MS)).toBe(true);
  });

  test("Convex keeps only known potions, as whole counts", () => {
    const saved = { level: 1, exp: 0, credit: 100, creditAt: T0, batch: 0 };
    const after = acceptClaim("plains1", saved, { batch: 1, exp: 0, kills: 0, spoils: {}, potions: JSON.parse('{"red-potion":2.7,"gold-potion":3}') as Potions, died: false }, T0);
    expect(after.potions).toEqual({ "red-potion": 2 });
  });
});

describe("The Forest 1", () => {
  test("the mushroom and the slime have the agreed numbers, and their spoils sell for 1 coin", () => {
    expect(MONSTERS_BEFORE.mushroom).toMatchObject({ level: 9, hp: 180, touch: { min: 24, max: 28 }, exp: 20, gait: "hop" });
    expect(MONSTERS_BEFORE.slime).toMatchObject({ level: 11, hp: 220, touch: { min: 29, max: 34 }, exp: 28, gait: "hop" });
    expect(spoilPrice("mushroom-cap")).toBe(1);
    expect(spoilPrice("slime-gel")).toBe(1);
    expect(SPOILS["mushroom-cap"].name).toBe("Mushroom cap");
  });

  test("it is reached from The Plains 3's far portal, leads on to The Forest 2 and The Beach 1, and recommends Lv. 9-12", () => {
    expect(PLAINS.plains3.portals.map((p) => p.to)).toEqual(["plains2", "forest1"]);
    expect(PLAINS.forest1.portals.map((p) => p.to)).toEqual(["plains3", "forest2", "beach1"]);
    expect(PLAINS.forest1).toMatchObject({ title: "The Forest 1", recommended: [9, 12] });
    expect(new Set(PLAINS.forest1.monsters)).toEqual(new Set(["mushroom", "slime", "pinecone", "horned-mushroom"]));
    expect(PLAINS.forest1.signpost?.quests).toBe("forest1");
    expect(isPlainsMap("forest1")).toBe(true);
  });

  test("each monster is two levels above the last, green snail to slime (Daniel, 5 Dec: the stump-to-mushroom gap was too much)", () => {
    const kinds = ["green-snail", "blue-snail", "red-snail", "stump", "mushroom", "slime"] as const;
    const line = kinds.map((kind) => MONSTERS[kind]);
    expect(line.map((m) => m.level)).toEqual([1, 3, 5, 7, 9, 11]);
    for (let i = 1; i < line.length; i++) {
      expect(line[i].hp).toBeGreaterThan(line[i - 1].hp);
      expect(line[i].touch.min).toBeGreaterThan(line[i - 1].touch.max - 5);
      expect(line[i].exp).toBeGreaterThan(line[i - 1].exp);
      // The agreed step; the 17 Dec curve grows each by its level's hit, which rises 5% a level from Lv. 1.
      expect(MONSTERS_BEFORE[kinds[i]].hp / MONSTERS_BEFORE[kinds[i - 1]].hp).toBeLessThan(2);
    }
  });

  test("a fair next step at Lv. 10: a slime one level above touches you as hard as its table says, with the 15% every monster has", () => {
    const me = { id: "me", level: 10, hp: maxHp(10) };
    expect(touchRoll(me, { id: 1, kind: "slime" })).toBeGreaterThanOrEqual(Math.round(29 * MONSTER_STRENGTH));
    expect(touchRoll(me, { id: 1, kind: "slime" })).toBeLessThanOrEqual(Math.round(34 * MONSTER_STRENGTH));
  });

  test("a mushroom hops: it moves only in the air, as far on average as gliding, and lands", () => {
    const paces = Array.from({ length: 900 }, (_, t) => gaitPace("mushroom", 4, t));
    expect(paces.some((pace) => pace === 0)).toBe(true);
    expect(paces.reduce((a, b) => a + b, 0) / paces.length).toBeCloseTo(1, 1);
    expect(gaitPace("green-snail", 4, 123)).toBe(1);
    expect(gaitPace("blue-slime", 4, 123)).toBe(1);
    const lifts = Array.from({ length: 900 }, (_, t) => gaitLift("mushroom", 4, t));
    expect(Math.max(...lifts)).toBeGreaterThan(0.99);
    expect(lifts.filter((lift) => lift === 0).length).toBeGreaterThan(300);
    expect(gaitLift("mushroom", 4, -50)).toBeGreaterThanOrEqual(0);
  });

  test("a slime hops like a mushroom, at a mushroom's speed (Daniel, 7 Dec)", () => {
    for (let t = 0; t < 900; t += 7) {
      expect(gaitPace("slime", 4, t)).toBe(gaitPace("mushroom", 4, t));
      expect(gaitLift("slime", 4, t)).toBe(gaitLift("mushroom", 4, t));
    }
    expect(MONSTERS.slime.wanderSpeed).toBe(MONSTERS.mushroom.wanderSpeed);
    expect(MONSTERS.slime.chaseSpeed).toBe(MONSTERS.mushroom.chaseSpeed);
    expect(MONSTERS.mushroom.chaseSpeed).toBeLessThan(MONSTERS["red-snail"].chaseSpeed);
  });

  test("a blue slime bounces in place and a snail doesn't", () => {
    const lifts = Array.from({ length: 640 }, (_, t) => gaitLift("blue-slime", 2, t));
    expect(Math.max(...lifts)).toBeGreaterThan(0.99);
    expect(Math.min(...lifts)).toBeLessThan(0.01);
    expect(gaitLift("stump", 2, 300)).toBe(0);
  });

  test("a monkey leaps: longer, higher hops with a rest between, as far on average; a snake slithers along the ground", () => {
    const paces = Array.from({ length: 1200 }, (_, t) => gaitPace("monkey", 3, t));
    expect(paces.some((pace) => pace === 0)).toBe(true);
    expect(paces.reduce((a, b) => a + b, 0) / paces.length).toBeCloseTo(1, 1);
    const lifts = Array.from({ length: 1200 }, (_, t) => gaitLift("monkey", 3, t));
    expect(Math.max(...lifts)).toBeGreaterThan(1.3);
    expect(lifts.filter((lift) => lift === 0).length).toBeGreaterThan(500);
    expect(gaitPace("snake", 3, 123)).toBe(1);
    expect(gaitLift("snake", 3, 123)).toBe(0);
  });

  test("a chasing mushroom stops between hops and still catches up", () => {
    const field = newField("forest1", T0, 3);
    addFighter(field, newFighter("me", { level: 10, exp: 0 }, { x: 0, z: 0 }, T0));
    const shroom = only(field, { x: 0, z: 5 }, { kind: "mushroom", hp: MONSTERS.mushroom.hp, chasing: "me" });
    const seen: number[] = [];
    for (let i = 0; i < 40; i++) {
      run(field, STEP_MS);
      seen.push(shroom.z);
    }
    const still = seen.filter((z, i) => i > 0 && z === seen[i - 1]).length;
    expect(still).toBeGreaterThan(5);
    expect(shroom.z).toBeLessThan(5 - 1);
  });

  test("a slime does not split when it dies", () => {
    const field = newField("forest1", T0, 3);
    addFighter(field, newFighter("me", { level: 15, exp: 0 }, { x: 0, z: 0 }, T0));
    only(field, { x: 0, z: 1 }, { kind: "slime", hp: 1 });
    Object.assign(field.fighters.me, { heading: 0 });
    for (let i = 0; i < 400; i++) {
      const copy = structuredClone(field);
      copy.seed = i;
      copy.fighters.me.input.attack = true;
      const events = run(copy, HIT_AT_MS + STEP_MS);
      expect(ofKind(events, "kill")).toHaveLength(1);
      expect(copy.monsters.filter((m) => m.kind === "slime")).toHaveLength(0);
    }
  });

  test("the forest's claim caps EXP at its best kill, the Big Slime's, and refuses gear far from its levels", () => {
    const saved = { level: 10, exp: 0, credit: 20, creditAt: T0, batch: 0 };
    const after = acceptClaim("forest1", saved, { batch: 1, exp: 999, kills: 3, killsBy: { mushroom: 2, slime: 1 }, spoils: { "mushroom-cap": 1 }, gear: { "runed-plate": 1 }, died: false }, T0);
    // #785's old-room ceiling (slimes 30) is gone: rooms on main before the levelling review already gave 22.
    expect(after.gained).toBe(3 * MONSTERS["big-slime"].exp);
    expect(acceptClaim("forest1", saved, { batch: 1, exp: 84, kills: 3, killsBy: { slime: 3 }, spoils: {}, died: false }, T0).gained).toBe(84);
    expect(after.gear).toEqual({});
    expect(after.killsBy).toEqual({ mushroom: 2, slime: 1 });
    expect(after.spoils).toEqual({ "mushroom-cap": 1 });
  });

  test("a three-kind quest counts each kind to its own goal, and becomes ready when all are met", () => {
    expect(questGoal("into-the-woods")).toBe("Beat 9 mushrooms, 3 pinecones and 3 slimes in The Forest 1");
    expect(questCount("into-the-woods")).toBe(15);
    expect(QUESTS["into-the-woods"].coins).toBe(0);
    expect(QUESTS["deeper-into-the-woods"]).toMatchObject({ goal: { pinecone: 7, slime: 17, "horned-mushroom": 6 }, coins: 0 });
    const started = { "into-the-woods": questAccepted("into-the-woods", 1, true) };
    const some = questsAfterKills(started, { mushroom: 14, slime: 2, "green-snail": 3 }, undefined, "forest1", []);
    expect(some).toEqual({ quests: { "into-the-woods": { kills: 11, killsBy: { mushroom: 7, slime: 4 }, acceptedAt: 1, progress: { mushroom: 9, pinecone: 0, slime: 2 }, goal: QUESTS["into-the-woods"].goal } }, ready: [] });
    expect(questsAfterKills(some.quests, { mushroom: 3 }, undefined, "forest1", []).quests["into-the-woods"]).toEqual(some.quests["into-the-woods"]);
    const reached = questsAfterKills(some.quests, { slime: 4, pinecone: 3 }, undefined, "forest1", []);
    expect(reached.ready).toEqual(["into-the-woods"]);
    expect(reached.quests["into-the-woods"]).toEqual({ kills: 15, killsBy: { mushroom: 10, slime: 5 }, acceptedAt: 1, progress: { mushroom: 9, pinecone: 3, slime: 3 }, goal: QUESTS["into-the-woods"].goal });
    expect(questReady("into-the-woods", reached.quests["into-the-woods"])).toBe(true);
    expect(questsAfterKills(reached.quests, { mushroom: 5, slime: 5 })).toEqual({ quests: reached.quests, ready: [] });
  });

  test("quest progress adds kills not yet saved, per kind, and reads as one line", () => {
    expect(questProgress("into-the-woods", undefined, {})).toBeNull();
    const going = { kills: 7, acceptedAt: 1, progress: { mushroom: 6, pinecone: 0, slime: 1 } };
    const progress = questProgress("into-the-woods", going, { mushroom: 9, slime: 1 });
    expect(progress).toEqual({ mushroom: 9, pinecone: 0, slime: 2 });
    expect(progressTotal(progress ?? {})).toBe(11);
    expect(questProgressText("into-the-woods", progress ?? {})).toBe("9 / 9 mushrooms, 0 / 3 pinecones, 2 / 3 slimes");
    expect(questProgress("into-the-woods", { kills: 0, acceptedAt: 1 }, {})).toEqual({ mushroom: 0, pinecone: 0, slime: 0 });
    expect(questProgress("into-the-woods", { ...going, doneAt: 2 }, {})).toEqual({ mushroom: 9, pinecone: 3, slime: 3 });
    expect(questProgress("pinch-and-oink", { kills: 4, killsBy: { crab: 4, pig: 0 }, acceptedAt: 1 }, { crab: 2, mushroom: 5 })).toEqual({ crab: 6, pig: 0 });
    expect(questProgressText("pinch-and-oink", { crab: 6 })).toBe("6 / 10 crabs, 0 / 5 pigs");
    expect(questProgressText("snail-trouble", {})).toBe("0 / 7 green snails, 0 / 3 sprouts, 0 / 2 blue snails");
  });

  test("the signpost by The Plains 3's far portal shows a gold mark for the forest quests until accepted", () => {
    expect(questMark({}, "forest1")).toBe("gold");
    expect(questMark({ "into-the-woods": { kills: 1, acceptedAt: 1 } }, "forest1")).toBe("grey");
    expect(questOpen("deeper-into-the-woods", {})).toBe(false);
  });
});

describe("teleporting from the World map (Daniel, 4 Dec)", () => {
  test("is refused for 6 s after a snail last hurt you, and to the defeated", () => {
    expect(mayTeleport({ dead: false, hurtAt: null }, 0)).toBe(true);
    expect(mayTeleport({ dead: false, hurtAt: 10_000 }, 10_000 + TELEPORT_CALM_MS - 1)).toBe(false);
    expect(mayTeleport({ dead: false, hurtAt: 10_000 }, 10_000 + TELEPORT_CALM_MS)).toBe(true);
    expect(mayTeleport({ dead: true, hurtAt: null }, 0)).toBe(false);
  });
});

describe("Pierce shields you from bumps", () => {
  const bumped = (setup: (me: ReturnType<typeof newFighter>, now: number) => void) => {
    const field = newField("plains1", T0, 7);
    addFighter(field, newFighter("me", { level: 1, exp: 0 }, { x: 0, z: 0 }, T0));
    const me = field.fighters.me;
    Object.assign(me, { hp: 50, guardUntil: field.now, push: null });
    setup(me, field.now);
    only(field, { x: 0, z: 0.3 }, { hp: 999 });
    return ofKind(run(field, STEP_MS), "hurt");
  };

  test("lunging, a snail's touch does nothing; charging, after the lunge and dashing, it hurts as usual", () => {
    expect(bumped(() => undefined).length).toBeGreaterThan(0);
    expect(bumped((me, now) => { me.charging = now; }).length).toBeGreaterThan(0);
    expect(bumped((me, now) => { me.cast = { skill: "pierce", at: now, heading: 0, level: 1, landed: true }; })).toEqual([]);
    expect(bumped((me, now) => { me.cast = { skill: "pierce", at: now - PIERCE_MS - STEP_MS, heading: 0, level: 1, landed: true }; }).length).toBeGreaterThan(0);
    expect(bumped((me, now) => { me.cast = { skill: "dash", at: now, heading: 0, level: 1, landed: true }; }).length).toBeGreaterThan(0);
  });
});

test("every signpost offers as many quests as levels its area spans, never under three, each after the one before, bigger and better paid (Daniel, 5 Dec: \"have 3 quests per sign post\"; 15 Dec: \"for areas that span 4 levels, like ruins, have 4 quests / for areas that span 5 levels, have 5 quests\")", () => {
  const counts: Record<string, number> = {};
  for (const map of HUNTING_MAPS) {
    const [low, high] = PLAINS[map].recommended;
    const here = QUEST_IDS.filter((id) => QUESTS[id].map === map);
    counts[map] = here.length;
    expect(high, map).not.toBeNull();
    expect(here, `${map} spans Lv. ${low}-${high}`).toHaveLength(Math.max(3, (high ?? low) - low));
    expect(questBefore(here[0])).toBeNull();
    for (let step = 1; step < here.length; step++) {
      const [before, id] = [here[step - 1], here[step]];
      expect(questBefore(id), id).toBe(before);
      if (step >= 2) expect(questCount(id), id).toBeGreaterThan(questCount(before));
      expect(QUESTS[id].coins, id).toBeGreaterThanOrEqual(QUESTS[before].coins);
      // The one-bar cap makes some of The Plains' follow-ups pay the same as the quest before.
      expect(questExp(id), id).toBeGreaterThanOrEqual(questExp(before));
      for (const [kind] of questTargets(id)) expect(PLAINS[map].monsters, id).toContain(kind);
    }
  }
  // The Ruins and The Mountains span 4 levels each, The Desert and The Caverns 2 to 4 five; the rest keep three.
  expect(counts).toEqual({
    plains1: 3, plains2: 3, plains3: 3, forest1: 3, forest2: 3, forest3: 3, beach1: 3, beach2: 3, highlands1: 3, highlands2: 3, highlands3: 3,
    ruins1: 4, ruins2: 4, ruins3: 4, mountains1: 4, mountains2: 4, mountains3: 4, desert1: 5, desert2: 5, desert3: 5,
    caverns1: 3, caverns2: 5, caverns3: 5, caverns4: 5, metro1: 3, metro2: 3, metro3: 3, metro4: 3, cloudtop: 3, terraces1: 3, terraces2: 3, terraces3: 3, terraces4: 3, cloudtop2: 3, cloudtop3: 3,
  });
});

test("a quest after the third earns at least what the third does per kill, so a fourth and fifth never slow a level down (15 Dec; Fable on #974: 0.96 passed the old 0.95)", () => {
  for (const map of HUNTING_MAPS) {
    const here = questsOn(map);
    const perKill = (id: QuestId) => questExp(id) / questCount(id);
    for (const id of here.slice(3)) {
      expect(perKill(id), id).toBeGreaterThanOrEqual(perKill(here[2]));
      expect(perKill(id) / perKill(here[2]), id).toBeLessThan(1.1);
    }
  }
});

test("the room's kill says where the lethal hit's knockback ends, and the snail is gone at once", () => {
  const field = newField("plains1", T0, 7);
  addFighter(field, newFighter("me", { level: 1, exp: 0 }, { x: 0, z: 0 }, T0));
  only(field, { x: 0, z: 1 }, { hp: 1 });
  field.fighters.me.input.attack = true;
  const [kill] = ofKind(run(field, 2 * SWING_MS), "kill");
  expect(kill.to).toBeDefined();
  expect(Math.hypot((kill.to?.x ?? 0) - kill.x, (kill.to?.z ?? 0) - kill.z)).toBeGreaterThan(0.1);
  expect(kill.wait).toBeGreaterThanOrEqual(0);
  expect(field.monsters.some((m) => m.id === kill.monster)).toBe(false);
});

test("a late report of a bump during Pierce's lunge does no damage either, though the same report outside one does", () => {
  const lateReport = (lunged: boolean) => {
    const field = newField("plains1", T0, 7);
    addFighter(field, newFighter("me", { level: 1, exp: 0 }, { x: 0, z: 0 }, T0));
    const me = field.fighters.me;
    me.reportsTouch = true;
    const snail = only(field, { x: 0, z: 0.3 }, { hp: 999 });
    Object.assign(me, { hp: 50, guardUntil: field.now + 10_000, push: null, lungedAt: lunged ? field.now : null });
    run(field, PIERCE_MS - 60);
    Object.assign(me, { x: 5, z: 5, guardUntil: field.now, reported: snail.id, rewind: 0 });
    return ofKind(run(field, STEP_MS), "hurt");
  };
  expect(lateReport(false).length).toBeGreaterThan(0);
  expect(lateReport(true)).toEqual([]);
});

test("a late report of a bump during Trample's run does no damage, even once its cast is over, though the same report outside one does (CodeRabbit on #867)", () => {
  const lateReport = (trampled: boolean) => {
    const field = newField("plains1", T0, 7);
    addFighter(field, newFighter("me", { level: 1, exp: 0 }, { x: 0, z: 0 }, T0));
    const me = field.fighters.me;
    me.reportsTouch = true;
    const snail = only(field, { x: 0, z: 0.3 }, { hp: 999 });
    // A run longer than its cast's 500 ms, so every moment the report could mean falls in it.
    const trampleRun = { at: field.now, moveMs: 700, from: { x: 0, z: 0 }, to: { x: 0, z: 0 }, heading: 0, level: 1, hit: [snail.id], done: true };
    Object.assign(me, { hp: 50, guardUntil: field.now + 10_000, push: null, trample: trampled ? trampleRun : null });
    // The cast is over (Trample's lasts 500 ms) when the report comes, for a bump during the run.
    run(field, 560);
    expect(me.cast).toBeNull();
    Object.assign(me, { x: 5, z: 5, guardUntil: field.now, reported: snail.id, rewind: 0 });
    return ofKind(run(field, STEP_MS), "hurt");
  };
  expect(lateReport(false).length).toBeGreaterThan(0);
  expect(lateReport(true)).toEqual([]);
});

describe("locked facing holds through the swing after a kill", () => {
  test("a locked sword swing keeps facing where the dead monster was while stick is held the other way, then turns and walks once the swing ends", () => {
    const field = newField("plains1", T0, 7);
    addFighter(field, newFighter("me", { level: 1, exp: 0 }, { x: 0, z: 0 }, T0));
    const me = field.fighters.me;
    const snail = only(field, { x: 1, z: 0 }, { hp: 1 });
    lockOn(field, "me", snail.id);
    steer(field, "me", { stick: { x: -1, z: 0 }, attack: true });
    run(field, STEP_MS);
    expect(me.swingAt).toBe(field.now);
    expect(me.heading).toBeCloseTo(Math.PI / 2, 2);
    steer(field, "me", { stick: { x: -1, z: 0 }, attack: false });
    const events = run(field, HIT_AT_MS);
    expect(ofKind(events, "kill")).toHaveLength(1);
    expect(me.heading).toBeCloseTo(Math.PI / 2, 2);
    run(field, SWING_MS - HIT_AT_MS - STEP_MS);
    expect(me.swingAt).not.toBeNull();
    expect(me.heading).toBeCloseTo(Math.PI / 2, 2);
    run(field, STEP_MS);
    expect(me.swingAt).toBeNull();
    expect(me.heading).toBeCloseTo(-Math.PI / 2, 2);
    const beforeX = me.x;
    run(field, STEP_MS);
    expect(me.x).toBeLessThan(beforeX);
  });

  test("a heavy attack holds its heading after killing the locked monster mid swing, then turns to stick once done", () => {
    const field = newField("plains1", T0, 7);
    addFighter(field, newFighter("me", { level: 1, exp: 0 }, { x: 0, z: 0 }, T0, undefined, {}, [{ id: "heavy", level: 1 }]));
    const me = field.fighters.me;
    const snail = only(field, { x: 1, z: 0 }, { hp: 1 });
    lockOn(field, "me", snail.id);
    me.asks.push({ skill: "heavy", phase: "cast", aim: { x: 1, z: 0 }, at: T0 });
    run(field, STEP_MS);
    expect(me.cast?.skill).toBe("heavy");
    steer(field, "me", { stick: { x: -1, z: 0 }, attack: false });
    const hitStep = Math.ceil(HEAVY_HIT_MS / STEP_MS) * STEP_MS;
    const events = run(field, hitStep);
    expect(ofKind(events, "kill")).toHaveLength(1);
    expect(me.heading).toBeCloseTo(Math.PI / 2, 2);
    run(field, HEAVY_MS - hitStep - STEP_MS);
    expect(me.cast).not.toBeNull();
    expect(me.heading).toBeCloseTo(Math.PI / 2, 2);
    run(field, STEP_MS);
    expect(me.cast).toBeNull();
    expect(me.heading).toBeCloseTo(-Math.PI / 2, 2);
  });

  test("a pierce lunge holds its heading for the animation without delaying movement after an instant kill", () => {
    const field = newField("plains1", T0, 7);
    addFighter(field, newFighter("me", { level: 1, exp: 0 }, { x: 0, z: 0 }, T0, undefined, {}, [{ id: "pierce", level: 1 }]));
    const me = field.fighters.me;
    const snail = only(field, { x: 0.4, z: 0 }, { hp: 1 });
    lockOn(field, "me", snail.id);
    me.charging = T0 - 700;
    me.asks.push({ skill: "pierce", phase: "release", aim: { x: 1, z: 0 }, at: T0 });
    const events = run(field, STEP_MS);
    expect(ofKind(events, "kill")).toHaveLength(1);
    expect(me.cast?.skill).toBe("pierce");
    expect(me.heading).toBeCloseTo(Math.PI / 2, 2);
    steer(field, "me", { stick: { x: -1, z: 0 }, attack: false });
    const startX = me.x;
    run(field, STEP_MS);
    expect(me.x).toBeLessThan(startX);
    expect(me.heading).toBeCloseTo(Math.PI / 2, 2);
    run(field, PIERCE_MS);
    expect(me.cast).toBeNull();
    expect(me.heading).toBeCloseTo(-Math.PI / 2, 2);
  });
});

describe("knockback scales with damage and level (Daniel, 7 Dec)", () => {
  const hp = MONSTERS["green-snail"].hp;

  test("a bigger share of the monster's HP pushes it further", () => {
    expect(knockScale(1, "green-snail", hp * 0.1)).toBeLessThan(knockScale(1, "green-snail", hp * 0.2));
    expect(knockScale(1, "green-snail", hp * 0.2)).toBeLessThan(knockScale(1, "green-snail", hp * 0.3));
  });

  test("a higher-level fighter pushes further", () => {
    expect(knockScale(5, "green-snail", hp * 0.2)).toBeLessThan(knockScale(9, "green-snail", hp * 0.2));
  });

  test("a phone reads a monster's top HP from the room, and with none at the HP the room spawns it with now, never the table from before 17 Dec 2026 (Daniel, 18 Dec 2026)", () => {
    expect(topHp("lobster", 1234)).toBe(1234);
    for (const kind of Object.keys(MONSTERS) as MonsterKind[]) expect(topHp(kind, undefined), kind).toBe(MONSTERS[kind].hp);
  });

  test("an app from before the room sent top HP is sent each monster's HP as the same share of the HP it knows: full is its full, half its half, and a live one at least 1", () => {
    for (const kind of Object.keys(MONSTERS) as MonsterKind[]) {
      const now = MONSTERS[kind].hp;
      const before = MONSTERS_BEFORE[kind].hp;
      expect(hpKnownBefore(kind, now), kind).toBe(before);
      expect(Math.abs(hpKnownBefore(kind, Math.round(now / 2)) / before - 0.5), kind).toBeLessThanOrEqual(1 / before);
      expect(hpKnownBefore(kind, 1), kind).toBe(1);
      expect(hpKnownBefore(kind, 0), kind).toBe(0);
    }
  });

  test("the share is of the top HP the room sends, so a phone's guess follows the room when a release changes HP (Fable on #1003)", () => {
    const lobster = MONSTERS.lobster.hp;
    const hit = lobster * 0.1;
    expect(knockScale(16, "lobster", hit, lobster)).toBe(knockScale(16, "lobster", hit));
    // The room's lobster at twice this table's HP: the same hit is half the share, and pushes as that share does here.
    expect(knockScale(16, "lobster", hit, lobster * 2)).toBe(knockScale(16, "lobster", hit / 2));
    expect(knockScale(16, "lobster", hit, lobster * 2)).toBeLessThan(knockScale(16, "lobster", hit));
  });

  test("a monster above your level is pushed less than one at your level", () => {
    const level = MONSTERS.stump.level;
    expect(knockScale(level - 2, "stump", MONSTERS.stump.hp * 0.2)).toBeLessThan(knockScale(level, "stump", MONSTERS.stump.hp * 0.2));
    expect(knockScale(level, "stump", MONSTERS.stump.hp * 0.2)).toBeLessThan(knockScale(level + 2, "stump", MONSTERS.stump.hp * 0.2));
  });

  test("the factor is clamped: half to one and a half by damage, 0.4 to 1.4 by level", () => {
    expect(knockScale(1, "green-snail", 0)).toBeCloseTo(0.5, 9);
    expect(knockScale(1, "green-snail", hp * 100)).toBeCloseTo(1.5, 9);
    expect(knockScale(1, "green-snail", hp * 0.2)).toBeCloseTo(1.1, 9);
    expect(knockScale(100, "green-snail", 0)).toBeCloseTo(0.5 * 1.4, 9);
    expect(knockScale(100, "green-snail", hp * 100)).toBeCloseTo(1.5 * 1.4, 9);
    expect(knockScale(1, "lobster", MONSTERS.lobster.hp * 100)).toBeCloseTo(1.5 * 0.4, 9);
  });

  test("scaledPush stretches the distance and the speed together, so the slide still takes KNOCK_MS", () => {
    const aimed = knockFor({ x: 0, z: 0 }, { x: 0, z: 1 }, 0, 1, 50);
    const scaled = scaledPush(aimed, 1.5);
    expect(scaled.left).toBeCloseTo(1.5, 9);
    expect(scaled.speed).toBeCloseTo(aimed.speed * 1.5, 9);
    expect(scaled.wait).toBe(aimed.wait);
    expect(scaled.left / scaled.speed).toBeCloseTo(aimed.left / aimed.speed, 9);
  });

  test("Twin Stab's stabs never push past their base, so the second stab stays in reach; a weaker one still pushes less", () => {
    const aimed = knockFor({ x: 0, z: 0 }, { x: 0, z: 1 }, 0, 0.6, 50);
    expect(hitPush(aimed, 100, "green-snail", hp * 100).left).toBeCloseTo(0.6 * 1.5 * 1.4, 9);
    expect(hitPush(aimed, 100, "green-snail", hp * 100, "twinstab").left).toBeCloseTo(0.6, 9);
    expect(hitPush(aimed, 1, "green-snail", 0, "twinstab").left).toBeCloseTo(0.3, 9);
  });

  test("the push the room gives a hit monster is the push the phone predicts", () => {
    const field = fieldWith();
    const me = field.fighters.me;
    const snail = only(field, { x: 0, z: 0.8 });
    me.input.attack = true;
    const [hit] = ofKind(run(field, HIT_AT_MS + STEP_MS), "hit");
    const predicted = hitPush(knockFor({ x: me.x, z: me.z }, { x: 0, z: 0.8 }, me.heading, HIT_KNOCKBACK, HIT_STOP_MS), me.level, "green-snail", hit.damage);
    expect(snail.push?.left).toBeCloseTo(predicted.left, 9);
    expect(snail.push?.speed).toBeCloseTo(predicted.speed, 9);
  });
});

test("every map's picture covers the ground you can walk on", () => {
  for (const map of PLAINS_MAPS) {
    const art = artOf(map);
    const box = edgesOf(map);
    expect(art.minX <= box.minX && art.maxX >= box.maxX && art.minZ <= box.minZ && art.maxZ >= box.maxZ, map).toBe(true);
  }
});

test("only The Caverns are caves", () => {
  for (const map of PLAINS_MAPS) expect(caveOf(map) !== undefined, map).toBe(map.startsWith("cavern"));
});

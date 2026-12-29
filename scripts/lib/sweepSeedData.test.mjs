import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { life } from "../../shared/animals";
import { monthGrid } from "../../shared/calendar";
import { growth } from "../../shared/farm";
import { memberNameMatch, nameMatch, nameWords } from "../../shared/mergeSuggestions";
import { acceptClaim, arrivalSpot, gainExp, MAX_LEVEL, maxHp, MONSTERS, PLAINS, settledProgress, strengthOf } from "../../shared/plains";
import { canEquip, defenceOf, GEAR, gearSeen, hitTaken, sellPrice, swordDamage } from "../../shared/plainsGear";
import { basicShareOf, classLearnedOf, critMultiplierOf, healCircle, jobPoints, jobPointsLeft, ranksBackOf, upgradeState } from "../../shared/plainsJobs";
import { POTION_CARRY_MAX, POTIONS } from "../../shared/plainsPotions";
import { pointsLeft } from "../../shared/plainsSkills";
import { DUNGEON_LEVEL_SPREAD, DUNGEON_SPECS } from "../../shared/plainsDungeon";
import { MAX_REPEAT } from "./verifyChecks.mjs";
import {
  BAG_EQUIP_PERSON,
  BLINK_WALLS_PERSON,
  MINI_BOSS_PERSON,
  BEACH_PEOPLE,
  BEACH_PERSON,
  FENCE_PERSON,
  HEAL_PAIRS,
  HIGHLANDS_PERSON,
  bulkRows,
  RANKS_BACK_IOS_PEOPLE,
  RANKS_BACK_PEOPLE,
  RANKS_BACK_POINTS,
  CLASSED_PERSON,
  REACH_PEOPLE,
  CREEP_ARCHER,
  DEVOTIONAL_DAYS,
  DEVOTIONAL_GROUP,
  devotionalGroupRows,
  DUPLICATE_MEMBERS,
  DUPLICATE_STAFF,
  FOUNTAIN_PEOPLE,
  BONFIRE_PEOPLE,
  CHARGE_PEOPLE,
  HP_WATCHER,
  HURT_PEOPLE,
  LEVEL_UP_PEOPLE,
  LEVEL_UP_WATCHER,
  MAP_LAYOUTS_IOS_PERSON,
  MAP_LAYOUTS_PERSON,
  MAP_ZOOM_PERSON,
  QUEST_KILLER,
  KIT_PERSON,
  KIT_BEGINNER,
  UPGRADE_CASTER,
  UPGRADE_CHOOSERS,
  UPGRADE_LOCKED,
  UPGRADE_NOVA,
  LAYER3_CLAWS,
  LAYER3_COINS,
  LAYER3_PYROS,
  UPGRADE_BACKSTABBER,
  UPGRADE_CRUSHER,
  UPGRADE_PIERCER,
  UPGRADE_STABBER,
  UPGRADE_TRIPLE,
  UPGRADE_WARPER,
  UPGRADE_WHIRLER,
  BOSS_MONKEY_FIGHTER,
  BOSS_BULL_FIGHTER,
  RUINS_PERSON,
  BOSS_GOLEM_FIGHTER,
  RUINS_IOS_PERSON,
  TOP_GEAR_IOS_PERSON,
  TOP_GEAR_PERSON,
  MOUNTAINS_PERSON,
  BOSS_YETI_FIGHTER,
  CAVERNS_DEEP_IOS_PERSON,
  CAVERNS_DEEP_PERSON,
  CAVERNS_FOUR_IOS_PERSON,
  CAVERNS_IOS_PERSON,
  CAVERNS_KIT,
  CAVERNS_LEVEL,
  CAVERNS_PERSON,
  CRYSTAL_SPIDER_FIGHTER,
  BOSS_FIGHTER_POTIONS,
  FLYERS_PEOPLE,
  FLYERS_ROW,
  HPBAR_ARMOUR,
  HPBAR_PERSON,
  MOUNTAINS_IOS_PERSON,
  DESERT_PERSON,
  OUTPOST_BUYER,
  CAVE_CAMP_COINS,
  CAVE_CAMP_HELMET,
  CAVE_CAMP_IOS_PERSON,
  CAVE_CAMP_PERSON,
  METRO_IOS_LAST,
  METRO_LEVEL,
  METRO_MAX_HP,
  METRO_IOS_PERSON,
  METRO_PERSON,
  METRO_TWO_IOS_PERSON,
  METRO_TWO_LAST,
  METRO_TWO_LEVEL,
  METRO_TWO_PERSON,
  METRO_THREE_IOS_PERSON,
  METRO_THREE_LAST,
  METRO_THREE_LEVEL,
  METRO_THREE_PERSON,
  CLOUDTOP_IOS_LAST,
  CLOUDTOP_IOS_PEOPLE,
  CLOUDTOP_LAST,
  CLOUDTOP_PERSON,
  METRO_FOUR_IOS_PERSON,
  METRO_FOUR_LAST,
  METRO_FOUR_LEVEL,
  METRO_FOUR_PERSON,
  TERRACES_DRAGON_PEOPLE,
  TERRACES_FIGHT_PEOPLE,
  TERRACES_IOS_PEOPLE,
  TERRACES_LAST,
  TERRACES_LEVEL,
  TERRACES_PERSON,
  OUTPOST_WALKER,
  OUTPOST_LAST,
  CELLAR_FRIEND,
  CELLAR_LEADER,
  LANTERN_CAMP_LAST,
  QUARRY_FRIEND,
  QUARRY_LEADER,
  PLAINS_ONE_LAST,
  TEMPLE_FRIEND,
  TEMPLE_LEADER,
  OUTPOST_IOS_PERSON,
  OUTPOST_SPARES,
  OUTPOST_SPOILS,
  monthsBefore,
  ONE_KILL_TO_LV2,
  person,
  POTION_PERSON,
  SKILLS_BEGINNER,
  SKILLS_CLASSED,
  SKILLS_MAXED,
  SKILLS_SPENDER,
  staffYearAt,
  SWEEP_PEOPLE,
  sydneyDay,
} from "./sweepSeedData.mjs";

// 30 Nov 2026, 6am in Sydney, and every hour of the day after it.
const NOW = Date.UTC(2026, 10, 29, 19);
const HOUR = 60 * 60 * 1000;
const HOURS = Array.from({ length: 24 }, (_, i) => NOW + i * HOUR);
const rows = (now = NOW, options = {}) => bulkRows({ now, year: 2027, ...options });

describe("the seed's rows", () => {
  test("come from the seed's clock alone: the same instant gives the same rows", () => {
    expect(rows()).toEqual(rows());
    expect(devotionalGroupRows(NOW, "g1")).toEqual(devotionalGroupRows(NOW, "g1"));
    const source = readFileSync(new URL("./sweepSeedData.mjs", import.meta.url), "utf8").replace(/^\s*\/\/.*$/gm, "");
    expect(source).not.toMatch(/Date\.now\(|Math\.random\(|new Date\(\)/);
  });

  test("leave out tables the tree being seeded doesn't have", () => {
    const some = rows(NOW, { hasTable: (table) => table !== "worldAnimals" && table !== "devotionals" });
    expect(Object.keys(some)).not.toContain("worldAnimals");
    expect(Object.keys(some)).toContain("worldFarms");
    expect(rows(NOW, { versionedBoards: false }).gameScores.every((row) => row.version === undefined)).toBe(true);
  });

  test("the staff year turns over in October, Sydney time", () => {
    expect(staffYearAt(Date.UTC(2026, 8, 30, 13, 59))).toBe(2026);
    expect(staffYearAt(Date.UTC(2026, 8, 30, 14, 0))).toBe(2027);
  });
});

describe("the devotional group", () => {
  const days = (now) => Object.fromEntries(Object.entries(DEVOTIONAL_DAYS).map(([name, back]) => [name, sydneyDay(now, back)]));

  test("the editor checks' days: the single-passage day is saved through the app, the empty day has nothing, the multi day has two passages", () => {
    const mine = rows().devotionals.filter((row) => row.email === SWEEP_PEOPLE.admin);
    const { single, empty, multi } = days(NOW);
    expect(mine.map((row) => row.date)).not.toContain(single);
    expect(mine.map((row) => row.date)).not.toContain(empty);
    expect(mine.find((row) => row.date === multi).passage).toBe("Genesis 1-3; Psalm 1");
  });

  test("every devotional is in the past and inside the group's dates, whatever the hour", () => {
    for (const now of HOURS) {
      const { devotionalGroups: [group] } = devotionalGroupRows(now, "g1");
      for (const row of rows(now).devotionals) {
        expect(row.date < sydneyDay(now)).toBe(true);
        expect(row.date >= group.startDate && row.date <= group.endDate).toBe(true);
      }
    }
  });

  test("three of the four members did the multi day (what the invite check reads off the calendar)", () => {
    const { devotionalGroupMembers: members } = devotionalGroupRows(NOW, "g1");
    const multi = days(NOW).multi;
    const did = rows().devotionals.filter((row) => row.date === multi).map((row) => row.email);
    expect(members.map((member) => member.email).filter((email) => did.includes(email))).toHaveLength(3);
  });

  test("the invite check steps back to the multi day's own month, even when the month shown also draws that day", () => {
    const beforeSydneyMidnight = Date.UTC(2026, 11, 3, 12);
    const afterSydneyMidnight = Date.UTC(2026, 11, 3, 14);
    expect(days(beforeSydneyMidnight).multi).toBe("2026-11-29");
    expect(days(afterSydneyMidnight).multi).toBe("2026-11-30");
    const december = monthGrid(2026, 12).flat();
    expect(december.find((cell) => cell.key === "2026-11-30")).toMatchObject({ inMonth: false });
    for (const now of [beforeSydneyMidnight, afterSydneyMidnight]) {
      expect(monthsBefore(days(now).multi, sydneyDay(now))).toBe(1);
    }
    expect(monthsBefore(days(NOW).multi, sydneyDay(NOW))).toBe(0);
    expect(monthsBefore("2026-12-29", "2027-01-02")).toBe(1);
  });

  test("members joined on the first day, the count matches, and everyone the group names has an account to invite", () => {
    const { devotionalGroups: [group], devotionalGroupMembers: members } = devotionalGroupRows(NOW, "g1");
    expect(group._id).toBe("g1");
    expect(group.memberCount).toBe(members.length);
    expect(members.every((member) => member.groupId === "g1" && member.status === "member" && member.groupEndDate === group.endDate)).toBe(true);
    expect(members.filter((member) => member.email !== group.ownerEmail).every((member) => member.joinedOn === group.startDate)).toBe(true);
    const accounts = rows().users.map((user) => user.email);
    for (const email of [...DEVOTIONAL_GROUP.members, ...DEVOTIONAL_GROUP.invited]) expect(accounts).toContain(email);
    // The e2e sign-in links to an account only when its email is verified.
    expect(rows().users.every((user) => typeof user.emailVerificationTime === "number")).toBe(true);
  });
});

describe("possible duplicates", () => {
  const words = (name) => nameWords(name);

  test("each staff member matches one seeded member, by the app's own rule", () => {
    const matches = DUPLICATE_STAFF.map(({ name }) => DUPLICATE_MEMBERS.filter((member) => nameMatch(words(name), words(member.name))).map((member) => nameMatch(words(name), words(member.name))));
    expect(matches).toEqual([["same"], ["short"]]);
    expect(DUPLICATE_STAFF).toEqual([person(0), person(1)]);
  });

  test("member pairs are same-name twins, so a pair reads the same whichever id comes first", () => {
    const pairs = [];
    for (let i = 0; i < DUPLICATE_MEMBERS.length; i++) {
      for (let j = i + 1; j < DUPLICATE_MEMBERS.length; j++) {
        const [a, b] = [DUPLICATE_MEMBERS[i], DUPLICATE_MEMBERS[j]];
        if (memberNameMatch(words(a.name), words(b.name))) pairs.push([a, b]);
      }
    }
    expect(pairs).toHaveLength(2);
    for (const [a, b] of pairs) expect(a).toEqual(b);
  });
});

describe("the backyard", () => {
  test("shows one plant in each state at every hour of the day", () => {
    for (const now of HOURS) {
      const plants = Object.fromEntries(rows(now).worldPlants.map((plant) => [plant.crop, growth(plant, now)]));
      expect(plants.lettuce.stage).toBe("ripe");
      expect(plants.carrot).toMatchObject({ window: 0, thirsty: false, wilts: 0 });
      expect(plants.tomato).toMatchObject({ thirsty: true, wilted: false, wilts: 0 });
      expect(plants.strawberry).toMatchObject({ thirsty: true, wilted: true, wilts: 1 });
    }
  });

  test("has a hen with an egg, a chick, a calf and a cow with milk, in pens that are built", () => {
    for (const now of HOURS) {
      const { worldAnimals: animals, worldBuildings: buildings, worldFarms: [farm] } = rows(now);
      const byName = Object.fromEntries(animals.map((animal) => [animal.name, life(animal, now)]));
      expect(byName.Henrietta).toMatchObject({ grown: true, ready: true, mood: "hungry" });
      expect(byName.Pip).toMatchObject({ grown: false, stage: 0, mood: "fed" });
      expect(byName.Daisy).toMatchObject({ grown: false, mood: "hungry" });
      expect(byName.Bessie).toMatchObject({ grown: true, ready: true, mood: "hungry" });
      expect(animals.filter((animal) => animal.kind === "cow").length).toBeLessThanOrEqual(2);
      expect(buildings.map((building) => building.kind).sort()).toEqual(["barn", "coop"]);
      expect(rows(now).worldPlants.every((plant) => plant.plot < farm.plots)).toBe(true);
    }
  });
});

describe("the Plains checks' fighters", () => {
  test("the iOS Metro check's fighter was last at The Metro 1's arrival spot and both Metro 2 checks' at The Metro 2's and both Metro 3 checks' at The Metro 3's and both Metro 4 checks' at The Metro 4's, and each can wear everything it is seeded with", () => {
    expect({ x: METRO_IOS_LAST.lastX, z: METRO_IOS_LAST.lastZ }).toEqual(PLAINS.metro1.start);
    expect(maxHp(METRO_LEVEL, "warrior")).toBe(METRO_MAX_HP);
    expect({ x: METRO_TWO_LAST.lastX, z: METRO_TWO_LAST.lastZ }).toEqual(PLAINS.metro2.start);
    // Into The Metro 2's band, so its eels and moths are fought at its level.
    expect(METRO_TWO_LEVEL).toBeGreaterThanOrEqual(PLAINS.metro2.recommended[0]);
    for (const i of [METRO_TWO_PERSON, METRO_TWO_IOS_PERSON]) expect(rows().plainsProfiles.find((profile) => profile.email === person(i).email).level).toBe(METRO_TWO_LEVEL);
    expect({ x: METRO_THREE_LAST.lastX, z: METRO_THREE_LAST.lastZ }).toEqual(PLAINS.metro3.start);
    expect(METRO_THREE_LEVEL).toBeGreaterThanOrEqual(PLAINS.metro3.recommended[0]);
    for (const i of [METRO_THREE_PERSON, METRO_THREE_IOS_PERSON]) expect(rows().plainsProfiles.find((profile) => profile.email === person(i).email).level).toBe(METRO_THREE_LEVEL);
    expect({ x: METRO_FOUR_LAST.lastX, z: METRO_FOUR_LAST.lastZ }).toEqual(PLAINS.metro4.start);
    expect(METRO_FOUR_LEVEL).toBeGreaterThanOrEqual(PLAINS.metro4.recommended[0]);
    for (const i of [METRO_FOUR_PERSON, METRO_FOUR_IOS_PERSON]) expect(rows().plainsProfiles.find((profile) => profile.email === person(i).email).level).toBe(METRO_FOUR_LEVEL);
    expect({ x: CLOUDTOP_LAST.lastX, z: CLOUDTOP_LAST.lastZ }).toEqual(arrivalSpot("metro3", "cloudtop"));
    for (const map of ["metro3", "cloudtop", "cloudtop2", "cloudtop3"]) expect(METRO_FOUR_LEVEL).toBeGreaterThanOrEqual(PLAINS[map].recommended[0]);
    expect(CLOUDTOP_IOS_LAST.map(({ lastPlace }) => lastPlace)).toEqual(["cloudtop", "cloudtop2", "cloudtop3"]);
    for (const { lastPlace, lastX, lastZ } of CLOUDTOP_IOS_LAST) {
      expect(lastX, lastPlace).toBeCloseTo(PLAINS[lastPlace].start.x);
      expect(lastZ, lastPlace).toBeCloseTo(PLAINS[lastPlace].start.z);
    }
    expect(CLOUDTOP_IOS_PEOPLE).toHaveLength(CLOUDTOP_IOS_LAST.length);
    expect(rows().worldVisitors).toEqual([
      expect.objectContaining({ email: person(METRO_IOS_PERSON).email, ...METRO_IOS_LAST }),
      ...[METRO_TWO_PERSON, METRO_TWO_IOS_PERSON].map((i) => expect.objectContaining({ email: person(i).email, ...METRO_TWO_LAST })),
      ...[METRO_THREE_PERSON, METRO_THREE_IOS_PERSON].map((i) => expect.objectContaining({ email: person(i).email, ...METRO_THREE_LAST })),
      ...[METRO_FOUR_PERSON, METRO_FOUR_IOS_PERSON].map((i) => expect.objectContaining({ email: person(i).email, ...METRO_FOUR_LAST })),
      expect.objectContaining({ email: person(CLOUDTOP_PERSON).email, ...CLOUDTOP_LAST }),
      ...CLOUDTOP_IOS_PEOPLE.map((i, n) => expect.objectContaining({ email: person(i).email, ...CLOUDTOP_IOS_LAST[n] })),
      ...[TEMPLE_LEADER, TEMPLE_FRIEND].map((i) => expect.objectContaining({ email: person(i).email, ...OUTPOST_LAST })),
      ...[QUARRY_LEADER, QUARRY_FRIEND].map((i) => expect.objectContaining({ email: person(i).email, ...LANTERN_CAMP_LAST })),
      ...[CELLAR_LEADER, CELLAR_FRIEND].map((i) => expect.objectContaining({ email: person(i).email, ...PLAINS_ONE_LAST })),
      ...[TERRACES_PERSON, ...TERRACES_IOS_PEOPLE].map((i, n) => expect.objectContaining({ email: person(i).email, ...TERRACES_LAST[Math.max(0, n - 1)] })),
      ...TERRACES_FIGHT_PEOPLE.map((i, n) => expect.objectContaining({ email: person(i).email, ...TERRACES_LAST[n] })),
      ...TERRACES_DRAGON_PEOPLE.map((i) => expect.objectContaining({ email: person(i).email, ...TERRACES_LAST[3] })),
    ]);
    expect(TERRACES_LAST[3].lastPlace).toBe("terraces4");
    expect({ x: OUTPOST_LAST.lastX, z: OUTPOST_LAST.lastZ }).toEqual(PLAINS.outpost.start);
    expect({ x: LANTERN_CAMP_LAST.lastX, z: LANTERN_CAMP_LAST.lastZ }).toEqual(PLAINS.cavecamp.start);
    for (const i of [METRO_PERSON, METRO_IOS_PERSON, METRO_TWO_PERSON, METRO_TWO_IOS_PERSON, METRO_THREE_PERSON, METRO_THREE_IOS_PERSON, METRO_FOUR_PERSON, METRO_FOUR_IOS_PERSON, CLOUDTOP_PERSON, ...CLOUDTOP_IOS_PEOPLE]) {
      const row = rows().plainsProfiles.find((profile) => profile.email === person(i).email);
      for (const id of Object.values(row.equipped)) expect(canEquip(id, row.level, row.job), id).toBe(true);
    }
  });

  test("the Terraces check's fighters were last at their maps' arrival spots, high enough for all four (no gate leads there yet)", () => {
    for (const { lastPlace, lastX, lastZ } of TERRACES_LAST) {
      expect(lastX, lastPlace).toBeCloseTo(PLAINS[lastPlace].start.x);
      expect(lastZ, lastPlace).toBeCloseTo(PLAINS[lastPlace].start.z);
      expect(TERRACES_LEVEL).toBeGreaterThanOrEqual(PLAINS[lastPlace].recommended[0]);
    }
    expect([TERRACES_IOS_PEOPLE.length, TERRACES_FIGHT_PEOPLE.length]).toEqual([TERRACES_LAST.length, TERRACES_LAST.length]);
  });

  test("the one who walks through The Terraces' gates is far above every map on the way, so its mini bosses can't fell them", () => {
    const walker = rows().plainsProfiles.find((row) => row.email === person(TERRACES_PERSON).email);
    for (const map of ["outpost", "terraces1", "terraces2", "terraces3", "terraces4", "mountains2"]) expect(walker.level - PLAINS[map].recommended[1], map).toBeGreaterThanOrEqual(25);
    for (const id of Object.values(walker.equipped)) expect(canEquip(id, walker.level, walker.job), id).toBe(true);
  });

  test("each check signs in as its own fighter, so checks sharing one backend never move each other's gear, HP or potions", () => {
    const fighters = [CLOUDTOP_PERSON, ...CLOUDTOP_IOS_PEOPLE, QUARRY_LEADER, QUARRY_FRIEND, TERRACES_PERSON, ...TERRACES_IOS_PEOPLE, ...TERRACES_FIGHT_PEOPLE, ...TERRACES_DRAGON_PEOPLE, BAG_EQUIP_PERSON, MINI_BOSS_PERSON, ...BEACH_PEOPLE, HIGHLANDS_PERSON, FENCE_PERSON, CLASSED_PERSON, CREEP_ARCHER, POTION_PERSON, HP_WATCHER, ...HURT_PEOPLE, ...FOUNTAIN_PEOPLE, LEVEL_UP_WATCHER, ...LEVEL_UP_PEOPLE, MAP_ZOOM_PERSON, ...HEAL_PAIRS.flatMap(({ mage, friend }) => [mage, friend]), SKILLS_BEGINNER, SKILLS_CLASSED, SKILLS_SPENDER, SKILLS_MAXED, QUEST_KILLER, KIT_PERSON, KIT_BEGINNER, ...UPGRADE_CHOOSERS, UPGRADE_LOCKED, UPGRADE_CASTER, UPGRADE_WARPER, UPGRADE_NOVA, UPGRADE_TRIPLE, UPGRADE_PIERCER, UPGRADE_STABBER, UPGRADE_BACKSTABBER, UPGRADE_CRUSHER, UPGRADE_WHIRLER, ...LAYER3_CLAWS, ...LAYER3_PYROS, BOSS_MONKEY_FIGHTER, BOSS_BULL_FIGHTER, RUINS_PERSON, BOSS_GOLEM_FIGHTER, RUINS_IOS_PERSON, MOUNTAINS_PERSON, BOSS_YETI_FIGHTER, MOUNTAINS_IOS_PERSON, TOP_GEAR_PERSON, TOP_GEAR_IOS_PERSON, DESERT_PERSON, CAVERNS_PERSON, CAVERNS_IOS_PERSON, TEMPLE_LEADER, TEMPLE_FRIEND, CELLAR_LEADER, CELLAR_FRIEND, OUTPOST_BUYER, OUTPOST_WALKER, OUTPOST_IOS_PERSON, ...FLYERS_PEOPLE, ...BONFIRE_PEOPLE, ...CHARGE_PEOPLE, CAVERNS_DEEP_PERSON, CAVERNS_DEEP_IOS_PERSON, CRYSTAL_SPIDER_FIGHTER, CAVERNS_FOUR_IOS_PERSON, MAP_LAYOUTS_PERSON, MAP_LAYOUTS_IOS_PERSON, CAVE_CAMP_PERSON, CAVE_CAMP_IOS_PERSON, METRO_PERSON, METRO_IOS_PERSON, METRO_TWO_PERSON, METRO_TWO_IOS_PERSON, METRO_THREE_PERSON, METRO_THREE_IOS_PERSON, METRO_FOUR_PERSON, METRO_FOUR_IOS_PERSON, ...Object.values(REACH_PEOPLE), BLINK_WALLS_PERSON];
    expect(new Set(fighters).size).toBe(fighters.length);
  });

  test.each([
    ["temple", [TEMPLE_LEADER, TEMPLE_FRIEND]],
    ["cellar", [CELLAR_LEADER, CELLAR_FRIEND]],
    ["quarry", [QUARRY_LEADER, QUARRY_FRIEND]],
  ])("the %s check's two can start a run together: both high enough, 15 levels apart at most, in gear they can wear", (dungeon, people) => {
    const two = people.map((i) => rows().plainsProfiles.find((profile) => profile.email === person(i).email));
    for (const row of two) {
      expect(row.level).toBeGreaterThanOrEqual(DUNGEON_SPECS[dungeon].minLevel);
      for (const id of Object.values(row.equipped)) expect(canEquip(id, row.level, row.job), id).toBe(true);
    }
    expect(Math.abs(two[0].level - two[1].level)).toBeLessThanOrEqual(DUNGEON_LEVEL_SPREAD);
  });

  test("the attack range check has a fighter of each class, none of them anyone else's", () => {
    const profiles = rows().plainsProfiles;
    for (const [job, i] of Object.entries(REACH_PEOPLE)) expect(profiles.find((row) => row.email === person(i).email), job).toMatchObject({ level: 20, job });
  });

  test("the layer 3 check has a pair of hurt Mages for every run verify can make of it, as its heals leave them higher", () => {
    expect([LAYER3_CLAWS.length, LAYER3_PYROS.length]).toEqual([MAX_REPEAT, MAX_REPEAT]);
    const profiles = rows().plainsProfiles;
    for (const i of [...LAYER3_CLAWS, ...LAYER3_PYROS]) expect(profiles.find((row) => row.email === person(i).email), `person ${i}`).toMatchObject({ level: 45, hp: 40, job: "mage" });
    const wallets = rows().worldWallets;
    for (const i of LAYER3_CLAWS) expect(wallets.find((row) => row.email === person(i).email)?.balance, `person ${i}`).toBe(LAYER3_COINS);
  });

  test("the Charge check has a fresh fighter for every run verify can make of it, at full HP with potions, and none on a leaderboard", () => {
    expect(CHARGE_PEOPLE.length).toBe(MAX_REPEAT);
    const chargers = rows().plainsProfiles.filter((profile) => CHARGE_PEOPLE.some((i) => person(i).email === profile.email));
    expect(chargers).toHaveLength(CHARGE_PEOPLE.length);
    for (const row of chargers) {
      expect(row).toMatchObject({ level: 30, job: "warrior", kills: 0, deaths: 0, potions: { "grand-elixir": 100 }, potionSlot: "grand-elixir" });
      expect(row.hp).toBeUndefined();
    }
  });

  test("the flyers check has a fresh pair of fighters for every run verify can make of it, none on a leaderboard", () => {
    expect(FLYERS_PEOPLE.length).toBe(2 * MAX_REPEAT);
    const flyers = rows().plainsProfiles.filter((profile) => FLYERS_PEOPLE.some((i) => person(i).email === profile.email));
    expect(flyers).toHaveLength(FLYERS_PEOPLE.length);
    for (const row of flyers) expect(row).toMatchObject({ level: 45, job: "warrior", kills: 0, deaths: 0 });
  });

  test("the Caverns checks' Warriors wear what they're seeded with: each piece is for their level, so joining keeps it on", () => {
    for (const who of [CAVERNS_PERSON, CAVERNS_IOS_PERSON]) {
      const row = rows().plainsProfiles.find((profile) => profile.email === person(who).email);
      expect(row).toMatchObject({ level: CAVERNS_LEVEL, job: "warrior", ...CAVERNS_KIT });
      for (const id of Object.values(row.equipped)) expect(canEquip(id, row.level, row.job), id).toBe(true);
    }
  });

  test("the flyers check's Warrior can't kill a bat or an eagle with one hit, not even its hardest critical", () => {
    const { max } = swordDamage(FLYERS_ROW.level, FLYERS_ROW.equipped.sword);
    const hardest = Math.round(Math.round(max * basicShareOf(FLYERS_ROW.job)) * critMultiplierOf(FLYERS_ROW.job));
    for (const kind of ["bat", "eagle"]) expect(hardest, kind).toBeLessThan(MONSTERS[kind].hp);
    for (const id of Object.values(FLYERS_ROW.equipped)) expect(canEquip(id, FLYERS_ROW.level, FLYERS_ROW.job), id).toBe(true);
  });

  test("the HP bar check's fighter is Lv. 2 with Lv. 1 armour and red potions to drink, so a green snail's touch is no harder than its 8 to 10 bare", () => {
    const row = rows().plainsProfiles.find((profile) => profile.email === person(HPBAR_PERSON).email);
    expect(row).toMatchObject({ level: 2, ...HPBAR_ARMOUR });
    const defence = defenceOf(gearSeen(row.equipped));
    const { min, max } = MONSTERS["green-snail"].touch;
    expect(hitTaken(min, strengthOf("green-snail"), defence)).toBeLessThanOrEqual(min);
    expect(hitTaken(max, strengthOf("green-snail"), defence)).toBeLessThanOrEqual(max);
    for (const id of Object.values(row.equipped)) expect(canEquip(id, row.level, undefined), id).toBe(true);
  });

  test("the ranged creep check's Archer is Lv. 1 with the Starter sword, so a green snail lives through a few arrows", () => {
    const row = rows().plainsProfiles.find((profile) => profile.email === person(CREEP_ARCHER).email);
    expect(row).toMatchObject({ level: 1, job: "archer" });
    expect(row.gear).toBeUndefined();
    expect(row.equipped).toBeUndefined();
  });

  test("the Beach check has a Lv. 15 Warrior for every run verify can make of it, high enough to teleport to The Beach 2, at full HP", () => {
    expect(BEACH_PEOPLE).toHaveLength(MAX_REPEAT);
    expect(BEACH_PEOPLE[0]).toBe(BEACH_PERSON);
    expect(new Set(BEACH_PEOPLE).size).toBe(MAX_REPEAT);
    for (const i of BEACH_PEOPLE) {
      const row = rows().plainsProfiles.find((profile) => profile.email === person(i).email);
      expect(row, `person ${i}`).toMatchObject({ level: 15, job: "warrior", equipped: { sword: "apprentice-greatsword" } });
      expect(row.hp, `person ${i}`).toBeUndefined();
    }
  });

  test("the Highlands check's fighter is a Lv. 24 Warrior, high enough to teleport to The Highlands 3", () => {
    const row = rows().plainsProfiles.find((profile) => profile.email === person(HIGHLANDS_PERSON).email);
    expect(row).toMatchObject({ level: 24, job: "warrior", equipped: { sword: "knight-greatsword" } });
    expect(person(HIGHLANDS_PERSON).name).toBe("Omar Sweep");
  });

  test("the Ruins check's fighter is a Lv. 31 Warrior, high enough to teleport to The Ruins 3, the Golem King's a Lv. 50 one in the Runed set, and the iOS check's a Lv. 35 one", () => {
    const ruins = rows().plainsProfiles.find((profile) => profile.email === person(RUINS_PERSON).email);
    expect(ruins).toMatchObject({ level: 31, job: "warrior", equipped: { sword: "champion-greatsword" } });
    const golem = rows().plainsProfiles.find((profile) => profile.email === person(BOSS_GOLEM_FIGHTER).email);
    expect(golem).toMatchObject({ level: 50, job: "warrior", equipped: { sword: "champion-greatsword", helmet: "runed-helmet", body: "runed-plate" } });
    const ios = rows().plainsProfiles.find((profile) => profile.email === person(RUINS_IOS_PERSON).email);
    expect(ios).toMatchObject({ level: 35, job: "warrior" });
  });

  test("the Mountains check's fighter is a Lv. 43 Warrior in the Runed set, high enough to teleport to The Mountains 3, and the Great Yeti's a Lv. 50 one", () => {
    const mountains = rows().plainsProfiles.find((profile) => profile.email === person(MOUNTAINS_PERSON).email);
    expect(mountains).toMatchObject({ level: 43, job: "warrior", equipped: { sword: "champion-greatsword", helmet: "runed-helmet", body: "runed-plate" } });
    const ios = rows().plainsProfiles.find((profile) => profile.email === person(MOUNTAINS_IOS_PERSON).email);
    expect(ios).toMatchObject({ level: 43, job: "warrior" });
    const yeti = rows().plainsProfiles.find((profile) => profile.email === person(BOSS_YETI_FIGHTER).email);
    expect(yeti).toMatchObject({ level: 50, job: "warrior", equipped: { helmet: "runed-helmet", body: "runed-plate" } });
  });

  test("the Golem King's and the Great Yeti's fighters hold a full stack of HP potions, set in their potion slot", () => {
    expect(POTIONS["grand-elixir"].restores).toBe("hp");
    expect(BOSS_FIGHTER_POTIONS.potions["grand-elixir"]).toBe(POTION_CARRY_MAX);
    for (const who of [BOSS_GOLEM_FIGHTER, BOSS_YETI_FIGHTER]) expect(rows().plainsProfiles.find((profile) => profile.email === person(who).email)).toMatchObject(BOSS_FIGHTER_POTIONS);
  });

  test("the Desert check's fighter is a Lv. 50 Warrior in Dragonscale, who may teleport to The Desert 1 only", () => {
    const desert = rows().plainsProfiles.find((profile) => profile.email === person(DESERT_PERSON).email);
    expect(desert).toMatchObject({ level: 50, job: "warrior", equipped: { sword: "dragonslayer-greatsword", helmet: "dragonscale-helmet", body: "dragonscale-plate" } });
  });

  test("the top gear checks' fighters are Mages at the cap, at the level of everything they own", () => {
    for (const who of [TOP_GEAR_PERSON, TOP_GEAR_IOS_PERSON]) {
      const row = rows().plainsProfiles.find((profile) => profile.email === person(who).email);
      expect(row).toMatchObject({ level: MAX_LEVEL, job: "mage", equipped: { sword: "railsteel-staff", helmet: "railsteel-helmet", body: "railsteel-plate" } });
      for (const id of Object.keys(row.gear)) expect(canEquip(id, row.level, row.job), id).toBe(true);
      expect(jobPointsLeft(row.level, [])).toBe(68);
    }
  });

  test("the top fence check's fighter is a Lv. 15 Warrior, high enough to teleport to The Forest 3 and The Beach 2", () => {
    const row = rows().plainsProfiles.find((profile) => profile.email === person(FENCE_PERSON).email);
    expect(row).toMatchObject({ level: 15, job: "warrior", equipped: { sword: "apprentice-greatsword" } });
  });

  test("the level up check's fighters are Lv. 1, one green snail short of Lv. 2, and stay Lv. 1 when the profile is read", () => {
    for (const i of LEVEL_UP_PEOPLE) {
      const row = rows().plainsProfiles.find((profile) => profile.email === person(i).email);
      expect(row).toMatchObject({ level: 1, exp: ONE_KILL_TO_LV2 });
      expect(settledProgress(row)).toEqual({ level: 1, exp: ONE_KILL_TO_LV2 });
      // The seed's clock is up to an hour ahead (seedInstant), and the save must still count the kill.
      const claim = { batch: 1, exp: MONSTERS["green-snail"].exp, kills: 1, died: false, spoils: {} };
      expect(acceptClaim("plains1", row, claim, NOW - HOUR).level).toBe(2);
      expect(gainExp(row, MONSTERS["green-snail"].exp).level).toBe(2);
    }
  });

  test("each Group Heal pair (one a run, MAX_REPEAT of them): the Mage knows Group Heal and both are hurt enough for a full heal, yet far from falling", () => {
    expect(HEAL_PAIRS).toHaveLength(MAX_REPEAT);
    for (const pair of HEAL_PAIRS) {
      const mage = rows().plainsProfiles.find((profile) => profile.email === person(pair.mage).email);
      const friend = rows().plainsProfiles.find((profile) => profile.email === person(pair.friend).email);
      expect(mage).toMatchObject({ level: 12, hp: 100, job: "mage", classRanks: [{ id: "groupheal", level: 1 }] });
      expect(friend).toMatchObject({ level: 12, hp: 100 });
      expect(friend.job).toBeUndefined();
      expect(maxHp(mage.level, "mage") - mage.hp).toBeGreaterThanOrEqual(healCircle(1, Infinity).amount);
      expect(maxHp(friend.level) - friend.hp).toBeGreaterThanOrEqual(healCircle(1, Infinity).others);
    }
  });

  test("the skills HUD check's fighters: a beginner with 3 points, a Warrior with 3, a Rogue with room to spend on every run, and a Mage with none", () => {
    const row = (i) => rows().plainsProfiles.find((profile) => profile.email === person(i).email);
    expect(pointsLeft(row(SKILLS_BEGINNER).level, row(SKILLS_BEGINNER).skills)).toBe(3);
    expect(jobPointsLeft(row(SKILLS_CLASSED).level, row(SKILLS_CLASSED).classRanks)).toBe(3);
    expect(jobPointsLeft(row(SKILLS_SPENDER).level, row(SKILLS_SPENDER).classRanks)).toBeGreaterThanOrEqual(10);
    expect(jobPoints(row(SKILLS_MAXED).level)).toBe(13);
    expect(jobPointsLeft(row(SKILLS_MAXED).level, row(SKILLS_MAXED).classRanks)).toBe(0);
  });

  test("the skill tree check's Mages: a chooser a run with both upgrades open and points to take one, one locked, and one who took Fireball", () => {
    const learned = (i) => {
      const row = rows().plainsProfiles.find((profile) => profile.email === person(i).email);
      return { level: row.level, learned: classLearnedOf(row.jobSkills, row.jobUpgrades, row.job, row.classRanks) };
    };
    expect(UPGRADE_CHOOSERS).toHaveLength(MAX_REPEAT);
    for (const i of UPGRADE_CHOOSERS) {
      const chooser = learned(i);
      expect([upgradeState(chooser.learned, "tripleclaw"), upgradeState(chooser.learned, "fireball")]).toEqual(["open", "open"]);
      // One point to choose, and one more so the check can raise it a rank.
      expect(jobPointsLeft(chooser.level, chooser.learned)).toBeGreaterThanOrEqual(2);
    }
    // The iOS check's admin has both open too; it only reads the warning and cancels.
    const adminRow = rows().plainsProfiles.filter((profile) => profile.email === SWEEP_PEOPLE.admin);
    expect(adminRow).toHaveLength(1);
    const admin = classLearnedOf(adminRow[0].jobSkills, adminRow[0].jobUpgrades, adminRow[0].job, adminRow[0].classRanks);
    expect([upgradeState(admin, "tripleclaw"), upgradeState(admin, "fireball")]).toEqual(["open", "open"]);
    expect(jobPointsLeft(adminRow[0].level, admin)).toBeGreaterThanOrEqual(1);
    const locked = learned(UPGRADE_LOCKED);
    expect([upgradeState(locked.learned, "tripleclaw"), upgradeState(locked.learned, "fireball")]).toEqual(["locked", "locked"]);
    const caster = learned(UPGRADE_CASTER);
    expect([upgradeState(caster.learned, "tripleclaw"), upgradeState(caster.learned, "fireball")]).toEqual(["closed", "taken"]);
    expect(caster.learned).toContainEqual({ id: "fireball", level: 3 });
  });

  test("the Mage upgrades check's Mages hold all four of Blink's and Group Heal's upgrades between them, at rank 2, and start hurt", () => {
    const states = (i) => {
      const row = rows().plainsProfiles.find((profile) => profile.email === person(i).email);
      const learned = classLearnedOf(row.jobSkills, row.jobUpgrades, row.job, row.classRanks);
      return { hp: row.hp, ...Object.fromEntries(["warp", "novastep", "sanctuary", "guardianlight"].map((id) => [id, upgradeState(learned, id)])), ranks: learned.filter((entry) => ["warp", "novastep", "sanctuary", "guardianlight"].includes(entry.id)).map((entry) => entry.level) };
    };
    expect(states(UPGRADE_WARPER)).toEqual({ hp: 40, warp: "taken", novastep: "closed", sanctuary: "closed", guardianlight: "taken", ranks: [2, 2] });
    expect(states(UPGRADE_NOVA)).toEqual({ hp: 40, warp: "closed", novastep: "taken", sanctuary: "taken", guardianlight: "closed", ranks: [2, 2] });
  });

  test("the Archer upgrades check's Archers hold all six of the Archer's upgrades between them, at rank 2", () => {
    const six = ["tripleshot", "piercingarrow", "pinningshot", "scattershot", "arrowstorm", "fallingstar"];
    const states = (i) => {
      const row = rows().plainsProfiles.find((profile) => profile.email === person(i).email);
      const learned = classLearnedOf(row.jobSkills, row.jobUpgrades, row.job, row.classRanks);
      return { job: row.job, ...Object.fromEntries(six.map((id) => [id, upgradeState(learned, id)])), ranks: learned.filter((entry) => six.includes(entry.id)).map((entry) => entry.level) };
    };
    expect(states(UPGRADE_TRIPLE)).toEqual({ job: "archer", tripleshot: "taken", piercingarrow: "closed", pinningshot: "taken", scattershot: "closed", arrowstorm: "closed", fallingstar: "taken", ranks: [2, 2, 2] });
    expect(states(UPGRADE_PIERCER)).toEqual({ job: "archer", tripleshot: "closed", piercingarrow: "taken", pinningshot: "closed", scattershot: "taken", arrowstorm: "taken", fallingstar: "closed", ranks: [2, 2, 2] });
  });

  test("the Rogue upgrades check's Rogues hold all six of the Rogue's upgrades between them, at rank 2", () => {
    const six = ["triplestab", "backstab", "shadowstep", "smokebomb", "bladestorm", "daggervolley"];
    const states = (i) => {
      const row = rows().plainsProfiles.find((profile) => profile.email === person(i).email);
      const learned = classLearnedOf(row.jobSkills, row.jobUpgrades, row.job, row.classRanks);
      return { job: row.job, ...Object.fromEntries(six.map((id) => [id, upgradeState(learned, id)])), ranks: learned.filter((entry) => six.includes(entry.id)).map((entry) => entry.level) };
    };
    expect(states(UPGRADE_STABBER)).toEqual({ job: "rogue", triplestab: "taken", backstab: "closed", shadowstep: "taken", smokebomb: "closed", bladestorm: "taken", daggervolley: "closed", ranks: [2, 2, 2] });
    expect(states(UPGRADE_BACKSTABBER)).toEqual({ job: "rogue", triplestab: "closed", backstab: "taken", shadowstep: "closed", smokebomb: "taken", bladestorm: "closed", daggervolley: "taken", ranks: [2, 2, 2] });
  });

  test("the Warrior upgrades check's Warriors hold all six of the Warrior's upgrades between them, at rank 2", () => {
    const six = ["crushingblow", "whirlwind", "stunningcharge", "trample", "fortress", "warcry"];
    const states = (i) => {
      const row = rows().plainsProfiles.find((profile) => profile.email === person(i).email);
      const learned = classLearnedOf(row.jobSkills, row.jobUpgrades, row.job, row.classRanks);
      return { job: row.job, ...Object.fromEntries(six.map((id) => [id, upgradeState(learned, id)])), ranks: learned.filter((entry) => six.includes(entry.id)).map((entry) => entry.level) };
    };
    expect(states(UPGRADE_CRUSHER)).toEqual({ job: "warrior", crushingblow: "taken", whirlwind: "closed", stunningcharge: "taken", trample: "closed", fortress: "taken", warcry: "closed", ranks: [2, 2, 2] });
    expect(states(UPGRADE_WHIRLER)).toEqual({ job: "warrior", crushingblow: "closed", whirlwind: "taken", stunningcharge: "closed", trample: "taken", fortress: "closed", warcry: "taken", ranks: [2, 2, 2] });
  });

  test("the ranks-back check's Warriors (one a run on web, and one a run on the iPhone) are saved in the old ranks, with points to come back", () => {
    expect(RANKS_BACK_PEOPLE).toHaveLength(MAX_REPEAT);
    // The iOS check's run n signs in as "sweep.person4" + ATTEMPT, n written as two digits (verify.mjs).
    expect(MAX_REPEAT).toBeLessThan(100);
    expect(readFileSync("scripts/verify/checks/plains-ranks-back.ios.yaml", "utf8")).toContain("email=sweep.person4${ATTEMPT}%40sow.org.au");
    expect(readFileSync("scripts/verify.mjs", "utf8")).toContain('"-e", `ATTEMPT=${String(attempt).padStart(2, "0")}`');
    expect(RANKS_BACK_IOS_PEOPLE).toEqual(Array.from({ length: MAX_REPEAT }, (_, i) => Number(`4${String(i + 1).padStart(2, "0")}`)));
    for (const i of [...RANKS_BACK_PEOPLE, ...RANKS_BACK_IOS_PEOPLE]) {
      const row = rows().plainsProfiles.find((profile) => profile.email === person(i).email);
      expect(row, `person ${i}`).toMatchObject({ level: 30, job: "warrior", jobSkills: [{ id: "cleave", level: 10 }, { id: "rush", level: 10 }, { id: "ironwall", level: 6 }] });
      expect(row.classRanks, `person ${i}`).toBeUndefined();
      expect(row.oldRanks, `person ${i}`).toBeUndefined();
      expect(ranksBackOf(row.jobSkills, row.jobUpgrades, row.job, row.classRanks), `person ${i}`).toBe(RANKS_BACK_POINTS);
    }
  });

  test("every other classed fighter is saved as the app saves ranks 1 to 5, and a base from before them gets the old lists only", () => {
    const caster = (options) => rows(NOW, options).plainsProfiles.find((profile) => profile.email === person(UPGRADE_CASTER).email);
    expect(caster()).toMatchObject({ classRanks: [{ id: "twinclaw", level: 5 }, { id: "fireball", level: 3 }], jobSkills: [{ id: "twinclaw", level: 10 }], jobUpgrades: [{ id: "fireball", level: 6 }] });
    const before = caster({ classRanks: false });
    expect(before).toMatchObject({ jobSkills: [{ id: "twinclaw", level: 10 }], jobUpgrades: [{ id: "fireball", level: 6 }] });
    expect(before.classRanks).toBeUndefined();
    const saved = rows().plainsProfiles.filter((profile) => profile.job !== undefined && !RANKS_BACK_PEOPLE.concat(RANKS_BACK_IOS_PEOPLE).some((i) => person(i).email === profile.email));
    for (const row of saved) expect(ranksBackOf(row.jobSkills, row.jobUpgrades, row.job, row.classRanks), row.email).toBe(0);
  });

  test("the Bag equip check's fighter wears the Bronze sword and owns it, with the Starter sword to swap to", () => {
    const row = rows().plainsProfiles.find((profile) => profile.email === person(BAG_EQUIP_PERSON).email);
    expect(row).toMatchObject({ level: 4, gear: { "bronze-sword": 1 }, equipped: { sword: "bronze-sword" } });
    expect(row.hp).toBeUndefined();
  });
});

describe("the Lantern Camp check's fighters", () => {
  test("Lv. 60 Warriors in what they can wear, with coins for Wilfred's Lv. 60 list and their own wallets", () => {
    for (const who of [CAVE_CAMP_PERSON, CAVE_CAMP_IOS_PERSON]) {
      const { email } = person(who);
      expect(rows().plainsProfiles.find((profile) => profile.email === email)).toMatchObject({ level: 60, job: "warrior", equipped: { sword: "sunforged-greatsword", body: "sunforged-plate" } });
      expect(rows().worldWallets.find((wallet) => wallet.email === email)).toMatchObject({ balance: CAVE_CAMP_COINS });
    }
  });

  test("the web check's wallet lasts verify's most runs, each buying a Sunforged helmet and selling it back", () => {
    expect(CAVE_CAMP_HELMET).toBe(GEAR["sunforged-helmet"].price);
    let coins = CAVE_CAMP_COINS;
    for (let run = 1; run <= MAX_REPEAT; run++) {
      expect(coins, `run ${run}`).toBeGreaterThanOrEqual(CAVE_CAMP_HELMET);
      coins += sellPrice("sunforged-helmet") - CAVE_CAMP_HELMET;
    }
  });
});

describe("the Outpost check's fighters", () => {
  test("the buyer is Lv. 30, enough to teleport in, with spoils and a spare helmet to sell; the walker is under Lv. 30", () => {
    const row = (i) => rows().plainsProfiles.find((profile) => profile.email === person(i).email);
    expect(row(OUTPOST_BUYER)).toMatchObject({ level: 30, job: "warrior", equipped: { sword: "knight-greatsword" } });
    expect(Object.keys(row(OUTPOST_BUYER).spoils)).toEqual(OUTPOST_SPOILS);
    for (const id of OUTPOST_SPARES) expect(row(OUTPOST_BUYER).gear[id], id).toBe(1);
    expect(row(OUTPOST_WALKER)).toMatchObject({ level: 28, job: "warrior", spoils: {} });
  });
});

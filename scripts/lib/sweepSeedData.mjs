// The rows the sweep seed loads straight into tables (scripts/sweep-seed.mjs),
// as a function of the seed's clock and nothing else: no Date.now(), no
// Math.random(), so two seeds at the same instant load the same rows. What
// needs the app's own rules (an event, a request, a group's id) is made by
// the seed script through the app's mutations.

import { MAX_REPEAT } from "./verifyChecks.mjs";

export const SWEEP_PEOPLE = {
  admin: "sweep.admin@sow.org.au",
  staff: "sweep.staff@sow.org.au",
  leader: "sweep.leader@sow.org.au",
  finance: "sweep.finance@sow.org.au",
};

export const UNSW = "University of New South Wales";

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

// Forty more people on staff who have never been in the World, so its
// "Not here right now" list has more than one page to load.
const POKE_LIST = [
  "Abel", "Bree", "Cody", "Dara", "Eli", "Fern", "Gus", "Hana", "Ira", "Jae",
  "Kit", "Lena", "Milo", "Nia", "Otis", "Pia", "Quinn", "Remy", "Sol", "Tess",
  "Uma", "Vic", "Wren", "Xavi", "Yara", "Zed", "Ari", "Bo", "Cleo", "Dev",
  "Esme", "Finn", "Gia", "Hugo", "Isla", "Joon", "Kai", "Lior", "Mae", "Noor",
  "Omar",
];
export const person = (i) => ({ email: `sweep.person${i}@sow.org.au`, name: `${POKE_LIST[i]} Sweep` });

/** The Sydney calendar day `days` before the seed's clock, as YYYY-MM-DD. */
export const sydneyDay = (now, days = 0) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date(now - days * DAY));

export const monthsBefore = (day, today) => {
  const [dayYear, dayMonth] = day.split("-").map(Number);
  const [todayYear, todayMonth] = today.split("-").map(Number);
  return (todayYear - dayYear) * 12 + todayMonth - dayMonth;
};

/** The staff year the app is in at `at` (convex/model.ts currentStaffYear): it turns over in October, Sydney time. */
export const staffYearAt = (at) => {
  const [year, month] = sydneyDay(at).split("-").map(Number);
  return month >= 10 ? year + 1 : year;
};

// The devotional group: the admin owns it, the Head and two more are in it
// from its first day, and the leader and one more are invited (the seed
// script sends those two, so each has the notification as well).
export const DEVOTIONAL_GROUP = {
  name: "Sweep morning devotions",
  sharingLevel: "passage",
  daysBack: 8,
  daysAhead: 21,
  members: [SWEEP_PEOPLE.staff, person(0).email, person(1).email],
  invited: [SWEEP_PEOPLE.leader, person(2).email],
};
/** Days before the seed's clock: the admin's saved single-passage day, the empty day the editor checks fill in, and a day of two passages. */
export const DEVOTIONAL_DAYS = { single: 2, empty: 3, multi: 4 };

const devotionalRows = (now) => {
  const entry = (email, days, passage, notes, prayerPoints = "") => ({
    email,
    date: sydneyDay(now, days),
    passage,
    notes,
    prayerPoints,
    updatedAt: now - days * DAY + 7 * HOUR,
  });
  const { admin, staff } = SWEEP_PEOPLE;
  const [abel, bree] = [person(0).email, person(1).email];
  return [
    // The admin's own month: different books, and one day of two passages.
    // DEVOTIONAL_DAYS.single is saved through the app, and .empty stays empty.
    entry(admin, DEVOTIONAL_DAYS.multi, "Genesis 1-3; Psalm 1", "In the beginning, and the tree by the water.", "For the new term."),
    entry(admin, 5, "Romans 8:1-17", "No condemnation."),
    entry(admin, 6, "Psalm 23", "He leads me beside still waters.", "For rest."),
    entry(abel, 1, "Psalm 23", "The shepherd."),
    entry(abel, 2, "John 15:1-17", "Abide."),
    entry(abel, 4, "Philippians 2:1-11", "The mind of Christ."),
    entry(abel, 5, "Romans 8:1-17", "Life in the Spirit."),
    entry(bree, 1, "Matthew 5:1-12", "The Beatitudes."),
    entry(bree, 4, "Genesis 1-3; Psalm 1", "Two passages in one day."),
    entry(bree, 6, "Proverbs 3:1-12", "Trust in the Lord."),
    entry(staff, 2, "Isaiah 40:27-31", "Wings like eagles."),
    entry(staff, 5, "Romans 8:18-39", "Nothing can separate us."),
  ];
};

/** The group and its members as they'd be had everyone joined on its first day. Needs the id the app gave the group. */
export const devotionalGroupRows = (now, groupId) => {
  const { name, sharingLevel, daysBack, daysAhead, members } = DEVOTIONAL_GROUP;
  const startDate = sydneyDay(now, daysBack);
  const endDate = sydneyDay(now, -daysAhead);
  const createdAt = now - daysBack * DAY;
  const owner = SWEEP_PEOPLE.admin;
  return {
    devotionalGroups: [
      { _id: groupId, name, startDate, endDate, sharingLevel, ownerEmail: owner, memberCount: members.length + 1, createdAt, updatedAt: createdAt },
    ],
    devotionalGroupMembers: [
      { groupId, email: owner, status: "member", invitedAt: createdAt, joinedAt: createdAt, groupEndDate: endDate },
      ...members.map((email, i) => ({
        groupId,
        email,
        status: "member",
        invitedBy: owner,
        invitedAt: createdAt + (i + 1) * 60_000,
        joinedAt: createdAt + (i + 1) * HOUR,
        joinedOn: startDate,
        groupEndDate: endDate,
      })),
    ],
  };
};

// Attendance members the Possible duplicates screen pairs up. The first two
// match people on staff (Abel exactly, Bree by a short first name); the rest
// match each other. Those pairs are two members of the same name and nothing
// else to tell them apart, on purpose: the app lists a pair's two sides in
// the order of their ids, which are random, so a pair of different names (or
// with one side signed in) would swap sides from one seed to the next.
export const DUPLICATE_STAFF = [person(0), person(1)];
export const DUPLICATE_MEMBERS = [
  { name: "Abel Sweep", campus: UNSW },
  { name: "Bre Sweep", campus: UNSW },
  { name: "Jordan Lee", campus: UNSW },
  { name: "Jordan Lee", campus: UNSW },
  { name: "Mia Chen" },
  { name: "Mia Chen" },
];

// The admin's backyard, a few days in: one plant of each state the farm
// has, and animals at each age. Nothing is watered or fed on the seed's own
// day, so what shows doesn't turn on the hour the seed ran in.
const backyardRows = (now) => {
  const owner = SWEEP_PEOPLE.admin;
  const by = (email, name, at) => ({ at, email, name });
  const mine = (at) => by(owner, "Sweep Admin", at);
  const daysAgo = (days) => now - days * DAY;
  return {
    worldFarms: [
      { owner, plots: 6, seeds: { lettuce: 4, carrot: 2 }, crops: { lettuce: 3 }, giftAt: daysAgo(6), feed: { grain: 5, hay: 2 }, goods: { egg: 2 }, nameTags: 1 },
    ],
    worldPlants: [
      // Ripe: lettuce takes a day.
      { owner, plot: 0, crop: "lettuce", plantedAt: daysAgo(3), waterings: [mine(daysAgo(1))] },
      // Still in its first day, which needs no water.
      { owner, plot: 1, crop: "carrot", plantedAt: daysAgo(1), waterings: [] },
      // Half grown and thirsty today; the Head watered it yesterday.
      { owner, plot: 2, crop: "tomato", plantedAt: daysAgo(3), waterings: [by(SWEEP_PEOPLE.staff, "Sweep Staff", daysAgo(1))] },
      // Never watered: wilted.
      { owner, plot: 3, crop: "strawberry", plantedAt: daysAgo(3), waterings: [] },
    ],
    worldWaterers: [{ email: SWEEP_PEOPLE.staff, owner }],
    worldBuildings: [
      { owner, kind: "coop", boughtAt: daysAgo(6) },
      { owner, kind: "barn", boughtAt: daysAgo(3) },
    ],
    worldAnimals: [
      // A hen with an egg to collect, fed every day but today.
      { owner, kind: "chicken", name: "Henrietta", boughtAt: daysAgo(6), feedings: [4, 3, 2, 1].map((days) => mine(daysAgo(days))) },
      { owner, kind: "chicken", name: "Pip", boughtAt: daysAgo(1), feedings: [] },
      { owner, kind: "cow", name: "Daisy", boughtAt: daysAgo(3), feedings: [mine(daysAgo(1))] },
      // A grown cow with milk waiting, fed every day but today (a cow grows in 5 fed days).
      { owner, kind: "cow", name: "Bessie", boughtAt: daysAgo(8), feedings: [6, 5, 4, 3, 2, 1].map((days) => mine(daysAgo(days))) },
    ],
  };
};

const NOTICES = [
  { title: "Working bee", text: "Saturday 9am at the shed. Bring gloves and a hat." },
  { title: "Garden rules", text: "Water a neighbour's plants when they're away, and shut the coop gate behind you." },
  { text: "Mahjong night is Thursday in the Café. Beginners welcome." },
];

// Enough scores that the games' leaderboards run past their first page, with
// the admin's own best part way down Mystic Man's.
const LEADERBOARD_PLAYERS = 40;
const scoreRows = (now, versionedBoards) => {
  const scores = [];
  for (const game of ["shooter", "runner"]) {
    for (let i = 0; i < LEADERBOARD_PLAYERS; i++) {
      const player = `sweep.player${String(i + 1).padStart(2, "0")}`;
      scores.push({ email: `${player}@sow.org.au`, game, score: 5000 - i * 100, runId: `seed-${game}-${player}` });
    }
  }
  scores.push({ email: SWEEP_PEOPLE.admin, game: "runner", score: 2050, runId: "seed-runner-admin" });
  if (versionedBoards) scores.push(...scores.map((row) => ({ ...row, version: 2, runId: `${row.runId}-v2` })));
  return scores.map((row) => ({ ...row, durationMs: 60_000, playedAt: now - DAY, updatedAt: now - DAY }));
};

// People in games right now, for the Games list's "playing" line: two in
// Mystic Man with their World faces and one in Swoop. Loaded rows have no
// heartbeat, so they stay for the whole run.
const PLAYING = [
  { i: 0, game: "runner", look: { skin: 2, hair: 3, hairColour: 1, shirt: 1, hat: 0 } },
  { i: 1, game: "runner", look: { skin: 6, hair: 2, hairColour: 6, shirt: 3 } },
  { i: 2, game: "glider", look: { skin: 9, hair: 1, hairColour: 9, shirt: 5 } },
];
// Five people in Hop, for the arcade card that counts the rest ("Dara and 4
// others are playing"). In the game only: not in the app's presence, so the
// People panel and the World's counts are as they were.
const HOP_CROWD = [3, 4, 5, 6, 7];
// The Plains, for the profile's fighter (person-card) and the fountain's aura
// (fountain-aura). The leader and everyone not here (from person 3 on) have
// been to the fields, with gear by level; the three in the app never have, so
// their profile says so. The last three are one per fountain-aura run (CI
// runs each check up to three times on one backend): Lv. 1, 12 HP short of
// their 50, so the fountain heals them for two ticks and then they're full.
export const FOUNTAIN_PEOPLE = [37, 38, 39];
export const CHAT_PEOPLE = [46, 47];
export const CHAT_VISITOR = 690;
export const CLASSED_PERSON = 36;
export const CREEP_ARCHER = 33;
export const POTION_PERSON = 35;
export const BAG_EQUIP_PERSON = 28;
export const BEACH_PERSON = 29;
// The Beach check's Warriors (plains-beach), BEACH_PERSON first: one a run, enough for verify's most runs (MAX_REPEAT).
// Forest 1's monsters bump it on the way to the gates and the HP it loses stays lost, so one Warrior was felled on the
// ninth run of ten. The rest come after the Lantern Camp's numbers (272, 273), with room to spare.
export const BEACH_PEOPLE = [BEACH_PERSON, ...Array.from({ length: MAX_REPEAT - 1 }, (_, i) => 280 + i)];
export const HIGHLANDS_PERSON = 40;
export const FENCE_PERSON = 60;
export const POTION_PERSON_HOLDS = { "red-potion": 20, "greater-potion": 8, "mega-potion": 4 };
export const HURT_PEOPLE = [30, 31, 32];
export const HP_WATCHER = 34;
export const HURT_HP = 24;
export const PARTY_PEOPLE = [48, 49, 50];
export const CLASS_NOTICE_PERSON = 56;
export const CLASS_QUESTED_PERSON = 57;
export const LEVEL_UP_WATCHER = 52;
export const LEVEL_UP_PEOPLE = [53, 54, 55];
export const ONE_KILL_TO_LV2 = 73;
export const MAP_COUNT_TRAVELLER = LEVEL_UP_WATCHER;
export const MAP_COUNT_VIEWER = 55;
export const MAP_ZOOM_PERSON = 64;
export const SKILLS_BEGINNER = 72;
export const SKILLS_CLASSED = 73;
export const SKILLS_SPENDER = 74;
export const SKILLS_MAXED = 75;
// The ranks-back check (plains-ranks-back): Lv. 30 Warriors saved before class skills went to rank 5 (17 Dec 2026),
// in the old ranks 1 to 10 with no `classRanks`, so 11 points come back (RANKS_BACK_POINTS) and the Skills window says
// so once. Dismissing it is for good, so one a run on each platform, enough for verify's most runs (MAX_REPEAT). The
// iOS check's run n (verify.mjs passes it as ATTEMPT, "01" to "20") signs in as person 400 + n: "sweep.person4${ATTEMPT}"
// (CodeRabbit on #994: one Warrior for every iOS run saw no notice from the second).
export const RANKS_BACK_PEOPLE = Array.from({ length: MAX_REPEAT }, (_, i) => 360 + i);
export const RANKS_BACK_IOS_PEOPLE = Array.from({ length: MAX_REPEAT }, (_, i) => 401 + i);
export const RANKS_BACK_POINTS = 11;
// The skill tree check (plains-skill-tree): Mages at each stage of Twin Claw's
// pair of upgrades. Choosing is for good, so there's one chooser a run, enough
// for verify's most runs of a check (MAX_REPEAT): three ran out on the fourth
// run of --repeat, so a flake rate couldn't be measured. The rest come after
// the map layouts' numbers.
// The admin is one more Mage with both upgrades open: the iOS check signs in as the admin (as every iOS check
// does), reads the warning and cancels, so it leaves the choice as it found it.
export const UPGRADE_CHOOSERS = [80, 81, 82, ...Array.from({ length: MAX_REPEAT - 3 }, (_, i) => 255 + i)];
export const UPGRADE_LOCKED = 83;
export const UPGRADE_CASTER = 84;
// The Mage's other two pairs: one who took Warp and Guardian Light, one who took Nova Step and Sanctuary, each
// with a point left, so the check casts all four in The Plains 1. Their HP is low so the heals have HP to give.
export const UPGRADE_WARPER = 85;
export const UPGRADE_NOVA = 86;
// The Archer's three pairs: one who took Triple Shot, Pinning Shot and Falling Star, one who took Piercing Arrow,
// Scatter Shot and Arrow Storm, each at rank 3, so the check casts all six in The Plains 1.
export const UPGRADE_TRIPLE = 87;
export const UPGRADE_PIERCER = 88;
// The Rogue's three pairs: one who took Triple Stab, Shadow Step and Blade Storm, one who took Backstab, Smoke Bomb
// and Dagger Volley, each at rank 3, so the check casts all six in The Plains 1.
export const UPGRADE_STABBER = 89;
export const UPGRADE_BACKSTABBER = 90;
// The Warrior's three pairs: one who took Crushing Blow, Stunning Charge and Fortress, one who took Whirlwind, Trample
// and War Cry, each at rank 3, so the check casts all six in The Plains 1.
export const UPGRADE_CRUSHER = 91;
export const UPGRADE_WHIRLER = 92;
// The Mage's layer 3 (plains-mage-layer3): one on the Triple Claw, Warp and Guardian Light paths with Claw Barrage,
// Singularity and Lifeward at rank 2, one on the others with Pyroblast, Shock Step and Hallowed Ground, so the check
// casts the four that need no monster in The Plains 1 and plays the other two on the Skills window. The first holds
// coins, so Wilfred's path rows can be tapped (the check cancels, so nothing is spent). HP low, for the heals: the heals
// leave them higher, and leaving saves it, so one pair a run, enough for verify's most runs (MAX_REPEAT; CodeRabbit on #1013).
export const LAYER3_CLAWS = [322, ...Array.from({ length: MAX_REPEAT - 1 }, (_, i) => 421 + i)];
export const LAYER3_PYROS = [323, ...Array.from({ length: MAX_REPEAT - 1 }, (_, i) => 421 + MAX_REPEAT - 1 + i)];
export const LAYER3_COINS = 150;
// The Archer's layer 3 (plains-archer-layer3): one on the Triple Shot, Pinning Shot and Falling Star paths with Deadeye,
// Nailing Shot and Starfall at rank 2, one on the others with Ballista Bolt, Suppressing Fire and Storm Wall. The check
// casts Starfall and Storm Wall in The Plains 1, which leaves nothing behind, so one pair serves every run.
export const LAYER3_DEADEYE = 324;
// The layer 3s in the tree (plains-layer3-tree): a Mage with Triple Claw and Warp at rank 5 and Guardian Light at 3, no
// layer 3 yet, so the tree shows Claw Barrage and Singularity ready to learn, Lifeward locked, and the other path's off
// it. The check learns Claw Barrage, so one a run on each of web and iOS (the iOS check is person 500 + its ATTEMPT).
export const LAYER3_READY_PEOPLE = Array.from({ length: MAX_REPEAT }, (_, i) => 326 + i);
export const LAYER3_READY_IOS_PEOPLE = Array.from({ length: MAX_REPEAT }, (_, i) => 501 + i);
export const MASTERY_READY_PEOPLE = Array.from({ length: MAX_REPEAT }, (_, i) => 460 + i);
export const LAYER3_WALLER = 325;
// The Rogue's layer 3 (plains-rogue-layer3): one on the Triple Stab, Shadow Step and Blade Storm paths with Flurry, Twin
// Shadows and Cyclone at rank 2, one on the others with Assassinate, Smoke Screen and Barbed Volley. The check casts
// Cyclone and Smoke Screen in The Plains 1, which leave nothing behind, so one pair serves every run.
export const LAYER3_CYCLONE = 346;
export const LAYER3_SMOKE = 347;
// The Warrior's layer 3 (plains-warrior-layer3): one on the Crushing Blow, Stunning Charge and Fortress paths with Stagger
// Blow, Juggernaut and Thornwall at rank 2, one on the others with Tempest, Battering Ram and Rallying Cry. The check casts
// Thornwall and Rallying Cry in The Plains 1, which leave nothing behind, so one pair serves every run.
export const LAYER3_THORNS = 348;
export const LAYER3_RALLY = 349;
// The Mage's fourth skill (plains-mage-fourth): Lv. 45 Mages with Arcane Orb at rank 5, one on the Meteor Orb path with
// Meteor Shower at rank 2, one on the Orb Explosion path with Chain Reaction at rank 2; and a Lv. 19 Mage, for whom Arcane
// Orb is still shut. The check casts Meteor Shower and Chain Reaction in The Plains 1 and learns nothing, so one each
// serves every run.
export const FOURTH_METEOR = 350;
export const FOURTH_CHAIN = 351;
export const FOURTH_SHUT = 352;
// The Archer's fourth skill (plains-archer-fourth): Lv. 45 Archers with Hawk Companion at rank 5, one on the Raptor path
// with Sky Hunter at rank 2, one on the Scout Hawk path with Eagle Eye at rank 2. The check calls each hawk in The
// Highlands 1 and learns nothing, so one each serves every run.
export const FOURTH_SKY = 353;
export const FOURTH_EAGLE = 354;
// The Rogue's fourth skill (plains-rogue-fourth): Lv. 45 Rogues with Shadow Clone at rank 5, one on the Twin Fang path
// with Shadow Dance at rank 2, one on the Split Shade path with Shadow Army at rank 2. The check calls each one's
// shadows in The Highlands 1 and learns nothing, so one each serves every run.
export const FOURTH_DANCE = 355;
export const FOURTH_ARMY = 356;
// The Warrior's fourth skill (plains-warrior-fourth): Lv. 45 Warriors with Leap at rank 5, one on the Earthquake path
// with Aftershock at rank 2, one on the Guardian Leap path with Last Stand at rank 2. The check leaps with each in The
// Highlands 1 and learns nothing, so one each serves every run.
export const FOURTH_QUAKE = 357;
export const FOURTH_STAND = 358;
// The attack range ring (plains-reach-ring): a Lv. 20 fighter of each class, ring on by default. The check only looks
// and flips a setting saved in its own browser, so one each serves every run.
export const REACH_PEOPLE = { warrior: 380, archer: 381, mage: 382, rogue: 383 };
// The blink over a wall check (plains-blink-walls): a Mage with Warp who crosses The Mountains 1's rock. Lv. 75, so the
// wolves there take little of their HP in the few seconds a run spends, and one serves every run.
export const BLINK_WALLS_PERSON = 384;
// The mini bosses check's fighter (plains-minis, web): a Lv. 74 Warrior, high enough to teleport to every map that has one.
export const MINI_BOSS_PERSON = 385;
export const TEMPLE_LEADER = 386;
export const TEMPLE_FRIEND = 387;
export const CELLAR_LEADER = 388;
export const CELLAR_FRIEND = 389;
export const QUARRY_LEADER = 390;
export const QUARRY_FRIEND = 391;
export const LANTERN_CAMP_LAST = { lastPlace: "cavecamp", lastX: -1.5999999999999996, lastZ: 1.1999999999999993 };
const QUARRY_NAMES = { [QUARRY_LEADER]: "Opal Sweep", [QUARRY_FRIEND]: "Rocky Sweep" };
export const PLAINS_ONE_LAST = { lastPlace: "plains1", lastX: -9.4, lastZ: 6.4 };
const CELLAR_NAMES = { [CELLAR_LEADER]: "Coco Sweep", [CELLAR_FRIEND]: "Benny Sweep" };
export const OUTPOST_LAST = { lastPlace: "outpost", lastX: -0.3000000000000007, lastZ: -2.7 };
const TEMPLE_NAMES = { [TEMPLE_LEADER]: "Marnie Sweep", [TEMPLE_FRIEND]: "Teddy Sweep" };
// The boss checks' Lv. 30 Warriors, one a boss: each waits out its boss's first coming and draws its moves.
export const BOSS_MONKEY_FIGHTER = 93;
export const BOSS_BULL_FIGHTER = 94;
// The top gear check's fighters (plains-top-gear), web and iOS: Mages at the cap, Lv. 75, in the Railsteel set with the
// Lv. 70 staff, who also own the Sunforged set and the Lv. 60 staff. No class skills, so all 68 points are unspent.
export const TOP_GEAR_PERSON = 99;
export const TOP_GEAR_IOS_PERSON = 98;
// The Ruins check's fighter (plains-ruins): a Lv. 31 Warrior, high enough to teleport to The Ruins 3. The Golem King
// check's (plains-golem-king): a Lv. 35 Warrior in the Runed set, so the boss's slam doesn't end the check at once.
export const RUINS_PERSON = 95;
export const BOSS_GOLEM_FIGHTER = 96;
// The iOS Ruins check's own fighter (plains-ruins.ios.yaml), apart from the web Golem King check's: one backend serves
// both (CodeRabbit on #874).
export const RUINS_IOS_PERSON = 97;
// The Mountains check's fighter (plains-mountains): a Lv. 43 Warrior in the Runed set, high enough to teleport to The
// Mountains 3. The Great Yeti check's (plains-great-yeti): a Lv. 50 one, as the Golem King's.
export const MOUNTAINS_PERSON = 105;
export const BOSS_YETI_FIGHTER = 106;
// The flyers check's fighters (plains-flyers): Lv. 45 Warriors with the Starter sword, a pair a run, one to watch a bat
// in The Ruins 1 and one an eagle in The Mountains 2. Each starts from full HP, since each takes a dive every few
// seconds while it watches (about 300 HP a bat run), and the HP stays down for the next run on the same backend: a
// third run on the same pair fell before the bat dived (#886's CI). Enough pairs for verify's most runs of a check
// (MAX_REPEAT; CodeRabbit on #886). No kills, so they never reach a leaderboard. Their row is FLYERS_ROW, below.
export const FLYERS_PEOPLE = Array.from({ length: 2 * MAX_REPEAT }, (_, i) => 107 + i);
// The Charge check's fighters (plains-charge): Lv. 30 Warriors with Charge at rank 5 and no upgrade, who charge The
// Ruins 2's skeletons and mummies (they live through it, so the stun shows). Those hit back, and the HP stays down for
// the next run: one Warrior fell before the fourth run's charge (#931). So one a run, enough for verify's most runs
// (MAX_REPEAT), the rest after HEAL_PAIRS' numbers. No kills, so they never reach a leaderboard.
export const CHARGE_PEOPLE = [147, ...Array.from({ length: MAX_REPEAT - 1 }, (_, i) => 228 + i)];
// The Awakening check's fighters (plains-awakening): Lv. 30 Warriors with a full Ultimate meter and 250 of their 425
// HP, so the lifesteal shows. Casting it empties the meter, so one a run, enough for verify's most runs (MAX_REPEAT).
// No kills, so they never reach a leaderboard.
export const AWAKENING_PEOPLE = Array.from({ length: MAX_REPEAT }, (_, i) => 148 + i);
// The bonfire check's fighters (plains-bonfire): Lv. 30 Warriors with 250 of their 425 HP, who walk to The Outpost's
// bonfire and heal there. They leave full, so one a run, enough for verify's most runs (MAX_REPEAT). No kills.
export const BONFIRE_PEOPLE = Array.from({ length: MAX_REPEAT }, (_, i) => 168 + i);
// The Arcane Beam check's fighters (plains-arcane-beam): Lv. 35 Mages, high enough to teleport to The Ruins 3, whose
// mummies and golems last much of the beam, with a full Ultimate meter and potions for the walk. Casting it empties
// the meter, so one a run, enough for verify's most runs (MAX_REPEAT). After BEACH_PEOPLE's last (298). No kills.
export const BEAM_PEOPLE = Array.from({ length: MAX_REPEAT }, (_, i) => 300 + i);
// The Group Heal check's pairs (plains-group-heal): a Lv. 12 Mage with Group Heal at 100 of 128 HP and a Lv. 12 friend
// at 100 of 160, a pair a run. One pair for every run used to be healed a little nearer full each time: the fourth run
// on one backend had 5 HP to give the friend, and the fifth none (verify --repeat 6, 12 Dec 2026). Enough pairs for
// verify's most runs of a check (MAX_REPEAT).
export const HEAL_PAIRS = Array.from({ length: MAX_REPEAT }, (_, i) => ({ mage: 188 + 2 * i, friend: 189 + 2 * i }));
// The iOS Mountains check's own fighter (plains-mountains.ios.yaml), apart from the web check's, as for the Ruins.
export const MOUNTAINS_IOS_PERSON = 104;
// The Desert check's fighter (plains-desert): a Lv. 50 Warrior, high enough to teleport to The Desert 1 and
// no further, in Dragonscale with the Lv. 50 greatsword so the walk on to The Desert 2 doesn't end in a fall.
export const DESERT_PERSON = 103;
// The Caverns check's fighters (plains-caverns, web and iOS): Lv. 48 Warriors, high enough to teleport to The Caverns 1,
// in the best they can wear (Obsidian and the Lv. 40 greatsword: Dragonscale needs Lv. 50, and a piece too high for
// you is taken off as you join; CodeRabbit on #935) with Grand Elixirs to drink, so a walk in the dark among
// glow-worms (a touch takes 103 to 116 of 650 HP) doesn't end in a fall.
export const CAVERNS_PERSON = 247;
export const CAVERNS_IOS_PERSON = 248;
export const CAVERNS_LEVEL = 48;
export const CAVERNS_KIT = {
  gear: { "warlord-greatsword": 1, "obsidian-helmet": 1, "obsidian-plate": 1 },
  equipped: { sword: "warlord-greatsword", helmet: "obsidian-helmet", body: "obsidian-plate" },
};
// The Caverns 2 and 3 check's fighters (plains-caverns-deep, web and iOS): Lv. 55 Warriors, high enough to teleport to
// either, in Dragonscale with the Lv. 50 greatsword (all Lv. 50, so none of it is taken off as they join) and Grand
// Elixirs, so a walk among crabs and boulder bugs (a roll takes up to 163) doesn't end in a fall.
export const CAVERNS_DEEP_PERSON = 249;
export const CAVERNS_DEEP_IOS_PERSON = 250;
export const CAVERNS_DEEP_LEVEL = 55;
// The Crystal Spider check's fighter (plains-crystal-spider, web) and The Caverns 4's iOS one (plains-crystal-spider.ios.yaml):
// Lv. 62 Warriors, high enough to teleport to The Caverns 4, in Sunforged with the Lv. 60 greatsword (all Lv. 60) and
// Grand Elixirs, so the walk among spiderlings and wisps and up to the spider (its stomp takes up to 230) doesn't end
// at once. The Crystal helmet is Lv. 65, so neither can wear it.
export const CRYSTAL_SPIDER_FIGHTER = 251;
export const CAVERNS_FOUR_IOS_PERSON = 252;
// The redrawn maps' layout check's fighters (plains-map-layouts, web and iOS): Lv. 74 Warriors, high enough to teleport
// to every map redrawn so far, The Metro 4 the highest, apart from the Lv. 7 one plains-teleport signs in as.
export const MAP_LAYOUTS_PERSON = 253;
export const MAP_LAYOUTS_IOS_PERSON = 254;
export const CAVERNS_FOUR_LEVEL = 62;
// The Lantern Camp check's fighters (plains-cave-camp, web and iOS): Lv. 60 Warriors, high enough to teleport to the camp
// and to buy from Wilfred's Lv. 60 list, in Sunforged with Grand Elixirs for the walk through The Caverns 2's gate and
// back, and CAVE_CAMP_COINS each: the web check buys a Sunforged helmet and sells it back for half each run, so it
// costs half the helmet a run, and the coins last verify's most runs (MAX_REPEAT): 2,000 ran out on the 14th (CodeRabbit
// on #951). After UPGRADE_CHOOSERS' last (271).
export const CAVE_CAMP_PERSON = 272;
export const CAVE_CAMP_IOS_PERSON = 273;
// The Metro check's fighters (plains-metro, web and iOS): Lv. 66 Warriors, high enough for The Desert 3's stairs down
// to The Metro 1 (Lv. 65), in Sunforged with the Crystal helmet (Lv. 65) and Grand Elixirs, so a walk among tunnel rats
// (a bite takes up to 151) and under a train (a fifth of their HP, never the last of it) doesn't end in a fall. The
// Metro 1 isn't on the World map yet, so the web one teleports to The Desert 3 and walks down; the iOS one, which can't
// walk there (Maestro finds nothing inside a Plains map), was last in The Metro 1 (METRO_IOS_LAST), so the World puts it
// back there as it opens.
export const METRO_PERSON = 274;
export const METRO_IOS_PERSON = 275;
export const METRO_LEVEL = 66;
/** maxHp(METRO_LEVEL, "warrior"), which a test pins: the web check measures the train's fifth of it. */
export const METRO_MAX_HP = 875;
/**
 * Where the iOS fighter left the World: The Metro 1's arrival spot (PLAINS.metro1.start, which a test pins). A field
 * puts whoever comes back to it at its start (`arrivalSpot`), wherever they were saved, so it can't be put on the line.
 */
export const METRO_IOS_LAST = { lastPlace: "metro1", lastX: -5.9, lastZ: 6.6 };
// The Metro 2 check's fighters (plains-metro-2, web and iOS): Lv. 68 Warriors in the same kit, among rats, lamp moths
// and drain eels. The Metro 2 isn't on the World map either, and walking there takes The Desert 3's stairs and The
// Metro 1's line, so both were last in The Metro 2 (METRO_TWO_LAST): the World puts them back there as it opens, and
// each run ends there, so the next starts there too.
export const METRO_TWO_PERSON = 276;
export const METRO_TWO_IOS_PERSON = 277;
export const METRO_TWO_LEVEL = 68;
/** The Metro 2's arrival spot (PLAINS.metro2.start, which a test pins). */
export const METRO_TWO_LAST = { lastPlace: "metro2", lastX: -14.9, lastZ: -1.7999999999999998 };
// The Metro 3 check's fighters (plains-metro-3, web and iOS): Lv. 71 Warriors in the Lv. 70 kit, among track crickets,
// rust centipedes and drain eels, last in The Metro 3 (METRO_THREE_LAST) as The Metro 2's are in theirs.
export const METRO_THREE_PERSON = 278;
export const METRO_THREE_IOS_PERSON = 279;
export const METRO_THREE_LEVEL = 71;
/** The Metro 3's arrival spot (PLAINS.metro3.start, which a test pins). */
export const METRO_THREE_LAST = { lastPlace: "metro3", lastX: -14.9, lastZ: -5.4 };
// The Metro 4 check's fighters (plains-metro-4, web and iOS): Lv. 74 Warriors in the Lv. 70 kit, among rust centipedes,
// clockwork porters and a fuse sprite, with the Runaway Engine lapping its loop; last in The Metro 4 (METRO_FOUR_LAST)
// as The Metro 3's are in theirs, so the World puts them back there and each run ends there.
export const METRO_FOUR_PERSON = 320;
export const METRO_FOUR_IOS_PERSON = 321;
export const METRO_FOUR_LEVEL = 74;
/** The Metro 4's arrival spot (PLAINS.metro4.start, which a test pins). */
export const METRO_FOUR_LAST = { lastPlace: "metro4", lastX: 15.5, lastZ: 2.5 };
export const CLOUDTOP_PERSON = 480;
export const CLOUDTOP_LAST = { lastPlace: "metro3", lastX: -0.6000000000000014, lastZ: 10 };
export const CLOUDTOP_IOS_PEOPLE = [629, 630, 631];
export const CLOUDTOP_IOS_LAST = [
  { lastPlace: "cloudtop", lastX: 0, lastZ: 8.5 },
  { lastPlace: "cloudtop2", lastX: 0, lastZ: 8.6 },
  { lastPlace: "cloudtop3", lastX: 0, lastZ: 10.5 },
];
// The Terraces check's fighters (plains-terraces, web and iOS): Lv. 43 Warriors. Each was last in one of
// the maps and the World puts them back there. The web one walks through all four, in from The Outpost and out to The
// Mountains 2; Maestro can't walk, so iOS has one in each map (TERRACES_IOS_PEOPLE).
export const TERRACES_PERSON = 600;
export const TERRACES_IOS_PEOPLE = [601, 602, 603, 604];
/** One in each map for the check that fights the monsters (plains-terraces-monsters), with elixirs to last it. */
export const TERRACES_FIGHT_PEOPLE = [605, 606, 607, 608];
/** The Paper Dragon check's (plains-paper-dragon), one a run. */
export const TERRACES_DRAGON_PEOPLE = Array.from({ length: MAX_REPEAT }, (_, i) => 609 + i);
export const TERRACES_LEVEL = 43;
/** Each map's arrival spot (PLAINS.terraces1.start and on, which a test pins). */
export const TERRACES_LAST = [
  { lastPlace: "terraces1", lastX: 12.4, lastZ: 6 },
  { lastPlace: "terraces2", lastX: 13.1, lastZ: 5.7 },
  { lastPlace: "terraces3", lastX: 6.9, lastZ: 16.4 },
  { lastPlace: "terraces4", lastX: 0, lastZ: 9.2 },
];
const TERRACES_FIGHTERS = [{ i: TERRACES_PERSON, last: TERRACES_LAST[0] }, ...[TERRACES_IOS_PEOPLE, TERRACES_FIGHT_PEOPLE].flatMap((people) => people.map((i, n) => ({ i, last: TERRACES_LAST[n] }))), ...TERRACES_DRAGON_PEOPLE.map((i) => ({ i, last: TERRACES_LAST[3] }))];
/** GEAR["sunforged-helmet"].price, which the test pins. */
export const CAVE_CAMP_HELMET = 280;
export const CAVE_CAMP_COINS = CAVE_CAMP_HELMET + (MAX_REPEAT - 1) * (CAVE_CAMP_HELMET - Math.floor(CAVE_CAMP_HELMET / 2));
const CAVERNS_FOUR_KIT = {
  gear: { "sunforged-greatsword": 1, "sunforged-helmet": 1, "sunforged-plate": 1 },
  equipped: { sword: "sunforged-greatsword", helmet: "sunforged-helmet", body: "sunforged-plate" },
};
export const CAVERNS_DEEP_KIT = {
  gear: { "dragonslayer-greatsword": 1, "dragonscale-helmet": 1, "dragonscale-plate": 1 },
  equipped: { sword: "dragonslayer-greatsword", helmet: "dragonscale-helmet", body: "dragonscale-plate" },
};
// The Outpost check's two (plains-outpost): a Lv. 30 Warrior who teleports in and trades with Daniel Kim, holding two
// Bull horns and a spare Iron helmet to sell, and a Lv. 28 one, under The Outpost's Lv. 30, who walks in from The
// Ruins 2.
export const OUTPOST_BUYER = 100;
export const OUTPOST_WALKER = 101;
// The iOS Outpost check's own Lv. 30 Warrior (plains-outpost.ios.yaml), apart from the web check's two: one backend
// serves both.
export const OUTPOST_IOS_PERSON = 102;
// The HP bar check (plains-hpbar-now): a level-2 fighter, so a snail takes a few hits and its bar drops more than
// once. They have a fields row from the list above and play no other part, with Lv. 1 armour and red potions
// (`HPBAR_ARMOUR`): HP lost in one of `--repeat`'s runs is still gone in the next, and the snails killed a bare Lv. 2
// before the check was done (CI on #1003, while they touched 15% harder). The check drinks when low.
export const HPBAR_PERSON = 21;
export const HPBAR_ARMOUR = {
  gear: { "leather-cap": 1, "padded-tunic": 1 },
  equipped: { sword: "starter-sword", helmet: "leather-cap", body: "padded-tunic" },
  potions: { "red-potion": 60 },
  potionSlot: "red-potion",
};
export const QUEST_KILLER = 76;
export const QUEST_KILLER_QUESTS = { "snail-trouble": { kills: 3, progress: { "green-snail": 3, sprout: 0, "blue-snail": 0 } }, "feeling-blue": { kills: 5, progress: { "blue-snail": 5, ladybug: 0, "red-snail": 0 } }, "into-the-woods": { kills: 4, progress: { mushroom: 3, pinecone: 0, slime: 1 } } };
export const KIT_PERSON = 77;
export const KIT_BEGINNER = 78;
// The Caverns 2's three quests, claimed (each three monsters): the Quests tab check reads the widest claimed row, The
// Burrows' 24, 16 and 8 and "48 defeated", on a phone.
const KIT_CAVERNS_CLAIMED = (now) => ({
  molehills: { kills: 15, killsBy: { "glow-worm": 8, mole: 5, "pale-newt": 2 }, acceptedAt: now - DAY, doneAt: now - DAY },
  "under-your-feet": { kills: 30, killsBy: { "glow-worm": 15, mole: 10, "pale-newt": 5 }, acceptedAt: now - DAY, doneAt: now - DAY },
  "the-burrows": { kills: 48, killsBy: { "glow-worm": 24, mole: 16, "pale-newt": 8 }, acceptedAt: now - DAY, doneAt: now - DAY },
});
const KIT_ROW = {
  kills: 400,
  level: 15,
  job: "warrior",
  classQuest: { doneAt: 0 },
  gear: { "apprentice-greatsword": 1, "steel-sword": 1, "bronze-helmet": 1, "iron-mail": 1, "leather-cap": 1 },
  equipped: { sword: "apprentice-greatsword", helmet: "bronze-helmet" },
  spoils: { "green-snail-shell": 14, "blue-snail-shell": 6, "tree-branch": 3, "mushroom-cap": 9 },
  potions: { "red-potion": 12, "greater-potion": 3 },
};
const HIGHLANDS_LEVEL = { level: 24, job: "warrior", gear: { "knight-greatsword": 1 }, equipped: { sword: "knight-greatsword" }, classQuest: { doneAt: 0 } };
const TOP_GEAR_ROW = {
  level: 75,
  job: "mage",
  gear: { "sunfire-staff": 1, "railsteel-staff": 1, "sunforged-helmet": 1, "sunforged-plate": 1, "railsteel-helmet": 1, "railsteel-plate": 1 },
  equipped: { sword: "railsteel-staff", helmet: "railsteel-helmet", body: "railsteel-plate" },
  classQuest: { doneAt: 0 },
};
const RUINS_LEVEL = { level: 31, job: "warrior", gear: { "champion-greatsword": 1, "runed-helmet": 1, "runed-plate": 1 }, equipped: { sword: "champion-greatsword", helmet: "runed-helmet", body: "runed-plate" }, classQuest: { doneAt: 0 } };
// Lv. 50 (the cap until 13 Dec): monsters hit as hard at any level, so only max HP grows with it (38% over Lv. 35). At Lv. 35 the
// Warrior fell in every run of the boss check, at times before the Golem King's far moves came round (9 Dec).
const GOLEM_FIGHTER_ROW = { level: 50, job: "warrior", gear: { "champion-greatsword": 1, "runed-helmet": 1, "runed-plate": 1 }, equipped: { sword: "champion-greatsword", helmet: "runed-helmet", body: "runed-plate" }, classQuest: { doneAt: 0 } };
// Potions for a boss's fighter, in its potion slot (plainsBossCheck.mjs drinks them): it waits a minute or more for the
// boss among the map's own monsters. As many as anyone can carry, so every run on one backend has some.
export const BOSS_FIGHTER_POTIONS = { potions: { "grand-elixir": 100 }, potionSlot: "grand-elixir" };
// Awakening's fighter drinks a smaller one, which leaves them short of full HP: the form's heals show only then.
const AWAKENING_POTIONS = { potions: { "mega-potion": 100 }, potionSlot: "mega-potion" };
// The flyers check hits a bat once and needs it alive to fly: with the Golem King fighter's Champion greatsword a
// critical (5%) did 905 to 984 of its 680 HP. And a roll is a hash of the fighter, the monster's id and its HP, so going
// back for the same unhurt bat rolled the same critical again (#918's CI, run 48987807720). The Starter sword's critical
// does 566 at most. Obsidian and potions (the check drinks them) keep the Warrior up through the dives. Lv. 45, high
// enough for The Mountains 2: since the 17 Dec curve a Lv. 50's hardest critical, 2,631, would kill a bat (2,615 HP);
// a Lv. 45's is 1,868 at most.
export const FLYERS_ROW = { level: 45, job: "warrior", gear: { "obsidian-helmet": 1, "obsidian-plate": 1 }, equipped: { sword: "starter-sword", helmet: "obsidian-helmet", body: "obsidian-plate" }, ...BOSS_FIGHTER_POTIONS, classQuest: { doneAt: 0 } };
// The Outpost buyer sells a spare Leather cap to Daniel Kim a run and buys it back from Wilfred before the check ends.
// It also sells one spoil stack, which nothing in the app can buy back: verify runs a check up to three times on one
// backend (--repeat asks for more), and five stacks keep five runs' sales real.
export const OUTPOST_SPOILS = ["gold-collar", "bull-horn", "hawk-feather", "boar-tusk", "antler", "bat-wing"];
export const OUTPOST_SPARES = ["iron-helmet", "bronze-helmet", "leather-cap", "steel-helmet", "iron-mail"];
export const OUTPOST_SOLD_SPARE = "leather-cap";
const OUTPOST_LEVEL = { level: 30, job: "warrior", gear: { "knight-greatsword": 1, ...Object.fromEntries(OUTPOST_SPARES.map((id) => [id, 1])) }, equipped: { sword: "knight-greatsword" }, spoils: Object.fromEntries(OUTPOST_SPOILS.map((id) => [id, 2])), classQuest: { doneAt: 0 } };
const BEACH_LEVEL = { level: 15, job: "warrior", gear: { "apprentice-greatsword": 1 }, equipped: { sword: "apprentice-greatsword" }, classQuest: { doneAt: 0 } };
// The Group Heal pair's HP: room for one full heal each (28 of the Mage's 28, 56 of the friend's 60), and otherwise as
// much as they can have. At 5 HP a snail felled the Mage before the heal (#885's CI shard), and then the friend while
// the Mage charged (run 48945541314, 12 Dec 2026).
const HEAL_HP = 100;
const HEAL_MAGE_ROW = { level: 12, hp: HEAL_HP, job: "mage", jobSkills: [{ id: "groupheal", level: 1 }], gear: { "apprentice-staff": 1 }, equipped: { sword: "apprentice-staff" }, classQuest: { doneAt: 0 } };
const CLASSED = { level: 12, job: "archer", jobSkills: [{ id: "doubleshot", level: 2 }, { id: "rollshot", level: 1 }], gear: { "apprentice-bow": 1 }, equipped: { sword: "apprentice-bow" }, classQuest: { doneAt: 0 } };
const SKILLS_BEGINNER_ROW = { level: 6, skills: [{ id: "heavy", level: 2 }, { id: "dash", level: 1 }], gear: { "bronze-sword": 1 }, equipped: { sword: "bronze-sword" } };
const SKILLS_CLASSED_ROW = { level: 16, job: "warrior", jobSkills: [{ id: "cleave", level: 4 }, { id: "rush", level: 2 }], gear: { "apprentice-greatsword": 1 }, equipped: { sword: "apprentice-greatsword" }, classQuest: { doneAt: 0 } };
const SKILLS_SPENDER_ROW = { level: 20, job: "rogue", jobSkills: [{ id: "twinstab", level: 1 }], gear: { "apprentice-dagger": 1 }, equipped: { sword: "apprentice-dagger" }, classQuest: { doneAt: 0 } };
// Lv. 20 has 13 class points, all spent.
const SKILLS_MAXED_ROW = { level: 20, job: "mage", jobSkills: [{ id: "twinclaw", level: 5 }, { id: "blink", level: 5 }, { id: "groupheal", level: 3 }], gear: { "apprentice-staff": 1 }, equipped: { sword: "apprentice-staff" }, classQuest: { doneAt: 0 } };
const MAGE_KIT = { job: "mage", gear: { "apprentice-staff": 1 }, equipped: { sword: "apprentice-staff" }, classQuest: { doneAt: 0 } };
// Lv. 20 has 13 class points: 5 in Twin Claw leaves 8 to choose and raise an upgrade with.
const UPGRADE_CHOOSER_ROW = { level: 20, ...MAGE_KIT, jobSkills: [{ id: "twinclaw", level: 5 }] };
/** The admin's fighter is an upgrade chooser's (below): person-card's profile of the admin shows its level. */
export const ADMIN_FIGHTER_LEVEL = UPGRADE_CHOOSER_ROW.level;
const UPGRADE_LOCKED_ROW = { level: 14, ...MAGE_KIT, jobSkills: [{ id: "twinclaw", level: 4 }] };
const UPGRADE_CASTER_ROW = { level: 20, ...MAGE_KIT, jobSkills: [{ id: "twinclaw", level: 5 }], jobUpgrades: [{ id: "fireball", level: 3 }] };
const MAGE_MAXED = [{ id: "twinclaw", level: 5 }, { id: "blink", level: 5 }, { id: "groupheal", level: 5 }];
const UPGRADE_WARPER_ROW = { level: 30, hp: 40, ...MAGE_KIT, jobSkills: MAGE_MAXED, jobUpgrades: [{ id: "tripleclaw", level: 2 }, { id: "warp", level: 2 }, { id: "guardianlight", level: 2 }] };
const ARCHER_KIT = { job: "archer", gear: { "apprentice-bow": 1 }, equipped: { sword: "apprentice-bow" }, classQuest: { doneAt: 0 } };
const ARCHER_MAXED = [{ id: "doubleshot", level: 5 }, { id: "rollshot", level: 5 }, { id: "arrowrain", level: 5 }];
const UPGRADE_TRIPLE_ROW = { level: 30, ...ARCHER_KIT, jobSkills: ARCHER_MAXED, jobUpgrades: [{ id: "tripleshot", level: 2 }, { id: "pinningshot", level: 2 }, { id: "fallingstar", level: 2 }] };
const UPGRADE_PIERCER_ROW = { level: 30, ...ARCHER_KIT, jobSkills: ARCHER_MAXED, jobUpgrades: [{ id: "piercingarrow", level: 2 }, { id: "scattershot", level: 2 }, { id: "arrowstorm", level: 2 }] };
const ROGUE_KIT = { job: "rogue", gear: { "apprentice-dagger": 1 }, equipped: { sword: "apprentice-dagger" }, classQuest: { doneAt: 0 } };
const ROGUE_MAXED = [{ id: "twinstab", level: 5 }, { id: "dodge", level: 5 }, { id: "fanofknives", level: 5 }];
const UPGRADE_STABBER_ROW = { level: 30, ...ROGUE_KIT, jobSkills: ROGUE_MAXED, jobUpgrades: [{ id: "triplestab", level: 2 }, { id: "shadowstep", level: 2 }, { id: "bladestorm", level: 2 }] };
const UPGRADE_BACKSTABBER_ROW = { level: 30, ...ROGUE_KIT, jobSkills: ROGUE_MAXED, jobUpgrades: [{ id: "backstab", level: 2 }, { id: "smokebomb", level: 2 }, { id: "daggervolley", level: 2 }] };
const WARRIOR_KIT = { job: "warrior", gear: { "apprentice-greatsword": 1 }, equipped: { sword: "apprentice-greatsword" }, classQuest: { doneAt: 0 } };
const WARRIOR_MAXED = [{ id: "cleave", level: 5 }, { id: "rush", level: 5 }, { id: "ironwall", level: 5 }];
const RAILSTEEL_WARRIOR = {
  kills: 1000,
  ...BOSS_FIGHTER_POTIONS,
  level: METRO_THREE_LEVEL,
  job: "warrior",
  gear: { "railsteel-greatsword": 1, "railsteel-helmet": 1, "railsteel-plate": 1 },
  equipped: { sword: "railsteel-greatsword", helmet: "railsteel-helmet", body: "railsteel-plate" },
  jobSkills: WARRIOR_MAXED,
  classQuest: { doneAt: 0 },
};
const UPGRADE_CRUSHER_ROW = { level: 30, ...WARRIOR_KIT, jobSkills: WARRIOR_MAXED, jobUpgrades: [{ id: "crushingblow", level: 2 }, { id: "stunningcharge", level: 2 }, { id: "fortress", level: 2 }] };
const MAGE_WITH_ORB = [...MAGE_MAXED, { id: "arcaneorb", level: 5 }];
const FOURTH_METEOR_ROW = { level: 45, ...MAGE_KIT, jobSkills: MAGE_WITH_ORB, jobUpgrades: [{ id: "meteororb", level: 5 }, { id: "meteorshower", level: 2 }] };
const FOURTH_CHAIN_ROW = { level: 45, ...MAGE_KIT, jobSkills: MAGE_WITH_ORB, jobUpgrades: [{ id: "orbexplosion", level: 5 }, { id: "chainreaction", level: 2 }] };
const FOURTH_SHUT_ROW = { level: 19, ...MAGE_KIT, jobSkills: MAGE_MAXED };
const ARCHER_WITH_HAWK = [...ARCHER_MAXED, { id: "hawkcompanion", level: 5 }];
const FOURTH_SKY_ROW = { level: 45, ...ARCHER_KIT, jobSkills: ARCHER_WITH_HAWK, jobUpgrades: [{ id: "raptor", level: 5 }, { id: "skyhunter", level: 2 }] };
const FOURTH_EAGLE_ROW = { level: 45, ...ARCHER_KIT, jobSkills: ARCHER_WITH_HAWK, jobUpgrades: [{ id: "scouthawk", level: 5 }, { id: "eagleeye", level: 2 }] };
const ROGUE_WITH_SHADOWS = [...ROGUE_MAXED, { id: "shadowclone", level: 5 }];
const FOURTH_DANCE_ROW = { level: 45, ...ROGUE_KIT, ...BOSS_FIGHTER_POTIONS, jobSkills: ROGUE_WITH_SHADOWS, jobUpgrades: [{ id: "twinfang", level: 5 }, { id: "shadowdance", level: 2 }] };
const FOURTH_ARMY_ROW = { level: 45, ...ROGUE_KIT, ...BOSS_FIGHTER_POTIONS, jobSkills: ROGUE_WITH_SHADOWS, jobUpgrades: [{ id: "splitshade", level: 5 }, { id: "shadowarmy", level: 2 }] };
const WARRIOR_WITH_LEAP = [...WARRIOR_MAXED, { id: "leap", level: 5 }];
const FOURTH_QUAKE_ROW = { level: 45, ...WARRIOR_KIT, jobSkills: WARRIOR_WITH_LEAP, jobUpgrades: [{ id: "earthquake", level: 5 }, { id: "aftershock", level: 2 }] };
const FOURTH_STAND_ROW = { level: 45, ...WARRIOR_KIT, jobSkills: WARRIOR_WITH_LEAP, jobUpgrades: [{ id: "guardianleap", level: 5 }, { id: "laststand", level: 2 }] };
const LAYER3_THORNS_ROW = { level: 45, ...WARRIOR_KIT, jobSkills: WARRIOR_MAXED, jobUpgrades: [{ id: "crushingblow", level: 5 }, { id: "stunningcharge", level: 5 }, { id: "fortress", level: 5 }, { id: "staggerblow", level: 2 }, { id: "juggernaut", level: 2 }, { id: "thornwall", level: 2 }] };
const LAYER3_RALLY_ROW = { level: 45, ...WARRIOR_KIT, jobSkills: WARRIOR_MAXED, jobUpgrades: [{ id: "whirlwind", level: 5 }, { id: "trample", level: 5 }, { id: "warcry", level: 5 }, { id: "tempest", level: 2 }, { id: "batteringram", level: 2 }, { id: "rallyingcry", level: 2 }] };
const UPGRADE_WHIRLER_ROW = { level: 30, ...WARRIOR_KIT, jobSkills: WARRIOR_MAXED, jobUpgrades: [{ id: "whirlwind", level: 2 }, { id: "trample", level: 2 }, { id: "warcry", level: 2 }] };
const LAYER3_READY_ROW = { level: 45, ...MAGE_KIT, jobSkills: MAGE_MAXED, jobUpgrades: [{ id: "tripleclaw", level: 5 }, { id: "warp", level: 5 }, { id: "guardianlight", level: 3 }] };
const MASTERY_READY_ROW = { level: 50, ...MAGE_KIT, jobSkills: MAGE_MAXED, jobUpgrades: ["tripleclaw", "warp", "guardianlight", "clawbarrage", "singularity"].map((id) => ({ id, level: 5 })) };
const LAYER3_CLAW_ROW = { level: 45, hp: 40, ...MAGE_KIT, jobSkills: MAGE_MAXED, jobUpgrades: [{ id: "tripleclaw", level: 5 }, { id: "warp", level: 5 }, { id: "guardianlight", level: 5 }, { id: "clawbarrage", level: 2 }, { id: "singularity", level: 2 }, { id: "lifeward", level: 2 }] };
const LAYER3_DEADEYE_ROW = { level: 45, ...ARCHER_KIT, jobSkills: ARCHER_MAXED, jobUpgrades: [{ id: "tripleshot", level: 5 }, { id: "pinningshot", level: 5 }, { id: "fallingstar", level: 5 }, { id: "deadeye", level: 2 }, { id: "nailingshot", level: 2 }, { id: "starfall", level: 2 }] };
const LAYER3_WALLER_ROW = { level: 45, ...ARCHER_KIT, jobSkills: ARCHER_MAXED, jobUpgrades: [{ id: "piercingarrow", level: 5 }, { id: "scattershot", level: 5 }, { id: "arrowstorm", level: 5 }, { id: "ballistabolt", level: 2 }, { id: "suppressingfire", level: 2 }, { id: "stormwall", level: 2 }] };
const LAYER3_CYCLONE_ROW = { level: 45, ...ROGUE_KIT, jobSkills: ROGUE_MAXED, jobUpgrades: [{ id: "triplestab", level: 5 }, { id: "shadowstep", level: 5 }, { id: "bladestorm", level: 5 }, { id: "flurry", level: 2 }, { id: "twinshadows", level: 2 }, { id: "cyclone", level: 2 }] };
const LAYER3_SMOKE_ROW = { level: 45, ...ROGUE_KIT, jobSkills: ROGUE_MAXED, jobUpgrades: [{ id: "backstab", level: 5 }, { id: "smokebomb", level: 5 }, { id: "daggervolley", level: 5 }, { id: "assassinate", level: 2 }, { id: "smokescreen", level: 2 }, { id: "barbedvolley", level: 2 }] };
const LAYER3_PYRO_ROW = { level: 45, hp: 40, ...MAGE_KIT, jobSkills: MAGE_MAXED, jobUpgrades: [{ id: "fireball", level: 5 }, { id: "novastep", level: 5 }, { id: "sanctuary", level: 5 }, { id: "pyroblast", level: 2 }, { id: "shockstep", level: 2 }, { id: "hallowedground", level: 2 }] };
const UPGRADE_NOVA_ROW = { level: 30, hp: 40, ...MAGE_KIT, jobSkills: MAGE_MAXED, jobUpgrades: [{ id: "fireball", level: 2 }, { id: "novastep", level: 2 }, { id: "sanctuary", level: 2 }] };
const FIGHTER_GEAR = [
  { level: 2, gear: {}, equipped: { sword: "starter-sword" } },
  { level: 4, gear: { "bronze-sword": 1, "leather-cap": 1 }, equipped: { sword: "bronze-sword", helmet: "leather-cap" } },
  { level: 7, gear: { "iron-sword": 1, "bronze-helmet": 1, "iron-mail": 1 }, equipped: { sword: "iron-sword", helmet: "bronze-helmet", body: "iron-mail" } },
];
/** Each row's class ranks are written in ranks 1 to 5 except `oldRanks` rows', which are saved as before 17 Dec 2026. */
const oldRanksOf = (list) => list.map(({ id, level }) => ({ id, level: 2 * level }));
/**
 * A profile as the app saves it since ranks went to 5 (docs/adr/0027): `classRanks`, and `jobSkills` and `jobUpgrades`
 * as its copy in the old ranks for older apps. A tree from before `classRanks` (verify's base) gets the old lists only.
 */
const savedClass = ({ oldRanks, ...row }, classRanks) => {
  if (oldRanks || row.jobSkills === undefined) return row;
  const upgrades = row.jobUpgrades ?? [];
  return { ...row, jobSkills: oldRanksOf(row.jobSkills), ...(upgrades.length > 0 ? { jobUpgrades: oldRanksOf(upgrades) } : {}), ...(classRanks ? { classRanks: [...row.jobSkills, ...upgrades] } : {}) };
};
const takenQuests = (now, ids) => ({ quests: Object.fromEntries(ids.map((id) => [id, { kills: 0, acceptedAt: now - DAY }])) });
const plainsRow = (email, now, extra) => ({ email, level: 1, exp: 0, kills: 0, deaths: 0, spoils: {}, batch: 0, credit: 0, creditAt: now, savedAt: now, visits: [{ visit: 1, batch: 0, map: "plains1", at: now - DAY }], ...extra });
const plainsRows = (now) => [
  plainsRow(SWEEP_PEOPLE.leader, now, { level: 6, kills: 120, gear: { "iron-sword": 1, "bronze-helmet": 1, "iron-mail": 1 }, equipped: { sword: "iron-sword", helmet: "bronze-helmet", body: "iron-mail" } }),
  ...POKE_LIST.map((_, i) => i)
    .filter((i) => i >= 3 && i !== CLASSED_PERSON && i !== CREEP_ARCHER && i !== BEACH_PERSON && i !== HIGHLANDS_PERSON && !FOUNTAIN_PEOPLE.includes(i))
    .map((i) => plainsRow(person(i).email, now, { kills: 10 * i, ...FIGHTER_GEAR[i % FIGHTER_GEAR.length], ...(i === HPBAR_PERSON ? HPBAR_ARMOUR : {}), ...(i === POTION_PERSON ? { potions: POTION_PERSON_HOLDS } : {}), ...(HURT_PEOPLE.includes(i) ? { hp: HURT_HP, potions: { "red-potion": 2 } } : {}) })),
  ...FOUNTAIN_PEOPLE.map((i) => plainsRow(person(i).email, now, { hp: 38 })),
  plainsRow(person(CLASSED_PERSON).email, now, { ...CLASSED, jobSince: now - DAY }),
  plainsRow(person(CREEP_ARCHER).email, now, { kills: 10 * CREEP_ARCHER, job: "archer", classQuest: { doneAt: 0 }, jobSince: now - DAY }),
  ...BEACH_PEOPLE.map((i) => plainsRow(person(i).email, now, { kills: 10 * i, ...BEACH_LEVEL, jobSince: now - DAY })),
  plainsRow(person(HIGHLANDS_PERSON).email, now, { kills: 10 * HIGHLANDS_PERSON, ...HIGHLANDS_LEVEL, jobSince: now - DAY }),
  plainsRow(person(FENCE_PERSON).email, now, { kills: 10 * FENCE_PERSON, ...BEACH_LEVEL, jobSince: now - DAY }),
  // In Dragonscale, The Desert's own set: in the Runed set a Lv. 57 Warrior could fall to The Desert 3's vultures while
  // the iOS check waits there, and the defeated dialog would take its taps (Fable on #958).
  ...[MAP_LAYOUTS_PERSON, MAP_LAYOUTS_IOS_PERSON].map((i) => plainsRow(person(i).email, now, { kills: 10 * i, ...RUINS_LEVEL, level: METRO_FOUR_LEVEL, gear: { "dragonslayer-greatsword": 1, "dragonscale-helmet": 1, "dragonscale-plate": 1 }, equipped: { sword: "dragonslayer-greatsword", helmet: "dragonscale-helmet", body: "dragonscale-plate" }, jobSince: now - DAY })),
  ...PARTY_PEOPLE.map((i) => plainsRow(person(i).email, now, { kills: 70, ...FIGHTER_GEAR[2] })),
  plainsRow(person(CLASS_NOTICE_PERSON).email, now, { kills: 300, ...FIGHTER_GEAR[2], level: 10 }),
  plainsRow(person(CLASS_QUESTED_PERSON).email, now, { kills: 300, ...FIGHTER_GEAR[2], level: 10, classQuest: { accepted: { archer: now - DAY } } }),
  plainsRow(person(LEVEL_UP_WATCHER).email, now, { kills: 70, ...FIGHTER_GEAR[2] }),
  // `now` is the next full hour (seedInstant), and kills earn no credit until then: with none to start with, the save would
  // refuse the kill and put them back to Lv. 1.
  ...LEVEL_UP_PEOPLE.map((i) => plainsRow(person(i).email, now, { exp: ONE_KILL_TO_LV2, credit: 10 })),
  plainsRow(person(MAP_ZOOM_PERSON).email, now, { kills: 70, ...FIGHTER_GEAR[2] }),
  ...HEAL_PAIRS.flatMap(({ mage, friend }) => [
    plainsRow(person(mage).email, now, { kills: 120, ...HEAL_MAGE_ROW, jobSince: now - DAY }),
    plainsRow(person(friend).email, now, { kills: 120, ...FIGHTER_GEAR[2], level: 12, hp: HEAL_HP }),
  ]),
  plainsRow(person(SKILLS_BEGINNER).email, now, { kills: 60, ...SKILLS_BEGINNER_ROW }),
  plainsRow(person(SKILLS_CLASSED).email, now, { kills: 400, ...SKILLS_CLASSED_ROW, jobSince: now - DAY }),
  plainsRow(person(SKILLS_SPENDER).email, now, { kills: 500, ...SKILLS_SPENDER_ROW, jobSince: now - DAY }),
  plainsRow(person(SKILLS_MAXED).email, now, { kills: 900, ...SKILLS_MAXED_ROW, jobSince: now - DAY }),
  ...UPGRADE_CHOOSERS.map((i) => plainsRow(person(i).email, now, { kills: 600, ...UPGRADE_CHOOSER_ROW, jobSince: now - DAY })),
  plainsRow(SWEEP_PEOPLE.admin, now, { kills: 600, ...UPGRADE_CHOOSER_ROW, jobSince: now - DAY }),
  plainsRow(person(UPGRADE_LOCKED).email, now, { kills: 300, ...UPGRADE_LOCKED_ROW, jobSince: now - DAY }),
  plainsRow(person(UPGRADE_CASTER).email, now, { kills: 600, ...UPGRADE_CASTER_ROW, jobSince: now - DAY }),
  plainsRow(person(UPGRADE_WARPER).email, now, { kills: 900, ...UPGRADE_WARPER_ROW, jobSince: now - DAY }),
  plainsRow(person(UPGRADE_NOVA).email, now, { kills: 900, ...UPGRADE_NOVA_ROW, jobSince: now - DAY }),
  ...LAYER3_CLAWS.map((i) => plainsRow(person(i).email, now, { ...LAYER3_CLAW_ROW, jobSince: now - DAY })),
  ...LAYER3_PYROS.map((i) => plainsRow(person(i).email, now, { ...LAYER3_PYRO_ROW, jobSince: now - DAY })),
  plainsRow(person(LAYER3_DEADEYE).email, now, { ...LAYER3_DEADEYE_ROW, jobSince: now - DAY }),
  ...MASTERY_READY_PEOPLE.map((i) => plainsRow(person(i).email, now, { ...MASTERY_READY_ROW, jobSince: now - DAY })),
  ...[...LAYER3_READY_PEOPLE, ...LAYER3_READY_IOS_PEOPLE].map((i) => plainsRow(person(i).email, now, { ...LAYER3_READY_ROW, jobSince: now - DAY })),
  plainsRow(person(LAYER3_WALLER).email, now, { ...LAYER3_WALLER_ROW, jobSince: now - DAY }),
  plainsRow(person(LAYER3_CYCLONE).email, now, { ...LAYER3_CYCLONE_ROW, jobSince: now - DAY }),
  plainsRow(person(LAYER3_SMOKE).email, now, { ...LAYER3_SMOKE_ROW, jobSince: now - DAY }),
  plainsRow(person(LAYER3_THORNS).email, now, { ...LAYER3_THORNS_ROW, jobSince: now - DAY }),
  plainsRow(person(LAYER3_RALLY).email, now, { ...LAYER3_RALLY_ROW, jobSince: now - DAY }),
  plainsRow(person(FOURTH_METEOR).email, now, { ...FOURTH_METEOR_ROW, jobSince: now - DAY }),
  plainsRow(person(FOURTH_CHAIN).email, now, { ...FOURTH_CHAIN_ROW, jobSince: now - DAY }),
  plainsRow(person(FOURTH_SHUT).email, now, { ...FOURTH_SHUT_ROW, jobSince: now - DAY }),
  plainsRow(person(FOURTH_SKY).email, now, { ...FOURTH_SKY_ROW, jobSince: now - DAY }),
  plainsRow(person(FOURTH_EAGLE).email, now, { ...FOURTH_EAGLE_ROW, jobSince: now - DAY }),
  plainsRow(person(FOURTH_DANCE).email, now, { ...FOURTH_DANCE_ROW, jobSince: now - DAY }),
  plainsRow(person(FOURTH_ARMY).email, now, { ...FOURTH_ARMY_ROW, jobSince: now - DAY }),
  plainsRow(person(FOURTH_QUAKE).email, now, { ...FOURTH_QUAKE_ROW, jobSince: now - DAY }),
  plainsRow(person(FOURTH_STAND).email, now, { ...FOURTH_STAND_ROW, jobSince: now - DAY }),
  ...[
    [REACH_PEOPLE.warrior, WARRIOR_KIT, WARRIOR_MAXED],
    [REACH_PEOPLE.archer, ARCHER_KIT, ARCHER_MAXED],
    [REACH_PEOPLE.mage, MAGE_KIT, MAGE_MAXED],
    [REACH_PEOPLE.rogue, ROGUE_KIT, ROGUE_MAXED],
  ].map(([i, kit, jobSkills]) => plainsRow(person(i).email, now, { level: 20, ...kit, jobSkills, jobSince: now - DAY })),
  plainsRow(person(BLINK_WALLS_PERSON).email, now, { ...LAYER3_READY_ROW, level: 75, jobSince: now - DAY }),
  plainsRow(person(UPGRADE_TRIPLE).email, now, { kills: 900, ...UPGRADE_TRIPLE_ROW, jobSince: now - DAY }),
  plainsRow(person(UPGRADE_PIERCER).email, now, { kills: 900, ...UPGRADE_PIERCER_ROW, jobSince: now - DAY }),
  plainsRow(person(UPGRADE_STABBER).email, now, { kills: 900, ...UPGRADE_STABBER_ROW, jobSince: now - DAY }),
  plainsRow(person(UPGRADE_BACKSTABBER).email, now, { kills: 900, ...UPGRADE_BACKSTABBER_ROW, jobSince: now - DAY }),
  plainsRow(person(UPGRADE_CRUSHER).email, now, { kills: 900, ...UPGRADE_CRUSHER_ROW, jobSince: now - DAY }),
  plainsRow(person(UPGRADE_WHIRLER).email, now, { kills: 900, ...UPGRADE_WHIRLER_ROW, jobSince: now - DAY }),
  ...[BOSS_MONKEY_FIGHTER, BOSS_BULL_FIGHTER].map((i) => plainsRow(person(i).email, now, { kills: 900, level: 30, ...WARRIOR_KIT, ...BOSS_FIGHTER_POTIONS, jobSkills: WARRIOR_MAXED, jobSince: now - DAY })),
  ...[TOP_GEAR_PERSON, TOP_GEAR_IOS_PERSON].map((i) => plainsRow(person(i).email, now, { kills: 900, ...TOP_GEAR_ROW, jobSince: now - DAY })),
  plainsRow(person(RUINS_PERSON).email, now, { kills: 900, ...RUINS_LEVEL, jobSince: now - DAY }),
  plainsRow(person(BOSS_GOLEM_FIGHTER).email, now, { kills: 900, ...GOLEM_FIGHTER_ROW, ...BOSS_FIGHTER_POTIONS, jobSkills: WARRIOR_MAXED, jobSince: now - DAY }),
  plainsRow(person(RUINS_IOS_PERSON).email, now, { kills: 900, ...RUINS_LEVEL, level: 35, jobSince: now - DAY }),
  plainsRow(person(MOUNTAINS_PERSON).email, now, { kills: 900, ...RUINS_LEVEL, level: 43, jobSince: now - DAY }),
  plainsRow(person(MOUNTAINS_IOS_PERSON).email, now, { kills: 900, ...RUINS_LEVEL, level: 43, jobSince: now - DAY }),
  plainsRow(person(BOSS_YETI_FIGHTER).email, now, { kills: 900, ...GOLEM_FIGHTER_ROW, ...BOSS_FIGHTER_POTIONS, jobSkills: WARRIOR_MAXED, jobSince: now - DAY }),
  ...CHARGE_PEOPLE.map((i) => plainsRow(person(i).email, now, { level: 30, ...WARRIOR_KIT, ...BOSS_FIGHTER_POTIONS, jobSkills: WARRIOR_MAXED, jobSince: now - DAY })),
  ...AWAKENING_PEOPLE.map((i) => plainsRow(person(i).email, now, { level: 30, hp: 250, ...WARRIOR_KIT, ...AWAKENING_POTIONS, jobSkills: WARRIOR_MAXED, jobSince: now - DAY, combat: { ult: 1 } })),
  ...BONFIRE_PEOPLE.map((i) => plainsRow(person(i).email, now, { level: 30, hp: 250, ...WARRIOR_KIT, jobSince: now - DAY })),
  ...BEAM_PEOPLE.map((i) => plainsRow(person(i).email, now, { level: 35, ...MAGE_KIT, ...BOSS_FIGHTER_POTIONS, jobSince: now - DAY, combat: { ult: 1 } })),
  ...FLYERS_PEOPLE.map((i) => plainsRow(person(i).email, now, { ...FLYERS_ROW, jobSince: now - DAY, ...takenQuests(now, ["bats-in-the-belfry", "eagle-eyed"]) })),
  plainsRow(person(DESERT_PERSON).email, now, { kills: 900, level: 50, job: "warrior", gear: { "dragonslayer-greatsword": 1, "dragonscale-helmet": 1, "dragonscale-plate": 1 }, equipped: { sword: "dragonslayer-greatsword", helmet: "dragonscale-helmet", body: "dragonscale-plate" }, classQuest: { doneAt: 0 }, jobSince: now - DAY }),
  ...[CAVERNS_PERSON, CAVERNS_IOS_PERSON].map((i) => plainsRow(person(i).email, now, { kills: 900, ...BOSS_FIGHTER_POTIONS, level: CAVERNS_LEVEL, job: "warrior", ...CAVERNS_KIT, classQuest: { doneAt: 0 }, jobSince: now - DAY })),
  ...[CRYSTAL_SPIDER_FIGHTER, CAVERNS_FOUR_IOS_PERSON].map((i) => plainsRow(person(i).email, now, { kills: 900, ...BOSS_FIGHTER_POTIONS, level: CAVERNS_FOUR_LEVEL, job: "warrior", ...CAVERNS_FOUR_KIT, jobSkills: WARRIOR_MAXED, classQuest: { doneAt: 0 }, jobSince: now - DAY })),
  ...[METRO_PERSON, METRO_IOS_PERSON].map((i) => plainsRow(person(i).email, now, { kills: 900, ...BOSS_FIGHTER_POTIONS, level: METRO_LEVEL, job: "warrior", gear: { "sunforged-greatsword": 1, "crystal-helmet": 1, "sunforged-plate": 1 }, equipped: { sword: "sunforged-greatsword", helmet: "crystal-helmet", body: "sunforged-plate" }, jobSkills: WARRIOR_MAXED, classQuest: { doneAt: 0 }, jobSince: now - DAY })),
  ...[METRO_TWO_PERSON, METRO_TWO_IOS_PERSON].map((i) => plainsRow(person(i).email, now, { kills: 900, ...BOSS_FIGHTER_POTIONS, level: METRO_TWO_LEVEL, job: "warrior", gear: { "sunforged-greatsword": 1, "crystal-helmet": 1, "sunforged-plate": 1 }, equipped: { sword: "sunforged-greatsword", helmet: "crystal-helmet", body: "sunforged-plate" }, jobSkills: WARRIOR_MAXED, classQuest: { doneAt: 0 }, jobSince: now - DAY , ...takenQuests(now, ["change-here"]) })),
  ...[...RANKS_BACK_PEOPLE, ...RANKS_BACK_IOS_PEOPLE].map((i) => plainsRow(person(i).email, now, { level: 30, ...WARRIOR_KIT, oldRanks: true, jobSkills: [{ id: "cleave", level: 10 }, { id: "rush", level: 10 }, { id: "ironwall", level: 6 }], jobSince: now - DAY })),
  ...[METRO_FOUR_PERSON, METRO_FOUR_IOS_PERSON, MINI_BOSS_PERSON, CLOUDTOP_PERSON, ...CLOUDTOP_IOS_PEOPLE].map((i) => plainsRow(person(i).email, now, { kills: 1000, ...BOSS_FIGHTER_POTIONS, level: METRO_FOUR_LEVEL, job: "warrior", gear: { "railsteel-greatsword": 1, "railsteel-helmet": 1, "railsteel-plate": 1 }, equipped: { sword: "railsteel-greatsword", helmet: "railsteel-helmet", body: "railsteel-plate" }, jobSkills: WARRIOR_MAXED, classQuest: { doneAt: 0 }, jobSince: now - DAY , ...(i === MINI_BOSS_PERSON ? takenQuests(now, ["snail-trouble", "into-the-woods", "cry-wolf"]) : [CLOUDTOP_PERSON, ...CLOUDTOP_IOS_PEOPLE].includes(i) ? takenQuests(now, ["jelly-legs", "counting-sheep", "storm-in-a-teacup"]) : {}) })),
  ...TERRACES_FIGHTERS.map(({ i }) => plainsRow(person(i).email, now, { ...(i === TERRACES_PERSON ? RAILSTEEL_WARRIOR : { kills: 600, ...BOSS_FIGHTER_POTIONS, level: TERRACES_LEVEL, ...WARRIOR_KIT, jobSkills: WARRIOR_MAXED, ...takenQuests(now, ["spring-in-its-step", "light-the-way", "drum-roll", "cut-flowers"]) }), jobSince: now - DAY })),
  ...[METRO_THREE_PERSON, METRO_THREE_IOS_PERSON].map((i) => plainsRow(person(i).email, now, { ...RAILSTEEL_WARRIOR, jobSince: now - DAY, ...takenQuests(now, ["shunting-yard"]) })),
  ...[CAVE_CAMP_PERSON, CAVE_CAMP_IOS_PERSON].map((i) => plainsRow(person(i).email, now, { kills: 900, ...BOSS_FIGHTER_POTIONS, level: 60, job: "warrior", gear: { "sunforged-greatsword": 1, "sunforged-plate": 1 }, equipped: { sword: "sunforged-greatsword", body: "sunforged-plate" }, classQuest: { doneAt: 0 }, jobSince: now - DAY })),
  ...[CAVERNS_DEEP_PERSON, CAVERNS_DEEP_IOS_PERSON].map((i) => plainsRow(person(i).email, now, { kills: 900, ...BOSS_FIGHTER_POTIONS, level: CAVERNS_DEEP_LEVEL, job: "warrior", ...CAVERNS_DEEP_KIT, classQuest: { doneAt: 0 }, jobSince: now - DAY, ...takenQuests(now, ["molehills"]) })),
  plainsRow(person(OUTPOST_BUYER).email, now, { kills: 900, ...OUTPOST_LEVEL, jobSince: now - DAY }),
  plainsRow(person(OUTPOST_WALKER).email, now, { kills: 900, ...OUTPOST_LEVEL, level: 28, spoils: {}, jobSince: now - DAY }),
  plainsRow(person(OUTPOST_IOS_PERSON).email, now, { kills: 900, ...OUTPOST_LEVEL, jobSince: now - DAY }),
  plainsRow(person(TEMPLE_LEADER).email, now, { kills: 900, ...BOSS_FIGHTER_POTIONS, level: 45, job: "warrior", gear: { "warlord-greatsword": 1, "obsidian-helmet": 1, "obsidian-plate": 1 }, equipped: { sword: "warlord-greatsword", helmet: "obsidian-helmet", body: "obsidian-plate" }, jobSkills: WARRIOR_MAXED, classQuest: { doneAt: 0 }, jobSince: now - DAY }),
  plainsRow(person(TEMPLE_FRIEND).email, now, { kills: 900, level: 30, job: "mage", gear: { "archmage-staff": 1 }, equipped: { sword: "archmage-staff" }, classQuest: { doneAt: 0 }, jobSince: now - DAY }),
  ...[[QUARRY_LEADER, "warrior", "dragonslayer-greatsword", 60], [QUARRY_FRIEND, "archer", "dragonbone-bow", 50]].map(([i, job, sword, level]) => plainsRow(person(i).email, now, { kills: 900, ...BOSS_FIGHTER_POTIONS, level, job, gear: { [sword]: 1, "dragonscale-helmet": 1, "dragonscale-plate": 1 }, equipped: { sword, helmet: "dragonscale-helmet", body: "dragonscale-plate" }, classQuest: { doneAt: 0 }, jobSince: now - DAY })),
  plainsRow(person(CELLAR_LEADER).email, now, { kills: 300, potions: { "greater-potion": 90 }, potionSlot: "greater-potion", level: 20, job: "warrior", gear: { "apprentice-greatsword": 1, "iron-mail": 1 }, equipped: { sword: "apprentice-greatsword", body: "iron-mail" }, classQuest: { doneAt: 0 }, jobSince: now - DAY }),
  plainsRow(person(CELLAR_FRIEND).email, now, { kills: 300, potions: { "greater-potion": 90 }, potionSlot: "greater-potion", level: 10, job: "archer", gear: { "apprentice-bow": 1, "iron-mail": 1 }, equipped: { sword: "apprentice-bow", body: "iron-mail" }, classQuest: { doneAt: 0 }, jobSince: now - DAY }),
  plainsRow(person(QUEST_KILLER).email, now, { kills: 70, ...FIGHTER_GEAR[2], quests: Object.fromEntries(Object.entries(QUEST_KILLER_QUESTS).map(([id, quest]) => [id, { ...quest, acceptedAt: now - DAY }])) }),
  plainsRow(person(KIT_PERSON).email, now, { ...KIT_ROW, jobSince: now - DAY, quests: { "snail-trouble": { kills: 12, acceptedAt: now - DAY, doneAt: now - DAY }, "more-snail-trouble": { kills: 24, acceptedAt: now - DAY }, "feeling-blue": { kills: 5, acceptedAt: now - DAY }, stumped: { kills: 10, acceptedAt: now - DAY, doneAt: now - DAY }, "still-stumped": { kills: 30, killsBy: { stump: 20, "red-snail": 10 }, acceptedAt: now - DAY, doneAt: now - DAY }, ...KIT_CAVERNS_CLAIMED(now) } }),
  plainsRow(person(KIT_BEGINNER).email, now, { kills: 20, level: 3 }),
];
// World looks for the top three of each board, so its podium shows their
// characters cheering rather than initials.
const PODIUM_LOOKS = [
  { skin: 3, hair: 2, hairColour: 4, shirt: 2, hat: 1 },
  { skin: 7, hair: 5, hairColour: 1, shirt: 6 },
  { skin: 1, hair: 1, hairColour: 7, shirt: 9, hat: 3 },
];

// The admin's home as the sweep seeds it: one of each seat (the
// home-furniture check sits on each), with the decorate bucket full. The seed
// writes it, and the check writes it back before each run, so a run starts
// from this room whatever the last one moved or placed (a second chair and a
// sofa 130 px lower once failed every run after the first).
export const seededHome = (owner, now) => ({
  owner,
  wallpaper: "plain",
  items: [
    { key: "seedsofa", item: "sofa", x: -1.6, z: -6.2, turn: 0 },
    { key: "seedchair", item: "chair", x: 2.4, z: -4.2, turn: 3 },
    { key: "seedbeanbag", item: "beanbag", x: -2.8, z: -2.6, turn: 1 },
    { key: "seedbed", item: "bed", x: 3, z: -0.4, turn: 0 },
  ],
  bucket: { tokens: 6, at: now - DAY },
});

/**
 * Every table the seed loads before anything else, as `{ table: rows }`.
 * `year` is the staff year, `hasTable` says whether the tree being seeded has
 * a table (verify seeds the base of a branch with this same script, and a
 * base may be older than a table), `classRanks` whether its Plains profiles
 * save class ranks 1 to 5 (`savedClass`), and `versionedBoards` whether its
 * leaderboards keep a version.
 */
export const bulkRows = ({ now, year, hasTable = () => true, versionedBoards = true, classRanks = true }) => {
  const { admin, staff, leader } = SWEEP_PEOPLE;
  const everyone = POKE_LIST.map((_, i) => person(i));
  // Accounts for the people a group can invite: the first six on the list,
  // and the two the sweep signs in as that the group needs. The e2e sign-in
  // links to an account whose email is verified, so those two aren't made
  // twice (convex/auth.ts, shouldLinkViaEmail).
  const verified = now - 30 * DAY;
  const tables = {
    staffProfiles: everyone.map(({ email, name }) => ({ email, name, year })),
    users: [
      ...everyone.slice(0, 6).map(({ email, name }) => ({ email, name, emailVerificationTime: verified })),
      ...[staff, leader].map((email) => ({ email, emailVerificationTime: verified })),
    ],
    gameScores: scoreRows(now, versionedBoards),
    // The iOS Metro check's fighter was last in The Metro 1, and both Metro 2 checks' in The Metro 2, so the World puts
    // each back there.
    worldVisitors: [
      { email: person(METRO_IOS_PERSON).email, name: person(METRO_IOS_PERSON).name, lastSeenAt: now - DAY, ...METRO_IOS_LAST },
      ...[METRO_TWO_PERSON, METRO_TWO_IOS_PERSON].map((i) => ({ email: person(i).email, name: person(i).name, lastSeenAt: now - DAY, ...METRO_TWO_LAST })),
      ...[METRO_THREE_PERSON, METRO_THREE_IOS_PERSON].map((i) => ({ email: person(i).email, name: person(i).name, lastSeenAt: now - DAY, ...METRO_THREE_LAST })),
      ...[METRO_FOUR_PERSON, METRO_FOUR_IOS_PERSON].map((i) => ({ email: person(i).email, name: person(i).name, lastSeenAt: now - DAY, ...METRO_FOUR_LAST })),
      { email: person(CLOUDTOP_PERSON).email, name: person(CLOUDTOP_PERSON).name, lastSeenAt: now - DAY, ...CLOUDTOP_LAST },
      ...CLOUDTOP_IOS_PEOPLE.map((i, n) => ({ email: person(i).email, name: person(i).name, lastSeenAt: now - DAY, ...CLOUDTOP_IOS_LAST[n] })),
      ...[TEMPLE_LEADER, TEMPLE_FRIEND].map((i) => ({ email: person(i).email, name: TEMPLE_NAMES[i], lastSeenAt: now - DAY, ...OUTPOST_LAST })),
      ...[QUARRY_LEADER, QUARRY_FRIEND].map((i) => ({ email: person(i).email, name: QUARRY_NAMES[i], lastSeenAt: now - DAY, ...LANTERN_CAMP_LAST })),
      ...[CELLAR_LEADER, CELLAR_FRIEND].map((i) => ({ email: person(i).email, name: CELLAR_NAMES[i], lastSeenAt: now - DAY, ...PLAINS_ONE_LAST })),
      ...TERRACES_FIGHTERS.map(({ i, last }) => ({ email: person(i).email, name: person(i).name, lastSeenAt: now - DAY, ...last })),
    ],
    worldLooks: [
      ...PODIUM_LOOKS.map((look, i) => ({ email: `sweep.player0${i + 1}@sow.org.au`, look, updatedAt: now - DAY })),
      ...PLAYING.map(({ i, look }) => ({ email: person(i).email, look, updatedAt: now - DAY })),
    ],
    gamePlayers: [
      ...PLAYING.map(({ i, game }) => ({ email: person(i).email, game, name: person(i).name, since: now - i * 60_000 })),
      ...HOP_CROWD.map((i) => ({ email: person(i).email, game: "hop", name: person(i).name, since: now - i * 60_000 })),
    ],
    // In the app too, so the World's People panel lists them under "In the
    // app" with the game they're in. Seen at the seed's hour, still ahead of
    // the clock, so they stay in the app for the whole run.
    appPresence: PLAYING.map(({ i }) => ({ email: person(i).email, appSeenAt: now })),
    // The admin's home, furnished with one of each seat, and a second chair
    // still in the tray to drag out. Bought, so the wallet has the 150 coins
    // every new player starts with.
    worldWallets: [
      { email: admin, balance: 150, earnedDay: "2000-01-01", earnedToday: 0, items: { chair: 2, beanbag: 1, sofa: 1, bed: 1 }, wallpapers: [] },
      ...[CAVE_CAMP_PERSON, CAVE_CAMP_IOS_PERSON].map((i) => ({ email: person(i).email, balance: CAVE_CAMP_COINS, earnedDay: "2000-01-01", earnedToday: 0, items: {}, wallpapers: [] })),
      ...LAYER3_CLAWS.map((i) => ({ email: person(i).email, balance: LAYER3_COINS, earnedDay: "2000-01-01", earnedToday: 0, items: {}, wallpapers: [] })),
    ],
    worldHomes: [seededHome(admin, now)],
    devotionals: devotionalRows(now),
    // The admin's games against the leader, for the profile's head to head:
    // two games counted by kind and three Café games from before that.
    worldVersus: [
      { a: admin, b: leader, game: "fourInARow", played: 3, aWins: 2, bWins: 1, draws: 0 },
      { a: admin, b: leader, game: "mahjong", played: 5, aWins: 1, bWins: 2, draws: 1 },
    ],
    cafeVersus: [{ a: admin, b: leader, aWins: 3, bWins: 2, draws: 1 }],
    plainsProfiles: plainsRows(now).map((row) => savedClass(row, classRanks)),
    // Newest first on the board, so the first of the list is pinned last.
    worldNotices: NOTICES.map((notice, i) => ({ authorEmail: admin, authorName: admin, ...notice, _creationTime: now - (i + 1) * DAY })),
    ...backyardRows(now),
  };
  return Object.fromEntries(Object.entries(tables).filter(([table]) => hasTable(table)));
};

/**
 * Lines in the World's chat history: the newest page of 25 and more than
 * three older pages behind it, so three scrolls to the top each bring in 25
 * (world-chat-paging) and a scrolled log has somewhere to go.
 */
export const CHAT_HISTORY_LINES = 120;
const CHAT_HISTORY_SAID = [
  "Morning all", "Anyone in the café?", "See you at the Chapel", "Who's up for mahjong?", "Great service today",
  "The garden looks nice", "brb", "Has anyone fed the chickens?", "Thanks for praying", "Happy Friday!",
];

/**
 * The World's chat over the last week, oldest first, from one member who
 * came and went (`memberId`, `roomId`): the log's older pages, for the
 * `?preview=chat-older` and `chat-start` screens. The newest is two hours
 * before the seed's hour, so it's in the past whenever the run starts; one
 * more line is past the week and never shows. Every tenth line has someone
 * coming in and going just after it: join and leave lines that old never
 * show (COMINGS_SHOWN_MS), so the log is the same 120 lines said
 * (backyard-chat checks none of them shows).
 */
/**
 * The people whose old join and leave lines are in the week's chat. Not
 * person 0, who the seed brings into the World and out again for real, so
 * their left line is new.
 */
export const CHAT_COMINGS_PEOPLE = [3, 8, 1, 6, 11, 4, 9, 2, 7, 5, 10].map(person);

export const chatHistoryRows = (now, { roomId, memberId }) => {
  const newest = now - 2 * 60 * 60_000;
  const span = 6.5 * DAY;
  const line = (i, at) => {
    const who = person(i % 12);
    return { roomId, memberId, place: "garden", email: who.email, name: who.name, text: `${CHAT_HISTORY_SAID[i % CHAT_HISTORY_SAID.length]} (${i + 1})`, at };
  };
  const said = Array.from({ length: CHAT_HISTORY_LINES }, (_, i) => line(i, Math.round(newest - span + (span * i) / (CHAT_HISTORY_LINES - 1))));
  const comings = said
    .filter((_, i) => i % 10 === 5)
    .flatMap((row, i) => {
      const who = CHAT_COMINGS_PEOPLE[i % CHAT_COMINGS_PEOPLE.length];
      const base = { roomId, memberId, place: "garden", email: who.email, name: who.name };
      return [
        { ...base, text: "joined the World", kind: "join", at: row.at + 60_000 },
        { ...base, text: "left", kind: "leave", at: row.at + 120_000 },
      ];
    });
  return { worldChat: [line(CHAT_HISTORY_LINES, now - 8 * DAY), ...said, ...comings] };
};

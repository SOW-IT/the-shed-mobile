import { compareVersions, isAppVersion } from "./appLinks";
import { BARE, classWeaponAt, defenceOf, GEAR_DROP_CHANCE, gearDropAt, gearDropsAt, gearSeen, hitGrowth, hitTaken, isGearId, killExpShare, swordDamage, type Equipped, type GearId } from "./plainsGear";
import {
  isOneStar,
  isStarLine,
  isOrbSkill,
  orbOf,
  isHawkSkill,
  hawkOf,
  type HawkSkill,
  isCloneSkill,
  cloneOf,
  cloneShare,
  type CloneSkill,
  isLeapSkill,
  leapOf,
  type LeapSkill,
  basicKnockbackOf,
  basicShareOf,
  castLevelOf,
  CLASS_MIN_APP_VERSION,
  critChanceOf,
  critMultiplierOf,
  fallingStar,
  guardianLight,
  healCircle,
  hitStunOf,
  hpMultiplier,
  isBlinkSkill,
  isChargeSkill,
  isJobSkillId,
  isRainSkill,
  isRollSkill,
  JOB_BASICS,
  JOB_IDS,
  jobDamageShare,
  jobDistance,
  jobRadius,
  jobReach,
  jobSafeMs,
  jobSkillRow,
  legacyGrowthHold,
  pinMsOf,
  rainVolley,
  sanctuaryCircle,
  isHavenSkill,
  isLightSkill,
  isWormholeSkill,
  pyroblastBurn,
  shockDazeMsOf,
  wormhole,
  swingSpeedOf,
  walkMultiplier,
  type CastSkill,
  type Job,
  type JobSkillId,
  type LearnedJobSkills,
} from "./plainsJobs";
import { BESIDE, BLESS_EVERY_MS, BLESS_MS, BLESS_RADIUS, EMBER_EVERY_MS, EMBER_TICKS, EXPOSE_MS, LEECH_EVERY_MS, masteryPower, perkOf, type Mastered } from "./plainsMasteries";
import { learnedCooldownOf, masteredOf, MELEE_STUN_MS, carryOf, heldPace, spinsWhileHeld, tempestOf, isWarCry, rallyOf, thornsOf, isGreatBlow, isStunRush, isTrampleRun, staggerOf, SURE_SWING_MS, stabCritOf, barbOf, castAs, castPace, CHARGE_BOSS_DAZE, isBackstab, isBladeRing, isDaggerFan, isPrimeSkill, smokeScreenOf, hushMsOf, isFanShot, isPierceSkill, isPinShot, isStarSkill, isTripleArrow, headingFromTo, nailOf, starfall, starfallMarks, stormWall, sureCritOf, chargeDazeMsOf, dazeMsOf, guardOf, heldSwing, isDodgeSkill, isGuardSkill, isHeldSwing, isLungeStab, isRushSkill, isTeleportSkill, jobSplashShare, RUSH_GRACE_MS, shadowStepOf, smokeMsOf, stealCapOf, stealOf } from "./plainsJobs";
import { GROUND_AIM_DEAD_ZONE, groundAimOf, groundAimSpot } from "./plainsGroundAim";
import { BEAM, beamShare, damageCut, GALE, galeShare, isUltimateId, METER_FILL_SECONDS, meterAfter, meterFull, RAGE, ULTIMATES, ultimateLastsMs, VEIL, type UltimateId } from "./plainsUltimates";
import { afterDrinking, DRINK_GAP_MS, POTIONS, potionsOf, type PotionId, type Potions } from "./plainsPotions";
import { cooldownOf, damageShare, type Learned, type SkillId } from "./plainsSkills";
import type { Combat } from "./plainsCombat";
import { PARTY_MAX, PARTY_MIN_APP_VERSION, partyExp, partyMates, type PartyView } from "./plainsParty";
import { DANIEL_KIM, isDungeonPlace, WALK_SPEED, WILFRED_CAMP, type DungeonDoor, type DungeonPlace } from "./world";
import { drawnLayout, FENCE_Z, FIELD_TOP, INWARD, type GateSide, type MapBox, type MapLayout } from "./plainsLayout";
import { canWalk, clampToBox, clearWay, glide, groundShare, isBlocked, isClearBy, outOfBlocks, reachPastBlocks, wayRound } from "./plainsGround";
import { DUNGEON_SPECS, dungeonHits, dungeonKinds, isIdolArm, isLastBoss, lastBossKinds, levelStrength, mobExp, paidLevel, payOwed, runDungeon, startDungeon, winDungeon, type DungeonEvent, type DungeonGround, type DungeonKit, type DungeonReward, type DungeonRun, type DungeonStart } from "./plainsDungeon";
import { FOUNTAIN_EVERY_MS, healingSpotAt, healPerTick } from "./plainsFountain";

export const PLAINS_MAPS = ["plains1", "plains2", "plains3", "forest1", "forest2", "forest3", "beach1", "beach2", "highlands1", "highlands2", "highlands3", "ruins1", "ruins2", "ruins3", "mountains1", "mountains2", "mountains3", "desert1", "desert2", "desert3", "outpost", "caverns1", "caverns2", "caverns3", "caverns4", "cavecamp", "metro1", "metro2", "metro3", "metro4", "cloudtop", "temple", "cellar", "quarry", "terraces1", "terraces2", "terraces3", "terraces4", "cloudtop2", "cloudtop3"] as const;
export type PlainsMap = (typeof PLAINS_MAPS)[number];
export const areaOf = (map: PlainsMap) => map.replace(/\d+$/, "");
export const isCloudtop = (map: PlainsMap) => areaOf(map) === "cloudtop";
export const isPlainsMap = (place: unknown): place is PlainsMap => (PLAINS_MAPS as readonly unknown[]).includes(place);

export { FENCE_Z, FIELD_TOP };
export const edgesOf = (map: PlainsMap): MapBox => PLAINS[map].layout.edges;
export const artOf = (map: PlainsMap): MapBox => PLAINS[map].layout.art;
/** Which drawing of a map this code has (`MapLayout.round`). */
export const layoutRound = (map: PlainsMap) => PLAINS[map].layout.round;

/**
 * Lv. 75 since Daniel, 15 Dec (The Metro's round 1, "go for it": docs/plains/plans/metro.md; Lv. 65 from 13 Dec, Lv. 50
 * from 8 Dec, Lv. 30 from 5 Dec). EXP earned here is dropped, not kept for a later cap.
 */
export const MAX_LEVEL = 75;
/**
 * The EXP bar, from the levelling review (Daniel, 6 Dec 2026: "levelling up should become harder per level … a bit
 * harder than previous level but not out of hand"; docs/plains/plans/levelling-review.md). Hunting on the right map,
 * every level takes longer than the one before.
 *
 * Below Lv. 10 the bar counts down from Lv. 10's 2,130: each bar is 1.29 times the one before, and 1.71 times on the
 * first level of a new map (Lv. 3, 6 and 9), where the monsters' EXP jumps. That makes each level about 20% longer
 * than the last, from about 3 minutes at Lv. 1 (92 EXP) to 18 at Lv. 10. It replaced 80 × 1.44^(L − 1) (4 Dec), whose
 * levels took about 35% longer each inside a map and up to 25% less on reaching the next one.
 *
 * From Lv. 10 the bar grows 12% a level (#787, Q81: "every level is harder and longer than previous but not by a
 * crazy amount"), so a level takes about 6% longer than the last: an hour by Lv. 29.
 */
const BAR_CUT = 0.8;
const LEVEL_10_BAR = 2130 * BAR_CUT;
const EARLY_GROWTH = 1.29;
const NEW_MAP_GROWTH = 1.71;
const NEW_MAP_LEVELS: readonly number[] = [3, 6, 9];
const LATE_FROM = 10;
const LATE_GROWTH = 1.12;
const TOP_FROM = 30;
const TOP_GROWTH = 1.09;
const lateBar = (level: number) => LEVEL_10_BAR * LATE_GROWTH ** (Math.min(level, TOP_FROM) - LATE_FROM) * TOP_GROWTH ** Math.max(0, level - TOP_FROM);
const earlyBar = (level: number) => {
  let bar = LEVEL_10_BAR;
  for (let at = LATE_FROM - 1; at >= level; at--) bar /= NEW_MAP_LEVELS.includes(at + 1) ? NEW_MAP_GROWTH : EARLY_GROWTH;
  return bar;
};
const barAt = (level: number) => (level < LATE_FROM ? earlyBar(level) : lateBar(level));
export const expToNext = (level: number) => (level >= MAX_LEVEL ? 0 : Math.round(barAt(Math.max(1, level))));
const questBar = (level: number) => Math.round(barAt(Math.max(1, level)) / BAR_CUT);
export const maxHp = (level: number, job?: Job) => Math.round((50 + 10 * (level - 1)) * hpMultiplier(job));

export const SWING_MS = 800;
export const HIT_AT_MS = 350;
export const SWORD_REACH = 1.5;
export const swingMs = (job?: Job, haste = 1) => (job ? Math.round(JOB_BASICS[job].ms / swingSpeedOf(job) / haste) : SWING_MS);
export const hitAtMs = (job?: Job, haste = 1) => (job ? Math.round(JOB_BASICS[job].hitAtMs / swingSpeedOf(job) / haste) : HIT_AT_MS);
export const walkSpeed = (job?: Job) => WALK_SPEED * walkMultiplier(job);

export const BUMP_GUARD_MS = 1000;
export const KNOCKBACK = 1;
export const HIT_KNOCKBACK = 0.5;
export const HIT_STUN_MS = MELEE_STUN_MS;
export const KNOCK_MS = 200;
export const HIT_STOP_MS = 70;
export const SPAWN_MS = 1000;
export const PORTAL_STAND_MS = 1500;
export const TOUCH_RANGE = 0.7;
const TOUCH_SLACK = 0.35;
const TOUCH_WINDOW_MS = 300;
export const TOUCH_TRUST_MS = 1000;
export const MAX_REWIND_MS = 600;
export const MAX_LEAD_MS = 300;
/**
 * How long a press of attack counts when no swing can start that instant: a tap shorter than the room's step, or
 * one that lands in the last moments of the swing before, still swings (Daniel, 5 Dec: "the hits don't register").
 * The phone keeps a press this long too, so both start the same swings.
 */
export const PRESS_KEEP_MS = 250;
/** The room keeps a press this much longer than the phone: its swing ends a step and some jitter after the phone's. */
const PRESS_SLACK_MS = 150;
/**
 * A phone the room hasn't heard from for this long (they ping every second) has a stalled link: its fighter stops
 * walking and swinging on the last thing it was told, and snails' bumps don't hurt it, until the phone is back.
 * The phone stops its own walk after the same wait.
 */
export const AWAY_MS = 2000;
const TRAIL_MS = MAX_REWIND_MS + TOUCH_WINDOW_MS + 100;
export const RESPAWN_MS = 4000;
const SPAWN_CLEAR = 5;
const GIVE_UP_DISTANCE = 8;
export const GIVE_UP_MS = 5000;
const STICK_DEAD_ZONE = GROUND_AIM_DEAD_ZONE;
export const LOCK_RANGE = 8;
export const HEAVY_MS = 1200;
export const HEAVY_HIT_MS = 525;
const HEAVY_REACH = 2.3;
const HEAVY_ARC = -0.25;
export const HEAVY_KNOCKBACK = HIT_KNOCKBACK * 1.5;
export const DASH_DISTANCE = 2.5;
export const DASH_MS = 300;
export const PIERCE_CHARGE_MS = 600;
export const PIERCE_MIN_HOLD_MS = 300;
const PIERCE_SMALLEST = 0.4;
const PIERCE_WEAKEST = 0.4;
export const PIERCE_DISTANCE = 4;
export const PIERCE_MS = 260;
export const PIERCE_SAFE_LEEWAY_MS = 250;
const PIERCE_WIDTH = 0.6;
const PIERCE_STOP = 0.55;
const PIERCE_KNOCKBACK = 1.2;
export const CAST_SLACK_MS = 250;
const CHARGE_SLACK_MS = 150;
export const CAST_WAIT_MS = 400;
export const castWaitMs = (job?: Job) => (job && JOB_BASICS[job].shape === "ranged" ? Math.max(CAST_WAIT_MS, hitAtMs(job) + CAST_WAIT_MS / 4) : CAST_WAIT_MS);
const CAST_ASKS = 4;
const MAX_MONSTERS = 20;
/** The most on the biggest maps, whoever is there: each one costs every phone in the map a view. */
const MOST_MONSTERS = 24;
/**
 * From this many people a map holds what it did before 23 Dec 2026. With fewer left on a map still over its count, a
 * kind whose last one is beaten comes back all the same, so no quest waits for others to be beaten (Fable on #1060).
 */
const FULL_FROM = 4;
/**
 * 5 for one person, 8 for two, 11 for three, then 6 and 2 a person (Daniel, 23 Dec 2026: "have less mobs on the area at
 * default (unless more people join)"). `ground`: the map's walkable ground against the first layout's (`groundShare`),
 * so monsters stand as near each other on a map of any size.
 */
export const monsterCount = (people: number, ground = 1) => {
  const there = Math.max(1, people);
  return Math.min(MOST_MONSTERS, Math.round(Math.min(MAX_MONSTERS, 6 + 2 * there, 2 + 3 * there) * ground));
};

type ListedKind = "cave-slug" | "raccoon" | "sky-snail" | "ice-beetle" | "spanner-crab" | "sky-koi" | "squirrel" | "ushabti" | "ptarmigan" | "snow-yak" | "wildcat" | "marmot" | "firefly" | "pangolin" | "cave-toad" | "snow-fox" | "antlion" | "bagpipe" | "canopic-jar" | "jackal" | "scarab" | "gargoyle" | "asp" | "pigeon" | "mop-bucket" | "sky-jelly" | "tumbleweed" | "glowcap" | "prickly-pear" | "quartz-tortoise" | "dust-devil" | "stalagmite" | "thistle" | "haggis" | "cairn" | "paper-parasol" | "dango" | "snow-penguin" | "snowman" | "pinecone" | "tree-frog" | "green-snail" | "sprout" | "blue-snail" | "ladybug" | "red-snail" | "hedgehog" | "stump" | "leaf-pile" | "mushroom" | "slime" | "giant-snail" | "horned-mushroom" | "blue-slime" | "monkey" | "snake" | "crab" | "pig" | "ribboned-pig" | "lobster" | "deer" | "boar" | "hawk" | "bull" | "giant-monkey" | "giant-bull" | "bat" | "skeleton" | "mummy" | "stone-golem" | "golem-king" | "mountain-goat" | "wolf" | "eagle" | "yeti" | "great-yeti" | "scorpion" | "sand-worm" | "vulture" | "sand-wyrm" | "glow-worm" | "mole" | "pale-newt" | "crystal-crab" | "boulder-bug" | "cave-wisp" | "spiderling" | "crystal-spider" | "tunnel-rat" | "lamp-moth" | "drain-eel" | "track-cricket" | "rust-centipede" | "suitcase-mimic" | "clockwork-porter" | "fuse-sprite" | "cloud-lamb" | "sky-ray" | "thunderhead" | "runaway-engine" | "idol-slam" | "idol-sweep" | "idol-fire" | "idol-frost" | "idol-mend" | "idol-call" | "temple-idol" | "temple-idol-angry" | "cellar-kettle" | "quarry-lantern" | "quarry-lantern-blue" | "blossom-hare" | "stray-kite" | "lantern-keeper" | "drum-panda" | "tile-gecko" | "petal-mantis" | "paper-dragon";
/** Every ordinary monster a mini boss is a big version of (`MINI_BOSSES`), one for each map. */
type MiniOf = "green-snail" | "blue-snail" | "slime" | "horned-mushroom" | "pig" | "lobster" | "deer" | "boar" | "skeleton" | "mummy" | "mountain-goat" | "wolf" | "scorpion" | "vulture" | "glow-worm" | "pale-newt" | "boulder-bug" | "tunnel-rat" | "lamp-moth" | "track-cricket" | "cloud-lamb" | "sky-ray" | "thunderhead" | "blossom-hare" | "lantern-keeper" | "drum-panda";
export type MiniKind = `big-${MiniOf}`;
export type MonsterKind = ListedKind | MiniKind;
export const GIANT_SNAIL_KIND: MonsterKind = "giant-snail";
export const GIANT_MONKEY_KIND: MonsterKind = "giant-monkey";
export const GIANT_BULL_KIND: MonsterKind = "giant-bull";
export const GOLEM_KING_KIND: MonsterKind = "golem-king";
export const GREAT_YETI_KIND: MonsterKind = "great-yeti";
export const SAND_WYRM_KIND: MonsterKind = "sand-wyrm";
export const CRYSTAL_SPIDER_KIND: MonsterKind = "crystal-spider";
export const RUNAWAY_ENGINE_KIND: MonsterKind = "runaway-engine";
export const PAPER_DRAGON_KIND: MonsterKind = "paper-dragon";
const BOSS_KINDS: ReadonlySet<MonsterKind> = new Set([GIANT_SNAIL_KIND, GIANT_MONKEY_KIND, GIANT_BULL_KIND, GOLEM_KING_KIND, GREAT_YETI_KIND, SAND_WYRM_KIND, CRYSTAL_SPIDER_KIND, RUNAWAY_ENGINE_KIND, PAPER_DRAGON_KIND, "idol-slam", "idol-sweep", "idol-fire", "idol-frost", "idol-mend", "idol-call", "temple-idol", "temple-idol-angry", "cellar-kettle", "quarry-lantern", "quarry-lantern-blue"]);
export const isBossKind = (kind: MonsterKind) => BOSS_KINDS.has(kind);
/**
 * The bosses a phone knows only when it says so in its hello (`bosses`), not by its version: the number this release
 * gets isn't known until it merges. Every other phone never sees them, and they never hurt it (`unseen`).
 */
export const SAID_BOSSES: readonly MonsterKind[] = [GIANT_MONKEY_KIND, GIANT_BULL_KIND];
/**
 * Every boss comes 1 to 1.5 minutes after its room opens, and again 1 to 1.5 minutes after each kill (Daniel, 9 Dec:
 * "make it 1min to 1.5min for all 3"; it was 1 to 2 minutes at first and 3 to 5 after a kill).
 */
export const BOSS_FIRST_MIN_MS = 60_000;
export const BOSS_FIRST_MAX_MS = 90_000;
export const BOSS_RESPAWN_MIN_MS = 60_000;
export const BOSS_RESPAWN_MAX_MS = 90_000;
export const GIANT_SNAIL_BANNER = "Something big stirs in The Plains 3...";
export const GIANT_MONKEY_BANNER = "Something big stirs in The Forest 3...";
export const GIANT_BULL_BANNER = "The ground shakes in The Highlands 3...";
export const GOLEM_KING_BANNER = "Stone grinds on stone in The Ruins 3...";
export const GREAT_YETI_BANNER = "A roar shakes the snow in The Mountains 3...";
export const SAND_WYRM_BANNER = "The sand shifts in The Desert 3...";
export const CRYSTAL_SPIDER_BANNER = "Something skitters in the dark of The Caverns 4...";
export const PAPER_DRAGON_BANNER = "Paper wings rustle over The Terraces 4...";
export const RUNAWAY_ENGINE_BANNER = "A whistle echoes down the tunnels of The Metro 4...";
const BOSS_DROP_CHANCE = 1 / 10;
/**
 * A mini boss (Daniel, 24 Dec 2026: "like just big versions of the monsters and spawn a lot more often than the final
 * boss of the area") comes about 20 s after its room opens, and 25 to 35 s after each kill.
 */
export const MINI_FIRST_MS = 20_000;
export const MINI_RESPAWN_MIN_MS = 25_000;
export const MINI_RESPAWN_MAX_MS = 35_000;
/** It comes at least this far from a gate, and never wanders nearer one than half of it. */
const MINI_GATE_CLEAR = 6;
export const GIANT_SNAIL_DROPS = ["steel-helmet", "steel-plate"] as const satisfies readonly GearId[];
const GIANT_MONKEY_DROPS = ["gilded-helmet", "gilded-plate"] as const satisfies readonly GearId[];
const GIANT_BULL_DROPS = ["runed-helmet", "runed-plate"] as const satisfies readonly GearId[];
const GOLEM_KING_DROPS = ["runed-helmet", "runed-plate"] as const satisfies readonly GearId[];
const GREAT_YETI_DROPS = ["obsidian-helmet", "obsidian-plate"] as const satisfies readonly GearId[];
/** The Paper Dragon's: the Lv. 40 set, as every boss drops the set of its level. */
const PAPER_DRAGON_DROPS = GREAT_YETI_DROPS;
const SAND_WYRM_DROPS = ["sunforged-helmet", "sunforged-plate"] as const satisfies readonly GearId[];
/** The Sand Wyrm's armour, as the rule for every boss has it; the Crystal helmet is its own roll (`BossSpec.prize`). */
const CRYSTAL_SPIDER_DROPS = SAND_WYRM_DROPS;
/** "Picked", 7: 1 in 20 to the killer (the top damage dealer, whom a boss's drops follow), beside the usual 1 in 10. */
const CRYSTAL_HELMET_PRIZE = { item: "crystal-helmet", chance: 1 / 20 } as const satisfies { item: GearId; chance: number };
/** The Runaway Engine's armour: the Lv. 70 set, as every boss drops the set of its level (docs/plains/plans/metro.md, "What you win"). */
const RUNAWAY_ENGINE_DROPS = ["railsteel-helmet", "railsteel-plate"] as const satisfies readonly GearId[];
/** Its own prize, as the Crystal helmet is the Crystal Spider's: 1 in 20 to the top damage dealer, beside the 1 in 10. */
const ENGINEERS_PLATE_PRIZE = { item: "engineers-plate", chance: 1 / 20 } as const satisfies { item: GearId; chance: number };
export const STOMP_GAP_MS = { min: 2000, max: 5000 } as const;
export const STOMP_WINDUP_MS = 1200;
export const STOMP_RADIUS = 2.4;
/**
 * A boss's stomp: it holds still for `windupMs` over a red ring of `radius` round itself, then lands on whoever is
 * still in it. `again`: a second stomp straight after, with its own (shorter) wind-up (the Giant Bull, Daniel 9 Dec:
 * "giant bull should stomp 2 in a row").
 */
type StompSpec = { windupMs: number; radius: number; triggerRange: number; damage: { min: number; max: number }; knockback: number; gapMs: { min: number; max: number }; again?: { windupMs: number; /** The second beat hits this band round it, not the ring: step in after the first (the drum panda). */ band?: { inner: number; outer: number } }; /** It springs this far back, away from whoever it chases, once it has landed (the blossom hare). */ springs?: number };
export const classQuestExp = () => Math.round(questBar(10) / 2);
export type SpoilId = "cave-moss" | "bottle-cap" | "rain-pearl" | "frost-shell" | "rusty-bolt" | "koi-scale" | "acorn" | "faience-bead" | "white-feather" | "yak-wool" | "wool-ball" | "edelweiss" | "wing-case" | "pangolin-scale" | "toad-spawn" | "frost-tuft" | "antlion-jaw" | "pipe-reed" | "painted-shard" | "gold-collar" | "scarab-shell" | "stone-horn" | "asp-fang" | "grey-feather" | "mop-head" | "jelly-tendril" | "dry-twig" | "glow-spores" | "cactus-fruit" | "amethyst" | "desert-glass" | "cave-pearl" | "thistle-burr" | "oatcake" | "mossy-pebble" | "oiled-paper" | "rice-dumpling" | "frozen-fish" | "carrot-nose" | "pine-nut" | "lily-pad" | "green-snail-shell" | "sprout-leaf" | "blue-snail-shell" | "spotted-wing" | "red-snail-shell" | "hedgehog-quill" | "tree-branch" | "autumn-leaf" | "mushroom-cap" | "slime-gel" | "mushroom-horn" | "blue-slime-gel" | "banana" | "snake-skin" | "crab-claw" | "truffle" | "pink-ribbon" | "lobster-tail" | "antler" | "boar-tusk" | "hawk-feather" | "bull-horn" | "bat-wing" | "old-bone" | "linen-wrap" | "golem-core" | "goat-horn" | "wolf-pelt" | "eagle-talon" | "yeti-fur" | "scorpion-stinger" | "worm-tooth" | "vulture-talon" | "glow-sac" | "mole-claw" | "newt-tail" | "crystal-shard" | "bug-plate" | "wisp-ember" | "spider-silk" | "chewed-ticket" | "moth-dust" | "eel-fin" | "cricket-wing" | "rusty-segment" | "odd-boot" | "brass-cog" | "spark-coil" | "cloud-wool" | "silver-fin" | "bottled-thunder" | "engine-whistle" | "blossom-tuft" | "kite-ribbon" | "lantern-wick" | "drum-skin" | "roof-tile" | "petal-blade";
type Gait = "glide" | "hop" | "bounce" | "leap" | "slither" | "scuttle" | "trot" | "wiggle" | "bound" | "inch" | "dart" | "float" | "scurry" | "flutter" | "march" | "zip" | "waddle" | "rock" | "sway" | "clatter" | "toddle" | "patter" | "bustle" | "gust" | "tumble" | "spring" | "twirl" | "pogo" | "slide" | "heave" | "bristle" | "lollop" | "totter" | "drift" | "bob" | "plod" | "trundle" | "whirl" | "creep" | "strut" | "slosh" | "pulse" | "skitter" | "flap" | "sidewind" | "wheeze" | "rattle" | "lope" | "pounce" | "dig" | "sniff" | "flop" | "stalk" | "scamper" | "crawl" | "ooze" | "sneak" | "ripple" | "skate" | "sidle" | "swim" | "flick" | "shuffle" | "peck" | "trudge";

/**
 * A monster's special move (Daniel, 6 Dec, Q83 and Q84): it stops for `windupMs` with a red mark on the ground where
 * the move lands, then the move takes `flightMs`; whoever is still in the mark when it lands is hit. A lunge runs
 * the monster `reach` units at you along a lane `radius` wide; a throw lands a projectile in a ring `radius` wide
 * where you stood. Walk or Dash out of the mark to dodge it.
 */
export type MoveKind = "lunge" | "throw" | "charge" | "dive" | "barrage" | "star" | "avalanche" | "breath" | "burrow" | "screech" | "drop" | "leap" | "sweep" | "fan" | "cross" | "ribbon" | "coil";
/** One bound (the goat, the blossom hare): the hare turns with each. */
const BOUND_MS = 1000;
/** A sway (the petal mantis): it rocks on the spot, then glides. It glides in from the other side each time. */
const SWAY_MS = 2400;
type Gap = { readonly min: number; readonly max: number };
/**
 * `minRange`: the move is only made on someone at least this far off (the Giant Monkey's charge). `shots`: a barrage,
 * that many throws `everyMs` apart after the wind-up, each at where its target stands then. `rays`: a star, a ring
 * at each of `at` units along each of `count` rays. `chain`: that many in a row, each after the first with its own
 * shorter wind-up (the Giant Bull's triple charge).
 */
export type MoveSpec = {
  kind: MoveKind;
  windupMs: number;
  flightMs: number;
  gapMs: Gap;
  triggerRange: number;
  reach: number;
  radius: number;
  damage: { min: number; max: number };
  knockback: number;
  recoverMs?: number;
  lowMs?: number;
  minRange?: number;
  shots?: { count: number; everyMs: number };
  rays?: { count: number; at: readonly number[] };
  volleys?: number;
  weight?: number;
  chain?: { count: number; windupMs: number };
  orbit?: number;
  /** An avalanche: this many lanes of boulders, this far apart across the field. */
  lanes?: { count: number; every: number };
  /** A breath: how far either side of its aim the cone reaches, in radians. */
  cone?: number;
  /** A breath or a web: how long whoever it hits walks at CHILLED_PACE. */
  chillMs?: number;
  /** A dive: how high it flies while it circles (HAWK_HIGH unless set). */
  high?: number;
  /** A dive that stoops (the eagle): it holds its height most of the way, then drops steeply onto the mark. */
  stoop?: boolean;
  belly?: boolean;
  /** The vulture banks the other way and brakes as it rakes the mark. */
  glide?: { radius: number; pace: number };
  /**
   * A dive's zig-zag circle (the bat): every `everyMs` it turns back the other way round whoever it circles, and its
   * distance from them swings `depth` either side of its orbit. It heads for a spot `lead` radians along its circle, so
   * each leg carries it well round (about 40 degrees for the bat) rather than only in and out.
   */
  weave?: { depth: number; everyMs: number; lead: number };
  /** A dive's quick retreat (the bat): for `ms` after it takes off again it flies at `pace` times its chase speed. */
  retreat?: { ms: number; pace: number };
  /** Its bites heal it (the bat): by this share of the HP they take. */
  drains?: number;
  /** A strafe (the hawk): its lane runs on this far past whoever it aims at, no further than `reach`. */
  past?: number;
  /** Between attacks it hangs in the air this far off whoever it chases, instead of circling (the hawk). */
  hover?: number;
  /** Between attacks it glides in straight passes over whoever it chases, this far out past them each way (the vulture). */
  passes?: number;
  /** A charge that bounces (the boulder bug's roll): stopped short by a wall, it turns off it once and rolls on for what is left. */
  bounce?: true;
  /** A lunge on a string (the stray kite): it is snapped back this far towards its post once it lands. */
  snaps?: number;
  /** A sweep (the lantern keeper): the cone turns this far round, in radians, clockwise as a clock hand does, over its flight. */
  turn?: number;
  /** A fan (the tile gecko): `count` rings at the target's distance, `spread` radians apart, the middle one on them. */
  fan?: { count: number; spread: number };
  /** A cross (the petal mantis): how far each cut runs either side of the middle. */
  arm?: number;
  /** A ribbon (the Paper Dragon): how far its S swings out either side of the straight way. */
  swing?: number;
  /** A coil (the Paper Dragon): inside this far of the ring's middle is safe; `radius` is its outer edge. */
  inner?: number;
};
/** A screech (the Crystal Spider's lights out) marks nothing: it hurts nobody. */
export const markShape = (kind: MoveKind) => (kind === "lunge" || kind === "charge" ? "lane" : kind === "breath" || kind === "sweep" ? "cone" : kind === "fan" ? "fan" : kind === "cross" ? "cross" : kind === "ribbon" || kind === "coil" ? kind : kind === "avalanche" ? "lanes" : kind === "screech" ? "none" : "ring");
/** Moves that carry the monster from its spot to `to` in flight; the breath and the avalanche leave it standing. */
/** A leap (the track cricket) carries it through the air to its ring, as a burrow carries the sand worm under the ground. */
const runsAlong = (kind: MoveKind) => kind === "lunge" || kind === "charge" || kind === "dive" || kind === "burrow" || kind === "leap";

/**
 * An avalanche's lanes (the Great Yeti, Daniel 9 Dec: "boulders roll down the field in lanes you dodge, with a warning
 * mark first"): `lanes.count` lanes from the fence to the bottom of the map, `lanes.every` apart across it, one on
 * whoever it chases (`move.to`). Lanes off the map, that a block stands in, or off the ground the map's boss keeps to
 * (the avalanche is a boss's move: The Mountains 3's pass stays clear of it, Fable on #955) are left out.
 */
export const avalancheLanes = (spec: Pick<MoveSpec, "lanes">, move: Pick<Move, "to">, map: PlainsMap): number[] => {
  if (!spec.lanes) return [];
  const keep = PLAINS[map].boss?.keep;
  const { minX: edgeMin, maxX: edgeMax, minZ, maxZ } = edgesOf(map);
  const minX = Math.max(edgeMin, keep?.minX ?? -Infinity);
  const maxX = Math.min(edgeMax, keep?.maxX ?? Infinity);
  const first = -Math.floor(spec.lanes.count / 2);
  const middle = PLAINS[map].boss?.hall ? Math.max(minX, Math.min(maxX, move.to.x)) : move.to.x;
  const lanes: number[] = [];
  for (let i = 0; i < spec.lanes.count; i++) {
    const x = middle + (first + i) * spec.lanes.every;
    if (x >= minX && x <= maxX && clearWay(PLAINS[map].layout, { x, z: minZ }, { x, z: maxZ })) lanes.push(x);
  }
  return lanes;
};
/** How far down the field an avalanche's boulders have rolled, `share` (0 to 1) through its flight. */
export const boulderZ = (share: number, map: PlainsMap) => {
  const { minZ, maxZ } = edgesOf(map);
  return minZ + (maxZ - minZ) * Math.max(0, Math.min(1, share));
};
export const BOULDER_RADIUS = 0.6;
/**
 * The corners on the ground of a breath's warning mark, `share` of its full size (0 to 1, as it winds up): from where
 * the monster stood out to its reach, `cone` either side of its aim, the far side touching the end of the reach. That
 * triangle holds the whole sector `inCone` hits, so nobody stands outside the mark and is hit (CodeRabbit on #880).
 */
export const breathMarkCorners = (move: Pick<Move, "from" | "to">, spec: Pick<MoveSpec, "reach" | "cone">, share = 1): readonly [Spot, Spot, Spot] => {
  const aim = { x: move.to.x - move.from.x, z: move.to.z - move.from.z };
  const length = Math.hypot(aim.x, aim.z);
  const u = length > 1e-6 ? { x: aim.x / length, z: aim.z / length } : { x: 0, z: 1 };
  const reach = spec.reach * share;
  const half = reach * Math.tan(spec.cone ?? 0);
  const end = { x: move.from.x + u.x * reach, z: move.from.z + u.z * reach };
  return [{ x: move.from.x, z: move.from.z }, { x: end.x - u.z * half, z: end.z + u.x * half }, { x: end.x + u.z * half, z: end.z - u.x * half }];
};

/** Whether `p` is in a breath's cone: within `reach` of where the monster stood, and within `cone` of its aim. */
export const inCone = (move: Pick<Move, "from" | "to">, spec: Pick<MoveSpec, "reach" | "cone">, p: Spot) => {
  const dx = p.x - move.from.x;
  const dz = p.z - move.from.z;
  const far = Math.hypot(dx, dz);
  if (far > spec.reach) return false;
  if (far === 0) return true;
  const aim = Math.atan2(move.to.x - move.from.x, move.to.z - move.from.z);
  const off = Math.abs(((Math.atan2(dx, dz) - aim + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
  return off <= (spec.cone ?? 0);
};
/** Where a sweep's flame points at `now`: at whoever it chased until its wind-up ends, then clockwise on screen. */
export const sweepAim = (move: Pick<Move, "at" | "from" | "to">, spec: Pick<MoveSpec, "windupMs" | "flightMs" | "reach" | "turn">, now: number): Spot => {
  const share = Math.max(0, Math.min(1, (now - move.at - spec.windupMs) / spec.flightMs));
  const angle = Math.atan2(move.to.x - move.from.x, move.to.z - move.from.z) - (spec.turn ?? 0) * share;
  return { x: move.from.x + Math.sin(angle) * spec.reach, z: move.from.z + Math.cos(angle) * spec.reach };
};
/** A fan's rings, the first to its left. Those off the map or on a block are left out. */
export const fanMarks = (spec: Pick<MoveSpec, "fan">, move: Pick<Move, "from" | "to">, map: PlainsMap): Spot[] => {
  if (!spec.fan) return [];
  const { count, spread } = spec.fan;
  const { minX, maxX, minZ, maxZ } = edgesOf(map);
  const far = Math.hypot(move.to.x - move.from.x, move.to.z - move.from.z);
  const aim = Math.atan2(move.to.x - move.from.x, move.to.z - move.from.z);
  return Array.from({ length: count }, (_, n) => aim + (n - (count - 1) / 2) * spread)
    .map((angle) => ({ x: move.from.x + Math.sin(angle) * far, z: move.from.z + Math.cos(angle) * far }))
    .filter((p) => p.x >= minX && p.x <= maxX && p.z >= minZ && p.z <= maxZ && !isBlocked(PLAINS[map].layout, p));
};
/** A cross's two cuts, corner to corner through where its target stood: the four sides between them are safe. */
export const crossLanes = (spec: Pick<MoveSpec, "arm">, move: Pick<Move, "from" | "to">): { from: Spot; to: Spot }[] => {
  const aim = Math.atan2(move.to.x - move.from.x, move.to.z - move.from.z);
  const arm = spec.arm ?? 0;
  return [aim - Math.PI / 4, aim + Math.PI / 4].map((angle) => {
    const along = { x: Math.sin(angle) * arm, z: Math.cos(angle) * arm };
    return { from: { x: move.to.x - along.x, z: move.to.z - along.z }, to: { x: move.to.x + along.x, z: move.to.z + along.z } };
  });
};
/** One coconut of a barrage: thrown at `at`, landing at `to`. `from`: where a flier dropped it from (the vulture's bones). */
export type Shot = { at: number; to: Spot; from?: Spot };
/**
 * The move a monster is making: started at `at` (its wind-up), from where it stood to where it lands. `shots`: a
 * barrage's coconuts thrown so far. `step`: which charge of a chain this is, from 0. `landed`: (room only) how many of
 * a barrage's coconuts have landed.
 */
export type Move = {
  kind: MoveKind;
  at: number;
  from: Spot;
  to: Spot;
  chases?: string;
  shots?: Shot[];
  step?: number;
  landed?: number;
  /** Set by a room that has the fliers' own attacks (#984): a phone draws the eagle's longer dive, or a bat's new ring, only then. */
  flyers?: true;
};

type MonsterSpec = {
  name: string;
  plural: string;
  level: number;
  hp: number;
  touch: { min: number; max: number };
  exp: number;
  wanderSpeed: number;
  chaseSpeed: number;
  spoil: { id: SpoilId; chance: number };
  gait: Gait;
  move?: MoveSpec;
  /** A boss's moves, when it has more than one: it picks one at random from those it can make where it stands. */
  moves?: readonly MoveSpec[];
  stomp?: StompSpec;
  /** No hit stuns or pushes it (the Giant Monkey and the Giant Bull, Daniel 9 Dec, Q6): it keeps coming. */
  steady?: boolean;
  pack?: number;
  /** Its touch poisons (the scorpion): `ticks` more hits of `damage`, `everyMs` apart, which armour doesn't stop. */
  poison?: PoisonSpec;
  /** It glows (the glow-worm): on a dark map it is seen wherever it is. */
  glows?: true;
  /**
   * It lives under ground (the mole): a mound nobody can hit, that touches nobody, until its burrow comes up under
   * someone. Then it stays up, dizzy, for `upMs`: the time to hit it.
   */
  digs?: { upMs: number };
  /** It goes after anyone this near without being hit first (the mole, the pale newt); `blind`: only while it is in the dark. */
  hunts?: number;
  /** Blind (the pale newt): it hunts only in the dark, and in a lit crystal's light it sleeps until something hits it. */
  blind?: true;
  /**
   * A shell that takes SHELL_TAKES of a hit (docs/plains/plans/caverns.md, "Monsters"): "front", from the front or sides
   * (the crystal crab, which turns to face whoever it chases); "curled", while it is curled up for its roll (the
   * boulder bug).
   */
  shell?: "front" | "curled";
  /** It is a light itself, this far round (the cave wisp): seen in the dark, and it lights what is near it. */
  light?: number;
  /** It blinks out and appears `reach` units off, `gapMs` apart (the cave wisp): never through rock. */
  blinks?: { gapMs: Gap; reach: number };
  /** It keeps its distance (the cave wisp): chasing, it stays about this far from whoever it chases, and throws. */
  keepsAway?: number;
  /**
   * Light draws it in close: wandering, it heads for a lit crystal (the cave wisp) or a platform lamp (the lamp moth,
   * which flutters in loops round it) near it.
   */
  drawnToLight?: true;
  /** It chirps standing between leaps (the track cricket): only phones draw it (`chirpAge`, src/world/plains/chirp.ts). */
  chirps?: true;
  /** It lowers itself from the roof on a thread as it comes (the spiderling): the phone draws it so. */
  fromRoof?: true;
  /** The Crystal Spider's lights out (docs/plains/plans/caverns.md, "The Crystal Spider", 4). */
  lightsOut?: LightsOutSpec;
  /** Lighting a crystal it stands in the light of dazzles it for `ms` (the Crystal Spider): it stands still and does nothing. */
  dazzle?: { ms: number };
  /**
   * It lives in a drain grate, one to each of a map's `drains` (the drain eel): not one of the map's listed monsters,
   * it comes back to its own grate the usual RESPAWN_MS after it is beaten (docs/plains/plans/metro.md, "Monsters").
   */
  drain?: true;
  /**
   * How its walk speed changes with the ground (the rust centipede): `on` times as fast on a map's rails (`tracks` and
   * `sidings`), `off` times anywhere else (docs/plains/plans/metro.md, "Monsters": "runs fast along the rails, slowly on
   * concrete").
   */
  rails?: { on: number; off: number };
  /**
   * It winds down (the clockwork porter): after every `every`th move it stands still for `ms`, dazed, and does nothing
   * (docs/plains/plans/metro.md, "Monsters": "After every third move it winds down and stands still for 2.5 s").
   */
  windsDown?: { every: number; ms: number };
  /** Its touch jumps (the fuse sprite): everyone within `arcs` units of the one it hurts is hurt as well, so a party spreads out. */
  arcs?: number;
  /** How many times likelier than an ordinary monster it is to drop a piece of gear (a mini boss). */
  loot?: number;
  /** It runs on the map's `engine` rails and nowhere else (the Runaway Engine): `runEngine` moves it, not the chase. */
  engine?: true;
  /** It is on a string this long, tied to a post where it came (the stray kite): it never goes further, and out of reach of it you are safe. */
  tether?: number;
  /** It comes at you `angle` radians off to one side, then the other, turning every `everyMs`: never straight (the blossom hare, the petal mantis). */
  veers?: { angle: number; everyMs: number };
  /** Walls and rocks don't stop it: the tile gecko runs over them, and the stray kite is blown over them on its string. */
  climbs?: true;
  rooted?: true;
};
/**
 * About every `everyMs` it screeches (`screech`, its wind-up the screech): every lit crystal goes dark, everyone's own
 * light shrinks to DIMMED_SHARE for `dimMs`, and it climbs its thread to the roof, where nothing can hit it. `roofMs`
 * later it drops on whoever it chases: `drop` winds up over a ring where they stand, then lands there.
 */
type LightsOutSpec = { everyMs: number; screech: MoveSpec; roofMs: number; drop: MoveSpec; dimMs: number };
type PoisonSpec = { damage: { min: number; max: number }; ticks: number; everyMs: number };

export const MOVE_WINDUP_MS = 600;

/**
 * A monster's EXP, set by its level alone (the levelling review, Daniel 6 Dec 2026: "increase exp received by mobs
 * that are higher level according to this increase"; and "monster exp doesnt change based on your lvl", so there is
 * no bonus or penalty for the player's level). 3 at Lv. 1, about 23% more a level (rounded) to 20 at Lv. 10, then
 * 10% more a level. Every monster in MONSTERS takes its EXP from this, the Giant Snail included.
 */
const MONSTER_EXP_AT_1 = 3.75;
const MONSTER_EXP_AT_10 = 25;
const MONSTER_EXP_LATE_GROWTH = 1.1;
/** 190 since 9 Dec (was 150): the same EXP per HP at its new 1,050 HP (Daniel: "a bit harder for all 3 bosses"). */
const GIANT_SNAIL_EXP = 190;
/** The Giant Monkey and the Giant Bull pay the snake's and the bull's EXP per HP (Daniel, 9 Dec, Q4). */
const GIANT_MONKEY_EXP = 580;
const GIANT_BULL_EXP = 830;
/** The stone golem's EXP per HP, as the Giant Bull pays the bull's. */
const GOLEM_KING_EXP = 1490;
const GREAT_YETI_EXP = 2420;
/** The vulture's EXP per HP. */
const SAND_WYRM_EXP = 7600;
/** The spiderling's EXP per HP, as the Sand Wyrm pays the vulture's. */
const CRYSTAL_SPIDER_EXP = 8600;
/** The rust centipede's EXP per HP, the Metro 4's commonest monster. */
const RUNAWAY_ENGINE_EXP = 14400;
const PAPER_DRAGON_EXP = 1900;
const BOSS_MOVE_GAP_MS = { min: 3000, max: 6000 } as const;
/**
 * From Lv. 20 each level's monsters give 2.5% less than the 10% more a level would (10 Dec 2026). Weapons hit 5% harder
 * a level from Lv. 20 (`damageScale`), so kills got up to 3.7 times quicker; Daniel kept half the time that saved
 * ("the hardship should come from the amount of mobs to kill, not how hard it is to kill them, so just letting them
 * give less exp is one way"): Lv. 30 to 50 takes about 11 hours, was 15.
 */
const MONSTER_EXP_CUT = 1.025;
const MONSTER_EXP_CUT_FROM = 20;
export const monsterExp = (level: number) =>
  Math.max(
    1,
    Math.round(
      level < 10
        ? MONSTER_EXP_AT_1 * (MONSTER_EXP_AT_10 / MONSTER_EXP_AT_1) ** ((level - 1) / 9)
        : (MONSTER_EXP_AT_10 * MONSTER_EXP_LATE_GROWTH ** (level - 10)) / MONSTER_EXP_CUT ** Math.max(0, level - MONSTER_EXP_CUT_FROM),
    ),
  );

/**
 * The tree's power at each level from Lv. 10 (the last entry holds above): how much harder the average class's best
 * skills hit on one monster, with the points it has at that level, than before (docs/plains/plans/skills-layer3.md,
 * "Monster HP"). PR 2 counted the top rank's 10% alone ("Phased": the best build with it over the same build without),
 * 1.11 once every skill a class has is at rank 5; each layer-3 and fourth-skill PR raises it for its class. PR 3 adds the
 * Mage's layer 3 (about 14% for the Mage at Lv. 75, so a quarter of that on the average): 1.15 from Lv. 47. PR 4 adds the
 * Archer's (about 11.5% for the Archer at Lv. 75): 1.19 from Lv. 52. PR 5 adds the Rogue's (about 15% for the Rogue at
 * Lv. 75): 1.23 from Lv. 52. PR 6 adds the Warrior's (about 14% for the Warrior at Lv. 75): 1.26 from Lv. 51. PR 7
 * adds the Mage's fourth skill, Arcane Orb, from Lv. 20 (about 10.5% for the Mage at Lv. 75): 1.3 from Lv. 66.
 * PR 8 adds the Archer's, Hawk Companion, from Lv. 20. PR 9 adds the Rogue's, Shadow Clone (about 14% for the Rogue
 * at Lv. 75), and counts what a hawk's mark and a Rogue's shadows ride on as the class's best three-skill damage, layer 3s
 * in (`topThreeDps`), where PR 8 counted the three skills alone: the Archer's gain is about 15% so, 3.37 against the
 * plan's 3.36. 1.39 from Lv. 66. PR 10 adds the Warrior's, Leap (about 12% for the Warrior at Lv. 75), the last: 1.41
 * from Lv. 61, 1.42 from Lv. 75.
 * It never goes over the plan's curve for all ten PRs ("no PR leaves monsters ahead of the skills"): from Lv. 12 to 17
 * the top rank's 10% would, so there it is that curve, rounded down (1.05 at Lv. 16, the lobster's 1,141).
 * Nor does it ever fall from one level to the next: where the model dips (Lv. 21 to 23) it holds the level below's.
 * `shared/plainsTreePower.test.ts` works it out again from the skill table and the plan, and fails when either changes.
 */
const TREE_POWER_FROM = 10;
const TREE_POWER: readonly number[] = [
  1, 1, 1.01, 1.02, 1.03, 1.04, 1.05, 1.07, 1.1, 1.11, 1.14, 1.14, 1.14, 1.14, 1.14,
  1.14, 1.14, 1.14, 1.16, 1.17, 1.18, 1.2, 1.21, 1.22, 1.23, 1.24, 1.25, 1.25, 1.27, 1.28,
  1.29, 1.3, 1.32, 1.33, 1.33, 1.34, 1.35, 1.36, 1.36, 1.37, 1.37, 1.37, 1.38, 1.38, 1.38,
  1.38, 1.39, 1.39, 1.4, 1.4, 1.4, 1.41, 1.41, 1.41, 1.41, 1.41, 1.41, 1.41, 1.41, 1.41,
  1.41, 1.41, 1.41, 1.41, 1.41, 1.42,
];
export const treePower = (level: number) => (level < TREE_POWER_FROM ? 1 : TREE_POWER[Math.min(TREE_POWER.length - 1, Math.floor(level) - TREE_POWER_FROM)]);
/**
 * A monster's HP: what it had before 17 Dec 2026, grown with the hit of its level (`hitGrowth`) and with the tree's
 * power there (round 2 Q4). Later weapons don't move it (Daniel, 23 Dec 2026: "let monster stay the same").
 */
export const monsterHp = (level: number, hpBefore: number) => Math.round(hpBefore * hitGrowth(level) * treePower(level));

/** Each monster with its HP from before 17 Dec 2026 and its EXP from before 23 Dec 2026: `MONSTERS` has today's (`monsterHp`, `killExpShare`). */
/** How high a hawk circles; other fliers set their own `high`. */
export const HAWK_HIGH = 2.2;
/**
 * Every flier its own flight and its own attack (Daniel, 16 and 19 Dec 2026: "I want all the flying monsters to have
 * different methods of attack and flying", "wisp is a good example of a different attacking pattern").
 *
 * They stay close between attacks (Daniel, 23 Dec 2026: "I don't want the hawk to fly so far away before it attacks"):
 * closer, not more often.
 *
 * The hawk hangs in the air 2.4 units off you (no circling), then strafes: a low pass in a straight line through whoever it
 * chases and 0.6 on past them, hitting everyone it flies through and shoving them out of its path (a lane, not a ring),
 * and lands there, near enough to hit. At most 5 units in 600 ms keeps each 100 ms snapshot under the 1.5-unit snap of
 * older phones.
 */
const HAWK_STRAFE: MoveSpec = { kind: "charge", windupMs: MOVE_WINDUP_MS, flightMs: 600, gapMs: { min: 2900, max: 4300 }, triggerRange: 4.4, reach: 5, past: 0.6, radius: 0.75, damage: { min: 58, max: 66 }, knockback: 0.5, lowMs: 2500, high: HAWK_HIGH, hover: 2.4 };
/**
 * The bat flits round you on a zig-zag, turning back every second, then bites in a burst: three quick swoops in a row,
 * each curving in on an arc from alternate sides to where you stand then and pulling up after, the first with the usual wind-up and the next two with a short one. Each bite heals it by a quarter of the HP it
 * takes, shown over it in green.
 */
const BAT_FLURRY: MoveSpec = { kind: "dive", windupMs: MOVE_WINDUP_MS, flightMs: 250, gapMs: { min: 3050, max: 4650 }, triggerRange: 4.5, reach: 4.5, radius: 0.9, damage: { min: 34, max: 37 }, knockback: 0.45, lowMs: 2400, high: 1.5, weave: { depth: 0.36, everyMs: 1050, lead: 0.5 }, retreat: { ms: 700, pace: 1.8 }, chain: { count: 3, windupMs: 300 }, drains: 1 / 4 };
/**
 * The eagle soars on its high circle and stoops onto its mark, hurting only whoever is in the red ring (Daniel, 23 Dec
 * 2026: "I just want the red circle"; it had a shock wave round it for four days). Its gap is what its longer climb out to
 * a 6-unit circle and that wave used to take, so it still never attacks sooner than 9.55 s after its last.
 */
const EAGLE_STOOP: MoveSpec = { kind: "dive", windupMs: 850, flightMs: 650, gapMs: { min: 8050, max: 9000 }, triggerRange: 4.4, reach: 4.4, radius: 1.1, damage: { min: 102, max: 115 }, knockback: 1.05, lowMs: 2500, orbit: 3.2, high: 3.2, stoop: true };
/**
 * The vulture glides high in long straight passes back and forth over you, and drops bones on you from up there: three,
 * each at where you stand when it lets go, landing as it glides on. Then it comes down beside the last to pick at it, the time to hit it.
 */
const VULTURE_BONES: MoveSpec = { kind: "barrage", windupMs: MOVE_WINDUP_MS, flightMs: 550, gapMs: { min: 2650, max: 4050 }, triggerRange: 5, reach: 5, radius: 0.95, damage: { min: 41, max: 46 }, knockback: 0.3, shots: { count: 3, everyMs: 450 }, lowMs: 2800, high: 2.7, glide: { radius: 3.5, pace: 0.85 }, passes: 3 };
/**
 * The dive each of these fliers made before 19 Dec 2026, which older phones still draw. A room from before then still
 * sends them, so a phone draws them from here until its room catches up (`moveSpecFor`); the room never makes them.
 * The eagle's was quicker and the bat's ring was 1.0 (CodeRabbit on #984: draw only what the room will do).
 */
const DIVES_BEFORE: Partial<Record<MonsterKind, MoveSpec>> = {
  eagle: { kind: "dive", windupMs: MOVE_WINDUP_MS, flightMs: 500, gapMs: { min: 3000, max: 4600 }, triggerRange: 7, reach: 7, radius: 1.1, damage: { min: 102, max: 115 }, knockback: 1.05, lowMs: 2500, orbit: 6, high: 3.2, stoop: true },
  bat: { kind: "dive", windupMs: MOVE_WINDUP_MS, flightMs: 250, gapMs: { min: 2000, max: 3200 }, triggerRange: 4.5, reach: 4.5, radius: 1.0, damage: { min: 61, max: 69 }, knockback: 0.8, lowMs: 1300, high: 1.5, weave: { depth: 0.6, everyMs: 800, lead: 0.5 }, retreat: { ms: 700, pace: 1.8 } },
  hawk: { kind: "dive", windupMs: MOVE_WINDUP_MS, flightMs: 350, gapMs: { min: 2900, max: 4300 }, triggerRange: 6, reach: 6, radius: 1.0, damage: { min: 60, max: 68 }, knockback: 0.97, lowMs: 2500 },
  vulture: { kind: "dive", windupMs: MOVE_WINDUP_MS, flightMs: 350, gapMs: { min: 2650, max: 4050 }, triggerRange: 6.5, reach: 6.5, radius: 1.1, damage: { min: 140, max: 157 }, knockback: 1.09, lowMs: 2250, high: 2.7, glide: { radius: 3.5, pace: 0.85 } },
};

const rootedBoss = (name: string, plural: string, level: number, hp: number, touch: MonsterSpec["touch"], attack: Pick<MonsterSpec, "move" | "moves" | "stomp">): MonsterSpec => ({
  name,
  plural,
  level,
  hp,
  touch,
  exp: 0,
  wanderSpeed: 0,
  chaseSpeed: 0,
  spoil: { id: "golem-core", chance: 0 },
  gait: "glide",
  steady: true,
  rooted: true,
  ...attack,
});
const idolArm = (name: string, plural: string, attack: Pick<MonsterSpec, "move" | "stomp">) => rootedBoss(name, plural, 50, 40000, { min: 105, max: 118 }, attack);

const LISTED_BEFORE: Record<ListedKind, MonsterSpec> = {
  "green-snail": {
    name: "Green snail",
    plural: "green snails",
    level: 1,
    hp: 24,
    touch: { min: 8, max: 10 },
    exp: monsterExp(1),
    wanderSpeed: WALK_SPEED * 0.42,
    chaseSpeed: WALK_SPEED * 0.58,
    spoil: { id: "green-snail-shell", chance: 0.015 },
    gait: "glide",
  },
  sprout: {
    name: "Sprout",
    plural: "sprouts",
    level: 2,
    hp: 36,
    touch: { min: 9, max: 11 },
    exp: monsterExp(2),
    wanderSpeed: WALK_SPEED * 0.4,
    chaseSpeed: WALK_SPEED * 0.56,
    spoil: { id: "sprout-leaf", chance: 0.0125 },
    gait: "toddle",
  },
  "blue-snail": {
    name: "Blue snail",
    plural: "blue snails",
    level: 3,
    hp: 45,
    touch: { min: 11, max: 13 },
    exp: monsterExp(3),
    wanderSpeed: WALK_SPEED * 0.42,
    chaseSpeed: WALK_SPEED * 0.58,
    spoil: { id: "blue-snail-shell", chance: 0.0125 },
    gait: "glide",
  },
  ladybug: {
    name: "Ladybug",
    plural: "ladybugs",
    level: 4,
    hp: 56,
    touch: { min: 13, max: 15 },
    exp: monsterExp(4),
    wanderSpeed: WALK_SPEED * 0.42,
    chaseSpeed: WALK_SPEED * 0.58,
    spoil: { id: "spotted-wing", chance: 0.0125 },
    gait: "patter",
  },
  "red-snail": {
    name: "Red snail",
    plural: "red snails",
    level: 5,
    hp: 70,
    touch: { min: 15, max: 18 },
    exp: monsterExp(5),
    wanderSpeed: WALK_SPEED * 0.42,
    chaseSpeed: WALK_SPEED * 0.58,
    spoil: { id: "red-snail-shell", chance: 0.016 },
    gait: "glide",
  },
  hedgehog: {
    name: "Hedgehog",
    plural: "hedgehogs",
    level: 6,
    hp: 88,
    touch: { min: 17, max: 21 },
    exp: monsterExp(6),
    wanderSpeed: WALK_SPEED * 0.42,
    chaseSpeed: WALK_SPEED * 0.58,
    spoil: { id: "hedgehog-quill", chance: 0.016 },
    gait: "bustle",
  },
  stump: {
    name: "Stump",
    plural: "stumps",
    level: 7,
    hp: 110,
    touch: { min: 20, max: 24 },
    exp: monsterExp(7),
    wanderSpeed: WALK_SPEED * 0.3,
    chaseSpeed: WALK_SPEED * 0.42,
    spoil: { id: "tree-branch", chance: 0.02 },
    gait: "glide",
  },
  "leaf-pile": {
    name: "Leaf pile",
    plural: "leaf piles",
    level: 8,
    hp: 141,
    touch: { min: 22, max: 26 },
    exp: monsterExp(8),
    wanderSpeed: WALK_SPEED * 0.3,
    chaseSpeed: WALK_SPEED * 0.44,
    spoil: { id: "autumn-leaf", chance: 0.02 },
    gait: "gust",
  },
  mushroom: {
    name: "Mushroom",
    plural: "mushrooms",
    // Lv. 9 since Daniel, 5 Dec ("the gap between lv 7 stump and lv 11 mushroom is too much"): two levels a step, as
    // green 1, blue 3, red 5, stump 7 (was Lv. 13, 220 HP, touch 28-33).
    level: 9,
    hp: 180,
    touch: { min: 24, max: 28 },
    exp: monsterExp(9),
    wanderSpeed: WALK_SPEED * 0.3,
    chaseSpeed: WALK_SPEED * 0.46,
    spoil: { id: "mushroom-cap", chance: 0.02 },
    gait: "hop",
  },
  pinecone: {
    name: "Pinecone",
    plural: "pinecones",
    level: 10,
    hp: 200,
    touch: { min: 26, max: 31 },
    exp: monsterExp(10),
    wanderSpeed: WALK_SPEED * 0.3,
    chaseSpeed: WALK_SPEED * 0.46,
    spoil: { id: "pine-nut", chance: 0.02 },
    gait: "tumble",
  },
  slime: {
    name: "Slime",
    plural: "slimes",
    // Lv. 11 with the mushroom's retune (was Lv. 15, 300 HP, touch 34-40).
    level: 11,
    hp: 220,
    touch: { min: 29, max: 34 },
    exp: monsterExp(11),
    wanderSpeed: WALK_SPEED * 0.3,
    chaseSpeed: WALK_SPEED * 0.46,
    spoil: { id: "slime-gel", chance: 0.025 },
    gait: "hop",
  },
  "horned-mushroom": {
    name: "Horned mushroom",
    plural: "horned mushrooms",
    level: 12,
    hp: 250,
    touch: { min: 33, max: 38 },
    exp: monsterExp(12),
    wanderSpeed: WALK_SPEED * 0.4,
    chaseSpeed: WALK_SPEED * 0.64,
    spoil: { id: "mushroom-horn", chance: 0.02 },
    gait: "hop",
  },
  "blue-slime": {
    name: "Blue slime",
    plural: "blue slimes",
    level: 14,
    hp: 310,
    touch: { min: 37, max: 43 },
    exp: monsterExp(14),
    wanderSpeed: WALK_SPEED * 0.36,
    chaseSpeed: WALK_SPEED * 0.57,
    spoil: { id: "blue-slime-gel", chance: 0.025 },
    gait: "bounce",
  },
  monkey: {
    name: "Monkey",
    plural: "monkeys",
    level: 16,
    hp: 370,
    touch: { min: 40, max: 46 },
    exp: monsterExp(16),
    wanderSpeed: WALK_SPEED * 0.42,
    chaseSpeed: WALK_SPEED * 0.62,
    spoil: { id: "banana", chance: 0.025 },
    gait: "leap",
    move: { kind: "throw", windupMs: MOVE_WINDUP_MS, flightMs: 550, gapMs: { min: 1400, max: 3600 }, triggerRange: 4.2, reach: 4.2, radius: 0.85, damage: { min: 30, max: 35 }, knockback: 0.6 },
  },
  "tree-frog": {
    name: "Tree frog",
    plural: "tree frogs",
    level: 17,
    hp: 395,
    touch: { min: 41, max: 47 },
    exp: monsterExp(17),
    wanderSpeed: WALK_SPEED * 0.36,
    chaseSpeed: WALK_SPEED * 0.58,
    spoil: { id: "lily-pad", chance: 0.025 },
    gait: "spring",
    move: { kind: "leap", windupMs: 900, flightMs: 450, gapMs: { min: 3000, max: 5000 }, triggerRange: 4, reach: 4, radius: 0.9, damage: { min: 38, max: 44 }, knockback: 0.7 },
  },
  snake: {
    name: "Snake",
    plural: "snakes",
    level: 18,
    hp: 420,
    touch: { min: 43, max: 49 },
    exp: monsterExp(18),
    wanderSpeed: WALK_SPEED * 0.34,
    chaseSpeed: WALK_SPEED * 0.56,
    spoil: { id: "snake-skin", chance: 0.025 },
    gait: "slither",
    move: { kind: "lunge", windupMs: MOVE_WINDUP_MS, flightMs: 220, gapMs: { min: 1600, max: 4000 }, triggerRange: 2.4, reach: 2, radius: 0.55, damage: { min: 52, max: 60 }, knockback: 1.1 },
  },
  crab: {
    name: "Crab",
    plural: "crabs",
    level: 13,
    hp: 280,
    touch: { min: 35, max: 40 },
    exp: monsterExp(13),
    wanderSpeed: WALK_SPEED * 0.4,
    chaseSpeed: WALK_SPEED * 0.62,
    spoil: { id: "crab-claw", chance: 0.02 },
    gait: "scuttle",
  },
  pig: {
    name: "Pig",
    plural: "pigs",
    level: 14,
    hp: 325,
    touch: { min: 37, max: 43 },
    exp: monsterExp(14),
    wanderSpeed: WALK_SPEED * 0.42,
    chaseSpeed: WALK_SPEED * 0.66,
    spoil: { id: "truffle", chance: 0.025 },
    gait: "trot",
  },
  "ribboned-pig": {
    name: "Ribboned pig",
    plural: "ribboned pigs",
    level: 15,
    hp: 345,
    touch: { min: 39, max: 44 },
    exp: monsterExp(15),
    wanderSpeed: WALK_SPEED * 0.42,
    chaseSpeed: WALK_SPEED * 0.66,
    spoil: { id: "pink-ribbon", chance: 0.025 },
    gait: "wiggle",
  },
  lobster: {
    name: "Lobster",
    plural: "lobsters",
    level: 16,
    hp: 385,
    touch: { min: 40, max: 46 },
    exp: monsterExp(16),
    wanderSpeed: WALK_SPEED * 0.32,
    chaseSpeed: WALK_SPEED * 0.5,
    spoil: { id: "lobster-tail", chance: 0.025 },
    gait: "glide",
    move: { kind: "lunge", windupMs: 700, flightMs: 220, gapMs: { min: 8000, max: 12000 }, triggerRange: 2.2, reach: 2, radius: 0.6, damage: { min: 18, max: 22 }, knockback: 1, recoverMs: 300 },
  },
  deer: {
    name: "Deer",
    plural: "deer",
    level: 19,
    hp: 435,
    touch: { min: 45, max: 51 },
    exp: monsterExp(19),
    wanderSpeed: WALK_SPEED * 0.45,
    chaseSpeed: WALK_SPEED * 0.7,
    spoil: { id: "antler", chance: 0.025 },
    gait: "bound",
  },
  boar: {
    name: "Boar",
    plural: "boars",
    level: 21,
    hp: 590,
    touch: { min: 48, max: 55 },
    exp: monsterExp(21),
    wanderSpeed: WALK_SPEED * 0.4,
    chaseSpeed: WALK_SPEED * 0.68,
    spoil: { id: "boar-tusk", chance: 0.025 },
    gait: "trot",
    move: { kind: "charge", windupMs: MOVE_WINDUP_MS, flightMs: 380, gapMs: { min: 7000, max: 10000 }, triggerRange: 4, minRange: 2.5, reach: 4.2, past: 0.8, radius: 0.7, damage: { min: 60, max: 68 }, knockback: 1, recoverMs: 300 },
  },
  hawk: {
    name: "Hawk",
    plural: "hawks",
    level: 23,
    hp: 430,
    touch: { min: 52, max: 59 },
    exp: monsterExp(23),
    wanderSpeed: WALK_SPEED * 0.3,
    chaseSpeed: WALK_SPEED * 0.85,
    spoil: { id: "hawk-feather", chance: 0.025 },
    gait: "hop",
    move: HAWK_STRAFE,
  },
  bull: {
    name: "Bull",
    plural: "bulls",
    level: 26,
    hp: 970,
    touch: { min: 57, max: 65 },
    exp: monsterExp(26),
    wanderSpeed: WALK_SPEED * 0.3,
    chaseSpeed: WALK_SPEED * 0.52,
    spoil: { id: "bull-horn", chance: 0.025 },
    gait: "trot",
    move: { kind: "charge", windupMs: MOVE_WINDUP_MS, flightMs: 450, gapMs: { min: 2000, max: 4800 }, triggerRange: 4.5, reach: 5, radius: 0.75, damage: { min: 75, max: 86 }, knockback: 1.8, recoverMs: 600 },
  },
  // A bit harder (Daniel, 9 Dec: "giant snail was a bit too easy"): 1,050 HP (was 840), touch 27-32 (22-27), stomp 40-48 (34-42).
  "giant-snail": {
    name: "Giant Snail",
    plural: "giant snails",
    level: 10,
    hp: 1050,
    touch: { min: 27, max: 32 },
    exp: GIANT_SNAIL_EXP,
    wanderSpeed: WALK_SPEED * 0.25,
    chaseSpeed: WALK_SPEED * 0.42,
    spoil: { id: "red-snail-shell", chance: 0.2 },
    gait: "glide",
    stomp: { windupMs: STOMP_WINDUP_MS, radius: STOMP_RADIUS, triggerRange: 2.6, damage: { min: 40, max: 48 }, knockback: 1.4, gapMs: STOMP_GAP_MS },
    moves: [{ kind: "throw", windupMs: 900, flightMs: 600, gapMs: { min: 3500, max: 6000 }, triggerRange: 6, reach: 6, radius: 1, damage: { min: 14, max: 17 }, knockback: 0.3, chillMs: 2000 }],
  },
  // The Forest 3's boss (Daniel, 9 Dec: "a big monkey that throws many many coconuts and many directions and charges
  // towards you as well"): a barrage of coconuts at you, a star of them all round it, a charge, and a stomp up close.
  "giant-monkey": {
    name: "Giant Monkey",
    plural: "giant monkeys",
    level: 19,
    hp: 4500,
    touch: { min: 42, max: 48 },
    exp: GIANT_MONKEY_EXP,
    wanderSpeed: WALK_SPEED * 0.3,
    chaseSpeed: WALK_SPEED * 0.5,
    spoil: { id: "banana", chance: 0.2 },
    gait: "leap",
    steady: true,
    stomp: { windupMs: STOMP_WINDUP_MS, radius: STOMP_RADIUS, triggerRange: 2.4, damage: { min: 32, max: 38 }, knockback: 1.7, gapMs: BOSS_MOVE_GAP_MS },
    moves: [
      { kind: "barrage", windupMs: MOVE_WINDUP_MS, flightMs: 550, gapMs: BOSS_MOVE_GAP_MS, triggerRange: 6, reach: 6, radius: 0.85, damage: { min: 32, max: 38 }, knockback: 0.6, shots: { count: 5, everyMs: 350 } },
      { kind: "star", windupMs: 900, flightMs: 550, gapMs: BOSS_MOVE_GAP_MS, triggerRange: 6, reach: 4, radius: 0.85, damage: { min: 32, max: 38 }, knockback: 0.6, rays: { count: 8, at: [2, 4] } },
      { kind: "charge", windupMs: 800, flightMs: 500, gapMs: BOSS_MOVE_GAP_MS, triggerRange: 6, minRange: 2.5, reach: 6, radius: 0.8, damage: { min: 70, max: 80 }, knockback: 1.8, recoverMs: 800 },
    ],
  },
  // The Highlands 3's boss (Daniel, 9 Dec, Q1: "giant bull"): two stomps in a row or a kick
  // of rocks up close, three charges or the rocks from further off.
  // The second stomp winds up as long as the bump guard (BUMP_GUARD_MS) lasts, so it can land on whoever the first hit.
  "giant-bull": {
    name: "Giant Bull",
    plural: "giant bulls",
    level: 28,
    hp: 8100,
    touch: { min: 64, max: 72 },
    exp: GIANT_BULL_EXP,
    wanderSpeed: WALK_SPEED * 0.25,
    chaseSpeed: WALK_SPEED * 0.45,
    spoil: { id: "bull-horn", chance: 0.2 },
    gait: "trot",
    steady: true,
    stomp: { windupMs: 1200, radius: 3, triggerRange: 3, damage: { min: 95, max: 110 }, knockback: 1.6, gapMs: BOSS_MOVE_GAP_MS, again: { windupMs: BUMP_GUARD_MS } },
    moves: [
      { kind: "charge", windupMs: MOVE_WINDUP_MS, flightMs: 450, gapMs: BOSS_MOVE_GAP_MS, triggerRange: 6, minRange: 3, reach: 5, radius: 0.75, damage: { min: 85, max: 98 }, knockback: 1.8, recoverMs: 1000, chain: { count: 3, windupMs: 400 }, weight: 2 },
      { kind: "barrage", windupMs: 800, flightMs: 600, gapMs: BOSS_MOVE_GAP_MS, triggerRange: 6, reach: 6, radius: 0.95, damage: { min: 56, max: 64 }, knockback: 0.5, shots: { count: 3, everyMs: 700 } },
    ],
  },
  // The Ruins (Daniel, 8 Dec, Q5): "bats dart in/out like the hawk dive". A bat dives sooner and more often than the
  // hawk and is low for less time after, so it is in reach in short bursts. Its own flight (Daniel, 10 Dec: "the eagle
  // and the bat should have slightly different moves and animations to the highlands hawk"): it flits low on a
  // zig-zag circle, swoops from closer in and quicker, and darts back out fast once it takes off again.
  bat: {
    name: "Bat",
    plural: "bats",
    level: 24,
    hp: 680,
    touch: { min: 53, max: 60 },
    exp: monsterExp(24),
    wanderSpeed: WALK_SPEED * 0.3,
    chaseSpeed: WALK_SPEED * 0.85,
    spoil: { id: "bat-wing", chance: 0.025 },
    gait: "hop",
    move: BAT_FLURRY,
  },
  skeleton: {
    name: "Skeleton",
    plural: "skeletons",
    level: 26,
    hp: 770,
    touch: { min: 57, max: 65 },
    exp: monsterExp(26),
    wanderSpeed: WALK_SPEED * 0.4,
    chaseSpeed: WALK_SPEED * 0.62,
    spoil: { id: "old-bone", chance: 0.025 },
    gait: "trot",
    move: { kind: "throw", windupMs: 700, flightMs: 550, gapMs: { min: 6000, max: 9000 }, triggerRange: 5, minRange: 2.5, reach: 5, radius: 0.85, damage: { min: 40, max: 46 }, knockback: 0.5 },
  },
  mummy: {
    name: "Mummy",
    plural: "mummies",
    level: 30,
    hp: 1120,
    touch: { min: 65, max: 74 },
    exp: monsterExp(30),
    wanderSpeed: WALK_SPEED * 0.3,
    chaseSpeed: WALK_SPEED * 0.46,
    spoil: { id: "linen-wrap", chance: 0.025 },
    gait: "glide",
    move: { kind: "breath", windupMs: 750, flightMs: 150, gapMs: { min: 11000, max: 15000 }, triggerRange: 2.8, reach: 3, radius: 3, cone: 0.5, damage: { min: 30, max: 35 }, knockback: 0, chillMs: 1500 },
  },
  // "Golems slow heavy hitters" (Q5): the slowest walker in the Ruins, with a slam that winds up a full second over a
  // small ring round it, so it can be walked out of.
  "stone-golem": {
    name: "Stone golem",
    plural: "stone golems",
    level: 34,
    hp: 1400,
    touch: { min: 73, max: 83 },
    exp: monsterExp(34),
    wanderSpeed: WALK_SPEED * 0.25,
    chaseSpeed: WALK_SPEED * 0.4,
    spoil: { id: "golem-core", chance: 0.025 },
    gait: "trot",
    stomp: { windupMs: 1000, radius: 1.5, triggerRange: 1.3, damage: { min: 96, max: 108 }, knockback: 1.4, gapMs: { min: 3500, max: 6000 } },
  },
  // The Ruins 3's boss (Daniel, 8 Dec, Q7): a big slam round itself up close, boulders thrown at you from further off,
  // and boulders all round it from anywhere in reach. No hit stuns or pushes it.
  "golem-king": {
    name: "Golem King",
    plural: "golem kings",
    level: 36,
    hp: 12000,
    touch: { min: 84, max: 95 },
    exp: GOLEM_KING_EXP,
    wanderSpeed: WALK_SPEED * 0.25,
    chaseSpeed: WALK_SPEED * 0.6,
    spoil: { id: "golem-core", chance: 0.2 },
    gait: "trot",
    steady: true,
    stomp: { windupMs: 1300, radius: 3.2, triggerRange: 3, damage: { min: 120, max: 138 }, knockback: 1.7, gapMs: BOSS_MOVE_GAP_MS },
    moves: [
      { kind: "barrage", windupMs: 800, flightMs: 650, gapMs: BOSS_MOVE_GAP_MS, triggerRange: 7, minRange: 3, reach: 7, radius: 1.0, damage: { min: 90, max: 104 }, knockback: 0.4, shots: { count: 4, everyMs: 450 } },
      { kind: "star", windupMs: 1000, flightMs: 650, gapMs: BOSS_MOVE_GAP_MS, triggerRange: 7, reach: 5, radius: 1.0, damage: { min: 90, max: 104 }, knockback: 0.4, rays: { count: 6, at: [2.5, 5] }, volleys: 2, weight: 2 },
    ],
  },
  // The Mountains' four, calmer (Daniel, 23 Dec 2026: "make the mountains mobs wolf and the other mobs less aggressive
  // with their moves, take a bit longer, and make the other mob slower than the wolf and even charging have a longer
  // charge time and slower charge"): longer warnings and gaps, every one slower than the wolf, the goat's charge slowest.
  "mountain-goat": {
    name: "Mountain goat",
    plural: "mountain goats",
    level: 36,
    hp: 1770,
    touch: { min: 77, max: 87 },
    exp: monsterExp(36),
    wanderSpeed: WALK_SPEED * 0.45,
    chaseSpeed: WALK_SPEED * 0.55,
    spoil: { id: "goat-horn", chance: 0.025 },
    gait: "bound",
    move: { kind: "charge", windupMs: 1100, flightMs: 520, gapMs: { min: 5000, max: 8000 }, triggerRange: 3.5, reach: 3.5, radius: 0.7, damage: { min: 100, max: 113 }, knockback: 1.6, recoverMs: 900 },
  },
  wolf: {
    name: "Wolf",
    plural: "wolves",
    level: 38,
    hp: 1980,
    touch: { min: 81, max: 91 },
    exp: monsterExp(38),
    wanderSpeed: WALK_SPEED * 0.45,
    chaseSpeed: WALK_SPEED * 0.7,
    spoil: { id: "wolf-pelt", chance: 0.025 },
    gait: "trot",
    move: { kind: "lunge", windupMs: 850, flightMs: 340, gapMs: { min: 7000, max: 10000 }, triggerRange: 3, reach: 2.8, radius: 0.6, damage: { min: 95, max: 107 }, knockback: 1.2 },
    pack: 5,
  },
  // Its own flight (Daniel, 10 Dec): it soars higher than the hawk on its wide circle, then stoops, holding its height
  // most of the way and dropping steeply onto the mark.
  eagle: {
    name: "Eagle",
    plural: "eagles",
    level: 42,
    hp: 2560,
    touch: { min: 89, max: 100 },
    exp: monsterExp(42),
    wanderSpeed: WALK_SPEED * 0.3,
    chaseSpeed: WALK_SPEED * 0.6,
    spoil: { id: "eagle-talon", chance: 0.025 },
    gait: "hop",
    move: EAGLE_STOOP,
  },
  "snow-penguin": {
    name: "Snow penguin",
    plural: "snow penguins",
    level: 43,
    hp: 2810,
    touch: { min: 91, max: 102 },
    exp: monsterExp(43),
    wanderSpeed: WALK_SPEED * 0.35,
    chaseSpeed: WALK_SPEED * 0.55,
    spoil: { id: "frozen-fish", chance: 0.025 },
    gait: "slide",
    move: { kind: "charge", windupMs: 1200, flightMs: 850, gapMs: { min: 6000, max: 9000 }, triggerRange: 4, reach: 5, past: 1.5, radius: 0.7, damage: { min: 108, max: 122 }, knockback: 1.4, recoverMs: 1000, belly: true },
  },
  snowman: {
    name: "Snowman",
    plural: "snowmen",
    level: 45,
    hp: 3370,
    touch: { min: 95, max: 107 },
    exp: monsterExp(45),
    wanderSpeed: WALK_SPEED * 0.25,
    chaseSpeed: WALK_SPEED * 0.42,
    spoil: { id: "carrot-nose", chance: 0.025 },
    gait: "heave",
    move: { kind: "barrage", windupMs: 1000, flightMs: 650, gapMs: { min: 6000, max: 9000 }, triggerRange: 5, reach: 5, radius: 0.85, damage: { min: 42, max: 47 }, knockback: 0.3, shots: { count: 3, everyMs: 700 } },
  },
  yeti: {
    name: "Yeti",
    plural: "yetis",
    level: 46,
    hp: 3700,
    touch: { min: 97, max: 109 },
    exp: monsterExp(46),
    wanderSpeed: WALK_SPEED * 0.25,
    chaseSpeed: WALK_SPEED * 0.45,
    spoil: { id: "yeti-fur", chance: 0.025 },
    gait: "trot",
    stomp: { windupMs: 1700, radius: 2.4, triggerRange: 1.8, damage: { min: 126, max: 142 }, knockback: 1.7, gapMs: { min: 6000, max: 9000 } },
  },
  "great-yeti": {
    name: "Great Yeti",
    plural: "great yetis",
    level: 48,
    hp: 22000,
    touch: { min: 112, max: 125 },
    exp: GREAT_YETI_EXP,
    wanderSpeed: WALK_SPEED * 0.25,
    chaseSpeed: WALK_SPEED * 0.42,
    spoil: { id: "yeti-fur", chance: 0.2 },
    gait: "trot",
    steady: true,
    stomp: { windupMs: 1300, radius: 3.4, triggerRange: 3.2, damage: { min: 150, max: 172 }, knockback: 1.8, gapMs: BOSS_MOVE_GAP_MS, again: { windupMs: BUMP_GUARD_MS } },
    moves: [
      { kind: "breath", windupMs: 750, flightMs: 250, gapMs: BOSS_MOVE_GAP_MS, triggerRange: 6, minRange: 3.2, reach: 6, radius: 6, cone: 0.5, damage: { min: 118, max: 134 }, knockback: 0.6, chillMs: 3000 },
      { kind: "avalanche", windupMs: 1500, flightMs: 1600, gapMs: BOSS_MOVE_GAP_MS, triggerRange: 9, minRange: 3.2, reach: 9, radius: 0.8, lanes: { count: 3, every: 3.4 }, damage: { min: 132, max: 150 }, knockback: 1.4 },
      { kind: "leap", windupMs: 900, flightMs: 600, gapMs: BOSS_MOVE_GAP_MS, triggerRange: 7, reach: 7, radius: 1.9, damage: { min: 135, max: 154 }, knockback: 1.6, recoverMs: 800 },
    ],
  },
  // The Terraces 4's final boss: the festival's great kite, which slipped its string (docs/plains/plans/new-area.md). It
  // flies a long S and tangles on a stone lantern for 3 s, throws five firecrackers, and circles into a ring of fire
  // that is safe in the middle. It has no stomp: up close it is one of these too.
  "paper-dragon": {
    name: "Paper Dragon",
    plural: "paper dragons",
    level: 43,
    hp: 18000,
    touch: { min: 101, max: 113 },
    exp: PAPER_DRAGON_EXP,
    wanderSpeed: WALK_SPEED * 0.25,
    chaseSpeed: WALK_SPEED * 0.5,
    spoil: { id: "kite-ribbon", chance: 0.2 },
    gait: "float",
    steady: true,
    moves: [
      { kind: "ribbon", windupMs: 1500, flightMs: 1800, gapMs: BOSS_MOVE_GAP_MS, triggerRange: 12, reach: 0, radius: 1, swing: 2.6, damage: { min: 125, max: 142 }, knockback: 1.6, recoverMs: 3000 },
      { kind: "barrage", windupMs: 800, flightMs: 800, gapMs: BOSS_MOVE_GAP_MS, triggerRange: 9, reach: 9, radius: 1.1, damage: { min: 110, max: 125 }, knockback: 0.4, shots: { count: 5, everyMs: 450 } },
      { kind: "coil", windupMs: 2000, flightMs: 300, gapMs: BOSS_MOVE_GAP_MS, triggerRange: 9, reach: 0, radius: 5, inner: 2.2, damage: { min: 125, max: 142 }, knockback: 1.2 },
    ],
  },
  // The Desert (Daniel, 9 Dec): "scorpions (poison sting: a hit leaves a short damage-over-time)". Its touch poisons:
  // four more small hits a second apart, which armour doesn't stop; another sting starts the four again.
  scorpion: {
    name: "Scorpion",
    plural: "scorpions",
    level: 47,
    hp: 4100,
    touch: { min: 99, max: 112 },
    exp: monsterExp(47),
    wanderSpeed: WALK_SPEED * 0.4,
    chaseSpeed: WALK_SPEED * 0.7,
    spoil: { id: "scorpion-stinger", chance: 0.025 },
    gait: "scuttle",
    poison: { damage: { min: 14, max: 17 }, ticks: 4, everyMs: 1000 },
  },
  // "Sand worms (burrow and burst up under a player after a warning mark on the ground)": it sinks into the sand while
  // a red ring shows where you stand, runs under the sand to it, and bursts up there. It can't burrow at someone
  // already beside it.
  "sand-worm": {
    name: "Sand worm",
    plural: "sand worms",
    level: 52,
    hp: 4800,
    touch: { min: 109, max: 123 },
    exp: monsterExp(52),
    wanderSpeed: WALK_SPEED * 0.3,
    chaseSpeed: WALK_SPEED * 0.5,
    spoil: { id: "worm-tooth", chance: 0.025 },
    gait: "wiggle",
    move: { kind: "burrow", windupMs: 1000, flightMs: 500, gapMs: { min: 3500, max: 5500 }, triggerRange: 7, minRange: 2.5, reach: 7, radius: 1.3, damage: { min: 126, max: 142 }, knockback: 1.4 },
  },
  // "Vultures (circle overhead, then dive like the hawk/eagle)": a broad reverse bank, then a braking rake.
  vulture: {
    name: "Vulture",
    plural: "vultures",
    level: 57,
    hp: 8700,
    touch: { min: 119, max: 134 },
    exp: monsterExp(57),
    wanderSpeed: WALK_SPEED * 0.3,
    chaseSpeed: WALK_SPEED * 0.9,
    spoil: { id: "vulture-talon", chance: 0.025 },
    gait: "hop",
    move: VULTURE_BONES,
  },
  // The Desert 3's boss: a thrash round itself or a blast of sand up close, and from further off it burrows and bursts up
  // under you, blasts sand, or sends it spouting up all round it. No hit stuns or pushes it.
  "sand-wyrm": {
    name: "Sand Wyrm",
    plural: "sand wyrms",
    level: 63,
    hp: 75000,
    touch: { min: 137, max: 154 },
    exp: SAND_WYRM_EXP,
    wanderSpeed: WALK_SPEED * 0.3,
    chaseSpeed: WALK_SPEED * 0.45,
    spoil: { id: "worm-tooth", chance: 0.2 },
    gait: "wiggle",
    steady: true,
    stomp: { windupMs: 1300, radius: 3.2, triggerRange: 3, damage: { min: 200, max: 225 }, knockback: 1.7, gapMs: BOSS_MOVE_GAP_MS },
    moves: [
      { kind: "burrow", windupMs: 1100, flightMs: 600, gapMs: BOSS_MOVE_GAP_MS, triggerRange: 9, minRange: 3, reach: 9, radius: 2.0, damage: { min: 175, max: 195 }, knockback: 1.8 },
      { kind: "star", windupMs: 1000, flightMs: 500, gapMs: BOSS_MOVE_GAP_MS, triggerRange: 7, minRange: 3, reach: 5, radius: 1.0, damage: { min: 160, max: 180 }, knockback: 1.0, rays: { count: 8, at: [2.5, 5] } },
      { kind: "breath", windupMs: 1000, flightMs: 300, gapMs: BOSS_MOVE_GAP_MS, triggerRange: 7, reach: 7, radius: 7, cone: 0.42, damage: { min: 165, max: 185 }, knockback: 0.8, chillMs: 2500 },
    ],
  },
  // The Caverns 1's one monster (docs/plains/plans/caverns.md, "Monsters"): it inches along, stretching out and then
  // pulling its tail up, and its tail glows, so it is seen anywhere in the dark. From a few steps off it spits glow;
  // beaten, it leaves a puddle of glow (the phone draws it from the kill).
  "glow-worm": {
    name: "Glow-worm",
    plural: "glow-worms",
    level: 49,
    hp: 4100,
    touch: { min: 103, max: 116 },
    exp: monsterExp(49),
    wanderSpeed: WALK_SPEED * 0.3,
    chaseSpeed: WALK_SPEED * 0.55,
    spoil: { id: "glow-sac", chance: 0.025 },
    gait: "inch",
    move: { kind: "throw", windupMs: 900, flightMs: 550, gapMs: { min: 6000, max: 9000 }, triggerRange: 5, minRange: 2.5, reach: 5, radius: 1, damage: { min: 88, max: 100 }, knockback: 0.4 },
    glows: true,
  },
  // The Caverns 2: a mound of earth that can't be hit, coming up under whoever is near with a ring first, then dizzy
  // above ground for 2.5 s (the time to hit it) before it digs down again.
  mole: {
    name: "Mole",
    plural: "moles",
    level: 51,
    hp: 4500,
    touch: { min: 107, max: 121 },
    exp: monsterExp(51),
    wanderSpeed: WALK_SPEED * 0.35,
    chaseSpeed: WALK_SPEED * 0.6,
    spoil: { id: "mole-claw", chance: 0.025 },
    gait: "glide",
    digs: { upMs: 2500 },
    hunts: 6,
    move: { kind: "burrow", windupMs: 900, flightMs: 400, gapMs: { min: 4500, max: 6500 }, triggerRange: 6, reach: 6, radius: 1.3, damage: { min: 123, max: 139 }, knockback: 1.4 },
  },
  // The Caverns 2 and 3: blind, it darts about in short bursts and hunts in the dark; in a lit crystal's light it falls
  // asleep and only fights back if hit.
  "pale-newt": {
    name: "Pale newt",
    plural: "pale newts",
    level: 53,
    hp: 5400,
    touch: { min: 111, max: 125 },
    exp: monsterExp(53),
    wanderSpeed: WALK_SPEED * 0.35,
    chaseSpeed: WALK_SPEED * 0.75,
    spoil: { id: "newt-tail", chance: 0.025 },
    gait: "dart",
    hunts: 5,
    blind: true,
  },
  // The Caverns 3: it scuttles sideways, always turning to face you, and its crystal shell takes 40% of a hit from the
  // front or sides. After its claw snap it is stuck for 1.5 s and can't turn: the time to get behind it.
  "crystal-crab": {
    name: "Crystal crab",
    plural: "crystal crabs",
    level: 56,
    hp: 7700,
    touch: { min: 117, max: 132 },
    exp: monsterExp(56),
    wanderSpeed: WALK_SPEED * 0.3,
    chaseSpeed: WALK_SPEED * 0.55,
    spoil: { id: "crystal-shard", chance: 0.025 },
    gait: "scuttle",
    shell: "front",
    move: { kind: "lunge", windupMs: 700, flightMs: 200, gapMs: { min: 3000, max: 5000 }, triggerRange: 2.6, reach: 2.2, radius: 0.8, damage: { min: 140, max: 158 }, knockback: 1.2, recoverMs: 1500 },
  },
  // The Caverns 3: it plods; curled into a ball it rolls 7 units, bounces off one wall and rolls on, its shell taking
  // 40% while curled, then lies on its back for 2 s.
  "boulder-bug": {
    name: "Boulder bug",
    plural: "boulder bugs",
    level: 58,
    hp: 9300,
    touch: { min: 121, max: 136 },
    exp: monsterExp(58),
    wanderSpeed: WALK_SPEED * 0.25,
    chaseSpeed: WALK_SPEED * 0.4,
    spoil: { id: "bug-plate", chance: 0.025 },
    gait: "trot",
    shell: "curled",
    move: { kind: "charge", windupMs: 800, flightMs: 700, gapMs: { min: 4000, max: 6500 }, triggerRange: 6, reach: 7, radius: 0.85, damage: { min: 145, max: 163 }, knockback: 1.8, recoverMs: 2000, bounce: true },
  },
  // The Caverns 4: it floats, blinks out and appears somewhere else every few seconds, keeps its distance and throws
  // sparks (a ring where you stand). It is a light itself, and lit crystals draw it in close.
  "cave-wisp": {
    name: "Cave wisp",
    plural: "cave wisps",
    level: 61,
    hp: 12300,
    touch: { min: 127, max: 143 },
    exp: monsterExp(61),
    wanderSpeed: WALK_SPEED * 0.3,
    chaseSpeed: WALK_SPEED * 0.6,
    spoil: { id: "wisp-ember", chance: 0.025 },
    gait: "float",
    light: 2.5,
    blinks: { gapMs: { min: 3000, max: 5000 }, reach: 4 },
    keepsAway: 3.5,
    drawnToLight: true,
    move: { kind: "throw", windupMs: 800, flightMs: 450, gapMs: { min: 2400, max: 3900 }, triggerRange: 6, reach: 6, radius: 1.0, damage: { min: 140, max: 158 }, knockback: 0.8 },
  },
  // The Caverns 4: it lowers itself from the roof on a thread and hops; it pounces 3 units, and from further off its web
  // slows your walk for 3 s, as the Great Yeti's breath does.
  spiderling: {
    name: "Spiderling",
    plural: "spiderlings",
    level: 63,
    hp: 14000,
    touch: { min: 129, max: 145 },
    exp: monsterExp(63),
    wanderSpeed: WALK_SPEED * 0.4,
    chaseSpeed: WALK_SPEED * 0.75,
    spoil: { id: "spider-silk", chance: 0.025 },
    gait: "hop",
    fromRoof: true,
    moves: [
      { kind: "lunge", windupMs: 600, flightMs: 250, gapMs: { min: 3000, max: 4500 }, triggerRange: 3.2, reach: 3, radius: 0.8, damage: { min: 150, max: 168 }, knockback: 1.2 },
      { kind: "throw", windupMs: 700, flightMs: 450, gapMs: { min: 4000, max: 6000 }, triggerRange: 6, minRange: 3.2, reach: 6, radius: 1.0, damage: { min: 120, max: 135 }, knockback: 0.4, chillMs: 3000 },
    ],
  },
  // The Caverns 4's boss (docs/plains/plans/caverns.md, "The Crystal Spider"): in the dark you see its eight red eyes.
  // Up close it sweeps its legs round itself or charges; from further off it charges or shoots web, which slows
  // whoever it catches. About every 25 s it puts the lights out and drops from the roof on someone. Lighting a crystal it
  // stands in the light of dazzles it for 3 s, once a crystal between two lights-outs: the one thing that stops it. No hit
  // stuns or pushes it.
  "crystal-spider": {
    name: "Crystal Spider",
    plural: "crystal spiders",
    level: 66,
    hp: 89000,
    touch: { min: 135, max: 151 },
    exp: CRYSTAL_SPIDER_EXP,
    wanderSpeed: WALK_SPEED * 0.3,
    chaseSpeed: WALK_SPEED * 0.5,
    spoil: { id: "spider-silk", chance: 0.2 },
    gait: "scuttle",
    steady: true,
    stomp: { windupMs: 1300, radius: 3.2, triggerRange: 3, damage: { min: 205, max: 230 }, knockback: 1.7, gapMs: BOSS_MOVE_GAP_MS },
    moves: [
      { kind: "throw", windupMs: 900, flightMs: 500, gapMs: BOSS_MOVE_GAP_MS, triggerRange: 9, minRange: 3, reach: 9, radius: 1.8, damage: { min: 170, max: 190 }, knockback: 0.6, chillMs: 3000, weight: 2 },
      { kind: "charge", windupMs: 900, flightMs: 700, gapMs: BOSS_MOVE_GAP_MS, triggerRange: 8, reach: 8, past: 3, radius: 1.1, damage: { min: 180, max: 202 }, knockback: 1.6, recoverMs: 1000 },
    ],
    lightsOut: {
      everyMs: 25_000,
      screech: { kind: "screech", windupMs: 1500, flightMs: 0, gapMs: BOSS_MOVE_GAP_MS, triggerRange: Number.POSITIVE_INFINITY, reach: 0, radius: 0, damage: { min: 0, max: 0 }, knockback: 0 },
      roofMs: 1000,
      drop: { kind: "drop", windupMs: 1200, flightMs: 300, gapMs: BOSS_MOVE_GAP_MS, triggerRange: Number.POSITIVE_INFINITY, reach: 0, radius: 2.2, damage: { min: 195, max: 220 }, knockback: 1.8 },
      dimMs: 8000,
    },
    dazzle: { ms: 3000 },
  },
  // The Metro 1: it scurries along in short dashes and stops to sniff, and pays no heed to a train's warning, so a rat
  // that chases you onto the line is often caught (docs/plains/plans/metro.md, "Monsters").
  "tunnel-rat": {
    name: "Tunnel rat",
    plural: "tunnel rats",
    level: 66,
    hp: 17000,
    touch: { min: 135, max: 151 },
    exp: monsterExp(66),
    wanderSpeed: WALK_SPEED * 0.4,
    chaseSpeed: WALK_SPEED * 0.75,
    spoil: { id: "chewed-ticket", chance: 0.025 },
    gait: "scurry",
    move: { kind: "lunge", windupMs: 800, flightMs: 230, gapMs: { min: 10000, max: 14000 }, triggerRange: 2.4, reach: 2.2, radius: 0.6, damage: { min: 142, max: 158 }, knockback: 1 },
  },
  // The Metro 2: it flutters about and shakes its dust over you (a ring where you stand), which slows your walk for 3 s,
  // as the Great Yeti's breath does (docs/plains/plans/metro.md, "Monsters").
  "lamp-moth": {
    name: "Lamp moth",
    plural: "lamp moths",
    level: 68,
    hp: 18000,
    touch: { min: 139, max: 155 },
    exp: monsterExp(68),
    wanderSpeed: WALK_SPEED * 0.4,
    chaseSpeed: WALK_SPEED * 0.7,
    spoil: { id: "moth-dust", chance: 0.025 },
    gait: "flutter",
    drawnToLight: true,
    move: { kind: "throw", windupMs: 800, flightMs: 300, gapMs: { min: 3500, max: 5500 }, triggerRange: 5, reach: 5, radius: 1.2, damage: { min: 130, max: 146 }, knockback: 0.4, chillMs: 3000 },
  },
  // The Metro 2 and 3: one in each drain grate, only its eyes showing. It lunges out at anyone within 3 units (a lane),
  // then lies on the floor for 2 s, the time to hit it, and slides back under (`lurk`).
  "drain-eel": {
    name: "Drain eel",
    plural: "drain eels",
    level: 69,
    hp: 19000,
    touch: { min: 141, max: 157 },
    exp: monsterExp(69),
    wanderSpeed: 0,
    chaseSpeed: 0,
    spoil: { id: "eel-fin", chance: 0.025 },
    gait: "glide",
    digs: { upMs: 2000 },
    drain: true,
    move: { kind: "lunge", windupMs: 800, flightMs: 250, gapMs: { min: 2500, max: 4000 }, triggerRange: 3, reach: 3, radius: 0.8, damage: { min: 170, max: 190 }, knockback: 1.2 },
  },
  // The Metro 3: it leaps 2 to 5 units in an arc and lands on you (a ring where it will land, 0.9 s), and can't leap
  // over a carriage (docs/plains/plans/metro.md, "Monsters").
  "track-cricket": {
    name: "Track cricket",
    plural: "track crickets",
    level: 71,
    hp: 25000,
    touch: { min: 145, max: 161 },
    exp: monsterExp(71),
    wanderSpeed: WALK_SPEED * 0.4,
    chaseSpeed: WALK_SPEED * 0.75,
    spoil: { id: "cricket-wing", chance: 0.025 },
    gait: "leap",
    chirps: true,
    // No minRange: it leaps at touch range too, so a melee fighter steps out of its ring through the fight (Fable on #976).
    move: { kind: "leap", windupMs: 900, flightMs: 450, gapMs: { min: 3000, max: 5000 }, triggerRange: 5, reach: 5, radius: 1.1, damage: { min: 175, max: 195 }, knockback: 1.0 },
  },
  // The Metro 3 and 4: fast along the rails and slow on the platforms (`rails`), so it comes at you down the line; it
  // bites twice (a short charge, then another).
  "rust-centipede": {
    name: "Rust centipede",
    plural: "rust centipedes",
    level: 72,
    hp: 26500,
    touch: { min: 147, max: 163 },
    exp: monsterExp(72),
    wanderSpeed: WALK_SPEED * 0.35,
    chaseSpeed: WALK_SPEED * 0.6,
    spoil: { id: "rusty-segment", chance: 0.025 },
    gait: "slither",
    rails: { on: 1.8, off: 0.75 },
    move: { kind: "charge", windupMs: 700, flightMs: 250, gapMs: { min: 3000, max: 5000 }, triggerRange: 2.8, reach: 2.5, radius: 0.7, damage: { min: 120, max: 135 }, knockback: 0.8, recoverMs: 400, chain: { count: 2, windupMs: 300 } },
  },
  "suitcase-mimic": {
    name: "Suitcase mimic",
    plural: "suitcase mimics",
    level: 73,
    hp: 27000,
    touch: { min: 149, max: 165 },
    exp: monsterExp(73),
    wanderSpeed: WALK_SPEED * 0.4,
    chaseSpeed: WALK_SPEED * 0.6,
    spoil: { id: "odd-boot", chance: 0.025 },
    gait: "clatter",
    move: { kind: "barrage", windupMs: 900, flightMs: 600, gapMs: { min: 4000, max: 6500 }, triggerRange: 5, reach: 5, radius: 0.9, damage: { min: 118, max: 131 }, knockback: 0.5, shots: { count: 3, everyMs: 550 } },
  },
  // The Metro 4: a stiff march; it pushes a luggage trolley down a long lane (the bull's charge, a 1 s wind-up), and
  // after every third push it winds down and stands still for 2.5 s, the time to hit it.
  "clockwork-porter": {
    name: "Clockwork porter",
    plural: "clockwork porters",
    level: 74,
    hp: 28000,
    touch: { min: 151, max: 167 },
    exp: monsterExp(74),
    wanderSpeed: WALK_SPEED * 0.35,
    chaseSpeed: WALK_SPEED * 0.55,
    spoil: { id: "brass-cog", chance: 0.025 },
    gait: "march",
    // No least range: touching you it still charges, so every third move (and its wind-down) comes in melee too (as Fable
    // found the cricket's leap did not, on #976).
    move: { kind: "charge", windupMs: 1000, flightMs: 600, gapMs: { min: 2500, max: 4500 }, triggerRange: 6, reach: 6, radius: 0.85, damage: { min: 180, max: 200 }, knockback: 1.6, recoverMs: 500 },
    windsDown: { every: 3, ms: 2500 },
  },
  // The Metro 4: it zips about in quick darts, off the ground; its shock jumps to everyone within 2 units of the one it
  // hurts (`arcs`), so a party spreads out.
  "fuse-sprite": {
    name: "Fuse sprite",
    plural: "fuse sprites",
    level: 75,
    hp: 29500,
    touch: { min: 153, max: 169 },
    exp: monsterExp(75),
    wanderSpeed: WALK_SPEED * 0.5,
    chaseSpeed: WALK_SPEED * 0.8,
    spoil: { id: "spark-coil", chance: 0.025 },
    gait: "zip",
    move: { kind: "star", windupMs: 800, flightMs: 250, gapMs: { min: 9000, max: 13000 }, triggerRange: 2.6, reach: 1.7, radius: 0.75, damage: { min: 165, max: 182 }, knockback: 0.8, rays: { count: 5, at: [1.7] } },
    arcs: 2,
  },
  "cloud-lamb": {
    name: "Cloud lamb",
    plural: "cloud lambs",
    level: 71,
    hp: 25000,
    touch: { min: 145, max: 161 },
    exp: monsterExp(71),
    wanderSpeed: WALK_SPEED * 0.35,
    chaseSpeed: WALK_SPEED * 0.6,
    spoil: { id: "cloud-wool", chance: 0.025 },
    gait: "bounce",
    move: { kind: "charge", windupMs: 900, flightMs: 650, gapMs: { min: 3500, max: 5500 }, triggerRange: 4.5, reach: 5, radius: 0.8, damage: { min: 172, max: 191 }, knockback: 1.6, recoverMs: 900, bounce: true },
  },
  "sky-ray": {
    name: "Sky ray",
    plural: "sky rays",
    level: 73,
    hp: 27000,
    touch: { min: 149, max: 165 },
    exp: monsterExp(73),
    wanderSpeed: WALK_SPEED * 0.45,
    chaseSpeed: WALK_SPEED * 0.65,
    spoil: { id: "silver-fin", chance: 0.025 },
    gait: "float",
    move: { kind: "throw", windupMs: 850, flightMs: 350, gapMs: { min: 3500, max: 5500 }, triggerRange: 5.5, reach: 5.5, radius: 1.15, damage: { min: 160, max: 177 }, knockback: 0.9 },
  },
  thunderhead: {
    name: "Thunderhead",
    plural: "thunderheads",
    level: 75,
    hp: 29500,
    touch: { min: 153, max: 169 },
    exp: monsterExp(75),
    wanderSpeed: WALK_SPEED * 0.3,
    chaseSpeed: WALK_SPEED * 0.5,
    spoil: { id: "bottled-thunder", chance: 0.025 },
    gait: "float",
    move: { kind: "star", windupMs: 1000, flightMs: 250, gapMs: { min: 5000, max: 7500 }, triggerRange: 3.4, reach: 3.4, radius: 0.7, damage: { min: 180, max: 199 }, knockback: 1, rays: { count: 6, at: [2, 3.4] } },
  },
  // The Metro 4's boss (docs/plains/plans/metro.md, "The Runaway Engine"): it laps its loop clockwise and stops at each
  // corner to vent steam (its stomp), throws coal at anyone far off, and a lever thrown as it comes runs it into a
  // buffer stop. Running it takes ENGINE_RUNNING_TAKES of a hit, stopped all of it, dazed at a buffer twice.
  "runaway-engine": {
    name: "Runaway Engine",
    plural: "runaway engines",
    level: 76,
    hp: 150000,
    touch: { min: 190, max: 210 },
    exp: RUNAWAY_ENGINE_EXP,
    wanderSpeed: 0,
    chaseSpeed: 0,
    spoil: { id: "engine-whistle", chance: 0.2 },
    gait: "glide",
    steady: true,
    engine: true,
    stomp: { windupMs: 1200, radius: 2.8, triggerRange: 0, damage: { min: 220, max: 245 }, knockback: 1.7, gapMs: BOSS_MOVE_GAP_MS },
    move: { kind: "throw", windupMs: 900, flightMs: 550, gapMs: BOSS_MOVE_GAP_MS, triggerRange: 12, minRange: 5, reach: 12, radius: 1.3, damage: { min: 185, max: 205 }, knockback: 0.7 },
  },
  "blossom-hare": {
    name: "Blossom hare",
    plural: "blossom hares",
    level: 35,
    hp: 1690,
    touch: { min: 75, max: 85 },
    exp: monsterExp(35),
    wanderSpeed: WALK_SPEED * 0.45,
    chaseSpeed: WALK_SPEED * 0.6,
    spoil: { id: "blossom-tuft", chance: 0.025 },
    gait: "bound",
    veers: { angle: 0.7, everyMs: BOUND_MS },
    stomp: { windupMs: 1000, radius: 1.7, triggerRange: 1.6, damage: { min: 94, max: 106 }, knockback: 1.2, gapMs: { min: 5000, max: 8000 }, springs: 2.5 },
  },
  "stray-kite": {
    name: "Stray kite",
    plural: "stray kites",
    level: 36,
    hp: 1770,
    touch: { min: 77, max: 87 },
    exp: monsterExp(36),
    wanderSpeed: WALK_SPEED * 0.4,
    chaseSpeed: WALK_SPEED * 0.6,
    spoil: { id: "kite-ribbon", chance: 0.025 },
    gait: "float",
    tether: 5,
    climbs: true,
    move: { kind: "lunge", windupMs: 1000, flightMs: 380, gapMs: { min: 5000, max: 8000 }, triggerRange: 4, reach: 4, radius: 0.6, damage: { min: 95, max: 107 }, knockback: 1, snaps: 3 },
  },
  "lantern-keeper": {
    name: "Lantern keeper",
    plural: "lantern keepers",
    level: 37,
    hp: 1880,
    touch: { min: 79, max: 89 },
    exp: monsterExp(37),
    wanderSpeed: WALK_SPEED * 0.25,
    chaseSpeed: WALK_SPEED * 0.45,
    spoil: { id: "lantern-wick", chance: 0.025 },
    gait: "rock",
    move: { kind: "sweep", windupMs: 1100, flightMs: 4000, gapMs: { min: 5000, max: 8000 }, triggerRange: 2.8, reach: 3.2, radius: 3.2, cone: 0.3, turn: 3.6, damage: { min: 99, max: 112 }, knockback: 0.5 },
  },
  "drum-panda": {
    name: "Drum panda",
    plural: "drum pandas",
    level: 38,
    hp: 1980,
    touch: { min: 81, max: 91 },
    exp: monsterExp(38),
    wanderSpeed: WALK_SPEED * 0.35,
    chaseSpeed: WALK_SPEED * 0.5,
    spoil: { id: "drum-skin", chance: 0.025 },
    gait: "waddle",
    stomp: { windupMs: 1100, radius: 2.1, triggerRange: 1.9, damage: { min: 101, max: 114 }, knockback: 1.4, gapMs: { min: 5000, max: 8000 }, again: { windupMs: 1000, band: { inner: 2.1, outer: 3.6 } } },
  },
  "paper-parasol": {
    name: "Paper parasol",
    plural: "paper parasols",
    level: 39,
    hp: 2110,
    touch: { min: 83, max: 93 },
    exp: monsterExp(39),
    wanderSpeed: WALK_SPEED * 0.4,
    chaseSpeed: WALK_SPEED * 0.55,
    spoil: { id: "oiled-paper", chance: 0.025 },
    gait: "twirl",
    move: { kind: "star", windupMs: 1000, flightMs: 400, gapMs: { min: 5000, max: 8000 }, triggerRange: 3, reach: 2.9, radius: 0.6, damage: { min: 102, max: 116 }, knockback: 0.8, rays: { count: 5, at: [1.6, 2.9] } },
  },
  dango: {
    name: "Dango",
    plural: "dangos",
    level: 41,
    hp: 2430,
    touch: { min: 87, max: 98 },
    exp: monsterExp(41),
    wanderSpeed: WALK_SPEED * 0.4,
    chaseSpeed: WALK_SPEED * 0.6,
    spoil: { id: "rice-dumpling", chance: 0.025 },
    gait: "pogo",
    move: { kind: "leap", windupMs: 950, flightMs: 550, gapMs: { min: 5000, max: 8000 }, triggerRange: 3.6, reach: 3.6, radius: 1, damage: { min: 106, max: 120 }, knockback: 1, recoverMs: 900 },
  },
  thistle: {
    name: "Thistle",
    plural: "thistles",
    level: 22,
    hp: 520,
    touch: { min: 50, max: 57 },
    exp: monsterExp(22),
    wanderSpeed: WALK_SPEED * 0.3,
    chaseSpeed: WALK_SPEED * 0.5,
    spoil: { id: "thistle-burr", chance: 0.025 },
    gait: "bristle",
    move: { kind: "throw", windupMs: 800, flightMs: 550, gapMs: { min: 6000, max: 9000 }, triggerRange: 5, minRange: 2.5, reach: 5, radius: 0.85, damage: { min: 60, max: 67 }, knockback: 0.5 },
  },
  haggis: {
    name: "Haggis",
    plural: "haggises",
    level: 25,
    hp: 720,
    touch: { min: 55, max: 62 },
    exp: monsterExp(25),
    wanderSpeed: WALK_SPEED * 0.4,
    chaseSpeed: WALK_SPEED * 0.62,
    spoil: { id: "oatcake", chance: 0.025 },
    gait: "lollop",
    move: { kind: "leap", windupMs: 950, flightMs: 500, gapMs: { min: 5000, max: 8000 }, triggerRange: 3.8, reach: 3.8, radius: 1, damage: { min: 66, max: 75 }, knockback: 1, recoverMs: 800 },
  },
  cairn: {
    name: "Cairn",
    plural: "cairns",
    level: 27,
    hp: 1040,
    touch: { min: 60, max: 69 },
    exp: monsterExp(27),
    wanderSpeed: WALK_SPEED * 0.25,
    chaseSpeed: WALK_SPEED * 0.42,
    spoil: { id: "mossy-pebble", chance: 0.025 },
    gait: "totter",
    move: { kind: "barrage", windupMs: 1000, flightMs: 650, gapMs: { min: 6000, max: 9000 }, triggerRange: 5, reach: 5, radius: 0.85, damage: { min: 25, max: 28 }, knockback: 0.3, shots: { count: 3, everyMs: 700 } },
  },
  tumbleweed: {
    name: "Tumbleweed",
    plural: "tumbleweeds",
    level: 50,
    hp: 4450,
    touch: { min: 105, max: 118 },
    exp: monsterExp(50),
    wanderSpeed: WALK_SPEED * 0.35,
    chaseSpeed: WALK_SPEED * 0.6,
    spoil: { id: "dry-twig", chance: 0.025 },
    gait: "drift",
    move: { kind: "charge", windupMs: 900, flightMs: 600, gapMs: { min: 6000, max: 9000 }, triggerRange: 5, minRange: 2, reach: 5.5, past: 1.5, radius: 0.75, damage: { min: 105, max: 119 }, knockback: 1.2, recoverMs: 800 },
  },
  glowcap: {
    name: "Glowcap",
    plural: "glowcaps",
    level: 54,
    hp: 6100,
    touch: { min: 113, max: 127 },
    exp: monsterExp(54),
    wanderSpeed: WALK_SPEED * 0.25,
    chaseSpeed: WALK_SPEED * 0.45,
    spoil: { id: "glow-spores", chance: 0.025 },
    gait: "bob",
    move: { kind: "barrage", windupMs: 1000, flightMs: 650, gapMs: { min: 6000, max: 9000 }, triggerRange: 5, reach: 5, radius: 0.9, damage: { min: 44, max: 50 }, knockback: 0.3, shots: { count: 3, everyMs: 700 } },
  },
  "prickly-pear": {
    name: "Prickly pear",
    plural: "prickly pears",
    level: 55,
    hp: 6800,
    touch: { min: 115, max: 129 },
    exp: monsterExp(55),
    wanderSpeed: WALK_SPEED * 0.25,
    chaseSpeed: WALK_SPEED * 0.45,
    spoil: { id: "cactus-fruit", chance: 0.025 },
    gait: "plod",
    move: { kind: "throw", windupMs: 850, flightMs: 550, gapMs: { min: 5000, max: 8000 }, triggerRange: 5.5, minRange: 2.5, reach: 5.5, radius: 0.9, damage: { min: 130, max: 146 }, knockback: 0.5 },
  },
  "quartz-tortoise": {
    name: "Quartz tortoise",
    plural: "quartz tortoises",
    level: 59,
    hp: 10300,
    touch: { min: 123, max: 138 },
    exp: monsterExp(59),
    wanderSpeed: WALK_SPEED * 0.2,
    chaseSpeed: WALK_SPEED * 0.38,
    spoil: { id: "amethyst", chance: 0.025 },
    gait: "trundle",
    move: { kind: "star", windupMs: 1000, flightMs: 400, gapMs: { min: 5500, max: 8500 }, triggerRange: 3.2, reach: 3, radius: 0.65, damage: { min: 141, max: 157 }, knockback: 0.8, rays: { count: 5, at: [1.6, 3] } },
  },
  "dust-devil": {
    name: "Dust devil",
    plural: "dust devils",
    level: 62,
    hp: 13100,
    touch: { min: 128, max: 144 },
    exp: monsterExp(62),
    wanderSpeed: WALK_SPEED * 0.45,
    chaseSpeed: WALK_SPEED * 0.7,
    spoil: { id: "desert-glass", chance: 0.025 },
    gait: "whirl",
    move: { kind: "lunge", windupMs: 800, flightMs: 300, gapMs: { min: 4000, max: 6500 }, triggerRange: 3.2, reach: 3.2, radius: 0.8, damage: { min: 141, max: 157 }, knockback: 1.4, recoverMs: 700 },
  },
  stalagmite: {
    name: "Stalagmite",
    plural: "stalagmites",
    level: 65,
    hp: 16000,
    touch: { min: 132, max: 148 },
    exp: monsterExp(65),
    wanderSpeed: WALK_SPEED * 0.2,
    chaseSpeed: WALK_SPEED * 0.4,
    spoil: { id: "cave-pearl", chance: 0.025 },
    gait: "creep",
    move: { kind: "leap", windupMs: 1000, flightMs: 550, gapMs: { min: 5500, max: 8500 }, triggerRange: 3.8, reach: 3.8, radius: 1, damage: { min: 143, max: 158 }, knockback: 1.2, recoverMs: 1000 },
  },
  pigeon: {
    name: "Pigeon",
    plural: "pigeons",
    level: 67,
    hp: 17500,
    touch: { min: 137, max: 153 },
    exp: monsterExp(67),
    wanderSpeed: WALK_SPEED * 0.4,
    chaseSpeed: WALK_SPEED * 0.65,
    spoil: { id: "grey-feather", chance: 0.025 },
    gait: "strut",
    move: { kind: "charge", windupMs: 900, flightMs: 450, gapMs: { min: 5000, max: 8000 }, triggerRange: 4.5, minRange: 2, reach: 4.5, past: 1, radius: 0.7, damage: { min: 138, max: 154 }, knockback: 1, recoverMs: 700 },
  },
  "mop-bucket": {
    name: "Mop bucket",
    plural: "mop buckets",
    level: 69,
    hp: 19500,
    touch: { min: 141, max: 157 },
    exp: monsterExp(69),
    wanderSpeed: WALK_SPEED * 0.3,
    chaseSpeed: WALK_SPEED * 0.5,
    spoil: { id: "mop-head", chance: 0.025 },
    gait: "slosh",
    move: { kind: "star", windupMs: 1000, flightMs: 350, gapMs: { min: 5500, max: 8500 }, triggerRange: 3, reach: 3, radius: 0.65, damage: { min: 148, max: 165 }, knockback: 0.8, rays: { count: 4, at: [1.4, 2.6] } },
  },
  "sky-jelly": {
    name: "Sky jelly",
    plural: "sky jellies",
    level: 70,
    hp: 22000,
    touch: { min: 143, max: 159 },
    exp: monsterExp(70),
    wanderSpeed: WALK_SPEED * 0.35,
    chaseSpeed: WALK_SPEED * 0.55,
    spoil: { id: "jelly-tendril", chance: 0.025 },
    gait: "pulse",
    move: { kind: "leap", windupMs: 950, flightMs: 550, gapMs: { min: 5000, max: 8000 }, triggerRange: 4, reach: 4, radius: 1, damage: { min: 162, max: 180 }, knockback: 1, recoverMs: 900 },
  },
  scarab: {
    name: "Scarab",
    plural: "scarabs",
    level: 29,
    hp: 1070,
    touch: { min: 63, max: 72 },
    exp: monsterExp(29),
    wanderSpeed: WALK_SPEED * 0.3,
    chaseSpeed: WALK_SPEED * 0.45,
    spoil: { id: "scarab-shell", chance: 0.025 },
    gait: "skitter",
    move: { kind: "charge", windupMs: 950, flightMs: 450, gapMs: { min: 5500, max: 8500 }, triggerRange: 4.5, minRange: 2, reach: 4.5, past: 1, radius: 0.7, damage: { min: 31, max: 35 }, knockback: 1, recoverMs: 800 },
  },
  gargoyle: {
    name: "Gargoyle",
    plural: "gargoyles",
    level: 31,
    hp: 1190,
    touch: { min: 67, max: 77 },
    exp: monsterExp(31),
    wanderSpeed: WALK_SPEED * 0.3,
    chaseSpeed: WALK_SPEED * 0.45,
    spoil: { id: "stone-horn", chance: 0.025 },
    gait: "flap",
    move: { kind: "leap", windupMs: 950, flightMs: 500, gapMs: { min: 5000, max: 8000 }, triggerRange: 3.8, reach: 3.8, radius: 1, damage: { min: 76, max: 86 }, knockback: 1, recoverMs: 800 },
  },
  asp: {
    name: "Asp",
    plural: "asps",
    level: 33,
    hp: 1300,
    touch: { min: 70, max: 80 },
    exp: monsterExp(33),
    wanderSpeed: WALK_SPEED * 0.35,
    chaseSpeed: WALK_SPEED * 0.45,
    spoil: { id: "asp-fang", chance: 0.025 },
    gait: "sidewind",
    move: { kind: "lunge", windupMs: 850, flightMs: 300, gapMs: { min: 5000, max: 8000 }, triggerRange: 3, reach: 3, radius: 0.7, damage: { min: 82, max: 93 }, knockback: 1.2, recoverMs: 700 },
  },
  bagpipe: {
    name: "Bagpipe",
    plural: "bagpipes",
    level: 20,
    hp: 510,
    touch: { min: 46, max: 53 },
    exp: monsterExp(20),
    wanderSpeed: WALK_SPEED * 0.35,
    chaseSpeed: WALK_SPEED * 0.55,
    spoil: { id: "pipe-reed", chance: 0.025 },
    gait: "wheeze",
    move: { kind: "breath", windupMs: 850, flightMs: 150, gapMs: { min: 8000, max: 12000 }, triggerRange: 2.6, reach: 2.8, radius: 2.8, cone: 0.5, damage: { min: 54, max: 61 }, knockback: 0.4 },
  },
  "canopic-jar": {
    name: "Canopic jar",
    plural: "canopic jars",
    level: 28,
    hp: 1055,
    touch: { min: 61, max: 70 },
    exp: monsterExp(28),
    wanderSpeed: WALK_SPEED * 0.25,
    chaseSpeed: WALK_SPEED * 0.42,
    spoil: { id: "painted-shard", chance: 0.025 },
    gait: "rattle",
    move: { kind: "star", windupMs: 1000, flightMs: 350, gapMs: { min: 6000, max: 9000 }, triggerRange: 3, reach: 3, radius: 0.65, damage: { min: 28, max: 32 }, knockback: 0.6, rays: { count: 4, at: [1.4, 2.6] } },
  },
  jackal: {
    name: "Jackal",
    plural: "jackals",
    level: 32,
    hp: 1240,
    touch: { min: 68, max: 78 },
    exp: monsterExp(32),
    wanderSpeed: WALK_SPEED * 0.35,
    chaseSpeed: WALK_SPEED * 0.45,
    spoil: { id: "gold-collar", chance: 0.025 },
    gait: "lope",
    move: { kind: "charge", windupMs: 900, flightMs: 400, gapMs: { min: 6000, max: 9000 }, triggerRange: 4.5, minRange: 2, reach: 4.5, past: 1, radius: 0.7, damage: { min: 78, max: 88 }, knockback: 1, recoverMs: 700 },
  },
  "snow-fox": {
    name: "Snow fox",
    plural: "snow foxes",
    level: 44,
    hp: 3080,
    touch: { min: 93, max: 104 },
    exp: monsterExp(44),
    wanderSpeed: WALK_SPEED * 0.35,
    chaseSpeed: WALK_SPEED * 0.52,
    spoil: { id: "frost-tuft", chance: 0.025 },
    gait: "pounce",
    move: { kind: "lunge", windupMs: 850, flightMs: 300, gapMs: { min: 5000, max: 8000 }, triggerRange: 3, reach: 3, radius: 0.7, damage: { min: 104, max: 116 }, knockback: 1.1, recoverMs: 700 },
  },
  antlion: {
    name: "Antlion",
    plural: "antlions",
    level: 48,
    hp: 4250,
    touch: { min: 101, max: 114 },
    exp: monsterExp(48),
    wanderSpeed: WALK_SPEED * 0.3,
    chaseSpeed: WALK_SPEED * 0.5,
    spoil: { id: "antlion-jaw", chance: 0.025 },
    gait: "dig",
    move: { kind: "breath", windupMs: 900, flightMs: 150, gapMs: { min: 7000, max: 10000 }, triggerRange: 2.6, reach: 2.8, radius: 2.8, cone: 0.5, damage: { min: 96, max: 108 }, knockback: 0.5 },
  },
  pangolin: {
    name: "Pangolin",
    plural: "pangolins",
    level: 60,
    hp: 11300,
    touch: { min: 125, max: 140 },
    exp: monsterExp(60),
    wanderSpeed: WALK_SPEED * 0.3,
    chaseSpeed: WALK_SPEED * 0.45,
    spoil: { id: "pangolin-scale", chance: 0.025 },
    gait: "sniff",
    move: { kind: "fan", windupMs: 900, flightMs: 420, gapMs: { min: 5000, max: 8000 }, triggerRange: 5, reach: 5, radius: 0.6, fan: { count: 3, spread: 0.75 }, damage: { min: 140, max: 157 }, knockback: 0.8 },
  },
  "cave-toad": {
    name: "Cave toad",
    plural: "cave toads",
    level: 64,
    hp: 15000,
    touch: { min: 130, max: 146 },
    exp: monsterExp(64),
    wanderSpeed: WALK_SPEED * 0.3,
    chaseSpeed: WALK_SPEED * 0.5,
    spoil: { id: "toad-spawn", chance: 0.025 },
    gait: "flop",
    move: { kind: "breath", windupMs: 1000, flightMs: 150, gapMs: { min: 6500, max: 9500 }, triggerRange: 2.8, reach: 3, radius: 3, cone: 0.5, damage: { min: 145, max: 160 }, knockback: 0.8 },
  },
  wildcat: {
    name: "Wildcat",
    plural: "wildcats",
    level: 24,
    hp: 690,
    touch: { min: 54, max: 61 },
    exp: monsterExp(24),
    wanderSpeed: WALK_SPEED * 0.35,
    chaseSpeed: WALK_SPEED * 0.7,
    spoil: { id: "wool-ball", chance: 0.025 },
    gait: "stalk",
    move: { kind: "lunge", windupMs: 800, flightMs: 300, gapMs: { min: 5000, max: 8000 }, triggerRange: 3, reach: 3, radius: 0.7, damage: { min: 62, max: 70 }, knockback: 1, recoverMs: 700 },
  },
  marmot: {
    name: "Marmot",
    plural: "marmots",
    level: 39,
    hp: 2150,
    touch: { min: 83, max: 94 },
    exp: monsterExp(39),
    wanderSpeed: WALK_SPEED * 0.35,
    chaseSpeed: WALK_SPEED * 0.55,
    spoil: { id: "edelweiss", chance: 0.025 },
    gait: "scamper",
    move: { kind: "burrow", windupMs: 1000, flightMs: 500, gapMs: { min: 5000, max: 7500 }, triggerRange: 6, minRange: 2.5, reach: 6, radius: 1.3, damage: { min: 98, max: 110 }, knockback: 1.2 },
  },
  firefly: {
    name: "Firefly",
    plural: "fireflies",
    level: 50,
    hp: 4300,
    touch: { min: 105, max: 118 },
    exp: monsterExp(50),
    wanderSpeed: WALK_SPEED * 0.3,
    chaseSpeed: WALK_SPEED * 0.55,
    spoil: { id: "wing-case", chance: 0.025 },
    gait: "crawl",
    glows: true,
    move: { kind: "star", windupMs: 1000, flightMs: 450, gapMs: { min: 6000, max: 9000 }, triggerRange: 3, reach: 2.8, radius: 0.65, damage: { min: 100, max: 113 }, knockback: 0.6, rays: { count: 6, at: [1.5, 2.8] } },
  },
  "cave-slug": {
    name: "Cave slug",
    plural: "cave slugs",
    level: 55,
    hp: 6900,
    touch: { min: 115, max: 130 },
    exp: monsterExp(55),
    wanderSpeed: WALK_SPEED * 0.25,
    chaseSpeed: WALK_SPEED * 0.45,
    spoil: { id: "cave-moss", chance: 0.025 },
    gait: "ooze",
    move: { kind: "cross", windupMs: 1000, flightMs: 250, gapMs: { min: 5500, max: 8500 }, triggerRange: 3.2, reach: 3.2, radius: 0.5, arm: 2.4, damage: { min: 120, max: 135 }, knockback: 1 },
  },
  raccoon: {
    name: "Raccoon",
    plural: "raccoons",
    level: 70,
    hp: 22000,
    touch: { min: 143, max: 159 },
    exp: monsterExp(70),
    wanderSpeed: WALK_SPEED * 0.35,
    chaseSpeed: WALK_SPEED * 0.6,
    spoil: { id: "bottle-cap", chance: 0.025 },
    gait: "sneak",
    move: { kind: "fan", windupMs: 900, flightMs: 420, gapMs: { min: 5000, max: 8000 }, triggerRange: 5, reach: 5, radius: 0.6, fan: { count: 3, spread: 0.75 }, damage: { min: 155, max: 172 }, knockback: 0.8 },
  },
  "sky-snail": {
    name: "Sky snail",
    plural: "sky snails",
    level: 72,
    hp: 26000,
    touch: { min: 147, max: 163 },
    exp: monsterExp(72),
    wanderSpeed: WALK_SPEED * 0.25,
    chaseSpeed: WALK_SPEED * 0.4,
    spoil: { id: "rain-pearl", chance: 0.025 },
    gait: "ripple",
    move: { kind: "barrage", windupMs: 1000, flightMs: 650, gapMs: { min: 6000, max: 9000 }, triggerRange: 5, reach: 5, radius: 0.9, damage: { min: 58, max: 65 }, knockback: 0.3, shots: { count: 3, everyMs: 700 } },
  },
  "ice-beetle": {
    name: "Ice beetle",
    plural: "ice beetles",
    level: 40,
    hp: 2290,
    touch: { min: 85, max: 96 },
    exp: monsterExp(40),
    wanderSpeed: WALK_SPEED * 0.3,
    chaseSpeed: WALK_SPEED * 0.5,
    spoil: { id: "frost-shell", chance: 0.025 },
    gait: "skate",
    move: { kind: "star", windupMs: 1100, flightMs: 400, gapMs: { min: 6000, max: 9000 }, triggerRange: 3, reach: 2.8, radius: 0.6, damage: { min: 102, max: 115 }, knockback: 0.7, rays: { count: 5, at: [1.5, 2.8] } },
  },
  "spanner-crab": {
    name: "Spanner crab",
    plural: "spanner crabs",
    level: 73,
    hp: 26800,
    touch: { min: 148, max: 164 },
    exp: monsterExp(73),
    wanderSpeed: WALK_SPEED * 0.35,
    chaseSpeed: WALK_SPEED * 0.55,
    spoil: { id: "rusty-bolt", chance: 0.025 },
    gait: "sidle",
    move: { kind: "throw", windupMs: 900, flightMs: 400, gapMs: { min: 4500, max: 7000 }, triggerRange: 5, reach: 5, radius: 0.95, damage: { min: 150, max: 166 }, knockback: 0.8 },
  },
  "sky-koi": {
    name: "Sky koi",
    plural: "sky koi",
    level: 74,
    hp: 28200,
    touch: { min: 151, max: 167 },
    exp: monsterExp(74),
    wanderSpeed: WALK_SPEED * 0.4,
    chaseSpeed: WALK_SPEED * 0.6,
    spoil: { id: "koi-scale", chance: 0.025 },
    gait: "swim",
    move: { kind: "lunge", windupMs: 900, flightMs: 300, gapMs: { min: 4500, max: 7000 }, triggerRange: 3.2, reach: 3, radius: 0.8, damage: { min: 165, max: 183 }, knockback: 1 },
  },
  squirrel: {
    name: "Squirrel",
    plural: "squirrels",
    level: 13,
    hp: 280,
    touch: { min: 35, max: 40 },
    exp: monsterExp(13),
    wanderSpeed: WALK_SPEED * 0.4,
    chaseSpeed: WALK_SPEED * 0.55,
    spoil: { id: "acorn", chance: 0.02 },
    gait: "flick",
    move: { kind: "throw", windupMs: 900, flightMs: 450, gapMs: { min: 4000, max: 6500 }, triggerRange: 4.5, reach: 4.5, radius: 0.75, damage: { min: 34, max: 39 }, knockback: 0.5 },
  },
  ushabti: {
    name: "Ushabti",
    plural: "ushabtis",
    level: 35,
    hp: 1580,
    touch: { min: 75, max: 85 },
    exp: monsterExp(35),
    wanderSpeed: WALK_SPEED * 0.3,
    chaseSpeed: WALK_SPEED * 0.45,
    spoil: { id: "faience-bead", chance: 0.025 },
    gait: "shuffle",
    move: { kind: "cross", windupMs: 1000, flightMs: 250, gapMs: { min: 5500, max: 8500 }, triggerRange: 3, reach: 3, radius: 0.5, arm: 2.2, damage: { min: 78, max: 88 }, knockback: 0.8 },
  },
  ptarmigan: {
    name: "Ptarmigan",
    plural: "ptarmigans",
    level: 37,
    hp: 1870,
    touch: { min: 79, max: 89 },
    exp: monsterExp(37),
    wanderSpeed: WALK_SPEED * 0.4,
    chaseSpeed: WALK_SPEED * 0.5,
    spoil: { id: "white-feather", chance: 0.025 },
    gait: "peck",
    move: { kind: "fan", windupMs: 1100, flightMs: 420, gapMs: { min: 5500, max: 8500 }, triggerRange: 4.5, reach: 4.5, radius: 0.6, fan: { count: 3, spread: 0.7 }, damage: { min: 84, max: 95 }, knockback: 0.6 },
  },
  "snow-yak": {
    name: "Snow yak",
    plural: "snow yaks",
    level: 47,
    hp: 3950,
    touch: { min: 99, max: 111 },
    exp: monsterExp(47),
    wanderSpeed: WALK_SPEED * 0.25,
    chaseSpeed: WALK_SPEED * 0.4,
    spoil: { id: "yak-wool", chance: 0.025 },
    gait: "trudge",
    move: { kind: "breath", windupMs: 1100, flightMs: 200, gapMs: { min: 7000, max: 10000 }, triggerRange: 2.8, reach: 3, radius: 3, cone: 0.5, damage: { min: 104, max: 117 }, knockback: 0.6 },
  },
  "tile-gecko": {
    name: "Tile gecko",
    plural: "tile geckos",
    level: 40,
    hp: 2260,
    touch: { min: 85, max: 96 },
    exp: monsterExp(40),
    wanderSpeed: WALK_SPEED * 0.5,
    chaseSpeed: WALK_SPEED * 0.65,
    spoil: { id: "roof-tile", chance: 0.025 },
    gait: "dart",
    climbs: true,
    // No minRange, as with the other monsters you fight at touch range, or a Warrior would never see it.
    move: { kind: "fan", windupMs: 900, flightMs: 420, gapMs: { min: 4500, max: 7500 }, triggerRange: 5, reach: 5, radius: 0.6, fan: { count: 3, spread: 0.75 }, damage: { min: 104, max: 118 }, knockback: 0.4 },
  },
  "petal-mantis": {
    name: "Petal mantis",
    plural: "petal mantises",
    level: 42,
    hp: 2620,
    touch: { min: 89, max: 100 },
    exp: monsterExp(42),
    wanderSpeed: WALK_SPEED * 0.35,
    chaseSpeed: WALK_SPEED * 0.62,
    spoil: { id: "petal-blade", chance: 0.025 },
    gait: "sway",
    veers: { angle: 0.85, everyMs: SWAY_MS },
    move: { kind: "cross", windupMs: 950, flightMs: 250, gapMs: { min: 5000, max: 8000 }, triggerRange: 3.2, reach: 3.2, radius: 0.5, arm: 2.4, damage: { min: 109, max: 123 }, knockback: 1 },
  },
  "idol-slam": idolArm("Slamming arm", "slamming arms", { stomp: { windupMs: 1300, radius: 2.8, triggerRange: 2.7, damage: { min: 150, max: 168 }, knockback: 1.6, gapMs: { min: 3500, max: 5500 } } }),
  "idol-sweep": idolArm("Sweeping arm", "sweeping arms", { move: { kind: "breath", windupMs: 1100, flightMs: 250, gapMs: { min: 4000, max: 6000 }, triggerRange: 4.5, reach: 4.6, radius: 4.6, cone: 0.7, damage: { min: 118, max: 132 }, knockback: 1.6 } }),
  "idol-fire": idolArm("Burning arm", "burning arms", { move: { kind: "barrage", windupMs: 900, flightMs: 750, gapMs: { min: 5000, max: 7500 }, triggerRange: 16, reach: 16, radius: 1.1, damage: { min: 92, max: 104 }, knockback: 0.4, shots: { count: 3, everyMs: 650 } } }),
  "idol-frost": idolArm("Freezing arm", "freezing arms", { move: { kind: "breath", windupMs: 1300, flightMs: 300, gapMs: { min: 6000, max: 8500 }, triggerRange: 11, reach: 11, radius: 11, cone: 0.16, damage: { min: 84, max: 96 }, knockback: 0, chillMs: 2500 } }),
  "idol-mend": idolArm("Mending arm", "mending arms", {}),
  "idol-call": idolArm("Calling arm", "calling arms", {}),
  "temple-idol": {
    ...idolArm("The Many-Handed Idol", "Many-Handed Idols", {}),
    stomp: { windupMs: 1200, radius: 3.6, triggerRange: 3.4, damage: { min: 190, max: 212 }, knockback: 1.8, gapMs: { min: 2500, max: 4500 } },
    moves: [
      { kind: "barrage", windupMs: 800, flightMs: 950, gapMs: { min: 2500, max: 4500 }, triggerRange: 18, reach: 18, radius: 1.3, damage: { min: 122, max: 136 }, knockback: 0.6, shots: { count: 5, everyMs: 450 } },
      { kind: "star", windupMs: 1100, flightMs: 500, gapMs: { min: 2500, max: 4500 }, triggerRange: 18, reach: 9, radius: 1.2, damage: { min: 135, max: 150 }, knockback: 1, rays: { count: 8, at: [3, 6, 9] } },
      { kind: "breath", windupMs: 1100, flightMs: 300, gapMs: { min: 2500, max: 4500 }, triggerRange: 12, reach: 12, radius: 12, cone: 0.32, damage: { min: 128, max: 142 }, knockback: 0.6, chillMs: 2000 },
    ],
  },
  "temple-idol-angry": {
    ...idolArm("The Many-Handed Idol", "Many-Handed Idols", {}),
    stomp: { windupMs: 1300, radius: 3.9, triggerRange: 3.7, damage: { min: 195, max: 218 }, knockback: 1.8, gapMs: { min: 1500, max: 3000 }, again: { windupMs: 1300 } },
    moves: [
      { kind: "barrage", windupMs: 650, flightMs: 900, gapMs: { min: 1500, max: 3000 }, triggerRange: 18, reach: 18, radius: 1.3, damage: { min: 126, max: 140 }, knockback: 0.6, shots: { count: 8, everyMs: 380 } },
      { kind: "star", windupMs: 950, flightMs: 450, gapMs: { min: 1500, max: 3000 }, triggerRange: 18, reach: 9, radius: 1.2, damage: { min: 138, max: 154 }, knockback: 1, rays: { count: 8, at: [3, 6, 9] }, volleys: 2 },
      { kind: "breath", windupMs: 1150, flightMs: 300, gapMs: { min: 1500, max: 3000 }, triggerRange: 12, reach: 12, radius: 12, cone: 0.34, damage: { min: 132, max: 146 }, knockback: 0.6, chillMs: 2000 },
    ],
  },
  "cellar-kettle": rootedBoss("The Grumpy Kettle", "Grumpy Kettles", 20, 9000, { min: 42, max: 48 }, {
    stomp: { windupMs: 1500, radius: 2.8, triggerRange: 2.7, damage: { min: 54, max: 62 }, knockback: 1.4, gapMs: { min: 3500, max: 5500 } },
    moves: [
      { kind: "barrage", windupMs: 1000, flightMs: 1000, gapMs: { min: 3500, max: 5500 }, triggerRange: 14, reach: 14, radius: 1.1, damage: { min: 34, max: 40 }, knockback: 0.4, shots: { count: 3, everyMs: 700 } },
      { kind: "breath", windupMs: 1400, flightMs: 300, gapMs: { min: 3500, max: 5500 }, triggerRange: 8, reach: 8, radius: 8, cone: 0.3, damage: { min: 42, max: 50 }, knockback: 0.8 },
    ],
  }),
  "quarry-lantern": rootedBoss("The Lamplighter", "Lamplighters", 60, 50000, { min: 125, max: 140 }, {
    stomp: { windupMs: 1200, radius: 3.6, triggerRange: 3.4, damage: { min: 218, max: 240 }, knockback: 1.8, gapMs: { min: 2500, max: 4300 } },
    moves: [
      { kind: "barrage", windupMs: 800, flightMs: 950, gapMs: { min: 2500, max: 4300 }, triggerRange: 18, reach: 18, radius: 1.4, damage: { min: 146, max: 162 }, knockback: 0.6, shots: { count: 6, everyMs: 430 } },
      { kind: "breath", windupMs: 1150, flightMs: 300, gapMs: { min: 2500, max: 4300 }, triggerRange: 12, reach: 12, radius: 12, cone: 0.36, damage: { min: 158, max: 175 }, knockback: 1 },
      { kind: "star", windupMs: 1100, flightMs: 500, gapMs: { min: 2500, max: 4300 }, triggerRange: 18, reach: 9, radius: 1.2, damage: { min: 156, max: 173 }, knockback: 1, rays: { count: 6, at: [3, 6, 9] } },
    ],
  }),
  "quarry-lantern-blue": rootedBoss("The Lamplighter", "Lamplighters", 60, 50000, { min: 125, max: 140 }, {
    stomp: { windupMs: 1450, radius: 3.9, triggerRange: 3.7, damage: { min: 184, max: 204 }, knockback: 1.8, gapMs: { min: 1500, max: 2900 }, again: { windupMs: 1450 } },
    moves: [
      { kind: "barrage", windupMs: 650, flightMs: 900, gapMs: { min: 1500, max: 2900 }, triggerRange: 18, reach: 18, radius: 1.2, damage: { min: 150, max: 167 }, knockback: 0.6, shots: { count: 7, everyMs: 430 } },
      { kind: "breath", windupMs: 1050, flightMs: 300, gapMs: { min: 1500, max: 2900 }, triggerRange: 12, reach: 12, radius: 12, cone: 0.4, damage: { min: 163, max: 181 }, knockback: 1 },
      { kind: "star", windupMs: 950, flightMs: 450, gapMs: { min: 1500, max: 2900 }, triggerRange: 18, reach: 9, radius: 1.05, damage: { min: 160, max: 178 }, knockback: 1, rays: { count: 8, at: [3, 6, 9] }, volleys: 2 },
    ],
  }),
};

type MiniSpec = {
  map: PlainsMap;
  name: string;
  /** Its HP, in ordinary ones': 20 to 30 seconds' work for one player of the map's level (shared/plainsMinis.test.ts). */
  times: number;
  /**
   * Its EXP, in ordinary ones': about what the same time hunting them earns. By its HP it would pay for walks it saves:
   * levelling alone stays about 30 hours from Lv. 20 to 75, at most 5% quicker (Daniel, 24 Dec 2026; plainsMinis.test.ts).
   */
  pays: number;
  /**
   * Its share of the drops its HP is worth, 1 if left out. The Plains 1's and 2's are worth so many ordinary ones that
   * hunting them added two thirds to a player's drops an hour, against 1 to 35% elsewhere (Daniel, 25 Dec 2026).
   */
  drops?: number;
  /** For one whose monster has no move of its own. */
  move?: MoveSpec;
};
const MINI_HOP = { kind: "leap", windupMs: 1200, flightMs: 600, gapMs: { min: 4000, max: 6500 }, triggerRange: 4.5, reach: 4.5, radius: 1.3, recoverMs: 600 } as const;
const MINI_CHARGE = { kind: "charge", windupMs: 1000, flightMs: 450, gapMs: { min: 4500, max: 7000 }, triggerRange: 4.5, reach: 4.5, radius: 0.9, recoverMs: 700 } as const;
const MINI_LUNGE = { kind: "lunge", windupMs: 1100, flightMs: 320, gapMs: { min: 4500, max: 7000 }, triggerRange: 3, reach: 2.8, radius: 0.8, recoverMs: 600 } as const;
/**
 * The mini boss of every map without a final boss: one of its own monsters, big. No two in an area are the same monster.
 * The Plains 1's has no move: a new player's first big one only walks into them (Daniel, 18 Dec: "Keep Plains 1 easy").
 */
export const MINI_BOSSES: Record<MiniOf, MiniSpec> = {
  "green-snail": { map: "plains1", name: "Big Green Snail", times: 9, pays: 4.2, drops: 0.45 },
  "blue-snail": { map: "plains2", name: "Big Blue Snail", times: 10, pays: 5, drops: 0.5, move: { ...MINI_LUNGE, damage: { min: 13, max: 15 }, knockback: 0.8 } },
  slime: { map: "forest1", name: "Big Slime", times: 4, pays: 3.2, drops: 0.85, move: { ...MINI_HOP, damage: { min: 36, max: 41 }, knockback: 1 } },
  "horned-mushroom": { map: "forest2", name: "Big Horned Mushroom", times: 4, pays: 3, drops: 0.7, move: { ...MINI_CHARGE, damage: { min: 40, max: 46 }, knockback: 1.2 } },
  pig: { map: "beach1", name: "Big Pig", times: 3, pays: 2.6, move: { ...MINI_CHARGE, damage: { min: 44, max: 50 }, knockback: 1.2 } },
  lobster: { map: "beach2", name: "Big Lobster", times: 2.5, pays: 2.2 },
  deer: { map: "highlands1", name: "Big Deer", times: 3, pays: 2.5, move: { ...MINI_HOP, damage: { min: 54, max: 61 }, knockback: 1.2 } },
  boar: { map: "highlands2", name: "Big Boar", times: 2.75, pays: 2.4 },
  skeleton: { map: "ruins1", name: "Big Skeleton", times: 2.25, pays: 2 },
  // Its own breath, grown as the others are, was too wide to walk out of.
  mummy: { map: "ruins2", name: "Big Mummy", times: 2.25, pays: 2, move: { kind: "breath", windupMs: 1250, flightMs: 200, gapMs: { min: 8000, max: 11000 }, triggerRange: 3.2, reach: 3.5, radius: 3.5, cone: 0.5, damage: { min: 36, max: 42 }, knockback: 0, chillMs: 1500 } },
  "mountain-goat": { map: "mountains1", name: "Big Mountain Goat", times: 2.5, pays: 2.2 },
  wolf: { map: "mountains2", name: "Big Wolf", times: 3.25, pays: 2.7 },
  scorpion: { map: "desert1", name: "Big Scorpion", times: 3, pays: 2.5, move: { ...MINI_LUNGE, damage: { min: 118, max: 133 }, knockback: 1.2 } },
  vulture: { map: "desert2", name: "Big Vulture", times: 2, pays: 1.9 },
  // The Blossom Terraces (docs/plains/plans/new-area.md, "Mini bosses"): their own ring, flame and two beats, grown.
  "blossom-hare": { map: "terraces1", name: "Big Blossom Hare", times: 2.75, pays: 2.3 },
  "lantern-keeper": { map: "terraces2", name: "Big Lantern Keeper", times: 2.75, pays: 2.3 },
  "drum-panda": { map: "terraces3", name: "Big Drum Panda", times: 3, pays: 2.5 },
  "glow-worm": { map: "caverns1", name: "Big Glow-worm", times: 2.5, pays: 2.2 },
  "pale-newt": { map: "caverns2", name: "Big Pale Newt", times: 2.75, pays: 2.4, move: { ...MINI_HOP, damage: { min: 133, max: 149 }, knockback: 1.2 } },
  // Its own roll, grown, spent most of the fight away from whoever it fought.
  "boulder-bug": { map: "caverns3", name: "Big Boulder Bug", times: 2, pays: 1.9, move: { kind: "charge", windupMs: 1100, flightMs: 700, gapMs: { min: 8000, max: 11000 }, triggerRange: 4, reach: 4.5, radius: 1.1, damage: { min: 174, max: 196 }, knockback: 1.8, recoverMs: 2000, bounce: true } },
  "tunnel-rat": { map: "metro1", name: "Big Tunnel Rat", times: 2, pays: 1.9 },
  "lamp-moth": { map: "metro2", name: "Big Lamp Moth", times: 2.25, pays: 2 },
  "track-cricket": { map: "metro3", name: "Big Track Cricket", times: 2.25, pays: 2.1 },
  "cloud-lamb": { map: "cloudtop", name: "Big Cloud Lamb", times: 2.25, pays: 2.1 },
  "sky-ray": { map: "cloudtop2", name: "Big Sky Ray", times: 2.25, pays: 2.1 },
  thunderhead: {
    map: "cloudtop3",
    name: "Big Thunderhead",
    times: 2.25,
    pays: 2.1,
    move: { kind: "star", windupMs: 1350, flightMs: 350, gapMs: { min: 5000, max: 7500 }, triggerRange: 4.25, reach: 4.4, radius: 0.9, damage: { min: 216, max: 239 }, knockback: 1.3, rays: { count: 6, at: [2.6, 4.4] } },
  },
};
const MINI_OF = Object.keys(MINI_BOSSES) as MiniOf[];
const PLAIN_OF = new Map<MonsterKind, MiniOf>(MINI_OF.map((of) => [`big-${of}`, of]));
const MINI_ON = new Map<PlainsMap, MiniKind>(MINI_OF.map((of) => [MINI_BOSSES[of].map, `big-${of}`]));
export const isMiniKind = (kind: MonsterKind): kind is MiniKind => PLAIN_OF.has(kind);
/** The ordinary monster a mini boss is a big version of; any other kind is itself. A kill counts as one of these for quests. */
export const plainKind = (kind: MonsterKind): MonsterKind => PLAIN_OF.get(kind) ?? kind;
/** A mini boss drops things as often as its monster does for each bit of HP, and this much more often for the trouble. */
const MINI_LUCK = 1.1;
const MINI_HITS = 1.2;
const harder = ({ min, max }: { min: number; max: number }) => ({ min: Math.round(min * MINI_HITS), max: Math.round(max * MINI_HITS) });
/** A monster's own move, grown with it: a wider and longer mark, longer to get out of it, and made from any distance. */
const grownMove = ({ minRange: _minRange, ...move }: MoveSpec): MoveSpec => ({
  ...move,
  windupMs: Math.round(move.windupMs * 1.35),
  flightMs: Math.round(move.flightMs * 1.4),
  triggerRange: move.triggerRange * 1.25,
  reach: move.reach * 1.25,
  radius: move.radius * 1.3,
  damage: harder(move.damage),
});
/** Its own ring, grown the same way: the hare's, and both the drum panda's beats, whose band still starts where the first ends. */
const grownStomp = (stomp: StompSpec): StompSpec => ({
  ...stomp,
  windupMs: Math.round(stomp.windupMs * 1.35),
  radius: stomp.radius * 1.3,
  triggerRange: stomp.triggerRange * 1.3,
  damage: harder(stomp.damage),
  ...(stomp.again ? { again: { ...stomp.again, windupMs: Math.round(stomp.again.windupMs * 1.4), ...(stomp.again.band ? { band: { inner: stomp.again.band.inner * 1.3, outer: stomp.again.band.outer * 1.3 } } : {}) } } : {}),
});
/**
 * Hits push it back as they push its monster: one that stood its ground cost a new player who only swings four times
 * their HP in The Plains 1 (24 Dec 2026).
 */
const miniSpec = (of: MiniOf): MonsterSpec => {
  const { name, times, pays, drops = 1, move } = MINI_BOSSES[of];
  // No pack, and no shell: the boulder bug's, on top of its rolls, made a fight of nearly a minute.
  const { pack: _pack, shell: _shell, ...spec } = LISTED_BEFORE[of];
  const own = move ?? (spec.move && grownMove(spec.move));
  const loot = times * MINI_LUCK * drops;
  return {
    ...spec,
    name,
    plural: `${name[0].toLowerCase()}${name.slice(1)}s`,
    hp: Math.round(spec.hp * times),
    exp: Math.round(spec.exp * pays),
    wanderSpeed: spec.wanderSpeed * 0.8,
    chaseSpeed: spec.chaseSpeed * 0.8,
    spoil: { ...spec.spoil, chance: spec.spoil.chance * loot },
    loot,
    ...(own ? { move: own } : {}),
    ...(spec.stomp ? { stomp: grownStomp(spec.stomp) } : {}),
  };
};
export const MONSTERS_BEFORE = { ...LISTED_BEFORE, ...Object.fromEntries(MINI_OF.map((of) => [`big-${of}`, miniSpec(of)])) } as Record<MonsterKind, MonsterSpec>;

export const MONSTERS = Object.fromEntries(
  (Object.entries(MONSTERS_BEFORE) as [MonsterKind, MonsterSpec][]).map(([kind, spec]) => [kind, { ...spec, hp: monsterHp(spec.level, spec.hp), exp: Math.round(spec.exp * killExpShare(spec.level)) }]),
) as Record<MonsterKind, MonsterSpec>;
/**
 * A monster's top HP as a phone should read it: the `top` the room sent, or with none the HP the room spawns it with
 * now. Every room has sent `top` since 2.17.183, so none is left to read at the HP from before 17 Dec 2026.
 */
export const topHp = (kind: MonsterKind, top: number | undefined) => top ?? MONSTERS[kind].hp;

/**
 * The first app that draws a monster's HP bar against the `top` the room sends (#1003). An older one draws it against
 * its own copy of the table from before 17 Dec 2026, about a quarter of the HP from Lv. 21 up, so the room sends it
 * `hpKnownBefore` instead.
 */
export const TOP_HP_MIN_APP_VERSION = "2.17.183";
export const GLOW_WORM_MOVE_APP_VERSION = "2.17.224";

/**
 * A monster's HP as the room sends it to an app from before TOP_HP_MIN_APP_VERSION: the same share of the HP that app
 * knows, so its bar shows what is left. Sent as it is, the bar stayed full until the last quarter and then fell fast
 * (Daniel, 18 Dec 2026). A live monster keeps at least 1.
 */
export const hpKnownBefore = (kind: MonsterKind, hp: number) => (hp <= 0 ? hp : Math.max(1, Math.round((hp * MONSTERS_BEFORE[kind].hp) / MONSTERS[kind].hp)));

/** Every special move a monster picks from: a boss's list, or the one move of a monster that has one. */
const movesOf = (kind: MonsterKind): readonly MoveSpec[] => MONSTERS[kind].moves ?? (MONSTERS[kind].move ? [MONSTERS[kind].move] : []);
/** The spec of the move a monster is making, found by the move's kind: the Crystal Spider's lights out too, which it never picks. */
export const moveSpecOf = (kind: MonsterKind, moveKind: MoveKind): MoveSpec | undefined => {
  const lightsOut = MONSTERS[kind].lightsOut;
  return movesOf(kind).find((spec) => spec.kind === moveKind) ?? (lightsOut ? [lightsOut.screech, lightsOut.drop].find((spec) => spec.kind === moveKind) : undefined) ?? (moveKind === "dive" ? DIVES_BEFORE[kind] : undefined);
};
/**
 * The spec to draw a move by: a flier's dive that a room from before 19 Dec sent (no `flyers` on it) is its old one,
 * so a phone ahead of its room draws the eagle's quicker dive and the bat's old ring (CodeRabbit on #984).
 */
export const moveSpecFor = (kind: MonsterKind, move: Pick<Move, "kind" | "flyers">): MoveSpec | undefined =>
  (move.kind === "dive" && !move.flyers ? DIVES_BEFORE[kind] : undefined) ?? moveSpecOf(kind, move.kind);
/** A move's wind-up: a chain's later steps have their own, shorter one. */
export const windupOf = (spec: Pick<MoveSpec, "windupMs" | "chain">, move: Pick<Move, "step">) => ((move.step ?? 0) > 0 && spec.chain ? spec.chain.windupMs : spec.windupMs);
/** When a barrage's `n`th coconut (from 0) is thrown. */
export const shotAt = (spec: Pick<MoveSpec, "windupMs" | "shots">, move: Pick<Move, "at">, n: number) => move.at + spec.windupMs + n * (spec.shots?.everyMs ?? 0);
/** How long a move lasts from the start of its wind-up to its last landing. */
export const moveLasts = (spec: Pick<MoveSpec, "windupMs" | "flightMs" | "chain" | "shots">, move: Pick<Move, "step">) =>
  windupOf(spec, move) + (spec.shots ? (spec.shots.count - 1) * spec.shots.everyMs : 0) + spec.flightMs;
/**
 * A star's rings: `rays.count` rays from where the monster stands, the first toward `move.to`,
 * a ring at each of `rays.at` units along each. Rings off the map or on a block are left out.
 */
export const starMarks = (spec: Pick<MoveSpec, "rays">, move: Pick<Move, "from" | "to">, map: PlainsMap): Spot[] => {
  if (!spec.rays) return [];
  const { minX, maxX, minZ, maxZ } = edgesOf(map);
  const first = Math.atan2(move.to.x - move.from.x, move.to.z - move.from.z);
  const marks: Spot[] = [];
  for (let ray = 0; ray < spec.rays.count; ray++) {
    const angle = first + (ray * 2 * Math.PI) / spec.rays.count;
    for (const at of spec.rays.at) {
      const spot = { x: move.from.x + Math.sin(angle) * at, z: move.from.z + Math.cos(angle) * at };
      if (spot.x >= minX && spot.x <= maxX && spot.z >= minZ && spot.z <= maxZ && !isBlocked(PLAINS[map].layout, spot)) marks.push(spot);
    }
  }
  return marks;
};
/**
 * How long each of The Mountains' attacks lasted, wind-up to last landing, before 23 Dec 2026. A phone times the mark on
 * the ground from its own copy of the table, so one from before then would take the mark away before the hit lands. The
 * eagle's is to its ring's landing: the shock wave 600 ms after it is gone from the room.
 */
const LASTED_BEFORE: Partial<Record<MonsterKind, number>> = { "mountain-goat": 900, wolf: 860, eagle: 1100, yeti: 1400 };
/** How much later to tell such a phone the attack began, so its mark goes as the hit lands. */
export const laterForOlder = (kind: MonsterKind): number => {
  const before = LASTED_BEFORE[kind];
  const { move, stomp } = MONSTERS[kind];
  return before === undefined ? 0 : (move ? moveLasts(move, {}) : (stomp?.windupMs ?? before)) - before;
};
/** A boss's stomp, and the wind-up of the one it is making (`again`: its second). */
export const stompOf = (kind: MonsterKind) => MONSTERS[kind].stomp;
/** The band its second beat hits, for a monster whose second is one (the drum panda). */
export const stompBandOf = (kind: MonsterKind, again: boolean | undefined) => (again ? MONSTERS[kind].stomp?.again?.band : undefined);
export const stompWindupOf = (kind: MonsterKind, again: boolean | undefined) => {
  const stomp = MONSTERS[kind].stomp;
  return again && stomp?.again ? stomp.again.windupMs : (stomp?.windupMs ?? STOMP_WINDUP_MS);
};

/** `upgrades`, `flyers` and `calm-mountains` have no version: a phone says so itself in its hello, and the room asks that (docs/adr/0026). */
export type PlainsCapability = MonsterKind | "class-weapons" | "class-skills" | "quest-claim" | "party" | "chat" | "upgrades" | "top-hp" | "flyers" | "calm-mountains" | "dungeon-prizes";

export const CHAT_MIN_APP_VERSION = "2.16.20";

const KNOWN_SINCE: Partial<Record<PlainsCapability, string>> = {
  "giant-snail": CLASS_MIN_APP_VERSION,
  "class-weapons": CLASS_MIN_APP_VERSION,
  "class-skills": CLASS_MIN_APP_VERSION,
  /** Signpost claims: older apps were paid by the save that finished a quest, so the room claims for them. */
  "quest-claim": CLASS_MIN_APP_VERSION,
  party: PARTY_MIN_APP_VERSION,
  chat: CHAT_MIN_APP_VERSION,
  /** Draws a monster's HP bar against the `top` the room sends; an older app is sent `hpKnownBefore`. */
  "top-hp": TOP_HP_MIN_APP_VERSION,
  "glow-worm": GLOW_WORM_MOVE_APP_VERSION,
};

export const supports = (version: string | undefined, capability: PlainsCapability): boolean => {
  const since = KNOWN_SINCE[capability];
  if (since === undefined) return true;
  return typeof version === "string" && isAppVersion(version) && compareVersions(version, since) >= 0;
};

/** The monsters a phone can't draw: those newer than its version, and the bosses and mini bosses it didn't say it knows in its hello. */
export const MONSTER_SET = 14;
const MONSTER_SETS: Partial<Record<MonsterKind, number>> = { sprout: 1, ladybug: 1, hedgehog: 1, "leaf-pile": 1, pinecone: 2, "tree-frog": 2, "snow-penguin": 3, snowman: 3, "paper-parasol": 3, dango: 3, thistle: 4, haggis: 4, cairn: 4, tumbleweed: 5, glowcap: 5, "prickly-pear": 5, "quartz-tortoise": 5, "dust-devil": 5, stalagmite: 5, pigeon: 6, "mop-bucket": 6, "sky-jelly": 6, scarab: 7, gargoyle: 7, asp: 7, bagpipe: 8, "canopic-jar": 8, jackal: 8, "snow-fox": 9, antlion: 9, pangolin: 10, "cave-toad": 10, wildcat: 11, marmot: 11, firefly: 11, "cave-slug": 12, raccoon: 12, "sky-snail": 12, "ice-beetle": 13, "spanner-crab": 13, "sky-koi": 13, squirrel: 14, ushabti: 14, ptarmigan: 14, "snow-yak": 14 };
export const SET_KINDS = Object.keys(MONSTER_SETS) as MonsterKind[];
export const monsterSetOf = (kind: MonsterKind) => MONSTER_SETS[kind] ?? 0;
export const unseenBy = (version: string | undefined, saysBosses = false, saysMinis = false, monsterSet = 0): MonsterKind[] =>
  (Object.keys(MONSTERS) as MonsterKind[]).filter((kind) => !supports(version, kind) || (!saysBosses && SAID_BOSSES.includes(kind)) || (!saysMinis && isMiniKind(kind)) || monsterSetOf(kind) > monsterSet);

const fightsWith = (f: Pick<Fighter, "unseen">, m: Pick<Monster, "kind">) => !f.unseen?.includes(m.kind);
/** Whether `f` can hit `m` now: a monster they fight, and not under ground. */
const hittable = (field: Pick<Field, "now">, f: Pick<Fighter, "unseen">, m: Pick<Monster, "kind" | "dazedUntil" | "aloftSince" | "sealed">) => fightsWith(f, m) && !unreachable(m, field.now);

const HOP_MS = 900;
const HOP_AIR = 0.55;
const BOUNCE_MS = 640;
/** A leap: a longer, higher hop with a longer rest between (the monkey). */
const LEAP_MS = 1200;
const LEAP_AIR = 0.5;
export const SCUTTLE_MS = 700;
const SCUTTLE_ON = 0.6;
const SCUTTLE_ROCK = 4;
const TROT_MS = 380;
const WIGGLE_MS = 300;
const WIGGLE_SWAY = 7;
const BOUND_AIR = 0.6;
/** An inch: it moves while it stretches out, then stops to pull its tail up. */
const INCH_MS = 1100;
const INCH_ON = 0.55;
/** A dart: a quick burst, then it freezes (the pale newt). */
const DART_MS = 1300;
const DART_ON = 0.3;
const FLOAT_MS = 1800;
/** A scurry (the tunnel rat): two quick dashes, then a stop to sniff, nose bobbing. */
const SCURRY_MS = 1500;
const SCURRY_DASHES: readonly (readonly [number, number])[] = [[0, 0.15], [0.25, 0.4]];
const SCURRY_ON = SCURRY_DASHES.reduce((sum, [from, to]) => sum + to - from, 0);
const SCURRY_SNIFF = 3;
/** A flutter (the lamp moth): it bobs up and down quickly in the air, rocking side to side. */
const FLUTTER_MS = 520;
/** Within the dense core a dust hit slows for the full three seconds. */
export const MOTH_DUST_CORE = 0.8;
const FLUTTER_ROCK = 6;
/** A march (the clockwork porter): stiff steps with a stop between, rocking side to side like a toy. */
const MARCH_MS = 900;
const MARCH_ON = 0.7;
const MARCH_ROCK = 5;
/** A zip (the fuse sprite): a quick dart, a hover, another dart, off the ground the whole time. */
const ZIP_MS = 1000;
const ZIP_ON = 0.35;
/** A waddle (the drum panda): three steps, rocking, then it sits. */
const WADDLE_MS = 2100;
const WADDLE_ON = 0.6;
const WADDLE_ROCK = 8;
/** A rock (the lantern keeper): foot to foot, stone heavy, moving on only as it tips. */
const ROCK_MS = 1600;
const ROCK_TILT = 7;
const SWAY_GLIDE = 0.5;
const SWAY_TILT = 6;
const CLATTER_MS = 1400;
const CLATTER_ON = 0.5;
const CLATTER_HOPS = 4;
const CLATTER_RATTLE = 7;
const TODDLE_MS = 900;
const TODDLE_LEAN = 6;
const PATTER_MS = 1500;
const PATTER_ON = 0.6;
const PATTER_STEPS = 6;
const PATTER_SHAKE = 2.5;
const BUSTLE_MS = 1100;
const BUSTLE_ON = 0.75;
const BUSTLE_BOBS = 5;
const GUST_MS = 2000;
const GUST_ON = 0.35;
const GUST_PUFF = 0.6;
const GUST_LEAN = 9;
const TUMBLE_MS = 1300;
const TUMBLE_ON = 0.45;
const TUMBLE_TIP = 30;
const TUMBLE_LIFT = 0.4;
const SPRING_MS = 1600;
const SPRING_AIR = 0.3;
const SPRING_LIFT = 1.2;
const SPRING_RISE = 10;
const TWIRL_MS = 1800;
const TWIRL_ON = 0.7;
const TWIRL_TURNS = 3;
const TWIRL_WOBBLE = 9;
const POGO_MS = 1900;
const POGO_TAPS: readonly (readonly [number, number])[] = [[0, 0.17], [0.17, 0.34]];
const POGO_TAP_LIFT = 0.45;
const POGO_JUMP = { from: 0.42, to: 0.8, lift: 1.9, tip: 12 };
const SLIDE_MS = 2400;
const SLIDE_WADDLE = 0.3;
const SLIDE_ROCK = 7;
const SLIDE_FLOP = 0.42;
const SLIDE_RISE = 0.88;
const SLIDE_BELLY = 78;
const HEAVE_MS = 1700;
const HEAVE_BACK = 0.35;
const HEAVE_ON = 0.7;
const HEAVE_LEAN = 16;
const HEAVE_TIP = 22;
const BRISTLE_MS = 1500;
const BRISTLE_STEPS: readonly (readonly [number, number])[] = [[0, 0.22], [0.3, 0.52]];
const BRISTLE_ON = 0.44;
const BRISTLE_LIFT = 0.25;
const BRISTLE_LEAN = 7;
const BRISTLE_SHAKE = { from: 0.6, to: 0.85, tilt: 5, shakes: 5 };
const LOLLOP_MS = 1200;
const LOLLOP_ON = 0.65;
const LOLLOP_BOUNDS = 3;
const LOLLOP_LIFT = 0.7;
const LOLLOP_LEAN = 10;
const LOLLOP_ROLL = 5;
const TOTTER_MS = 2000;
const TOTTER_STEPS: readonly (readonly [number, number])[] = [[0.08, 0.3], [0.42, 0.64]];
const TOTTER_ON = 0.44;
const TOTTER_TIP = 14;
const TOTTER_BACK = 5;
const TOTTER_SETTLE = 6;
const TOTTER_LIFT = 0.15;
const DRIFT_MS = 1600;
const DRIFT_ON = 0.6;
const DRIFT_BOUNCES = 2;
const DRIFT_LIFT = 0.8;
const DRIFT_FADE = 0.4;
const DRIFT_ROLL = 18;
const BOB_MS = 2000;
const BOB_ON = 0.5;
const BOB_BOBS = 2;
const BOB_LIFT = 0.7;
const BOB_SWAY = 4;
const PLOD_MS = 1400;
const PLOD_ON = 0.45;
const PLOD_LIFT = 0.9;
const PLOD_LEAN = 5;
const PLOD_SHUDDER = { to: 0.75, tilt: 3, shakes: 3 };
const TRUNDLE_MS = 2200;
const TRUNDLE_ON = 0.7;
const TRUNDLE_STEPS = 4;
const TRUNDLE_LIFT = 0.2;
const TRUNDLE_ROCK = 3;
const WHIRL_MS = 700;
const WHIRL_SWAY = 8;
const WHIRL_HOVER = 0.25;
const WHIRL_BOB = 0.15;
const CREEP_MS = 2400;
const CREEP_STEPS: readonly (readonly [number, number])[] = [[0, 0.08], [0.15, 0.23], [0.3, 0.38], [0.45, 0.53]];
const CREEP_ON = CREEP_STEPS.reduce((sum, [from, to]) => sum + to - from, 0);
const CREEP_JOLT = 4;
const CREEP_LIFT = 0.12;
const STRUT_MS = 1000;
const STRUT_STEPS: readonly (readonly [number, number])[] = [[0, 0.1], [0.14, 0.24], [0.28, 0.38], [0.42, 0.52], [0.56, 0.66]];
const STRUT_ON = STRUT_STEPS.reduce((sum, [from, to]) => sum + to - from, 0);
const STRUT_NOD = 7;
const STRUT_LIFT = 0.08;
const SLOSH_MS = 1800;
const SLOSH_ON = 0.55;
const SLOSH_WOBBLE = 2.5;
const SLOSH_STOP = { to: 0.85, tip: 8, rocks: 2 };
const PULSE_MS = 1600;
const PULSE_SURGE = 0.9;
const PULSE_HOVER = 0.55;
const PULSE_RISE = 0.35;
const PULSE_LEAN = 6;
const SKITTER_MS = 1400;
const SKITTER_STEPS: readonly (readonly [number, number])[] = [[0, 0.1], [0.16, 0.26], [0.32, 0.42], [0.48, 0.58]];
const SKITTER_ON = SKITTER_STEPS.reduce((sum, [from, to]) => sum + to - from, 0);
const SKITTER_LEAN = 5;
const FLAP_MS = 1600;
const FLAP_STEPS: readonly (readonly [number, number])[] = [[0, 0.22], [0.3, 0.52]];
const FLAP_ON = FLAP_STEPS.reduce((sum, [from, to]) => sum + to - from, 0);
const FLAP_LIFT = 0.3;
const FLAP_LEAN = 9;
const SIDEWIND_MS = 1400;
const SIDEWIND_SURGE = 0.6;
const SIDEWIND_SWAY = 6;
const WHEEZE_MS = 1500;
const WHEEZE_SURGE = 0.3;
const WHEEZE_SWAY = 6;
const WHEEZE_PUFF = 0.08;
const RATTLE_MS = 1700;
const RATTLE_STEPS: readonly (readonly [number, number])[] = [[0, 0.2], [0.28, 0.48]];
const RATTLE_ON = RATTLE_STEPS.reduce((sum, [from, to]) => sum + to - from, 0);
const RATTLE_LIFT = 0.22;
const RATTLE_LEAN = 6;
const RATTLE_SHAKE = { from: 0.55, to: 0.85, tilt: 4, shakes: 5 };
const LOPE_MS = 1300;
const LOPE_STEPS: readonly (readonly [number, number])[] = [[0, 0.16], [0.2, 0.36], [0.4, 0.56]];
const LOPE_ON = LOPE_STEPS.reduce((sum, [from, to]) => sum + to - from, 0);
const LOPE_LIFT = 0.2;
const LOPE_LEAN = 8;
const POUNCE_MS = 1500;
const POUNCE_STEPS: readonly (readonly [number, number])[] = [[0, 0.18], [0.3, 0.48]];
const POUNCE_ON = POUNCE_STEPS.reduce((sum, [from, to]) => sum + to - from, 0);
const POUNCE_LIFT = 0.28;
const POUNCE_LEAN = 9;
const DIG_MS = 1200;
const DIG_STEPS: readonly (readonly [number, number])[] = [[0, 0.12], [0.2, 0.32], [0.4, 0.52]];
const DIG_ON = DIG_STEPS.reduce((sum, [from, to]) => sum + to - from, 0);
const DIG_WOBBLE = 4;
const SNIFF_MS = 1800;
const SNIFF_WALK = 0.7;
const SNIFF_DIP = 10;
const FLOP_MS = 1600;
const FLOP_STEPS: readonly (readonly [number, number])[] = [[0, 0.3]];
const FLOP_ON = FLOP_STEPS.reduce((sum, [from, to]) => sum + to - from, 0);
const FLOP_LIFT = 0.35;
const FLOP_LEAN = 7;
const STALK_MS = 1600;
const STALK_CREEP = 0.7;
const STALK_SLOW = 0.6;
const STALK_DART = (1 - STALK_CREEP * STALK_SLOW) / (1 - STALK_CREEP);
const STALK_LEAN = 6;
const SCAMPER_MS = 1400;
const SCAMPER_STEPS: readonly (readonly [number, number])[] = [[0, 0.15], [0.2, 0.35]];
const SCAMPER_ON = SCAMPER_STEPS.reduce((sum, [from, to]) => sum + to - from, 0);
const SCAMPER_SIT = 0.12;
const CRAWL_MS = 900;
const CRAWL_SURGE = 0.5;
const CRAWL_LIFT = 0.03;
const OOZE_MS = 2000;
const OOZE_SURGE = 0.6;
const OOZE_LEAN = 3;
const SNEAK_MS = 1600;
const SNEAK_STEPS: readonly (readonly [number, number])[] = [[0, 0.1], [0.15, 0.25], [0.3, 0.4]];
const SNEAK_ON = SNEAK_STEPS.reduce((sum, [from, to]) => sum + to - from, 0);
const SNEAK_LIFT = 0.05;
const SNEAK_LOOK = 4;
const RIPPLE_MS = 1800;
const RIPPLE_SURGE = 0.35;
const RIPPLE_SWAY = 2;
const SKATE_MS = 1600;
const SKATE_SURGE = 0.5;
const SKATE_LEAN = 4;
const SIDLE_MS = 1400;
const SIDLE_STEPS: readonly (readonly [number, number])[] = [[0, 0.2], [0.3, 0.5]];
const SIDLE_ON = SIDLE_STEPS.reduce((sum, [from, to]) => sum + to - from, 0);
const SIDLE_ROCK = 3;
const SIDLE_LIFT = 0.03;
const SWIM_MS = 1600;
const SWIM_SURGE = 0.3;
const SWIM_SWISH = 5;
const SWIM_BOB = 0.04;
const FLICK_MS = 1500;
const FLICK_STEPS: readonly (readonly [number, number])[] = [[0, 0.15], [0.2, 0.35], [0.4, 0.55]];
const FLICK_ON = FLICK_STEPS.reduce((sum, [from, to]) => sum + to - from, 0);
const FLICK_HOP = 0.04;
const FLICK_TAIL = 5;
const SHUFFLE_MS = 1400;
const SHUFFLE_SURGE = 0.4;
const SHUFFLE_ROCK = 3;
const PECK_MS = 1600;
const PECK_WALK = 0.7;
const PECK_DIP = 8;
const TRUDGE_MS = 2200;
const TRUDGE_STEPS: readonly (readonly [number, number])[] = [[0, 0.35], [0.5, 0.85]];
const TRUDGE_ON = TRUDGE_STEPS.reduce((sum, [from, to]) => sum + to - from, 0);
const TRUDGE_ROCK = 2;
const TRUDGE_LIFT = 0.03;

const gaitPhase = (period: number, id: number, now: number) => (((now + id * 173) % period) + period) % period / period;
const stepAt = (steps: readonly (readonly [number, number])[], phase: number) => {
  const index = steps.findIndex(([from, to]) => phase >= from && phase < to);
  return index < 0 ? null : { index, through: (phase - steps[index][0]) / (steps[index][1] - steps[index][0]) };
};

/** Whether a spot is on a map's rails: a line or a siding. */
const onRails = (map: PlainsMap, p: Spot) => [...(PLAINS[map].tracks ?? []), ...(PLAINS[map].sidings ?? []), ...(PLAINS[map].engine?.lanes ?? []), ...(PLAINS[map].engine?.spurs.map((spur) => spur.track) ?? [])].some((t) => p.x >= t.minX && p.x <= t.maxX && p.z >= t.minZ && p.z <= t.maxZ);
/** How a monster's ground changes its walk (`MonsterSpec.rails`): 1 for any without. */
export const groundPace = (map: PlainsMap, m: Pick<Monster, "kind" | "x" | "z">) => {
  const rails = MONSTERS[m.kind].rails;
  return rails ? (onRails(map, m) ? rails.on : rails.off) : 1;
};
export const gaitPace = (kind: MonsterKind, id: number, now: number) => {
  const gait = MONSTERS[kind].gait;
  if (gait === "hop") return gaitPhase(HOP_MS, id, now) < HOP_AIR ? 1 / HOP_AIR : 0;
  if (gait === "leap") return gaitPhase(LEAP_MS, id, now) < LEAP_AIR ? 1 / LEAP_AIR : 0;
  if (gait === "bound") return gaitPhase(BOUND_MS, id, now) < BOUND_AIR ? 1 / BOUND_AIR : 0;
  if (gait === "scuttle") return gaitPhase(SCUTTLE_MS, id, now) < SCUTTLE_ON ? 1 / SCUTTLE_ON : 0;
  if (gait === "inch") return gaitPhase(INCH_MS, id, now) < INCH_ON ? 1 / INCH_ON : 0;
  if (gait === "dart") return gaitPhase(DART_MS, id, now) < DART_ON ? 1 / DART_ON : 0;
  if (gait === "flutter") return 1 + 0.42 * Math.sin(2 * Math.PI * gaitPhase(FLUTTER_MS, id, now));
  if (gait === "march") return gaitPhase(MARCH_MS, id, now) < MARCH_ON ? 1 / MARCH_ON : 0;
  if (gait === "zip") return gaitPhase(ZIP_MS, id, now) < ZIP_ON ? 1 / ZIP_ON : 0;
  if (gait === "waddle") return gaitPhase(WADDLE_MS, id, now) < WADDLE_ON ? 1 / WADDLE_ON : 0;
  if (gait === "rock") return 1 - Math.cos(4 * Math.PI * gaitPhase(ROCK_MS, id, now));
  if (gait === "sway") return gaitPhase(SWAY_MS, id, now) >= SWAY_GLIDE ? 1 / (1 - SWAY_GLIDE) : 0;
  if (gait === "clatter") return gaitPhase(CLATTER_MS, id, now) < CLATTER_ON ? 1 / CLATTER_ON : 0;
  if (gait === "patter") return gaitPhase(PATTER_MS, id, now) < PATTER_ON ? 1 / PATTER_ON : 0;
  if (gait === "bustle") return gaitPhase(BUSTLE_MS, id, now) < BUSTLE_ON ? 1 / BUSTLE_ON : 0;
  if (gait === "gust") return gaitPhase(GUST_MS, id, now) < GUST_ON ? 1 / GUST_ON : 0;
  if (gait === "tumble") return gaitPhase(TUMBLE_MS, id, now) < TUMBLE_ON ? 1 / TUMBLE_ON : 0;
  if (gait === "spring") return gaitPhase(SPRING_MS, id, now) < SPRING_AIR ? 1 / SPRING_AIR : 0;
  if (gait === "twirl") return gaitPhase(TWIRL_MS, id, now) < TWIRL_ON ? 1 / TWIRL_ON : 0;
  if (gait === "pogo") {
    const phase = gaitPhase(POGO_MS, id, now);
    return phase >= POGO_JUMP.from && phase < POGO_JUMP.to ? 1 / (POGO_JUMP.to - POGO_JUMP.from) : 0;
  }
  if (gait === "slide") {
    const phase = gaitPhase(SLIDE_MS, id, now);
    return phase >= SLIDE_WADDLE && phase < SLIDE_RISE ? (2 * (SLIDE_RISE - phase)) / (SLIDE_RISE - SLIDE_WADDLE) ** 2 : 0;
  }
  if (gait === "heave") {
    const phase = gaitPhase(HEAVE_MS, id, now);
    return phase >= HEAVE_BACK && phase < HEAVE_ON ? 1 / (HEAVE_ON - HEAVE_BACK) : 0;
  }
  if (gait === "bristle") return stepAt(BRISTLE_STEPS, gaitPhase(BRISTLE_MS, id, now)) ? 1 / BRISTLE_ON : 0;
  if (gait === "lollop") return gaitPhase(LOLLOP_MS, id, now) < LOLLOP_ON ? 1 / LOLLOP_ON : 0;
  if (gait === "totter") return stepAt(TOTTER_STEPS, gaitPhase(TOTTER_MS, id, now)) ? 1 / TOTTER_ON : 0;
  if (gait === "drift") return gaitPhase(DRIFT_MS, id, now) < DRIFT_ON ? 1 / DRIFT_ON : 0;
  if (gait === "bob") return gaitPhase(BOB_MS, id, now) < BOB_ON ? 1 / BOB_ON : 0;
  if (gait === "plod") return gaitPhase(PLOD_MS, id, now) < PLOD_ON ? 1 / PLOD_ON : 0;
  if (gait === "trundle") return gaitPhase(TRUNDLE_MS, id, now) < TRUNDLE_ON ? 1 / TRUNDLE_ON : 0;
  if (gait === "creep") return stepAt(CREEP_STEPS, gaitPhase(CREEP_MS, id, now)) ? 1 / CREEP_ON : 0;
  if (gait === "strut") return stepAt(STRUT_STEPS, gaitPhase(STRUT_MS, id, now)) ? 1 / STRUT_ON : 0;
  if (gait === "slosh") return gaitPhase(SLOSH_MS, id, now) < SLOSH_ON ? 1 / SLOSH_ON : 0;
  if (gait === "pulse") return 1 + PULSE_SURGE * Math.cos(2 * Math.PI * gaitPhase(PULSE_MS, id, now));
  if (gait === "skitter") return stepAt(SKITTER_STEPS, gaitPhase(SKITTER_MS, id, now)) ? 1 / SKITTER_ON : 0;
  if (gait === "flap") return stepAt(FLAP_STEPS, gaitPhase(FLAP_MS, id, now)) ? 1 / FLAP_ON : 0;
  if (gait === "sidewind") return 1 + SIDEWIND_SURGE * Math.sin(4 * Math.PI * gaitPhase(SIDEWIND_MS, id, now));
  if (gait === "wheeze") return 1 + WHEEZE_SURGE * Math.sin(4 * Math.PI * gaitPhase(WHEEZE_MS, id, now));
  if (gait === "rattle") return stepAt(RATTLE_STEPS, gaitPhase(RATTLE_MS, id, now)) ? 1 / RATTLE_ON : 0;
  if (gait === "lope") return stepAt(LOPE_STEPS, gaitPhase(LOPE_MS, id, now)) ? 1 / LOPE_ON : 0;
  if (gait === "pounce") return stepAt(POUNCE_STEPS, gaitPhase(POUNCE_MS, id, now)) ? 1 / POUNCE_ON : 0;
  if (gait === "dig") return stepAt(DIG_STEPS, gaitPhase(DIG_MS, id, now)) ? 1 / DIG_ON : 0;
  if (gait === "sniff") return gaitPhase(SNIFF_MS, id, now) < SNIFF_WALK ? 1 / SNIFF_WALK : 0;
  if (gait === "flop") return stepAt(FLOP_STEPS, gaitPhase(FLOP_MS, id, now)) ? 1 / FLOP_ON : 0;
  if (gait === "stalk") return gaitPhase(STALK_MS, id, now) < STALK_CREEP ? STALK_SLOW : STALK_DART;
  if (gait === "scamper") return stepAt(SCAMPER_STEPS, gaitPhase(SCAMPER_MS, id, now)) ? 1 / SCAMPER_ON : 0;
  if (gait === "crawl") return 1 + CRAWL_SURGE * Math.sin(6 * Math.PI * gaitPhase(CRAWL_MS, id, now));
  if (gait === "ooze") return 1 + OOZE_SURGE * Math.sin(2 * Math.PI * gaitPhase(OOZE_MS, id, now));
  if (gait === "sneak") return stepAt(SNEAK_STEPS, gaitPhase(SNEAK_MS, id, now)) ? 1 / SNEAK_ON : 0;
  if (gait === "ripple") return 1 + RIPPLE_SURGE * Math.sin(2 * Math.PI * gaitPhase(RIPPLE_MS, id, now));
  if (gait === "skate") return 1 + SKATE_SURGE * Math.sin(2 * Math.PI * gaitPhase(SKATE_MS, id, now));
  if (gait === "sidle") return stepAt(SIDLE_STEPS, gaitPhase(SIDLE_MS, id, now)) ? 1 / SIDLE_ON : 0;
  if (gait === "swim") return 1 + SWIM_SURGE * Math.sin(2 * Math.PI * gaitPhase(SWIM_MS, id, now));
  if (gait === "flick") return stepAt(FLICK_STEPS, gaitPhase(FLICK_MS, id, now)) ? 1 / FLICK_ON : 0;
  if (gait === "shuffle") return 1 + SHUFFLE_SURGE * Math.sin(4 * Math.PI * gaitPhase(SHUFFLE_MS, id, now));
  if (gait === "peck") return gaitPhase(PECK_MS, id, now) < PECK_WALK ? 1 / PECK_WALK : 0;
  if (gait === "trudge") return stepAt(TRUDGE_STEPS, gaitPhase(TRUDGE_MS, id, now)) ? 1 / TRUDGE_ON : 0;
  if (gait === "scurry") {
    const phase = gaitPhase(SCURRY_MS, id, now);
    return SCURRY_DASHES.some(([from, to]) => phase >= from && phase < to) ? 1 / SCURRY_ON : 0;
  }
  return 1;
};

/** How far an inching monster is stretched out, 0 to 1: out while it moves, back in as it pulls its tail up. */
const inchStretch = (id: number, now: number) => {
  const phase = gaitPhase(INCH_MS, id, now);
  return phase < INCH_ON ? Math.sin((Math.PI / 2) * (phase / INCH_ON)) : Math.cos((Math.PI / 2) * ((phase - INCH_ON) / (1 - INCH_ON)));
};

export const gaitLift = (kind: MonsterKind, id: number, now: number) => {
  const gait = MONSTERS[kind].gait;
  if (gait === "hop") {
    const phase = gaitPhase(HOP_MS, id, now);
    return phase < HOP_AIR ? Math.sin((Math.PI * phase) / HOP_AIR) : 0;
  }
  if (gait === "leap") {
    const phase = gaitPhase(LEAP_MS, id, now);
    return phase < LEAP_AIR ? 1.4 * Math.sin((Math.PI * phase) / LEAP_AIR) : 0;
  }
  if (gait === "bound") {
    const phase = gaitPhase(BOUND_MS, id, now);
    return phase < BOUND_AIR ? Math.sin((Math.PI * phase) / BOUND_AIR) : 0;
  }
  if (gait === "bounce") return Math.abs(Math.sin(Math.PI * gaitPhase(BOUNCE_MS, id, now)));
  if (gait === "trot" || gait === "wiggle") return Math.abs(Math.sin(Math.PI * gaitPhase(TROT_MS, id, now)));
  // A float: it bobs slowly, never touching the ground (the cave wisp).
  if (gait === "float") return 0.6 + 0.4 * Math.sin(2 * Math.PI * gaitPhase(FLOAT_MS, id, now));
  // A flutter: up off the ground and bobbing quickly (the lamp moth).
  if (gait === "flutter") return 0.9 + 0.3 * Math.sin(2 * Math.PI * gaitPhase(FLUTTER_MS, id, now));
  // A zip: it hovers, dipping a little at the end of each dart.
  if (gait === "zip") return 0.8 + 0.2 * Math.cos(2 * Math.PI * gaitPhase(ZIP_MS, id, now));
  if (gait === "clatter") {
    const phase = gaitPhase(CLATTER_MS, id, now);
    return phase < CLATTER_ON ? Math.abs(Math.sin((CLATTER_HOPS * Math.PI * phase) / CLATTER_ON)) : 0;
  }
  if (gait === "toddle") return Math.abs(Math.sin(2 * Math.PI * gaitPhase(TODDLE_MS, id, now)));
  if (gait === "bustle") {
    const phase = gaitPhase(BUSTLE_MS, id, now);
    return phase < BUSTLE_ON ? Math.abs(Math.sin((BUSTLE_BOBS * Math.PI * phase) / BUSTLE_ON)) : 0;
  }
  if (gait === "gust") {
    const phase = gaitPhase(GUST_MS, id, now);
    return phase < GUST_ON ? GUST_PUFF * Math.sin((Math.PI * phase) / GUST_ON) : 0;
  }
  if (gait === "tumble") {
    const phase = gaitPhase(TUMBLE_MS, id, now);
    return phase < TUMBLE_ON ? TUMBLE_LIFT * Math.sin((Math.PI * phase) / TUMBLE_ON) : 0;
  }
  if (gait === "spring") {
    const phase = gaitPhase(SPRING_MS, id, now);
    return phase < SPRING_AIR ? SPRING_LIFT * Math.sin((Math.PI * phase) / SPRING_AIR) : 0;
  }
  if (gait === "twirl") {
    const phase = gaitPhase(TWIRL_MS, id, now);
    return phase < TWIRL_ON ? Math.abs(Math.sin((TWIRL_TURNS * Math.PI * phase) / TWIRL_ON)) : 0;
  }
  if (gait === "pogo") {
    const phase = gaitPhase(POGO_MS, id, now);
    const tap = POGO_TAPS.find(([from, to]) => phase >= from && phase < to);
    if (tap) return POGO_TAP_LIFT * Math.sin((Math.PI * (phase - tap[0])) / (tap[1] - tap[0]));
    const jump = (phase - POGO_JUMP.from) / (POGO_JUMP.to - POGO_JUMP.from);
    return jump >= 0 && jump < 1 ? POGO_JUMP.lift * Math.sin(Math.PI * jump) : 0;
  }
  if (gait === "slide") return gaitPhase(SLIDE_MS, id, now) < SLIDE_WADDLE ? 0 : gaitTilt(kind, id, now) / SLIDE_BELLY;
  if (gait === "bristle") {
    const step = stepAt(BRISTLE_STEPS, gaitPhase(BRISTLE_MS, id, now));
    return step ? BRISTLE_LIFT * Math.sin(Math.PI * step.through) : 0;
  }
  if (gait === "lollop") {
    const phase = gaitPhase(LOLLOP_MS, id, now);
    return phase < LOLLOP_ON ? LOLLOP_LIFT * Math.abs(Math.sin((LOLLOP_BOUNDS * Math.PI * phase) / LOLLOP_ON)) : 0;
  }
  if (gait === "totter") {
    const step = stepAt(TOTTER_STEPS, gaitPhase(TOTTER_MS, id, now));
    return step ? TOTTER_LIFT * Math.sin(Math.PI * step.through) : 0;
  }
  if (gait === "drift") {
    const run = gaitPhase(DRIFT_MS, id, now) / DRIFT_ON;
    return run < 1 ? DRIFT_LIFT * Math.abs(Math.sin(DRIFT_BOUNCES * Math.PI * run)) * (1 - DRIFT_FADE * run) : 0;
  }
  if (gait === "bob") {
    const run = gaitPhase(BOB_MS, id, now) / BOB_ON;
    return run < 1 ? BOB_LIFT * Math.sin(BOB_BOBS * Math.PI * run) ** 2 : 0;
  }
  if (gait === "plod") {
    const run = gaitPhase(PLOD_MS, id, now) / PLOD_ON;
    return run < 1 ? PLOD_LIFT * Math.sin(Math.PI * run * run) : 0;
  }
  if (gait === "trundle") {
    const run = gaitPhase(TRUNDLE_MS, id, now) / TRUNDLE_ON;
    return run < 1 ? TRUNDLE_LIFT * Math.abs(Math.sin(TRUNDLE_STEPS * Math.PI * run)) : 0;
  }
  if (gait === "whirl") return WHIRL_HOVER + WHIRL_BOB * Math.sin(4 * Math.PI * gaitPhase(WHIRL_MS, id, now));
  if (gait === "creep") {
    const step = stepAt(CREEP_STEPS, gaitPhase(CREEP_MS, id, now));
    return step ? CREEP_LIFT * Math.sin(Math.PI * step.through) : 0;
  }
  if (gait === "strut") {
    const step = stepAt(STRUT_STEPS, gaitPhase(STRUT_MS, id, now));
    return step ? STRUT_LIFT * Math.sin(Math.PI * step.through) : 0;
  }
  if (gait === "pulse") return PULSE_HOVER + PULSE_RISE * Math.sin(2 * Math.PI * gaitPhase(PULSE_MS, id, now));
  if (gait === "flap") {
    const step = stepAt(FLAP_STEPS, gaitPhase(FLAP_MS, id, now));
    return step ? FLAP_LIFT * Math.sin(Math.PI * step.through) : 0;
  }
  if (gait === "wheeze") return WHEEZE_PUFF * Math.abs(Math.sin(2 * Math.PI * gaitPhase(WHEEZE_MS, id, now)));
  if (gait === "rattle") {
    const step = stepAt(RATTLE_STEPS, gaitPhase(RATTLE_MS, id, now));
    return step ? RATTLE_LIFT * Math.sin(Math.PI * step.through) : 0;
  }
  if (gait === "lope") {
    const step = stepAt(LOPE_STEPS, gaitPhase(LOPE_MS, id, now));
    return step ? LOPE_LIFT * Math.sin(Math.PI * step.through) : 0;
  }
  if (gait === "pounce") {
    const step = stepAt(POUNCE_STEPS, gaitPhase(POUNCE_MS, id, now));
    return step ? POUNCE_LIFT * Math.sin(Math.PI * step.through) : 0;
  }
  if (gait === "flop") {
    const step = stepAt(FLOP_STEPS, gaitPhase(FLOP_MS, id, now));
    return step ? FLOP_LIFT * Math.sin(Math.PI * step.through) : 0;
  }
  if (gait === "scamper") {
    const phase = gaitPhase(SCAMPER_MS, id, now);
    const resting = SCAMPER_STEPS[SCAMPER_STEPS.length - 1][1];
    return phase < resting ? 0 : SCAMPER_SIT * Math.sin((Math.PI * (phase - resting)) / (1 - resting));
  }
  if (gait === "crawl") return CRAWL_LIFT * (1 + Math.sin(6 * Math.PI * gaitPhase(CRAWL_MS, id, now))) / 2;
  if (gait === "sneak") {
    const step = stepAt(SNEAK_STEPS, gaitPhase(SNEAK_MS, id, now));
    return step ? SNEAK_LIFT * Math.sin(Math.PI * step.through) : 0;
  }
  if (gait === "sidle") {
    const step = stepAt(SIDLE_STEPS, gaitPhase(SIDLE_MS, id, now));
    return step ? SIDLE_LIFT * Math.sin(Math.PI * step.through) : 0;
  }
  if (gait === "swim") return (SWIM_BOB * (1 + Math.sin(2 * Math.PI * gaitPhase(SWIM_MS, id, now)))) / 2;
  if (gait === "flick") {
    const step = stepAt(FLICK_STEPS, gaitPhase(FLICK_MS, id, now));
    return step ? FLICK_HOP * Math.sin(Math.PI * step.through) : 0;
  }
  if (gait === "trudge") {
    const step = stepAt(TRUDGE_STEPS, gaitPhase(TRUDGE_MS, id, now));
    return step ? TRUDGE_LIFT * Math.sin(Math.PI * step.through) : 0;
  }
  return gait === "inch" ? inchStretch(id, now) : 0;
};

export const gaitTilt = (kind: MonsterKind, id: number, now: number) => {
  const gait = MONSTERS[kind].gait;
  if (gait === "scuttle") {
    const phase = gaitPhase(SCUTTLE_MS, id, now);
    return phase < SCUTTLE_ON ? SCUTTLE_ROCK * Math.sin((2 * Math.PI * phase) / SCUTTLE_ON) : 0;
  }
  if (gait === "wiggle") return WIGGLE_SWAY * Math.sin(2 * Math.PI * gaitPhase(WIGGLE_MS, id, now));
  if (gait === "flutter") return FLUTTER_ROCK * Math.sin(2 * Math.PI * gaitPhase(FLUTTER_MS * 2, id, now));
  // A march: tick, tock, one side then the other each step.
  if (gait === "march") return MARCH_ROCK * Math.sign(Math.sin(2 * Math.PI * gaitPhase(MARCH_MS * 2, id, now)));
  if (gait === "waddle") {
    const phase = gaitPhase(WADDLE_MS, id, now);
    return phase < WADDLE_ON ? WADDLE_ROCK * Math.sin((3 * Math.PI * phase) / WADDLE_ON) : 0;
  }
  if (gait === "rock") return ROCK_TILT * Math.sin(2 * Math.PI * gaitPhase(ROCK_MS, id, now));
  if (gait === "clatter") {
    const phase = gaitPhase(CLATTER_MS, id, now);
    return phase < CLATTER_ON ? CLATTER_RATTLE * Math.sin((CLATTER_HOPS * Math.PI * phase) / CLATTER_ON) : 0;
  }
  if (gait === "toddle") return TODDLE_LEAN * Math.sin(2 * Math.PI * gaitPhase(TODDLE_MS, id, now));
  if (gait === "patter") {
    const phase = gaitPhase(PATTER_MS, id, now);
    return phase < PATTER_ON ? PATTER_SHAKE * Math.sin((2 * PATTER_STEPS * Math.PI * phase) / PATTER_ON) : 0;
  }
  if (gait === "gust") {
    const phase = gaitPhase(GUST_MS, id, now);
    return phase < GUST_ON ? -GUST_LEAN * Math.sin((Math.PI * phase) / GUST_ON) : 0;
  }
  if (gait === "tumble") {
    const phase = gaitPhase(TUMBLE_MS, id, now);
    return phase < TUMBLE_ON ? TUMBLE_TIP * Math.sin((Math.PI * phase) / TUMBLE_ON) : 0;
  }
  if (gait === "spring") {
    const phase = gaitPhase(SPRING_MS, id, now);
    return phase < SPRING_AIR ? -SPRING_RISE * Math.sin((Math.PI * phase) / SPRING_AIR) : 0;
  }
  if (gait === "twirl") {
    const phase = gaitPhase(TWIRL_MS, id, now);
    return phase < TWIRL_ON ? 0 : TWIRL_WOBBLE * Math.sin((4 * Math.PI * (phase - TWIRL_ON)) / (1 - TWIRL_ON)) * ((1 - phase) / (1 - TWIRL_ON));
  }
  if (gait === "pogo") {
    const jump = (gaitPhase(POGO_MS, id, now) - POGO_JUMP.from) / (POGO_JUMP.to - POGO_JUMP.from);
    return jump >= 0 && jump < 1 ? POGO_JUMP.tip * Math.sin(Math.PI * jump) : 0;
  }
  if (gait === "slide") {
    const phase = gaitPhase(SLIDE_MS, id, now);
    if (phase < SLIDE_WADDLE) return SLIDE_ROCK * Math.sin((4 * Math.PI * phase) / SLIDE_WADDLE);
    if (phase < SLIDE_FLOP) return SLIDE_BELLY * Math.sin((Math.PI / 2) * ((phase - SLIDE_WADDLE) / (SLIDE_FLOP - SLIDE_WADDLE)));
    return phase < SLIDE_RISE ? SLIDE_BELLY : SLIDE_BELLY * Math.cos((Math.PI / 2) * ((phase - SLIDE_RISE) / (1 - SLIDE_RISE)));
  }
  if (gait === "heave") {
    const phase = gaitPhase(HEAVE_MS, id, now);
    if (phase < HEAVE_BACK) return -HEAVE_LEAN * Math.sin((Math.PI / 2) * (phase / HEAVE_BACK));
    if (phase < HEAVE_ON) return -HEAVE_LEAN + ((HEAVE_LEAN + HEAVE_TIP) * (1 - Math.cos((Math.PI * (phase - HEAVE_BACK)) / (HEAVE_ON - HEAVE_BACK)))) / 2;
    const settle = (phase - HEAVE_ON) / (1 - HEAVE_ON);
    return HEAVE_TIP * Math.cos(2.5 * Math.PI * settle) * (1 - settle);
  }
  if (gait === "bristle") {
    const phase = gaitPhase(BRISTLE_MS, id, now);
    const step = stepAt(BRISTLE_STEPS, phase);
    if (step) return (step.index === 0 ? 1 : -1) * BRISTLE_LEAN * Math.sin(Math.PI * step.through);
    const shake = (phase - BRISTLE_SHAKE.from) / (BRISTLE_SHAKE.to - BRISTLE_SHAKE.from);
    return shake >= 0 && shake < 1 ? BRISTLE_SHAKE.tilt * Math.sin(2 * Math.PI * BRISTLE_SHAKE.shakes * shake) * (1 - shake) : 0;
  }
  if (gait === "lollop") {
    const run = gaitPhase(LOLLOP_MS, id, now) / LOLLOP_ON;
    return run < 1 ? LOLLOP_LEAN * Math.sin(Math.PI * run) + LOLLOP_ROLL * Math.sin(2 * LOLLOP_BOUNDS * Math.PI * run) : 0;
  }
  if (gait === "totter") {
    const phase = gaitPhase(TOTTER_MS, id, now);
    const step = stepAt(TOTTER_STEPS, phase);
    if (step) return TOTTER_TIP * Math.sin(Math.PI * step.through);
    const [[, firstEnd], [secondStart, secondEnd]] = TOTTER_STEPS;
    if (phase >= firstEnd && phase < secondStart) return -TOTTER_BACK * Math.sin((Math.PI * (phase - firstEnd)) / (secondStart - firstEnd));
    const settle = (phase - secondEnd) / (1 - secondEnd);
    return settle >= 0 ? -TOTTER_SETTLE * Math.sin(3 * Math.PI * settle) * (1 - settle) : 0;
  }
  if (gait === "drift") {
    const run = gaitPhase(DRIFT_MS, id, now) / DRIFT_ON;
    return run < 1 ? DRIFT_ROLL * Math.sin(Math.PI * run) : 0;
  }
  if (gait === "bob") {
    const run = gaitPhase(BOB_MS, id, now) / BOB_ON;
    return run < 1 ? BOB_SWAY * Math.sin(2 * Math.PI * run) : 0;
  }
  if (gait === "plod") {
    const phase = gaitPhase(PLOD_MS, id, now);
    if (phase < PLOD_ON) return -PLOD_LEAN * Math.sin(Math.PI * (phase / PLOD_ON) ** 2);
    const shudder = (phase - PLOD_ON) / (PLOD_SHUDDER.to - PLOD_ON);
    return shudder < 1 ? PLOD_SHUDDER.tilt * Math.sin(2 * Math.PI * PLOD_SHUDDER.shakes * shudder) * (1 - shudder) : 0;
  }
  if (gait === "trundle") {
    const run = gaitPhase(TRUNDLE_MS, id, now) / TRUNDLE_ON;
    return run < 1 ? TRUNDLE_ROCK * Math.sin(TRUNDLE_STEPS * Math.PI * run) : 0;
  }
  if (gait === "whirl") return WHIRL_SWAY * Math.sin(2 * Math.PI * gaitPhase(WHIRL_MS, id, now));
  if (gait === "creep") {
    const step = stepAt(CREEP_STEPS, gaitPhase(CREEP_MS, id, now));
    return step ? CREEP_JOLT * Math.sin(Math.PI * step.through) : 0;
  }
  if (gait === "strut") {
    const step = stepAt(STRUT_STEPS, gaitPhase(STRUT_MS, id, now));
    return step ? STRUT_NOD * Math.sin(2 * Math.PI * step.through) : 0;
  }
  if (gait === "slosh") {
    const phase = gaitPhase(SLOSH_MS, id, now);
    if (phase < SLOSH_ON) return SLOSH_WOBBLE * Math.sin((4 * Math.PI * phase) / SLOSH_ON);
    const stop = (phase - SLOSH_ON) / (SLOSH_STOP.to - SLOSH_ON);
    return stop < 1 ? SLOSH_STOP.tip * Math.sin(2 * Math.PI * SLOSH_STOP.rocks * stop) * (1 - stop) : 0;
  }
  if (gait === "pulse") return PULSE_LEAN * Math.cos(2 * Math.PI * gaitPhase(PULSE_MS, id, now));
  if (gait === "skitter") {
    const step = stepAt(SKITTER_STEPS, gaitPhase(SKITTER_MS, id, now));
    return step ? SKITTER_LEAN * Math.sin(Math.PI * step.through) : 0;
  }
  if (gait === "flap") {
    const step = stepAt(FLAP_STEPS, gaitPhase(FLAP_MS, id, now));
    return step ? FLAP_LEAN * Math.sin(2 * Math.PI * step.through) : 0;
  }
  if (gait === "sidewind") return SIDEWIND_SWAY * Math.sin(2 * Math.PI * gaitPhase(SIDEWIND_MS, id, now));
  if (gait === "wheeze") return WHEEZE_SWAY * Math.sin(2 * Math.PI * gaitPhase(WHEEZE_MS, id, now));
  if (gait === "rattle") {
    const phase = gaitPhase(RATTLE_MS, id, now);
    const step = stepAt(RATTLE_STEPS, phase);
    if (step) return (step.index === 0 ? 1 : -1) * RATTLE_LEAN * Math.sin(Math.PI * step.through);
    const shake = (phase - RATTLE_SHAKE.from) / (RATTLE_SHAKE.to - RATTLE_SHAKE.from);
    return shake >= 0 && shake < 1 ? RATTLE_SHAKE.tilt * Math.sin(2 * Math.PI * RATTLE_SHAKE.shakes * shake) * (1 - shake) : 0;
  }
  if (gait === "lope") {
    const step = stepAt(LOPE_STEPS, gaitPhase(LOPE_MS, id, now));
    return step ? LOPE_LEAN * Math.sin(Math.PI * step.through) : 0;
  }
  if (gait === "pounce") {
    const step = stepAt(POUNCE_STEPS, gaitPhase(POUNCE_MS, id, now));
    return step ? POUNCE_LEAN * Math.sin(Math.PI * step.through) : 0;
  }
  if (gait === "dig") {
    const step = stepAt(DIG_STEPS, gaitPhase(DIG_MS, id, now));
    return step ? (step.index % 2 === 0 ? 1 : -1) * DIG_WOBBLE * Math.sin(Math.PI * step.through) : 0;
  }
  if (gait === "sniff") {
    const phase = gaitPhase(SNIFF_MS, id, now);
    return phase < SNIFF_WALK ? 0 : SNIFF_DIP * Math.sin((Math.PI * (phase - SNIFF_WALK)) / (1 - SNIFF_WALK));
  }
  if (gait === "flop") {
    const step = stepAt(FLOP_STEPS, gaitPhase(FLOP_MS, id, now));
    return step ? FLOP_LEAN * Math.sin(Math.PI * step.through) : 0;
  }
  if (gait === "stalk") {
    const phase = gaitPhase(STALK_MS, id, now);
    return phase < STALK_CREEP ? 0 : STALK_LEAN * Math.sin((Math.PI * (phase - STALK_CREEP)) / (1 - STALK_CREEP));
  }
  if (gait === "ooze") return OOZE_LEAN * Math.sin(2 * Math.PI * gaitPhase(OOZE_MS, id, now));
  if (gait === "sneak") {
    const phase = gaitPhase(SNEAK_MS, id, now);
    const resting = SNEAK_STEPS[SNEAK_STEPS.length - 1][1];
    return phase < resting ? 0 : SNEAK_LOOK * Math.sin((2 * Math.PI * (phase - resting)) / (1 - resting));
  }
  if (gait === "ripple") return RIPPLE_SWAY * Math.sin(4 * Math.PI * gaitPhase(RIPPLE_MS, id, now));
  if (gait === "skate") return SKATE_LEAN * Math.sin(2 * Math.PI * gaitPhase(SKATE_MS, id, now));
  if (gait === "sidle") {
    const step = stepAt(SIDLE_STEPS, gaitPhase(SIDLE_MS, id, now));
    return step ? SIDLE_ROCK * Math.sin(2 * Math.PI * step.through) : 0;
  }
  if (gait === "swim") return SWIM_SWISH * Math.sin(2 * Math.PI * gaitPhase(SWIM_MS, id, now));
  if (gait === "flick") {
    const phase = gaitPhase(FLICK_MS, id, now);
    const resting = FLICK_STEPS[FLICK_STEPS.length - 1][1];
    return phase < resting ? 0 : FLICK_TAIL * Math.sin((4 * Math.PI * (phase - resting)) / (1 - resting));
  }
  if (gait === "shuffle") return SHUFFLE_ROCK * Math.sin(2 * Math.PI * gaitPhase(SHUFFLE_MS, id, now));
  if (gait === "peck") {
    const phase = gaitPhase(PECK_MS, id, now);
    return phase < PECK_WALK ? 0 : PECK_DIP * Math.sin((Math.PI * (phase - PECK_WALK)) / (1 - PECK_WALK));
  }
  if (gait === "trudge") {
    const step = stepAt(TRUDGE_STEPS, gaitPhase(TRUDGE_MS, id, now));
    return step ? TRUDGE_ROCK * Math.sin(2 * Math.PI * step.through) : 0;
  }
  if (gait === "sway") {
    const phase = gaitPhase(SWAY_MS, id, now);
    return phase < SWAY_GLIDE ? SWAY_TILT * Math.sin((4 * Math.PI * phase) / SWAY_GLIDE) : 0;
  }
  if (gait === "scurry") {
    const phase = gaitPhase(SCURRY_MS, id, now);
    const last = SCURRY_DASHES.at(-1)?.[1] ?? 0;
    return phase >= last ? SCURRY_SNIFF * Math.sin((2 * Math.PI * 4 * (phase - last)) / (1 - last)) : 0;
  }
  return 0;
};

export const facesCamera = (kind: MonsterKind) => MONSTERS[kind].gait === "scuttle";
export const pulseRise = (lift: number) => {
  "worklet";
  return (lift - PULSE_HOVER) / PULSE_RISE;
};
export const tiltsForward = (gait: string) => {
  "worklet";
  return gait === "tumble" || gait === "spring" || gait === "pogo" || gait === "slide" || gait === "heave" || gait === "lollop" || gait === "totter" || gait === "drift" || gait === "creep" || gait === "plod" || gait === "strut" || gait === "slosh" || gait === "pulse" || gait === "skitter" || gait === "flap" || gait === "lope" || gait === "pounce" || gait === "sniff" || gait === "flop" || gait === "stalk" || gait === "ooze" || gait === "peck";
};

export const SPOILS: Record<SpoilId, { name: string }> = {
  "green-snail-shell": { name: "Green snail shell" },
  "sprout-leaf": { name: "Sprout leaf" },
  "blue-snail-shell": { name: "Blue snail shell" },
  "spotted-wing": { name: "Spotted wing" },
  "red-snail-shell": { name: "Red snail shell" },
  "hedgehog-quill": { name: "Hedgehog quill" },
  "tree-branch": { name: "Tree branch" },
  "autumn-leaf": { name: "Autumn leaf" },
  "mushroom-cap": { name: "Mushroom cap" },
  "pine-nut": { name: "Pine nut" },
  "slime-gel": { name: "Slime gel" },
  "mushroom-horn": { name: "Mushroom horn" },
  "blue-slime-gel": { name: "Blue slime gel" },
  banana: { name: "Banana" },
  "snake-skin": { name: "Snake skin" },
  "lily-pad": { name: "Lily pad" },
  "crab-claw": { name: "Crab claw" },
  truffle: { name: "Truffle" },
  "pink-ribbon": { name: "Pink ribbon" },
  "lobster-tail": { name: "Lobster tail" },
  antler: { name: "Antler" },
  "boar-tusk": { name: "Boar tusk" },
  "hawk-feather": { name: "Hawk feather" },
  "bull-horn": { name: "Bull horn" },
  "thistle-burr": { name: "Thistle burr" },
  oatcake: { name: "Oatcake" },
  "mossy-pebble": { name: "Mossy pebble" },
  "dry-twig": { name: "Dry twig" },
  "glow-spores": { name: "Glow spores" },
  "cactus-fruit": { name: "Cactus fruit" },
  amethyst: { name: "Amethyst" },
  "desert-glass": { name: "Desert glass" },
  "cave-pearl": { name: "Cave pearl" },
  "grey-feather": { name: "Grey feather" },
  "mop-head": { name: "Mop head" },
  "jelly-tendril": { name: "Jelly tendril" },
  "bat-wing": { name: "Bat wing" },
  "old-bone": { name: "Old bone" },
  "linen-wrap": { name: "Linen wrap" },
  "golem-core": { name: "Golem core" },
  "scarab-shell": { name: "Scarab shell" },
  "stone-horn": { name: "Stone horn" },
  "asp-fang": { name: "Asp fang" },
  "pipe-reed": { name: "Pipe reed" },
  "painted-shard": { name: "Painted shard" },
  "gold-collar": { name: "Gold collar" },
  "frost-tuft": { name: "Frost tuft" },
  "antlion-jaw": { name: "Antlion jaw" },
  "pangolin-scale": { name: "Pangolin scale" },
  "toad-spawn": { name: "Toad spawn" },
  "wool-ball": { name: "Wool ball" },
  edelweiss: { name: "Edelweiss" },
  "wing-case": { name: "Wing case" },
  "cave-moss": { name: "Cave moss" },
  "bottle-cap": { name: "Bottle cap" },
  "rain-pearl": { name: "Rain pearl" },
  "frost-shell": { name: "Frost shell" },
  "rusty-bolt": { name: "Rusty bolt" },
  "koi-scale": { name: "Koi scale" },
  acorn: { name: "Acorn" },
  "faience-bead": { name: "Faience bead" },
  "white-feather": { name: "White feather" },
  "yak-wool": { name: "Yak wool" },
  "goat-horn": { name: "Goat horn" },
  "wolf-pelt": { name: "Wolf pelt" },
  "eagle-talon": { name: "Eagle talon" },
  "frozen-fish": { name: "Frozen fish" },
  "carrot-nose": { name: "Carrot nose" },
  "yeti-fur": { name: "Yeti fur" },
  "scorpion-stinger": { name: "Scorpion stinger" },
  "worm-tooth": { name: "Worm tooth" },
  "glow-sac": { name: "Glow sac" },
  "mole-claw": { name: "Mole claw" },
  "newt-tail": { name: "Newt tail" },
  "crystal-shard": { name: "Crystal shard" },
  "bug-plate": { name: "Bug plate" },
  "wisp-ember": { name: "Wisp ember" },
  "spider-silk": { name: "Spider silk" },
  "chewed-ticket": { name: "Chewed ticket" },
  "moth-dust": { name: "Moth dust" },
  "eel-fin": { name: "Eel fin" },
  "cricket-wing": { name: "Cricket wing" },
  "rusty-segment": { name: "Rusty segment" },
  "odd-boot": { name: "Odd boot" },
  "brass-cog": { name: "Brass cog" },
  "spark-coil": { name: "Spark coil" },
  "cloud-wool": { name: "Cloud wool" },
  "silver-fin": { name: "Silver fin" },
  "bottled-thunder": { name: "Bottled thunder" },
  "engine-whistle": { name: "Engine whistle" },
  "vulture-talon": { name: "Vulture talon" },
  "blossom-tuft": { name: "Blossom tuft" },
  "kite-ribbon": { name: "Kite ribbon" },
  "lantern-wick": { name: "Lantern wick" },
  "drum-skin": { name: "Drum skin" },
  "oiled-paper": { name: "Oiled paper" },
  "roof-tile": { name: "Roof tile" },
  "rice-dumpling": { name: "Rice dumplings" },
  "petal-blade": { name: "Petal blade" },
};
export const SPOIL_NAMES = Object.fromEntries(Object.entries(SPOILS).map(([id, spoil]) => [id, spoil.name])) as Record<SpoilId, string>;
export const isSpoilId = (id: string): id is SpoilId => Object.hasOwn(SPOILS, id);
const PLAINS_REGIONS = ["plains", "forest", "beach", "highlands", "ruins", "mountains", "desert", "terraces"] as const;
type PlainsRegion = (typeof PLAINS_REGIONS)[number];
const regionOf = (map: PlainsMap): PlainsRegion => PLAINS_REGIONS.find((region) => map.startsWith(region)) ?? "plains";
/** Whether the phone draws grass tufts, flowers and butterflies on a map: not on The Desert's sand, nor The Metro's tiles, nor The Cloudtop. */
export const hasMeadow = (map: PlainsMap) => regionOf(map) !== "desert" && map !== "cavecamp" && !map.startsWith("metro") && !isCloudtop(map) && !isDungeon(map);
export const hasFence = (map: PlainsMap) => map !== "cavecamp" && !map.startsWith("metro") && !isCloudtop(map) && !isDungeon(map);
/** Whether birds fly over a map: not over The Metro, under ground. (The Caverns have none as they are dark.) */
export const hasSky = (map: PlainsMap) => map !== "cavecamp" && !map.startsWith("metro") && !isDungeon(map);
/**
 * What a spoil sells for, from the level band of the maps its monster lives on (Daniel, 10 Dec 2026: "everything up
 * to lvl 30 area should be 1 coin drops and from lvl 30 to 60 it should be 2 coins"). A map counts by the first level
 * of its band, as its label reads: The Ruins 2 (Lv. 27-31) pays 1, The Ruins 3 (Lv. 31-35) pays 2. A spoil whose
 * monster lives on maps either side (the mummy's linen wrap) sells at the higher price.
 */
const SPOIL_PRICE_FROM_LEVEL = 30;
/** The kind that lives in a map's drain grates (`MapSpec.drains`). */
const DRAIN_KIND: MonsterKind = "drain-eel";
/**
 * Every regular kind a map holds: its listed monsters and, on a map with drain grates, their eels, which the list leaves
 * out (they never count towards its monster numbers). Spoil prices, a claim's EXP ceiling and its kills by kind read this,
 * so an eel's fin and EXP count like the rest (Fable on #975).
 */
const kindsOn = (map: PlainsMap): readonly MonsterKind[] => (PLAINS[map].drains?.length ? [...PLAINS[map].monsters, DRAIN_KIND] : PLAINS[map].monsters);
const LIVED_HERE: Partial<Record<PlainsMap, readonly MonsterKind[]>> = {
  plains3: ["red-snail"],
  highlands3: ["hawk"],
  ruins2: ["skeleton"],
  ruins3: ["mummy"],
  mountains2: ["wolf"],
  mountains3: ["eagle"],
  desert3: ["sand-worm"],
  caverns2: ["glow-worm"],
  caverns3: ["pale-newt"],
  caverns4: ["boulder-bug"],
  metro2: ["tunnel-rat"],
  metro4: ["rust-centipede"],
};
const livedHere = (map: PlainsMap): readonly MonsterKind[] => LIVED_HERE[map] ?? [];
/**
 * `kindsOn` and the map's boss: every kind a kill there can be. A claim's kills by kind and spoil prices read this, so a
 * spoil only a boss drops (the Engine whistle) prices with its map (Fable on #985).
 */
export const mapMonsterKinds = (map: PlainsMap): readonly MonsterKind[] => {
  if (isDungeonPlace(map)) return dungeonKinds(map);
  const big = PLAINS[map].boss?.kind ?? miniOn(map);
  return big ? [...kindsOn(map), big] : kindsOn(map);
};
/** The map's mini boss, if it has one: every map with monsters has either this or a final boss. */
export const miniOn = (map: PlainsMap): MiniKind | undefined => MINI_ON.get(map);
const spoilPriceOn = (map: PlainsMap) => (PLAINS[map].recommended[0] < SPOIL_PRICE_FROM_LEVEL ? 1 : 2);
export const spoilPrice = (id: SpoilId) => Math.max(1, ...PLAINS_MAPS.filter((map) => !PLAINS[map].dungeon && mapMonsterKinds(map).some((kind) => MONSTERS[kind].spoil.id === id)).map(spoilPriceOn));

type Spot = { x: number; z: number };
/** `side`: which side of the map it is on, for where you arrive. None on the first layout, whose gates are in its corners. */
type Portal = Spot & { to: "garden" | PlainsMap; title: string; side?: GateSide };
export type Signpost = Spot & { quests: PlainsMap };

/**
 * `drops`: the armour it can drop. `weaponLevel`: it can drop the killer's class weapon of that level as well, a
 * third of the time (Daniel, 9 Dec, Q12: "or the killer's weapon"). `at`: where it wakes; anywhere, without one.
 * `keep`: the ground it won't leave, however far whoever it chases goes.
 */
type BossSpec = {
  kind: MonsterKind;
  banner: string;
  drops: readonly GearId[];
  dropChance: number;
  weaponLevel?: number;
  at?: Spot;
  keep?: MapBox;
  doorGap?: number;
  door?: GateSide;
  hall?: MapBox;
  /** A piece of its own, on a roll of its own to the top damage dealer, beside `drops` (the Crystal Spider's Crystal helmet). */
  prize?: { item: GearId; chance: number };
};

type MapSpec = {
  title: string;
  layout: MapLayout;
  recommended: readonly [number, number | null];
  monsters: readonly MonsterKind[];
  start: Spot;
  portals: readonly Portal[];
  signpost?: Signpost;
  maxKillsPerMinute: number;
  boss?: BossSpec;
  trees: readonly FieldTree[];
  firstQuestExp?: number;
  alone?: number;
  shut?: ShutGate;
  /** Deep snow (The Mountains): walking through it is slower; the packed road between the gates is clear of it. */
  snow?: readonly SnowPatch[];
  /** Streams (The Terraces): open ground that carries you downhill, towards the bottom of the map. */
  streams?: readonly Stream[];
  trodden?: readonly (Spot & { rx: number; rz: number })[];
  /** How many snowflakes fall over the screen (drawn only; Daniel, 9 Dec 5:31pm: light in The Mountains 1, thicker in 3). */
  snowfall?: number;
  keeper?: Spot;
  /** A dark map (The Caverns): its crystals and the daylight at its mouth. */
  cave?: CaveSpec;
  /** The Metro's lines: walkable ground a train runs along now and then, edge to edge (docs/plains/plans/metro.md, "Trains"). */
  tracks?: readonly Track[];
  /** The Metro's drain grates, where drain eels live, one to each (docs/plains/plans/metro.md, "Monsters"). */
  drains?: readonly Spot[];
  /**
   * The Metro 2's platform lamps, always lit: lamp moths flutter in loops round them (docs/plains/plans/metro.md,
   * "Monsters"). Where `scripts/plains-light.mjs` ("junction") pools their light.
   */
  lamps?: readonly Spot[];
  /** The Metro 3's sidings: rails no train runs on, where carriages stand. Drawn in the field; the rust centipede runs fast on them. */
  sidings?: readonly Track[];
  /** The Metro 4's rails for the Runaway Engine: its loop, spurs and levers (`EngineRails`). */
  engine?: EngineRails;
  dungeon?: DungeonGround;
};

/**
 * A crystal (docs/plains/plans/caverns.md, "Crystals"): solid like a trunk, and any hit lights it for everyone on the
 * map for `CRYSTAL_LIT_MS`, a hit while lit starting the time again. Nothing else: no damage, healing or EXP.
 */
type Crystal = Spot & { id: string };
type CaveSpec = { crystals: readonly Crystal[]; daylight?: Spot & { reach: number }; glow?: Spot & { reach: number } };
export const CRYSTAL_LIT_MS = 20_000;
/**
 * How far each light reaches, in units ("Picked", 5): your own, a lit crystal's and a beaten glow-worm's puddle, which
 * lasts `PUDDLE_MS`. The phone draws them (caveLight.ts); the room reads them to lock only onto what you can see.
 */
export const CAVE_REACH = { own: 3.5, crystal: 4.5, puddle: 2.5, helmet: 4.5 } as const;
/** What the Crystal Spider's lights out leaves of everyone's own light, for LightsOutSpec.dimMs. */
export const DIMMED_SHARE = 0.5;
/**
 * How far someone's own light reaches against CAVE_REACH.own: further in a Crystal helmet ("Picked", 7: 4.5 units),
 * halved while the Crystal Spider's lights out lasts. The phone scales the setting's reach by it.
 */
export const ownLightShare = (f: { gear?: { helmet: GearId | null }; dimmedUntil?: number }, now: number) =>
  (f.gear?.helmet === "crystal-helmet" ? CAVE_REACH.helmet / CAVE_REACH.own : 1) * (f.dimmedUntil !== undefined && now < f.dimmedUntil ? DIMMED_SHARE : 1);
export const PUDDLE_MS = 8000;
export const caveOf = (map: PlainsMap) => PLAINS[map].cave;

const CAVERNS_1 = drawnLayout({
  round: 5,
  w: 31,
  d: 17,
  crowd: 1.05,
  outline: [[0, 7.4], [1.2, 5], [3.4, 3.2], [6, 2.8], [8.2, 4], [9.3, 6.4], [10.6, 8.4], [12.8, 9.2], [15, 8.4], [16.2, 6], [17.1, 3.5], [18.7, 1.6], [21, 0], [25, 0], [27.2, 1.1], [29, 2.8], [30, 4.6], [31, 5.6], [31, 9.4], [30.2, 11.4], [29.2, 13.6], [27.2, 14.6], [25.2, 13.6], [24, 11.4], [22.2, 10], [20.2, 10.4], [18.8, 12.2], [17.6, 14.6], [15, 16.2], [11.6, 16.9], [7.6, 16.8], [3.8, 15.8], [1.6, 13.8], [0.6, 12.2], [0, 11.6]],
});
const CAVERNS_2 = drawnLayout({
  round: 4,
  w: 35,
  d: 21,
  crowd: 1.1,
  outline: [[0, 4.9], [1.2, 4.1], [1.9, 3.2], [3.6, 2.7], [5.2, 2.1], [6.7, 2.6], [8, 3.4], [9.4, 3.5], [10.4, 3.1], [11.3, 3.1], [12.5, 3.6], [13.8, 3.5], [14.7, 2.3], [15.1, 1.1], [15.5, 0], [19.2, 0], [19.7, 1.6], [20.1, 3.4], [20.6, 5], [20.4, 7.2], [21.1, 8.5], [22.7, 9.2], [24, 9.9], [25.4, 9.8], [26.4, 9], [26.9, 7.2], [27.7, 5], [29.3, 3], [31, 2.5], [33.6, 2.7], [35, 3.1], [35, 7.6], [34.3, 9.8], [33.6, 12.4], [34.2, 15.4], [33, 18.4], [30.2, 20], [26.8, 19.9], [23.6, 19], [20.4, 20], [17.2, 19.8], [15, 17.6], [14.2, 14.6], [13.2, 12], [11.2, 11.1], [9.4, 12.4], [8.6, 15.4], [7.6, 18.4], [5.2, 20.1], [2.6, 19.2], [0.9, 16.4], [1.3, 13], [0.7, 10.6], [0, 8.8]],
});
const CAVERNS_3 = drawnLayout({
  round: 2,
  w: 31,
  d: 21.8,
  crowd: 1.08,
  outline: [[0, 8.4], [1, 7.4], [1.5, 5.6], [2.5, 4.1], [4.5, 3.2], [7.1, 2.9], [8.7, 3], [10.3, 2], [12, 0.8], [13.4, 0.5], [15, 0], [19, 0], [20.4, 0.4], [21.9, 1.1], [23.8, 1.4], [26, 1.6], [27.4, 3], [28.5, 4.9], [29.5, 6.7], [31, 8.6], [31, 13.2], [30.1, 14], [29.2, 15.1], [28.9, 16.7], [27.3, 18.5], [25.9, 18.9], [25.1, 18.7], [23.7, 18.7], [22.3, 19.2], [20.7, 20.3], [18.6, 21.1], [16.7, 21.8], [9.7, 21.8], [8.1, 20.9], [6, 20], [4.6, 19], [3, 17], [2.1, 14.8], [0.7, 13.8], [0, 13.1]],
  curves: [[[9.9, 9.8], [10.7, 8.2], [11.7, 7.3], [12.9, 6.4], [14.5, 5.7], [16.6, 5.2], [18.8, 5.4], [20.2, 6.2], [21.3, 8.1], [21.8, 10.6], [21.6, 12.9], [20.4, 14.2], [18.9, 15.3], [16.8, 16.4], [15, 16.8], [13.9, 16.3], [14.1, 15.4], [15.1, 14.3], [16.8, 13.8], [18.3, 12.7], [19, 11.3], [18.8, 10], [17.9, 9.1], [16.6, 8.5], [14.8, 8.8], [13, 9.4], [11.7, 9.9], [10.5, 10.1]]],
});
const CAVERNS_4 = drawnLayout({
  round: 3,
  w: 34,
  d: 20,
  crowd: 1.14,
  outline: [[1.2, 6.6], [1.7, 4.6], [3, 3.1], [5, 2.2], [6.2, 1.6], [7.8, 2.2], [10, 2.7], [12.4, 2.2], [14.8, 1], [18, 0.4], [21.6, 0.6], [24.6, 0], [28.2, 0.3], [31.2, 1.8], [32.6, 4.6], [33, 6.8], [34, 8.2], [34, 11.8], [33, 13.2], [33.2, 16], [31.6, 18.6], [28.8, 19.2], [26.4, 17.6], [25.8, 14.6], [25.8, 11.6], [24, 9.4], [21.4, 9], [19.6, 10.4], [19.2, 13], [18.4, 16], [16, 18.4], [13, 19.3], [10, 19.6], [7, 19.3], [4, 18.4], [1.6, 16], [0.6, 13], [0.6, 9.6]],
});
const CAVE_CAMP = drawnLayout({
  round: 2,
  w: 28,
  d: 18,
  outline: [[0, 7.5], [1.5, 7.2], [2, 6.3], [1.5, 4.8], [1.6, 3.4], [2.4, 1.6], [3.2, 0], [7.4, 0], [9.1, 2], [10.4, 4.9], [12.2, 7.2], [14.2, 7.9], [16.2, 7.2], [17.8, 5], [18.9, 2.2], [20.6, 0], [25, 0], [25.6, 1.3], [26.3, 3], [27.1, 4.8], [26.9, 6.2], [27.3, 7.1], [28, 7.4], [28, 11.2], [27.2, 13.8], [25.6, 15.9], [22.8, 16.9], [20, 16.6], [17.4, 17.2], [14, 17.8], [10.6, 17.2], [8, 16.6], [5.2, 16.9], [2.4, 15.9], [0.8, 13.8], [0, 11.2]],
});
/**
 * A line of The Metro (docs/plains/plans/metro.md, "Trains"): walkable ground, `along` x (west to east) or z, edge to
 * edge of its map, `TRACK_WIDTH` across. A train runs along it now and then, its lane the whole box.
 */
export type Track = MapBox & { along: "x" | "z" };
export const TRACK_WIDTH = 2.5;
/** A line across a drawn map from west to east, its north edge `z` units down from the top, as layouts.mjs gives it. */
const trackAcross = (drawn: { at: (x: number, z: number) => Spot; layout: MapLayout }, z: number): Track => {
  const { minX, maxX } = drawn.layout.art;
  return { along: "x", minX, maxX, minZ: drawn.at(0, z).z, maxZ: drawn.at(0, z + TRACK_WIDTH).z };
};

/** A line across a drawn map from north to south, its west edge `x` units in from the left, as layouts.mjs gives it. */
const trackDown = (drawn: { at: (x: number, z: number) => Spot; layout: MapLayout }, x: number): Track => {
  const { minZ, maxZ } = drawn.layout.art;
  return { along: "z", minX: drawn.at(x, 0).x, maxX: drawn.at(x + TRACK_WIDTH, 0).x, minZ, maxZ };
};

/**
 * The Runaway Engine's rails (docs/plains/plans/metro.md, "The Runaway Engine"). `loop`: the corners of the middle of
 * its track, clockwise from the north-west, which it laps and stops at. `lanes`: the loop's four sides as walkable
 * bands, north, east, south, west. `spurs`: each from a junction on the loop's middle to a buffer stop, along its own
 * band. `levers`: each sets the points of one spur.
 */
export type Spur = { junction: Spot; buffer: Spot; track: Track };
export type EngineLever = Spot & { spur: number };
/** `concourse`: the ground east of the barrier, where you arrive and the signpost stands. No coal lands on anyone in it (Fable on #985). */
export type EngineRails = { loop: readonly Spot[]; lanes: readonly Track[]; spurs: readonly Spur[]; levers: readonly EngineLever[]; concourse: Box };
type Box = { minX: number; maxX: number; minZ: number; maxZ: number };
const inBox = (box: Box, p: Spot) => p.x >= box.minX && p.x <= box.maxX && p.z >= box.minZ && p.z <= box.maxZ;

/** A loop of track round a box of a drawn map (`x`, `z`, `w`, `d` as layouts.mjs gives it), its rails TRACK_WIDTH wide inside the box's edge. */
const loopRails = (drawn: { at: (x: number, z: number) => Spot }, box: { x: number; z: number; w: number; d: number }) => {
  const half = TRACK_WIDTH / 2;
  const [west, east, north, south] = [box.x + half, box.x + box.w - half, box.z + half, box.z + box.d - half];
  const loop = [drawn.at(west, north), drawn.at(east, north), drawn.at(east, south), drawn.at(west, south)];
  const from = drawn.at(box.x, box.z);
  const to = drawn.at(box.x + box.w, box.z + box.d);
  const lanes: Track[] = [
    { along: "x", minX: from.x, maxX: to.x, minZ: from.z, maxZ: from.z + TRACK_WIDTH },
    { along: "z", minX: to.x - TRACK_WIDTH, maxX: to.x, minZ: from.z, maxZ: to.z },
    { along: "x", minX: from.x, maxX: to.x, minZ: to.z - TRACK_WIDTH, maxZ: to.z },
    { along: "z", minX: from.x, maxX: from.x + TRACK_WIDTH, minZ: from.z, maxZ: to.z },
  ];
  return { loop, lanes };
};

/**
 * A spur off a loop: its band's near edge `at` (as layouts.mjs gives it), running `dir` from `from` to `to`, its
 * buffer stop at the far end and its junction on the middle of the loop's side it leaves.
 */
const spurRails = (drawn: { at: (x: number, z: number) => Spot }, spur: { dir: "x" | "z"; at: number; from: number; to: number; junction: number }): Spur => {
  const middle = spur.at + TRACK_WIDTH / 2;
  if (spur.dir === "x") {
    const a = drawn.at(spur.from, spur.at);
    const b = drawn.at(spur.to, spur.at + TRACK_WIDTH);
    return { junction: drawn.at(spur.junction, middle), buffer: drawn.at(spur.from + 0.4, middle), track: { along: "x", minX: a.x, maxX: b.x, minZ: a.z, maxZ: b.z } };
  }
  const a = drawn.at(spur.at, spur.from);
  const b = drawn.at(spur.at + TRACK_WIDTH, spur.to);
  return { junction: drawn.at(middle, spur.junction), buffer: drawn.at(middle, spur.from + 0.4), track: { along: "z", minX: a.x, maxX: b.x, minZ: a.z, maxZ: b.z } };
};

const METRO_1 = drawnLayout({
  round: 3,
  w: 31,
  d: 17,
  crowd: 1.05,
  outline: [[0, 6.4], [0.7, 5.2], [0.8, 3.4], [1.9, 1.6], [3.8, 0.4], [6, 0.3], [8, 1.1], [9.1, 2.6], [10.2, 4.3], [11.9, 5.4], [14.2, 5.9], [16.4, 5.4], [17.8, 4], [18.6, 2.2], [20, 0.7], [22, 0], [26.4, 0], [28.6, 0.5], [30.2, 1.2], [31, 1.8], [31, 10.6], [30.2, 11.6], [30.4, 13.4], [29.4, 15.4], [27.6, 16.3], [25.8, 15.6], [24.9, 13.9], [23.9, 12.2], [22, 11.5], [20, 11.9], [18.8, 13.3], [18, 15.2], [16.4, 16.5], [13.6, 17], [7, 17], [4.4, 16.5], [2.4, 15.2], [1.5, 13.4], [0.9, 12], [0, 10.9]],
});
const METRO_2 = drawnLayout({
  round: 3,
  w: 35,
  d: 20.5,
  crowd: 1.01,
  outline: [[0, 4.4], [1.2, 3.4], [1.7, 1.8], [3.4, 0.5], [6, 0.2], [8, 1], [8.9, 2.8], [10, 3.9], [11.5, 3.7], [12.6, 2.2], [13.4, 0.8], [14.6, 0], [20.2, 0], [21.4, 0.9], [22.2, 2.2], [23.8, 3], [25.3, 2.4], [26.4, 0.9], [28.2, 0.2], [31, 0.4], [33, 1.6], [33.9, 3.4], [35, 4.4], [35, 12.4], [33.9, 13.6], [33.2, 15.4], [31.6, 17], [29.6, 18.4], [27, 19.4], [25.2, 18.6], [24.2, 17.2], [22.8, 17.1], [21.8, 18.4], [20.8, 20.5], [14.4, 20.5], [13.3, 19], [12, 17.4], [10.2, 17], [8.8, 18], [7.6, 19.6], [5.2, 20.2], [2.8, 19.3], [1.3, 17.2], [1.5, 14.8], [0.8, 13.2], [0, 12.4]],
});
const METRO_3 = drawnLayout({
  round: 2,
  w: 35,
  d: 20.5,
  crowd: 1.18,
  outline: [[0, 0.8], [1.4, 0], [9, 0], [12.4, 0], [13.9, 0.8], [14.5, 2.6], [14.2, 4.5], [13, 5.1], [11.4, 5.1], [10.5, 5.2], [10.2, 6.3], [10.5, 7.3], [11.6, 7.5], [23.4, 7.5], [24.5, 7.3], [24.8, 6.3], [24.5, 5.2], [23.6, 5.1], [21.8, 5.1], [20.7, 4.6], [20.4, 2.6], [21.1, 0.8], [22.6, 0], [29, 0], [31.6, 0.6], [33.4, 2], [34.2, 4.2], [33.9, 6.4], [35, 8], [35, 12.4], [34.2, 13.4], [34.3, 15], [35, 16], [35, 19.4], [33.6, 20.5], [13.6, 20.5], [12.2, 19], [11.6, 17], [12.2, 15.4], [13, 14.4], [12.7, 13.1], [11.4, 12.9], [7.6, 12.9], [6.1, 13.1], [5.7, 14.2], [6.3, 15.3], [6.6, 17], [5.6, 18.8], [3.4, 19.6], [1.4, 18.4], [0.7, 16], [1, 13.6], [0, 12.4], [0, 8], [0.9, 6.6], [0.8, 5.2], [0, 4.4]],
  curves: [[[20.4, 13], [24, 12.9], [27.8, 13], [28.15, 14.2], [27.8, 15.3], [24, 15.35], [20.4, 15.3], [20.05, 14.2]]],
});

const METRO_4 = drawnLayout({
  round: 4,
  w: 36,
  d: 20.4,
  crowd: 1.1,
  outline: [[0.4, 4], [1, 1.6], [2.8, 0.3], [6, 0], [8.4, 0.8], [10.4, 2.1], [12.4, 2], [13.8, 0.8], [15, 0], [20, 0], [23.6, 0], [25.4, 1.4], [26.6, 3.4], [28, 5.6], [29.2, 6.9], [30.4, 5.8], [31, 3.6], [32.2, 2.2], [33.9, 1.6], [35.3, 2.6], [35.4, 4.8], [36, 6.6], [36, 13.8], [35.3, 15.6], [35.3, 17.6], [33.9, 18.8], [32.2, 18.1], [31, 16.8], [30.4, 15.2], [29.2, 14.1], [27.9, 15.4], [26.8, 17.2], [25.4, 19], [23.2, 20], [20.6, 19.9], [18.6, 18.9], [16.4, 18.5], [14.2, 18.9], [12.2, 20], [9, 20.4], [4.6, 20.2], [2, 19.2], [0.8, 17.4], [0.7, 15.4], [2.2, 14.5], [4, 14.2], [4.3, 13.4], [2.6, 12.9], [0.6, 12.7], [0, 11.8], [0, 9.2], [0.6, 8.3], [2.6, 8.1], [4.3, 7.6], [4, 6.8], [2.2, 6.5], [0.8, 5.8]],
  curves: [[[11.3, 10.5], [11.9, 8.6], [13.8, 7.9], [16.5, 7.7], [19.2, 7.9], [21.1, 8.6], [21.7, 10.5], [21.1, 12.3], [19.2, 13], [16.5, 13.2], [13.8, 13], [11.9, 12.3]]],
});
const METRO_4_LOOP = loopRails(METRO_4, { x: 7.5, z: 4, w: 18, d: 13 });
const METRO_4_RAILS: EngineRails = {
  ...METRO_4_LOOP,
  spurs: [spurRails(METRO_4, { dir: "x", at: 9.25, from: 0.6, to: 7.5, junction: 8.75 }), spurRails(METRO_4, { dir: "z", at: 15.75, from: 0.6, to: 4, junction: 5.25 })],
  levers: [{ ...METRO_4.at(3.6, 4.6), spur: 0 }, { ...METRO_4.at(21.5, 2), spur: 1 }],
  concourse: { minX: METRO_4.at(29.2, 0).x, maxX: METRO_4.at(36, 20.4).x, minZ: METRO_4.at(29.2, 0).z, maxZ: METRO_4.at(36, 20.4).z },
};
/** An oval of deep snow, `rx` across and `rz` up and down from its middle. */
type SnowPatch = Spot & { rx: number; rz: number };
type ShutGate = Spot & { title: string; note: string; closed: string };

const snowPatches = (patches: readonly (readonly [number, number, number, number])[]): SnowPatch[] => patches.map(([x, z, rx, rz]) => ({ x, z, rx, rz }));
/** How fast you walk in deep snow (Daniel, 9 Dec 5:31pm, the orchestrator's "deep snow slows you, packed paths don't"). */
export const DEEP_SNOW_PACE = 0.7;
export const snowPatchAt = (map: PlainsMap, p: Spot) => PLAINS[map].snow?.find((patch) => ((p.x - patch.x) / patch.rx) ** 2 + ((p.z - patch.z) / patch.rz) ** 2 <= 1) ?? null;
export const snowPace = (map: PlainsMap, p: Spot) => (snowPatchAt(map, p) ? DEEP_SNOW_PACE : 1);

/**
 * How fast a stream carries whoever stands in it downhill, in units a second (docs/plains/plans/new-area.md): about a
 * third of a walk, so you can walk up it, and out of its side at any pace.
 */
export const STREAM_PACE = 0.7;
export const STREAM_WIDE = 2.2;
type Stream = readonly Spot[];
export const streamMiddle = (stream: Stream, z: number) => {
  const next = stream.findIndex((bend, i) => i > 0 && z <= bend.z);
  if (next < 0 || z < stream[0].z) return null;
  const [from, to] = [stream[next - 1], stream[next]];
  const along = (z - from.z) / (to.z - from.z);
  return from.x + (to.x - from.x) * along * along * (3 - 2 * along);
};
const SLOW_BANK = 0.4;
const streamAt = (map: PlainsMap, p: Spot, bank = 0) => {
  for (const stream of PLAINS[map].streams ?? []) {
    const middle = streamMiddle(stream, p.z);
    const inside = middle === null ? -1 : STREAM_WIDE / 2 + bank - Math.abs(p.x - middle);
    if (middle !== null && inside >= 0) return { stream, middle, inside };
  }
  return null;
};
/** Whether a tuft or flower can grow at a spot: not in a block, nor in a stream or on its stony banks. */
const BARE_SHORE = 0.8;
export const plantGrows = (map: PlainsMap, p: Spot) => !isBlocked(PLAINS[map].layout, p) && !streamAt(map, p, 0.4) && !PLAINS[map].trodden?.some((yard) => ((p.x - yard.x) / yard.rx) ** 2 + ((p.z - yard.z) / yard.rz) ** 2 < 1) && (regionOf(map) !== "beach" || isClearBy(PLAINS[map].layout, p, BARE_SHORE));
/**
 * Where a stream has carried someone standing at `at` after `dt` seconds, or `at` itself on dry ground. The room and the
 * phone's own prediction both use it, so they agree on every step. Monsters stand firm in the water.
 */
export const streamStep = (map: PlainsMap, at: Spot, dt: number): Spot => {
  const water = streamAt(map, at);
  if (!water) return at;
  const { stream, middle, inside } = water;
  const pace = STREAM_PACE * Math.min(1, Math.min(inside, at.z - stream[0].z) / SLOW_BANK);
  const z = Math.min(at.z + pace * dt, stream[stream.length - 1].z);
  return moveTo(at, { x: at.x + (streamMiddle(stream, z) ?? middle) - middle, z }, map);
};

export type TreeKind = "round" | "autumn" | "pine" | "palm" | "cactus" | "stalagmite" | "blossom" | "lantern";
type FieldTree = Spot & { id: string; kind: TreeKind };
export const TREE_EDGE_CLEAR = 3;
const fieldTrees = (map: PlainsMap, kinds: readonly TreeKind[], spots: readonly (readonly [number, number])[]): FieldTree[] => spots.map(([x, z], i) => ({ id: `${map}-${i}`, kind: kinds[i % kinds.length], x, z }));

const NEAR_GATE = { x: -10.6, z: 7.6 };
const FAR_GATE = { x: 10.6, z: -7.4 };
const BRANCH_GATE = { x: 3.0, z: 7.9 };
export const GATE_SPOTS: readonly Spot[] = [NEAR_GATE, FAR_GATE, BRANCH_GATE];
const MEADOW = drawnLayout({
  round: 1,
  w: 26,
  d: 20,
  outline: [[0, 14.4], [2.2, 13], [5.6, 12.2], [8.4, 10.7], [9.2, 8.3], [7.7, 6], [4.4, 5.25], [1.3, 4.1], [0, 2.4], [2.6, 0], [6, 0], [10.2, 0], [12.8, 1.4], [15.6, 1.2], [18.4, 0], [22, 0], [26, 1.4], [26, 4.9], [24.4, 6.9], [21.2, 7.7], [18.4, 9], [17.2, 11.2], [18.4, 12.6], [21.4, 12.9], [24.6, 13.8], [26, 16.6], [24.6, 20], [21, 20], [16.6, 20], [13.9, 18.5], [11, 18.5], [7.8, 20], [3, 20], [0, 18.4]],
  curves: [[[15.9, 11], [16.6, 9.5], [18.6, 9], [20.6, 9.6], [21.4, 11.2], [20, 12.4], [17.8, 12.7], [16.2, 12.2]]],
});
/**
 * Each map's quest signpost, a few steps from where you arrive, with that
 * map's own quests (Daniel, 4 Dec: "put the noticeboard for quests on that
 * map's, not on the previous map's portal to the area").
 */
const SIGNPOST_SPOT = MEADOW.at(4.4, 14.7);

/**
 * The maps drawn in docs/plains/plans/map-layouts/layouts.mjs, in the drawings' own units from their top left corner.
 * The Long Meadow's pond is trimmed to leave 5 units of ground above and below it, the plan's narrowest way through
 * (the orchestrator, 13 Dec: "if moving or trimming the water a little does it without changing the map's look").
 */
const LONG_MEADOW = drawnLayout({
  round: 2,
  w: 34,
  d: 15,
  crowd: 1.03,
  outline: [[0, 5.6], [0.9, 3], [3.4, 1.2], [5.7, 0], [14.4, 0], [17.2, 1.5], [19.5, 3.6], [22, 5.3], [24.6, 4.9], [26, 2.8], [28, 0.9], [31.2, 0.7], [33.4, 2.8], [34, 6], [34, 9.2], [32.6, 10.1], [31.5, 12.4], [31.2, 15], [26.4, 15], [23, 15], [20, 13.3], [17.2, 11.6], [13.4, 9.6], [10.8, 9.9], [9, 11.9], [7.6, 14.2], [2.9, 15], [2.5, 12.6], [1.6, 10.3], [0, 9]],
  curves: [[[9.9, 10.6], [10.9, 8.8], [13.1, 8.5], [14.8, 7.9], [17, 8.5], [18.2, 10.2], [17.2, 12.2], [13.6, 12.4], [11.6, 13], [10.2, 12.2]]],
});
const SNAIL_HOLLOW = drawnLayout({
  round: 3,
  w: 29,
  d: 22,
  outline: [[0, 4.2], [1.2, 1.9], [4, 0.5], [8, 0], [12, 0], [15, 1.1], [18, 1], [21, 0], [25, 0], [28, 1.4], [29, 4], [29, 7], [26.4, 7.9], [22.8, 7], [19, 6.6], [16, 7.4], [14.6, 9.6], [15.6, 11.8], [18.4, 12.4], [21.6, 12.6], [24.2, 14], [25.4, 16.8], [24.2, 19.8], [20.8, 21.6], [16.4, 22], [11.6, 21.5], [8.5, 19], [7.4, 15.6], [7, 12.2], [5.2, 9.7], [2, 9], [0, 7.4]],
  curves: [[[13.9, 9.6], [14.2, 8], [15.2, 7], [17, 6.5], [18.8, 6.8], [19.9, 7.9], [20.5, 10], [20.2, 12], [18.9, 12.8], [16, 12.7], [14.8, 12.2], [14.1, 11.1]]],
});
const THREE_CLEARINGS = drawnLayout({
  round: 2,
  w: 35,
  d: 20,
  crowd: 1.2,
  outline: [[0, 4.5], [1, 3.1], [2.2, 1.5], [4, 0], [8.6, 0], [11, 1.2], [11.8, 3.8], [13.2, 6.2], [16, 7.4], [19.2, 7.6], [21.4, 6], [22.2, 3.4], [23.8, 1], [26.4, 0], [30.6, 0], [32.8, 1.3], [34.1, 2.9], [35, 4.2], [35, 7.6], [33.9, 9.7], [31.2, 10.9], [28, 10.8], [25.7, 12], [24.9, 14.8], [24.4, 17.6], [22.6, 20], [18.4, 20], [15.2, 19.4], [13.2, 17], [12.6, 14.4], [10.8, 12.8], [8.4, 13.1], [5.6, 13.5], [3.8, 13.7], [2.3, 13], [1.5, 11.4], [0.9, 9.8], [0, 7.5]],
  curves: [[[13.4, 6.6], [14.2, 5.6], [17, 5.9], [20, 6.1], [21.2, 7], [20.4, 8.3], [17, 8.3], [14.4, 7.9]]],
});
const WINDING_WOOD = drawnLayout({
  round: 2,
  w: 35,
  d: 17.5,
  crowd: 1.04,
  outline: [[0, 2.6], [1.6, 0.6], [4, 0], [6.8, 0], [8.8, 1.4], [9.2, 4.2], [8.7, 7.2], [9.8, 9.8], [12.4, 10.8], [14.8, 9.6], [15.4, 6.8], [14.6, 3.8], [15.6, 1.2], [18.4, 0], [24, 0], [28, 0], [32.4, 0], [34.4, 1.6], [35, 4.5], [34.2, 8], [35, 12], [34, 15.6], [31, 17.5], [28, 17.1], [26.4, 15], [26.8, 11.8], [25.8, 8.6], [23.2, 6.8], [20.9, 7.6], [20.2, 10], [20.9, 13], [19.6, 16.2], [16.4, 17.5], [10, 17.5], [5, 17.5], [2, 16], [0.6, 13], [1.2, 9.6], [0, 6.4]],
  curves: [[[20.7, 9], [21.1, 7.2], [22.5, 6], [23.9, 5.6], [25.4, 6.2], [26.2, 7.6], [26.2, 9.6], [25.5, 11.7], [23.4, 12.6], [21.5, 11.7]]],
});
const GREAT_TREE = drawnLayout({
  round: 3,
  w: 29,
  d: 24,
  crowd: 1.02,
  outline: [[0, 11], [1.4, 8.4], [1.7, 6.2], [1.9, 4.1], [2.8, 2.3], [4.2, 1.6], [5.8, 0.4], [7, 0], [12, 0], [17, 0], [21.4, 1], [25.2, 1.2], [27.5, 3.6], [27.2, 6.8], [25.4, 8.6], [23.6, 10.2], [23.1, 12.8], [23.9, 15], [26.6, 15.8], [28.3, 18.2], [27.8, 21.4], [24.9, 22.9], [20.6, 22.5], [17.6, 24], [12.4, 24], [9.6, 23.2], [6.2, 23.3], [3.2, 21.4], [2.2, 18.3], [0, 16]],
  curves: [[[7.7, 12.6], [8, 11.3], [9.3, 9.7], [10.9, 8.4], [12.8, 7.9], [14.8, 8.3], [16.4, 9.5], [17.6, 11.2], [17.9, 12.6], [17.3, 14.4], [17.1, 16.2], [15.6, 17.9], [12.8, 18.2], [10, 17.9], [8.5, 16.2], [8.3, 14.4]]],
});
const LONG_SHORE = drawnLayout({
  round: 2,
  w: 37,
  d: 14,
  crowd: 1.07,
  outline: [[0, 2.4], [0.5, 0], [5.3, 0], [7.7, 0.5], [9.1, 2.3], [10.1, 4.8], [12.2, 6.3], [15.3, 6.3], [17.2, 4.9], [18.2, 2.5], [19.9, 0.6], [22.4, 0], [28.8, 0], [31.7, 0.8], [34.1, 2.5], [35.8, 3.1], [37, 3.5], [37, 8.4], [35.7, 8.9], [35, 10.7], [32.7, 12.2], [30, 11.8], [28.4, 10], [26.7, 7.9], [24.1, 7.3], [21.7, 8.2], [20.6, 10.2], [19, 12.5], [16.2, 13.6], [13.3, 12.6], [10.9, 11.3], [8.2, 11.6], [5.1, 12.3], [2.5, 11.3], [1.4, 8.8], [1.9, 5.7], [1.3, 3.9]],
  curves: [[[22.3, 9.2], [22, 8], [22.8, 7.1], [24.4, 6.3], [26.2, 6.6], [27.3, 7.9], [27.2, 9.2], [25.9, 10.1], [23.6, 10.2]]],
});
const SANDBAR = drawnLayout({
  round: 3,
  w: 36,
  d: 14,
  crowd: 1.02,
  outline: [[0, 2.2], [2, 0.7], [5, 0], [9, 0], [11.4, 1.5], [11.7, 4], [11.2, 5.8], [12.6, 7], [15.4, 6.8], [18, 5.9], [20, 6.1], [21.4, 5.3], [21.7, 3], [23.4, 0.9], [26.4, 0], [30.8, 0], [33.9, 1.7], [35.2, 3.7], [33.9, 5.8], [35, 8.1], [33.2, 10.9], [29.6, 12], [26.2, 11.2], [24.2, 10.8], [22.8, 12.1], [19.9, 13.5], [17.5, 12.9], [14.8, 14], [11.9, 13.1], [9, 11.5], [7.2, 9.1], [5.3, 7.8], [2.4, 8.2], [0, 7.4]],
});
const HIGH_TARN = drawnLayout({
  round: 3,
  w: 31,
  d: 19,
  crowd: 1.29,
  outline: [[31, 2.4], [31, 6.4], [29.2, 8], [26.4, 9.2], [24.9, 11.4], [24.9, 14], [23, 16.8], [20, 18.1], [17, 19], [13, 19], [9.4, 17.6], [5.6, 17.8], [2, 16.9], [0, 15.2], [0, 11], [1.7, 9], [2.6, 6.4], [2, 3.4], [3.6, 0.9], [5.6, 0], [7.6, 0], [9.3, 1.6], [9.7, 4.6], [9.1, 7.2], [10, 9.8], [12.4, 11.3], [15.4, 11.6], [18.2, 10.7], [19.9, 8.4], [19.6, 5.6], [20.3, 2.7], [22.2, 0.7], [24.4, 0], [27, 0], [29.4, 0.9]],
});
const CROSSROADS = drawnLayout({
  round: 3,
  w: 30,
  d: 21,
  crowd: 1.04,
  outline: [[30, 8.2], [30, 12.2], [28.9, 14.8], [26.6, 17], [23.2, 17.6], [20, 16.4], [17.6, 16.4], [16.3, 18.2], [16, 21], [10.2, 21], [10.1, 19], [9.2, 16.8], [7.4, 15.6], [4.6, 16], [2, 15], [0, 13.2], [0, 9], [1.4, 7], [1.3, 4.6], [2.8, 2], [5.4, 0.9], [8, 1.3], [9.7, 3.2], [9.8, 5.8], [11, 8.2], [14.2, 9.5], [17.8, 9], [19.7, 7], [19.6, 4], [20.2, 1.4], [22, 0], [25, 0], [27.4, 1.1], [28.7, 3.6], [28.6, 6.2]],
});
const BULLS_CORNER = drawnLayout({
  round: 3,
  w: 31,
  d: 20,
  crowd: 1.1,
  outline: [[0, 3.2], [0, 7.4], [2.3, 8.6], [3.6, 10.6], [3.5, 13.6], [4.8, 16.4], [7.4, 17.9], [10.5, 17.7], [13, 16.1], [14.2, 13.4], [14.8, 11.2], [17.2, 9.8], [19.8, 10.4], [21, 12.5], [20.9, 15.3], [20.6, 17.8], [20.8, 20], [26.9, 20], [28.4, 18.2], [28.9, 15.8], [27.8, 13.4], [27.5, 11.2], [29.3, 9], [31, 6.3], [30.4, 2.9], [28, 0.8], [25.2, 0], [21.4, 0], [18.4, 0.9], [16.5, 2.9], [15, 4.9], [12.4, 5.9], [9.7, 5.4], [7.7, 3.6], [5.7, 1.8], [3.6, 1], [1.4, 1.6]],
});
const GATEHOUSE = drawnLayout({
  round: 3,
  w: 31,
  d: 18.5,
  crowd: 1.048,
  outline: [[4.3, 0], [7.3, 0], [9.2, 0.6], [10.6, 2.5], [11.1, 4.9], [10.6, 7.4], [11.3, 8], [12.2, 8.9], [13.5, 9.1], [14.7, 8.4], [14.8, 7.9], [17, 7.9], [17.1, 8.4], [18.3, 9.1], [19.6, 8.9], [20.5, 8], [20.7, 6.4], [20.6, 3.9], [21.4, 1.6], [23.1, 0], [24.6, 0], [27.7, 0], [29.6, 1.4], [30.6, 3.9], [30.5, 6.6], [29.3, 9], [28.4, 9.7], [29.5, 10.5], [30.8, 12.8], [30.6, 15.3], [28.9, 17.4], [26.3, 18.3], [23.6, 17.8], [21.6, 16], [21.2, 15.9], [18.9, 16.6], [16, 17.2], [13.1, 16.6], [10.8, 15.9], [10.5, 15.9], [9.8, 16.5], [7.8, 17.9], [5.4, 18.2], [3.1, 17.4], [1.4, 15.7], [0, 11.6], [0, 7], [0.9, 6]],
});
const FOUR_COURTS = drawnLayout({
  round: 3,
  w: 30,
  d: 22,
  outline: [[4.4, 0], [7.3, 0], [10.2, 0], [11.9, 1.1], [13.3, 3.1], [14, 2.7], [15.9, 2.5], [18.5, 1.1], [21.8, 0.6], [25.1, 1.1], [27.7, 2.5], [28.9, 4.5], [28.4, 6.4], [26.6, 8.1], [23.7, 9], [20.4, 9.1], [17.4, 8.3], [16.6, 7.9], [15.2, 8.1], [14.2, 9.2], [14, 10.9], [14.4, 12.5], [15.6, 13.4], [17, 13.4], [18.3, 13.3], [20.6, 12], [23.5, 11.6], [26.4, 12.1], [28.7, 13.4], [30, 14.9], [30, 18.3], [28.5, 19.9], [26.2, 21.2], [23.4, 21.6], [20.6, 21.2], [18.3, 19.9], [16.6, 18.9], [14.6, 18.6], [13.6, 18.8], [11.2, 20.4], [10.2, 21.1], [9.3, 21.9], [8.8, 22], [5.2, 22], [4.7, 21.9], [3.8, 21.1], [2.2, 19.8], [1.2, 18.1], [0.9, 16.1], [1.3, 14.2], [0.8, 11.9], [0.8, 11.2], [1.4, 8.3], [0.8, 6.6], [0.8, 4.7], [1.3, 3], [2.4, 1.5]],
  curves: [[[9, 11.5], [8.6, 12.6], [7.5, 13], [6.4, 12.6], [6, 11.5], [6.4, 10.4], [7.5, 10], [8.6, 10.4]]],
});
const THRONE_HALL = drawnLayout({
  round: 3,
  w: 36,
  d: 17,
  crowd: 1.088,
  outline: [[4.6, 0.1], [7.2, 0], [9.8, 0.1], [11.4, 1.4], [12.9, 4.3], [14.4, 5.8], [16.4, 6.2], [18.6, 5.8], [19.6, 4.9], [20.6, 3.2], [22.3, 2.5], [24.1, 3], [25, 4], [25.2, 4.5], [30.2, 4.5], [30.4, 4], [31.1, 3.1], [32.8, 2.5], [34.4, 3.2], [35.3, 4.8], [35.2, 6.7], [34.6, 8.4], [34.6, 8.9], [34.7, 9.7], [35.5, 11.8], [35.1, 14.1], [33.7, 15.5], [31.8, 15.7], [30.1, 15], [29.8, 15], [27.7, 15.8], [25.6, 15], [25.3, 15], [23.6, 15.6], [22, 15.7], [20.6, 14.8], [19.8, 13.2], [18.6, 11.9], [16.4, 11.8], [14.2, 12.5], [13, 13.5], [11.7, 14.8], [9.5, 16.4], [6.7, 16.8], [4.1, 16], [2.2, 14.1], [1.3, 11.6], [2, 8.6], [2, 8.2], [1.4, 4.7], [2, 2.8], [3.1, 1.3]],
});
/** The smallest map: four gates a few steps apart, the shop and the bonfire between them. */
const OUTPOST = drawnLayout({
  round: 2,
  w: 19.8,
  d: 14.6,
  outline: [[0, 6.5], [0, 10.7], [1.5, 11.2], [2.2, 12.4], [2.2, 14.6], [6.7, 14.6], [6.8, 13.2], [7.5, 11.9], [8.8, 11.55], [10.2, 12.1], [11.1, 13.2], [13.3, 13.9], [15.6, 13.6], [17.3, 12.3], [18.1, 10.6], [18.3, 9.3], [19.8, 9], [19.8, 4.6], [18.7, 3.9], [18.9, 2.2], [18.2, 0], [13.6, 0], [12.6, 1], [11.5, 2.7], [10.1, 3.5], [9.1, 2.7], [8.5, 2.1], [7.9, 2.8], [6.2, 3.05], [4.5, 2.8], [3.9, 2], [2.6, 2.3], [1.5, 3.8], [1.4, 5.5]],
});
// Their trees keep TREE_EDGE_CLEAR from every edge and wall, off the roads and away from the gates, start, signpost,
// keeper and bonfire: The Ruins 2's four rooms have room for three, and The Outpost, all road, shop and bonfire, none.
const TREES_RUINS1 = [[-9.6, -3], [-10.1, 5.6], [0.5, 5.3], [10.5, 5.6]] as const;
const TREES_RUINS2 = [[-9.6, -2.6], [7, -3.2], [-9.6, 9]] as const;
const TREES_RUINS3 = [[-12.2, -0.8], [-10.8, 4.4], [5.2, -0.4], [5.4, 3.5], [12.9, 0.1], [12.8, 3.2]] as const;
/** A switchback: three ledges, one above the next, joined at alternate ends by gaps in two long rock bands. */
const PASS_ROAD = drawnLayout({
  round: 3,
  w: 28,
  d: 22.2,
  crowd: 1.38,
  outline: [[0, 5.3], [0, 0.9], [1.6, 0], [6.4, 0], [9.4, 0.5], [12.4, 0], [21.4, 0], [25, 1.2], [27, 3.9], [27.2, 7], [25.8, 9.9], [22.8, 11.7], [19, 12.4], [15.6, 12.8], [12.6, 13.6], [10.2, 14.7], [9.8, 15.8], [11.2, 16.5], [14.6, 16.5], [18, 17], [21.4, 17], [25, 16.5], [27.3, 18.2], [27.6, 20.4], [26.8, 22.2], [20.4, 22.2], [16, 22.2], [11.4, 22.2], [6, 22.2], [2.6, 20.2], [0.7, 16.8], [1, 13], [3.1, 9.9], [6.6, 8.6], [10.4, 8.3], [14.2, 7.3], [17.4, 7.5], [19.1, 6.6], [18.3, 5.4], [15.2, 5.2], [11.6, 5.9], [7.8, 5.6], [4, 6]],
});
const CLOUDTOP = drawnLayout({
  round: 2,
  w: 35,
  d: 20.3,
  crowd: 1.17,
  outline: [[0.6, 4], [0.5, 2.9], [1.2, 1.6], [2.3, 1.2], [3.3, 0.3], [5.1, 0], [6.3, 0.5], [7.9, 0.4], [9.6, 1.7], [10.1, 3.2], [11.4, 4.1], [12.7, 5.4], [13.8, 6.4], [15.1, 6.1], [16.6, 6], [17.9, 6.1], [18.8, 4.7], [19.7, 3.1], [20.9, 2], [21.4, 0.7], [23.1, 0], [24.5, 0], [25.7, 0], [27.2, 0], [28.4, 0], [29.3, 0.1], [30.6, 0.2], [31.4, 0.8], [32.9, 0.8], [34.3, 2.2], [34.4, 3.7], [34.8, 4.7], [34.3, 6.1], [33.3, 6.6], [32.4, 7.8], [30.6, 8.4], [29.1, 8.8], [29.1, 10.1], [30, 11.3], [31.1, 12.2], [32.6, 12.2], [34.1, 13.5], [34.2, 15], [34.9, 16.3], [34.2, 18.1], [32.8, 18.6], [31.6, 19.8], [29.5, 19.8], [28.1, 19], [27, 19], [25.7, 18.8], [24.7, 18.3], [23.6, 19], [22.3, 19.6], [21.3, 20.2], [20.3, 20.3], [18.8, 20.3], [17.7, 20.3], [16.6, 20.3], [15.1, 20.3], [14, 20.2], [12.8, 19.6], [11.6, 18.4], [10.7, 17.3], [9.6, 17.7], [8.4, 18.3], [7.3, 18.6], [6.5, 19.6], [4.9, 20], [3.8, 19.4], [2.5, 19.3], [1.2, 18.2], [0.9, 16.9], [0.3, 15.9], [0.5, 14.3], [1.5, 13.6], [2.3, 12.4], [3.9, 11.7], [5.3, 11.4], [5.5, 10], [4.4, 8.7], [3.4, 7.5], [1.7, 7.3], [0.3, 5.6]],
  curves: [[[22.3, 12.9], [22, 13.5], [21.5, 14.2], [20.9, 14.7], [20, 14.7], [18.9, 14.5], [18, 14.2], [17.7, 13.4], [17.7, 12.3], [18.1, 11.5], [19, 11.1], [20.2, 11], [21.2, 11.1], [21.6, 11.6], [22.1, 12.3]]],
});
const CLOUD_RING = drawnLayout({
  round: 2,
  w: 32,
  d: 21.2,
  crowd: 1.35,
  outline: [[13.2, 1.4], [14.2, 0.8], [15.6, 0.7], [16.7, 1], [18, 0.2], [19.9, 0], [21.3, 0], [22.3, 0], [23.8, 0], [24.8, 0.2], [26.2, 0.3], [28.2, 0.3], [29.5, 1.2], [30.9, 1.5], [31.9, 3.2], [31.3, 4.5], [31, 5.7], [29.6, 6.5], [28.4, 6.2], [27.1, 6.6], [25.5, 6.4], [24.2, 6], [23.2, 6.5], [21.9, 6.9], [20.8, 6.9], [20, 7.5], [18.9, 8], [17.8, 8.2], [17.7, 9.8], [17.7, 11.6], [18, 13.2], [19, 13.4], [20.2, 13.8], [21, 14.4], [22.1, 14.3], [23.4, 14.7], [24.3, 15.2], [25.6, 14.8], [27.2, 14.6], [28.4, 15], [29.8, 14.8], [31.4, 15.9], [31.5, 17.3], [31.8, 18.3], [31, 19.5], [30, 19.7], [28.8, 20.8], [26.8, 20.9], [25.2, 20.5], [24.2, 21.2], [22.6, 21.2], [21.4, 21.2], [20.2, 21.2], [18.6, 21.2], [17.6, 20.4], [16, 20.6], [14, 20.2], [12.7, 19.4], [11.7, 19.4], [10.5, 19.1], [9.5, 18.6], [8, 19.3], [5.9, 18.9], [4.7, 17.7], [3.6, 17.3], [2.6, 16], [2.7, 14.7], [1.3, 14.1], [0.3, 12.4], [0.7, 10.9], [0.2, 9.6], [0.7, 7.8], [2, 7.3], [2.4, 5.9], [3.3, 4.3], [4.5, 3.8], [5.3, 2.7], [6.9, 2.1], [8.1, 2.5], [9.7, 2], [11.6, 1.6]],
  curves: [[[11.9, 10.6], [11.6, 11.2], [11.2, 12], [10.8, 12.5], [10.1, 12.7], [9.1, 12.8], [8.4, 12.7], [7.9, 12.3], [7.3, 11.7], [7, 11.1], [7.1, 10.2], [7.6, 9.2], [8.2, 8.6], [9, 8.5], [10.1, 8.5], [11, 8.8], [11.3, 9.3], [11.7, 10]]],
});
const STORM_STEPS = drawnLayout({
  round: 2,
  w: 32,
  d: 22.5,
  crowd: 1.18,
  outline: [[0.6, 4.4], [0.5, 3.3], [1.1, 2.1], [2.1, 1.7], [2.7, 1], [3.7, 0.5], [4.7, 0.4], [5.6, 0], [7, 0], [7.9, 0.4], [9.5, 0.7], [10.9, 2.1], [11.8, 3.5], [13.2, 3.6], [14.9, 4], [16.2, 4.6], [17.5, 4], [19, 3.5], [20.4, 3.4], [21.1, 2.1], [22.5, 0.8], [23.9, 0.5], [25.2, 0], [27.3, 0], [28.5, 1], [29.8, 1.2], [31.1, 2.3], [31.3, 3.6], [31.8, 4.5], [31.6, 5.7], [31, 6.4], [30.7, 7.6], [29.4, 8.5], [28.2, 8.6], [27.4, 9.3], [26.2, 9.9], [25.2, 10.3], [25.4, 11.5], [26.1, 12.6], [26.9, 13.6], [28.2, 13.7], [29.7, 14.4], [30.2, 15.5], [31.5, 16.4], [31.7, 18.4], [30.9, 19.6], [30.6, 20.6], [29.4, 21.5], [28.3, 21.4], [27, 22.2], [24.9, 21.9], [23.7, 20.8], [22.5, 20.9], [21, 20.8], [19.8, 20.6], [18.9, 21.8], [17.3, 22.5], [15.9, 22.5], [14.6, 22.5], [13, 21.7], [12.1, 20.7], [11.2, 20.8], [10, 20.8], [9.1, 20.6], [8.3, 21.2], [7.3, 21.7], [6.3, 21.6], [5, 22.2], [3.1, 21.8], [2.2, 20.7], [0.9, 20], [0.2, 18.1], [0.9, 16.8], [1.2, 15.3], [2.9, 14], [4.5, 13.9], [5.5, 12.8], [6.5, 11.5], [6.7, 10.1], [5.3, 9.6], [3.6, 9], [2.6, 7.9], [1.2, 7.5], [0.3, 5.8]],
  curves: [[[19, 12.2], [18.7, 12.9], [18.3, 13.6], [17.9, 14.2], [17.3, 14.4], [16.5, 14.6], [15.9, 14.8], [14.9, 14.4], [13.8, 13.7], [13.2, 12.9], [13.2, 12.3], [13.3, 11.6], [13.4, 11], [14, 10.5], [14.8, 10], [15.5, 9.7], [16.2, 9.8], [17.2, 10], [17.9, 10.2], [18.3, 10.8], [18.7, 11.5]]],
});
/** Down one side of a rock spur from the north edge and back up the other. */
const HORSESHOE = drawnLayout({
  round: 3,
  w: 29,
  d: 16.5,
  crowd: 1.22,
  outline: [[0, 5], [1.3, 2.3], [1.8, 0], [7.3, 0], [9.7, 1.2], [10.4, 3.5], [10.1, 5.9], [10.6, 8.4], [13, 10.1], [15.9, 10.3], [18, 8.8], [18.2, 6.3], [19.1, 3.7], [20.3, 1.2], [22.2, 0], [27.1, 0], [28.5, 2.3], [28.6, 5.4], [27.3, 8.1], [28.1, 10.7], [27.8, 13.8], [25.5, 15.8], [22.2, 15.4], [19.1, 16.1], [15.9, 16.5], [11.6, 16.5], [8.3, 15.4], [4.8, 16], [1.8, 14.6], [1.4, 11.8], [0, 10.1]],
});
/** The pass up the west side and, through a gap in its cliff, the Great Yeti's shelf, open fence to bottom for its avalanche. */
const SUMMIT_SHELF = drawnLayout({
  round: 3,
  w: 29,
  d: 18,
  crowd: 1.21,
  outline: [[0, 6.6], [0.8, 3.6], [0.4, 0], [6.2, 0], [6.4, 3], [7.8, 5.3], [9.6, 4.8], [10.6, 2.6], [11, 0], [23.6, 0], [25.6, 1.7], [27, 4], [28.4, 7], [28.2, 10.4], [26.8, 12.6], [26.2, 15], [24.9, 17], [23.6, 18], [11, 18], [10.6, 15.8], [9.4, 13.3], [7.8, 12.7], [6.6, 14.6], [6.2, 18], [0.6, 18], [0.7, 14.4], [0, 11.4]],
});
// No trunk fits on The Mountains 1: its ledges are 5 to 5.5 units deep, and a trunk keeps TREE_EDGE_CLEAR from rock on
// both sides. The Mountains 3's stand on the Yeti's shelf, the pass being 7 wide with the road down its middle.
const TREES_MOUNTAINS2 = [[-7.8, -0.7], [-9.2, 3.9], [8.2, -3.1], [9.1, 0.8], [9.7, 3.9]] as const;
const TREES_MOUNTAINS3 = [[-0.2, -4.1], [-0.2, 6.2], [4.7, 6.1], [9.9, 0.6]] as const;
/** The biggest map, one and a half times the first shape's ground (Daniel, 13 Dec), with one oasis to walk round. */
const OASIS = drawnLayout({
  round: 2,
  w: 38.5,
  d: 20.5,
  crowd: 1.02,
  outline: [[0.7, 9.4], [1, 6.8], [2, 5], [2.4, 3], [4, 1.5], [6, 0.6], [8.4, 0], [13, 0], [15.8, 0.7], [17.4, 2], [18.2, 3.8], [19.2, 5.2], [19.5, 7.2], [20.6, 8.6], [22.6, 9.1], [24.8, 8.9], [25.8, 7.6], [25.7, 5.6], [26.4, 3.8], [27.2, 1.6], [29, 0.3], [34, 0], [36.4, 0.9], [37.5, 2.4], [37.4, 4.6], [38.5, 6], [38.5, 9.8], [37.5, 11.2], [35.8, 12.4], [35.5, 14], [36.6, 15.6], [37.2, 17.4], [36.5, 19.6], [35, 20.5], [30.6, 20.5], [28.2, 19.9], [26.8, 18.6], [25.4, 17.6], [22.6, 17.3], [20.8, 18.2], [19.6, 19.6], [17, 20.5], [11.4, 20.3], [8.6, 18.9], [6.2, 19.3], [3.4, 18.6], [1.6, 16.8], [1.4, 14.6], [0.6, 12.6]],
  curves: [[[5.8, 9.2], [6.6, 7.4], [8.7, 6.5], [11, 6.7], [12.9, 7.8], [13.5, 9.5], [12.7, 11.1], [10.6, 11.9], [8.9, 11.6], [7.1, 11.8], [6, 10.7]]],
});
/** Two open basins and a pass 6 units wide between two mesas. */
const CANYON = drawnLayout({
  round: 2,
  w: 37,
  d: 17.5,
  crowd: 1.19,
  outline: [[0, 5.6], [1.3, 4.4], [1.5, 2.4], [3, 0.8], [5, 0], [9.6, 0], [11.6, 0.9], [12.3, 2.6], [13.8, 3.8], [14.3, 5.2], [16.2, 5.6], [18.6, 5.9], [20.8, 5.5], [21.9, 4.2], [23.2, 3.2], [23.7, 1.4], [25.4, 0.2], [28, 0], [32.4, 0], [34.8, 0.9], [35.4, 3], [36.4, 4.6], [37, 5.8], [37, 10.6], [35.8, 12], [36.3, 14], [35.4, 16.2], [33.6, 17.5], [27.4, 17.5], [25.7, 16.4], [25.4, 14.4], [24, 13.6], [23.2, 12.2], [20.8, 11.8], [18, 11.7], [15.9, 12.3], [15.2, 13.8], [13.7, 14.8], [13, 16.4], [11, 17.3], [7.4, 17.5], [4, 16.8], [2.2, 15.2], [2, 13], [0.8, 11.8], [0, 10.8]],
});
/** A wide bowl with two coves in the east, open in the middle for the Sand Wyrm to burrow. */
const SINK = drawnLayout({
  round: 3,
  w: 27.5,
  d: 23.2,
  crowd: 0.99,
  outline: [[0, 8.6], [1.4, 7.4], [1.8, 5.8], [3.6, 4.8], [4.4, 3.2], [5.8, 2.2], [6, 0], [10.8, 0], [12, 1.4], [14, 1.7], [15.8, 2.4], [18, 1.9], [19.6, 0.7], [22, 0.2], [24.4, 0.5], [26.2, 1.9], [26.8, 4.2], [26.2, 6.6], [24.6, 8], [22.6, 8.6], [21.2, 9.8], [20.6, 11.6], [21.1, 13.4], [22.8, 14.6], [25.2, 15.4], [26.7, 17.2], [26.9, 19.6], [25.9, 21.8], [23.6, 22.9], [20.6, 22.8], [18.4, 21.9], [16.8, 20.9], [14.4, 20.9], [12.6, 21.5], [10.8, 22.9], [8, 23.2], [4.6, 22.8], [2.6, 21.2], [1.9, 18.8], [2.4, 16.8], [1.2, 15.6], [0, 14.8]],
});
// None in The Desert 2's pass: it is 6 wide, and a trunk keeps TREE_EDGE_CLEAR from the mesas on both sides. The Desert
// 3's stand above and below the bowl's road, leaving the middle open.
const TREES_DESERT1 = [[-13.75, 7.3], [-0.85, 6.7], [-6.05, 7.5], [4.15, 5.2], [-5.25, -4.1], [12.35, -3.6]] as const;
const TREES_DESERT2 = [[-11.1, -3.8], [-11.7, 5], [9.9, -3.8], [13.7, 4.2]] as const;
const TREES_DESERT3 = [[-3.95, -2.6], [8.65, -3.7], [-6.95, 10.8], [8.85, 10.9]] as const;

const TEMPLE = drawnLayout({
  round: 2,
  w: 43.4,
  d: 33,
  outline: [[8.01, 16.75], [8.01, 17.65], [8.51, 17.89], [8.9, 18.33], [9.13, 18.92], [9.24, 19.7], [10.05, 19.7], [11.04, 18.55], [11.57, 18.29], [12.6, 18.27], [12.97, 18.38], [13.29, 18.6], [13.67, 19.17], [13.79, 19.63], [13.82, 20.21], [14.07, 20.52], [14.21, 20.95], [14.3, 23.28], [15.2, 23.28], [15.76, 23.24], [16.66, 23.27], [16.83, 22.68], [17.11, 22.12], [17.47, 21.64], [17.94, 21.21], [18.04, 20.1], [18.23, 19.17], [18.5, 18.37], [18.87, 17.63], [19.36, 16.96], [20.08, 16.21], [20.59, 15.86], [21.41, 15.49], [22.48, 15.1], [23.73, 14.82], [25.43, 14.62], [27.54, 14.53], [28.47, 14.24], [29.48, 14.11], [30.76, 14.18], [31.96, 14.53], [34.11, 14.62], [35.81, 14.83], [36.01, 13.95], [35.93, 11.6], [35.89, 10.7], [34.61, 10.79], [33.37, 10.62], [32.71, 10.45], [32.32, 10.24], [32.03, 9.97], [31.14, 9.65], [30.3, 9.19], [29.73, 8.7], [29.35, 8.15], [29.16, 7.63], [29.07, 7.02], [29, 4.12], [29.09, 3.25], [29.35, 2.46], [29.78, 1.73], [30.32, 1.13], [30.92, 0.73], [31.46, 0.53], [32.06, 0.43], [34.33, 0.3], [34.9, 0.36], [35.38, 0.54], [35.9, 0.87], [36.55, 1.44], [36.99, 1.95], [37.78, 1.82], [39.39, 1.77], [40.13, 1.83], [40.72, 2], [41.48, 2.51], [42.18, 3.42], [42.75, 4.65], [42.9, 5.86], [42.82, 6.78], [42.62, 7.74], [42.36, 8.5], [42.04, 9.08], [41.66, 9.5], [41.19, 9.82], [40.03, 10.2], [39.11, 10.65], [38.18, 10.79], [36.89, 10.66], [36.93, 11.56], [37.01, 14.17], [36.82, 15.05], [37.89, 15.4], [39.06, 15.95], [39.62, 16.39], [40.42, 17.3], [40.89, 18.12], [41.22, 19.01], [41.44, 19.99], [41.56, 21.21], [42.07, 21.69], [42.45, 22.23], [42.73, 22.85], [42.88, 23.51], [42.87, 24.35], [42.67, 25.17], [42.21, 25.99], [41.49, 26.69], [41.14, 28.28], [40.34, 30.06], [39.74, 30.85], [38.9, 31.42], [38.23, 31.66], [35.37, 32.26], [33.67, 32.43], [31.53, 32.49], [27.46, 32.49], [25.21, 32.38], [23.49, 32.15], [21.04, 31.59], [20.01, 31.07], [19.6, 30.69], [19.26, 30.25], [18.4, 28.38], [18.01, 26.69], [17.5, 26.24], [17.07, 25.68], [16.79, 25.06], [16.63, 24.35], [15.73, 24.32], [15.2, 24.32], [14.3, 24.32], [14.28, 26.25], [14.16, 27.06], [13.8, 27.6], [13.1, 27.93], [11.2, 28.09], [3.41, 28.08], [1.98, 27.94], [1.5, 27.79], [1.17, 27.58], [0.86, 27.12], [0.73, 26.43], [0.71, 21.72], [0.81, 20.86], [0.95, 20.5], [1.18, 20.21], [1.24, 19.47], [1.45, 18.92], [1.75, 18.56], [2.16, 18.33], [2.63, 18.24], [3.29, 18.26], [3.96, 18.55], [4.95, 19.7], [5.76, 19.7], [5.87, 18.92], [6.1, 18.33], [6.49, 17.89], [6.99, 17.65], [6.99, 16.75], [6.99, 11.7], [6.99, 10.8], [3.02, 10.76], [2.32, 10.65], [1.88, 10.41], [1.66, 10.05], [1.56, 9.48], [1, 9.24], [0.75, 8.79], [0.71, 4.67], [0.87, 4.03], [1.12, 3.8], [1.56, 3.65], [1.69, 3], [2, 2.62], [2.83, 2.37], [4.77, 2.31], [5.16, 1.5], [5.79, 0.86], [6.6, 0.44], [7.5, 0.3], [8.4, 0.44], [9.21, 0.86], [9.84, 1.5], [10.23, 2.31], [12.17, 2.37], [13, 2.62], [13.31, 3], [13.44, 3.65], [13.88, 3.8], [14.13, 4.03], [14.29, 4.67], [14.25, 8.79], [14, 9.24], [13.44, 9.48], [13.34, 10.05], [13.12, 10.41], [12.68, 10.65], [11.98, 10.76], [8.01, 10.8], [8.01, 11.7]],
  curves: [[[8.76, 11.3], [8.76, 10.74], [7.93, 10.68], [7.07, 10.68], [6.24, 10.74], [6.24, 11.3], [6.35, 17.51], [6.35, 18.07], [7.11, 18.13], [7.89, 18.13], [8.65, 18.07], [8.65, 17.51]], [[14.8, 22.53], [14.24, 22.53], [14.18, 23.37], [14.18, 24.23], [14.24, 25.06], [14.8, 25.06], [16.29, 25.04], [16.85, 25.06], [16.94, 24.24], [16.97, 23.39], [16.94, 22.57], [16.38, 22.55]], [[35.15, 14.22], [35.03, 14.77], [35.84, 15.01], [36.69, 15.2], [37.52, 15.33], [37.64, 14.78], [37.65, 11.26], [37.64, 10.7], [36.82, 10.65], [35.97, 10.66], [35.15, 10.74], [35.15, 11.3]]],
});
const boxOn = (at: (x: number, z: number) => Spot, x: number, z: number, w: number, d: number): MapBox => {
  const from = at(x, z);
  const to = at(x + w, z + d);
  return { minX: from.x, maxX: to.x, minZ: from.z, maxZ: to.z };
};
const TEMPLE_GROUND: DungeonGround = {
  chambers: [
    { box: boxOn(TEMPLE.at, 0.6, 0.2, 13.8, 10.7), arrive: TEMPLE.at(7.5, 9), painted: [boxOn(TEMPLE.at, -0.6, -4, 16.1, 16)] },
    { box: boxOn(TEMPLE.at, 0.6, 17.5, 13.8, 10.7), arrive: TEMPLE.at(7.5, 26.4), painted: [boxOn(TEMPLE.at, -0.6, 13.5, 16.1, 15.9)] },
    { box: boxOn(TEMPLE.at, 28.9, 0.2, 14.1, 10.7), arrive: TEMPLE.at(35.9, 8.9), painted: [boxOn(TEMPLE.at, 27.7, -4, 16.3, 16)] },
  ],
  hall: {
    box: boxOn(TEMPLE.at, 16.5, 14, 26.5, 18.6),
    arrive: TEMPLE.at(29.75, 28.6),
    painted: [boxOn(TEMPLE.at, 15.6, 12, 28.4, 21.3), boxOn(TEMPLE.at, 15.6, 4.3, 12.1, 7.7)],
    boss: TEMPLE.at(29.75, 17.4),
    arms: [[25.95, 20], [33.55, 20], [22.95, 17.6], [36.55, 17.6], [19.95, 20.8], [39.55, 20.8]].map(([x, z]) => TEMPLE.at(x, z)),
  },
};
/** Stone lanterns, solid as a trunk is. */
const fieldLanterns = (map: PlainsMap, spots: readonly (readonly [number, number])[]): FieldTree[] => spots.map(([x, z], i) => ({ id: `${map}-lantern-${i}`, kind: "lantern", x, z }));
const FIRST_STEPS = drawnLayout({
  round: 5,
  w: 31,
  d: 18.5,
  crowd: 1.4,
  outline: [[0, 2.4], [1.4, 0.8], [3.4, 0], [6.2, 0], [8.6, 1], [9.9, 3.2], [9.9, 5.6], [10.5, 7.8], [12.4, 9.4], [14.7, 9.9], [17, 9.4], [18.7, 7.8], [19.2, 5.4], [19.6, 3], [21.2, 1.5], [23.4, 1.3], [26, 1.3], [28.4, 1.4], [30, 3.2], [30.3, 6], [29.5, 8.4], [29.6, 10.4], [31, 11.8], [31, 16.2], [29.8, 17.8], [27, 18.1], [24.4, 17.9], [22, 16.7], [19.6, 16.4], [17, 17.3], [14, 18.5], [10, 18.5], [6, 18.5], [2.8, 17.4], [0.9, 14.6], [1.1, 11.6], [1.9, 9], [1.2, 7], [0, 6]],
});
const TWIN_FALLS = drawnLayout({
  round: 5,
  w: 33,
  d: 19,
  crowd: 1.42,
  outline: [[0.6, 3], [2.2, 0.9], [4.2, 0], [9, 0], [10.2, 1.2], [10.8, 2.5], [12.4, 2.7], [14, 3], [14.6, 4.8], [15.6, 6.6], [17.4, 7.4], [19.2, 6.9], [20.4, 5.2], [21, 3.1], [22.6, 2.7], [24.2, 2.5], [25, 1.2], [27, 0.3], [29.6, 0.5], [31.8, 2.2], [32.3, 5], [31.5, 7.8], [31.6, 10], [33, 11.4], [33, 16], [32.2, 17.6], [30, 18.6], [26.6, 18.5], [23.6, 17.6], [21.2, 15.6], [18.8, 14.1], [16.2, 14], [14, 15.4], [12.2, 17.5], [9.4, 18.7], [5.6, 18.8], [2.4, 17.5], [0.8, 14.8], [1.4, 12], [1, 9], [0.4, 6]],
});
const LANTERN_WALK = drawnLayout({
  round: 5,
  w: 24,
  d: 28,
  crowd: 1.4,
  outline: [[0.8, 2.4], [2.2, 0], [6.6, 0], [8, 1], [10, 1.5], [13, 1.6], [15.8, 1], [18, 1.6], [19.7, 3.2], [20.3, 5.2], [19.6, 7.2], [17.8, 8.2], [15.2, 8.1], [12.4, 8], [10, 8.8], [9.3, 10.3], [10.2, 11.9], [12.6, 12.7], [15.6, 12.4], [18.6, 12], [21.4, 12.8], [23.2, 15], [23.2, 18], [22.5, 20.6], [23.3, 23], [22.8, 26], [21.4, 28], [16.4, 28], [14, 27.2], [11, 27.2], [7.4, 27.9], [3.8, 27.4], [1.1, 25.4], [1.2, 22.8], [3.6, 21.2], [6.6, 20.8], [8.4, 19.9], [8.8, 18.4], [7.5, 16.9], [5, 16.3], [2.2, 15.6], [0.8, 13], [1.4, 9.6], [0.7, 6]],
});
const streamDown = ({ at }: ReturnType<typeof drawnLayout>, ...bends: [number, number][]): Stream => bends.map(([x, z]) => at(x, z));
const FESTIVAL_GROUND = drawnLayout({
  round: 5,
  w: 29,
  d: 20.5,
  crowd: 1.1,
  outline: [[0.9, 3.4], [3, 1], [6, 0], [8.8, 0.6], [10.4, 2.4], [12.3, 3.8], [14.5, 4.2], [16.7, 3.8], [18.6, 2.4], [20.2, 0.6], [23, 0], [26.2, 1], [28.2, 3.4], [28.2, 6], [27.5, 7.4], [29, 8.6], [29, 12.2], [27.6, 13.2], [28, 15.4], [26.8, 18], [24, 19.4], [21.8, 18.6], [20.4, 17.5], [18.6, 17.4], [17.4, 18.6], [17, 20.5], [12, 20.5], [11.6, 18.6], [10.4, 17.4], [8.6, 17.5], [7.2, 18.6], [5, 19.4], [2.2, 18], [1, 15.4], [1.6, 13], [3.3, 11.4], [3.6, 9.8], [2.6, 8], [1, 6]],
});
const TREES_TERRACES1 = [[-10.1, -4], [-10.5, 5.6], [7.4, -3], [-3.1, 7]] as const;
const TREES_TERRACES2 = [[11.5, -2.6], [-12.2, -0.6], [11.1, 7.1], [-11.3, 6.2]] as const;
const TREES_TERRACES3 = [[3.9, -3.4], [-7.1, 3.6], [5.9, 8.4]] as const;
const TREES_TERRACES4 = [[-9.1, -3.1], [9.1, -3.1], [-9.2, 7.2]] as const;
const LANTERNS_TERRACES3 = [[4.4, 14.6], [-4.2, -3.2], [-5.6, 16.35]] as const;
const LANTERNS_TERRACES4 = [[-6.3, -0.4], [6.3, -0.4], [-6.3, 5.6], [6.3, 5.6]] as const;

const CELLAR = drawnLayout({
  round: 2,
  w: 35.4,
  d: 24.4,
  outline: [[7.76, 13.06], [7.76, 13.96], [8.41, 14.25], [8.94, 14.74], [11.08, 14.95], [11.88, 15.19], [12.53, 15.52], [13.05, 15.96], [13.41, 16.48], [13.64, 17.1], [13.77, 17.88], [14.67, 17.86], [16.89, 17.54], [17.72, 17.17], [17.39, 16], [16.82, 15.8], [16.56, 15.3], [16.5, 12.73], [16.65, 11.84], [16.9, 11.54], [17.39, 11.4], [17.69, 10.3], [18.12, 9.31], [18.71, 8.39], [19.41, 7.59], [20.17, 6.96], [21.04, 6.43], [21.98, 6.02], [23.06, 5.71], [23.22, 5.33], [23.61, 5.1], [24.74, 5], [27.48, 5.07], [27.94, 5.3], [28.14, 5.71], [29.51, 6.13], [30.66, 6.71], [31.65, 7.46], [32.49, 8.39], [33.3, 9.78], [33.81, 11.4], [34.3, 11.54], [34.58, 11.91], [34.7, 12.92], [34.69, 14.71], [34.62, 15.37], [34.34, 15.83], [33.81, 16], [33.38, 17.45], [32.71, 18.7], [31.93, 19.67], [31, 20.46], [29.68, 21.2], [28.14, 21.69], [27.98, 22.07], [27.67, 22.27], [26.93, 22.39], [24.78, 22.4], [23.96, 22.36], [23.46, 22.24], [23.19, 22.03], [23.06, 21.69], [21.38, 21.14], [19.95, 20.28], [18.94, 19.31], [18.14, 18.12], [17.32, 18.49], [14.7, 18.88], [13.8, 18.91], [13.75, 20.82], [13.45, 21.96], [13.14, 22.45], [12.76, 22.84], [12.27, 23.16], [11.68, 23.41], [10.72, 23.64], [9.53, 23.76], [5.13, 23.77], [3.22, 23.52], [2.48, 23.28], [1.89, 22.95], [1.45, 22.57], [1.12, 22.1], [0.89, 21.54], [0.75, 20.85], [0.73, 17.92], [0.86, 17.1], [1.11, 16.45], [1.65, 15.77], [2.45, 15.26], [3.75, 14.89], [5.56, 14.74], [6.09, 14.25], [6.74, 13.96], [6.74, 13.06], [6.6, 11], [6.6, 10.1], [3.53, 10.09], [2.26, 10.01], [1.4, 9.77], [0.94, 9.33], [0.78, 8.89], [0.71, 8.2], [0.72, 3.6], [0.84, 2.9], [1.01, 2.58], [1.26, 2.33], [1.32, 1.78], [1.49, 1.35], [1.78, 1.03], [2.17, 0.82], [2.62, 0.74], [3.23, 0.75], [3.61, 0.85], [3.94, 1.04], [4.65, 1.92], [5.57, 1.92], [5.74, 1.17], [6.1, 0.64], [6.62, 0.36], [7.36, 0.31], [7.9, 0.44], [8.32, 0.76], [8.59, 1.24], [8.73, 1.92], [9.65, 1.92], [10.27, 1.12], [10.69, 0.85], [11.56, 0.73], [12.31, 0.9], [12.62, 1.11], [12.85, 1.43], [13, 1.85], [13.04, 2.33], [13.39, 2.74], [13.55, 3.32], [13.59, 8.1], [13.54, 8.79], [13.39, 9.28], [13.2, 9.55], [12.93, 9.75], [12.08, 10], [10.81, 10.09], [7.61, 10.1], [7.61, 11]],
  curves: [[[8.36, 10.6], [8.36, 10.04], [7.53, 9.98], [6.68, 9.98], [5.85, 10.04], [5.85, 10.6], [6.05, 13.77], [6.05, 14.33], [6.84, 14.39], [7.66, 14.39], [8.45, 14.33], [8.45, 13.77]], [[14.15, 17.1], [13.59, 17.14], [13.58, 17.97], [13.63, 18.83], [13.74, 19.65], [14.3, 19.62], [18.07, 18.97], [18.59, 18.74], [18.3, 17.96], [17.95, 17.18], [17.55, 16.44], [17.04, 16.67]]],
});
const CELLAR_GROUND: DungeonGround = {
  chambers: [
    { box: boxOn(CELLAR.at, 0.6, 0.2, 13.1, 10), arrive: CELLAR.at(7.1, 8.5), painted: [boxOn(CELLAR.at, -0.6, -4, 16, 15.3)] },
    { box: boxOn(CELLAR.at, 0.6, 13.8, 13.3, 10.1), arrive: CELLAR.at(7.2, 22), painted: [boxOn(CELLAR.at, -0.6, 11.3, 16, 13.4)] },
  ],
  hall: {
    box: boxOn(CELLAR.at, 16.4, 4.9, 18.4, 17.6),
    arrive: CELLAR.at(25.6, 15.4),
    painted: [boxOn(CELLAR.at, 15.6, -4, 20.4, 28.7)],
    boss: CELLAR.at(25.6, 9.4),
    arms: [],
  },
};

const QUARRY = drawnLayout({
  round: 2,
  w: 44.2,
  d: 33,
  outline: [[36.73, 14.1], [36.73, 15], [39.5, 15.05], [40.08, 15.18], [40.47, 15.43], [40.65, 15.72], [40.75, 16.07], [40.82, 17.54], [41.28, 18.12], [41.59, 18.73], [41.81, 19.44], [41.99, 20.43], [42.67, 20.68], [43.07, 20.97], [43.33, 21.38], [43.46, 21.93], [43.49, 26.48], [43.44, 27.18], [43.31, 27.63], [43.08, 27.98], [42.77, 28.23], [41.75, 28.59], [41.41, 29.36], [41.03, 29.93], [40.4, 30.52], [39.58, 30.99], [39.39, 31.68], [39.18, 31.91], [38.85, 32.08], [37.96, 32.29], [36.45, 32.38], [26.75, 32.4], [23.84, 32.33], [23.04, 32.22], [22.45, 32.04], [21.98, 31.64], [21.82, 30.99], [21, 30.52], [20.34, 29.89], [19.97, 29.32], [19.65, 28.59], [18.63, 28.23], [18.32, 27.98], [18.11, 27.68], [17.97, 27.24], [17.91, 26.6], [17.91, 22.5], [17.01, 22.39], [15.06, 22.52], [14.16, 22.52], [14.1, 23.82], [14.94, 24.81], [15.17, 25.22], [15.17, 25.43], [14.62, 26.27], [13.67, 27.24], [12.58, 28.07], [11.62, 28.56], [11.31, 28.56], [10.51, 28.17], [9.31, 28.33], [7.61, 28.37], [6.31, 28.31], [5.26, 28.14], [4.39, 28.48], [3.81, 28.25], [3.07, 27.81], [1.67, 26.66], [1.02, 25.91], [0.7, 25.32], [1.06, 24.7], [1.8, 23.85], [1.74, 22.52], [1.77, 20.58], [0.8, 19.28], [0.7, 19], [0.82, 18.73], [1.39, 17.91], [2.22, 17.05], [3.18, 16.28], [4.07, 15.76], [4.46, 15.64], [5.23, 15.98], [6.23, 15.81], [7.44, 15.75], [7.44, 14.85], [7.43, 12], [7.43, 11.1], [4.45, 11.06], [2.81, 10.87], [2.16, 10.67], [1.66, 10.42], [1.28, 10.09], [1.01, 9.68], [0.81, 9.07], [0.71, 8.22], [0.7, 5.42], [0.79, 4.34], [1.05, 3.54], [1.54, 2.96], [1.65, 2.35], [1.84, 1.88], [2.13, 1.48], [2.49, 1.23], [3.06, 1.08], [3.75, 1.15], [4.28, 1.45], [4.91, 2.21], [5.81, 2.19], [5.99, 1.36], [6.41, 0.74], [7.02, 0.38], [7.81, 0.3], [8.44, 0.45], [8.96, 0.84], [9.3, 1.41], [9.47, 2.19], [10.33, 2.2], [10.7, 1.64], [11.06, 1.3], [11.48, 1.08], [12, 0.98], [12.64, 0.99], [13.15, 1.13], [13.6, 1.41], [13.93, 1.81], [14.14, 2.3], [14.24, 2.87], [14.66, 3.25], [14.93, 3.69], [15.15, 4.57], [15.18, 8.39], [15.06, 9.21], [14.83, 9.8], [14.55, 10.17], [14.15, 10.48], [13.64, 10.71], [12.98, 10.89], [11.39, 11.06], [8.47, 11.1], [8.47, 12], [8.46, 14.85], [8.46, 15.75], [10.24, 15.89], [10.94, 15.51], [11.32, 15.41], [12.51, 16.04], [13.8, 17.13], [14.58, 18.04], [14.99, 18.77], [14.71, 19.36], [14.09, 20.14], [14.16, 21.48], [15.06, 21.47], [17.14, 21.38], [18.03, 21.49], [18.21, 21.12], [18.48, 20.84], [18.88, 20.6], [19.41, 20.43], [19.59, 19.44], [19.81, 18.73], [20.12, 18.12], [20.59, 17.54], [20.62, 16.67], [20.74, 16.14], [20.98, 15.77], [21.38, 15.53], [22.01, 15.38], [22.95, 15.32], [29.63, 15.33], [30.77, 15.47], [31.2, 15.66], [31.49, 15.94], [31.8, 15.94], [32.15, 15.37], [32.7, 15.11], [33.59, 15.01], [35.66, 15], [35.66, 14.1], [35.7, 11.8], [35.7, 10.9], [30.76, 10.85], [29.84, 10.72], [29.33, 10.45], [29.08, 10.05], [29.01, 9.36], [29.01, 5.78], [29.06, 5.3], [29.2, 4.98], [29.5, 4.7], [30.06, 4.51], [32.4, 4.37], [32.48, 2.41], [32.68, 2.03], [33.09, 1.79], [34.1, 1.65], [36.61, 1.63], [36.7, 1.05], [36.87, 0.69], [37.15, 0.46], [37.58, 0.34], [41.47, 0.31], [42.05, 0.36], [42.4, 0.48], [42.75, 0.85], [42.92, 1.81], [43.32, 2.16], [43.47, 2.72], [43.5, 9.29], [43.45, 9.88], [43.34, 10.24], [43.17, 10.45], [42.89, 10.63], [41.96, 10.84], [36.71, 10.9], [36.71, 11.8]],
  curves: [[[37.48, 11.4], [37.48, 10.84], [36.64, 10.78], [35.78, 10.78], [34.95, 10.84], [34.95, 11.4], [34.93, 14.5], [34.93, 15.06], [35.78, 15.12], [36.65, 15.12], [37.49, 15.06], [37.49, 14.5]], [[17.41, 23.18], [17.96, 23.31], [18.21, 22.51], [18.41, 21.68], [18.54, 20.85], [17.99, 20.72], [14.64, 20.73], [14.08, 20.73], [14.02, 21.57], [14.02, 22.43], [14.08, 23.26], [14.64, 23.26]], [[6.69, 15.28], [6.69, 15.84], [7.52, 15.9], [8.38, 15.9], [9.21, 15.84], [9.21, 15.28], [9.22, 11.6], [9.22, 11.04], [8.38, 10.98], [7.52, 10.98], [6.68, 11.04], [6.68, 11.6]]],
});
const QUARRY_GROUND: DungeonGround = {
  chambers: [
    { box: boxOn(QUARRY.at, 28.9, 0.2, 14.7, 10.8), arrive: QUARRY.at(36.5, 9.2), painted: [boxOn(QUARRY.at, 28.1, -4, 16.7, 16.2)] },
    { box: boxOn(QUARRY.at, 0.6, 0.2, 14.7, 11), arrive: QUARRY.at(7.95, 9.3), painted: [boxOn(QUARRY.at, -0.6, -4, 16.7, 16.4)] },
    { box: boxOn(QUARRY.at, 0.6, 15.3, 14.7, 13.4), arrive: QUARRY.at(7.95, 26.6), painted: [boxOn(QUARRY.at, -0.6, 12.4, 16.9, 17.7)] },
  ],
  hall: {
    box: boxOn(QUARRY.at, 17.8, 14.9, 25.8, 17.6),
    arrive: QUARRY.at(30.7, 23.2),
    painted: [boxOn(QUARRY.at, 16.3, 12.2, 28.5, 21.1), boxOn(QUARRY.at, 16.3, 3.2, 11.8, 9)],
    boss: QUARRY.at(30.7, 19.6),
    arms: [],
  },
};

export const PLAINS: Record<PlainsMap, MapSpec> = {
  plains1: {
    title: "The Plains 1",
    layout: MEADOW.layout,
    recommended: [1, 3],
    monsters: ["green-snail", "green-snail", "green-snail", "green-snail", "sprout", "blue-snail"],
    start: MEADOW.at(2.4, 16.4),
    portals: [
      { to: "garden", ...MEADOW.at(0.8, 16.4), side: "W", title: "The Garden" },
      { to: "plains2", ...MEADOW.at(25.2, 3.2), side: "E", title: "The Plains 2" },
    ],
    signpost: { ...SIGNPOST_SPOT, quests: "plains1" },
    trees: fieldTrees("plains1", ["round"], [[-1.2, -2.8], [6.4, -3.6], [-5.0, 7.5], [7.8, 8.45]]),
    maxKillsPerMinute: 60,
  },
  plains2: {
    title: "The Plains 2",
    layout: LONG_MEADOW.layout,
    recommended: [3, 6],
    monsters: ["blue-snail", "blue-snail", "blue-snail", "blue-snail", "ladybug", "ladybug", "red-snail", "red-snail", "hedgehog"],
    start: LONG_MEADOW.at(2.6, 7.5),
    portals: [
      { to: "plains1", ...LONG_MEADOW.at(0.8, 7.5), side: "W", title: "The Plains 1" },
      { to: "plains3", ...LONG_MEADOW.at(33.2, 7.5), side: "E", title: "The Plains 3" },
    ],
    signpost: { ...LONG_MEADOW.at(4.2, 4.9), quests: "plains2" },
    trees: fieldTrees("plains2", ["round"], [[-11.4, 2.2], [-8.4, -4.5], [-3.6, -4.5], [13.0, -3.7], [6.4, 3.2], [10.8, 2.9]]),
    maxKillsPerMinute: 40,
  },
  plains3: {
    title: "The Plains 3",
    layout: SNAIL_HOLLOW.layout,
    recommended: [6, 9],
    monsters: ["hedgehog", "hedgehog", "hedgehog", "stump", "stump", "stump", "leaf-pile", "leaf-pile", "mushroom"],
    start: SNAIL_HOLLOW.at(2.5, 5.8),
    portals: [
      { to: "plains2", ...SNAIL_HOLLOW.at(0.8, 5.8), side: "W", title: "The Plains 2" },
      { to: "forest1", ...SNAIL_HOLLOW.at(28.2, 4.6), side: "E", title: "The Forest 1" },
    ],
    signpost: { ...SNAIL_HOLLOW.at(4.2, 7.6), quests: "plains3" },
    trees: fieldTrees("plains3", ["autumn"], [[-7.1, -4.1], [-2.1, -4.1], [9.5, -4.4], [6.7, 8.9], [-2.6, 9.4]]),
    maxKillsPerMinute: 30,
    boss: { kind: GIANT_SNAIL_KIND, banner: GIANT_SNAIL_BANNER, drops: GIANT_SNAIL_DROPS, dropChance: BOSS_DROP_CHANCE, at: SNAIL_HOLLOW.at(16.8, 17.2) },
  },
  forest1: {
    title: "The Forest 1",
    layout: THREE_CLEARINGS.layout,
    // 9-12 since Daniel, 6 Dec (Q80: "forest should be 9-12, 12-15 and 15-18"); was 10-15.
    recommended: [9, 12],
    monsters: ["mushroom", "mushroom", "mushroom", "mushroom", "pinecone", "pinecone", "slime", "slime", "horned-mushroom"],
    start: THREE_CLEARINGS.at(2.6, 6.1),
    portals: [
      { to: "plains3", ...THREE_CLEARINGS.at(0.8, 6.1), side: "W", title: "The Plains 3" },
      { to: "forest2", ...THREE_CLEARINGS.at(34.2, 5.8), side: "E", title: "The Forest 2" },
      { to: "beach1", ...THREE_CLEARINGS.at(20.4, 19.2), side: "S", title: "The Beach 1" },
    ],
    signpost: { ...THREE_CLEARINGS.at(3.9, 8.8), quests: "forest1" },
    trees: fieldTrees("forest1", ["pine", "round"], [[-12.1, -4.5], [11.1, -4.4], [-0.9, 7.4], [3.7, 6.2]]),
    maxKillsPerMinute: 20,
  },
  forest2: {
    title: "The Forest 2",
    layout: WINDING_WOOD.layout,
    recommended: [12, 15],
    monsters: ["horned-mushroom", "horned-mushroom", "horned-mushroom", "horned-mushroom", "squirrel", "squirrel", "blue-slime", "blue-slime", "ribboned-pig"],
    start: WINDING_WOOD.at(2.6, 4.4),
    portals: [
      { to: "forest1", ...WINDING_WOOD.at(0.8, 4.4), side: "W", title: "The Forest 1" },
      { to: "forest3", ...WINDING_WOOD.at(30, 0.6), side: "N", title: "The Forest 3" },
    ],
    signpost: { ...WINDING_WOOD.at(3.9, 7.4), quests: "forest2" },
    trees: fieldTrees("forest2", ["pine", "round"], [[-12.6, 4.6], [13.5, -3.4], [13.1, 5.4], [12.9, 1], [-0.9, 5.9]]),
    maxKillsPerMinute: 20,
  },
  forest3: {
    title: "The Forest 3",
    layout: GREAT_TREE.layout,
    recommended: [15, 18],
    monsters: ["ribboned-pig", "ribboned-pig", "ribboned-pig", "monkey", "monkey", "monkey", "tree-frog", "tree-frog", "snake"],
    start: GREAT_TREE.at(15, 21.4),
    portals: [
      { to: "forest2", ...GREAT_TREE.at(15, 23.2), side: "S", title: "The Forest 2" },
      { to: "highlands1", ...GREAT_TREE.at(0.8, 13.5), side: "W", title: "The Highlands 1" },
    ],
    signpost: { ...GREAT_TREE.at(18.3, 21.2), quests: "forest3" },
    trees: fieldTrees("forest3", ["palm"], [[-7.9, -3.1], [9.3, -3], [4.1, -4.3], [10.1, 11.2], [-8.0, 11.5], [6.1, 10.9]]),
    maxKillsPerMinute: 20,
    boss: { kind: GIANT_MONKEY_KIND, banner: GIANT_MONKEY_BANNER, drops: GIANT_MONKEY_DROPS, dropChance: BOSS_DROP_CHANCE, weaponLevel: 20, at: GREAT_TREE.at(13, 4.2) },
  },
  beach1: {
    title: "The Beach 1",
    layout: LONG_SHORE.layout,
    recommended: [13, 14],
    monsters: ["crab", "crab", "pig"],
    start: LONG_SHORE.at(3.8, 3.2),
    portals: [
      { to: "forest1", ...LONG_SHORE.at(2.6, 0.6), side: "N", title: "The Forest 1" },
      { to: "beach2", ...LONG_SHORE.at(36.2, 6), side: "E", title: "The Beach 2" },
    ],
    signpost: { ...LONG_SHORE.at(6.7, 4.4), quests: "beach1" },
    trees: fieldTrees("beach1", ["palm"], [[-13.35, 0.65], [-2.6, 1.95], [3.45, -4.5], [9.8, -4.3], [13.1, 0.35]]),
    alone: 5,
    maxKillsPerMinute: 20,
  },
  beach2: {
    title: "The Beach 2",
    layout: SANDBAR.layout,
    recommended: [15, 16],
    monsters: ["ribboned-pig", "ribboned-pig", "lobster"],
    start: SANDBAR.at(2.6, 4.8),
    portals: [{ to: "beach1", ...SANDBAR.at(0.8, 4.8), side: "W", title: "The Beach 1" }],
    signpost: { ...SANDBAR.at(4.2, 2.4), quests: "beach2" },
    trees: fieldTrees("beach2", ["palm"], [[-9.8, -4.4], [-3.1, 2.4], [7.6, -3.6], [12.2, -4.1], [11.4, 0.3]]),
    alone: 5,
    maxKillsPerMinute: 20,
  },
  highlands1: {
    title: "The Highlands 1",
    layout: HIGH_TARN.layout,
    recommended: [18, 21],
    monsters: ["snake", "snake", "snake", "deer", "deer", "deer", "bagpipe", "bagpipe", "boar", "boar"],
    start: HIGH_TARN.at(28.2, 4.4),
    portals: [
      { to: "forest3", ...HIGH_TARN.at(30.2, 4.4), side: "E", title: "The Forest 3" },
      { to: "highlands2", ...HIGH_TARN.at(0.8, 13.1), side: "W", title: "The Highlands 2" },
    ],
    signpost: { ...HIGH_TARN.at(26.8, 6.8), quests: "highlands1" },
    trees: fieldTrees("highlands1", ["pine", "round"], [[-9.6, -4], [-9.9, 1.9], [-9.8, 6], [-2.7, 7.3], [5.5, 5.5], [9.2, -3.3]]),
    maxKillsPerMinute: 20,
  },
  highlands2: {
    title: "The Highlands 2",
    layout: CROSSROADS.layout,
    recommended: [21, 24],
    monsters: ["boar", "boar", "boar", "boar", "thistle", "thistle", "hawk", "hawk", "wildcat"],
    start: CROSSROADS.at(27.2, 10.2),
    portals: [
      { to: "highlands1", ...CROSSROADS.at(29.2, 10.2), side: "E", title: "The Highlands 1" },
      { to: "highlands3", ...CROSSROADS.at(0.8, 11), side: "W", title: "The Highlands 3" },
      { to: "ruins1", ...CROSSROADS.at(13.1, 20.2), side: "S", title: "The Ruins 1" },
    ],
    signpost: { ...CROSSROADS.at(25.4, 7.6), quests: "highlands2" },
    trees: fieldTrees("highlands2", ["pine", "round"], [[-9.4, -2.7], [9, -3.4], [-9.4, 1.4], [9.4, 5.6], [5.6, 5], [-2.8, 6.5]]),
    maxKillsPerMinute: 20,
  },
  highlands3: {
    title: "The Highlands 3",
    layout: BULLS_CORNER.layout,
    recommended: [24, 27],
    monsters: ["wildcat", "wildcat", "wildcat", "haggis", "haggis", "haggis", "bull", "bull", "cairn"],
    start: BULLS_CORNER.at(23.9, 17.4),
    portals: [
      { to: "highlands2", ...BULLS_CORNER.at(23.9, 19.2), side: "S", title: "The Highlands 2" },
      // No gate to The Desert 1 (Daniel, 11 Dec: "for highlands 3, it shouldn't connect directly to desert 1"): the way on
      // is The Outpost, past the Giant Bull's corner.
      { to: "outpost", ...BULLS_CORNER.at(0.8, 5.3), side: "W", title: "The Outpost" },
    ],
    signpost: { ...BULLS_CORNER.at(26.8, 16.6), quests: "highlands3" },
    trees: fieldTrees("highlands3", ["pine", "round"], [[10.9, -3.7], [9.8, -0.2], [9.1, 6.8], [-4.5, 2], [-8.3, 2.2], [-6.5, 6]]),
    maxKillsPerMinute: 20,
    boss: { kind: GIANT_BULL_KIND, banner: GIANT_BULL_BANNER, drops: GIANT_BULL_DROPS, dropChance: BOSS_DROP_CHANCE, weaponLevel: 30, at: BULLS_CORNER.at(21.6, 5.1) },
  },
  ruins1: {
    title: "The Ruins 1",
    layout: GATEHOUSE.layout,
    recommended: [23, 27],
    monsters: ["hawk", "bat", "bat", "bat", "haggis", "skeleton", "cairn", "cairn"],
    start: GATEHOUSE.at(24.6, 3.4),
    portals: [
      { to: "highlands2", ...GATEHOUSE.at(24.6, 0.6), side: "N", title: "The Highlands 2" },
      { to: "ruins2", ...GATEHOUSE.at(0.8, 9.3), side: "W", title: "The Ruins 2" },
    ],
    signpost: { ...GATEHOUSE.at(27.6, 3.6), quests: "ruins1" },
    trees: fieldTrees("ruins1", ["pine", "round"], TREES_RUINS1),
    maxKillsPerMinute: 20,
  },
  ruins2: {
    title: "The Ruins 2",
    layout: FOUR_COURTS.layout,
    recommended: [27, 31],
    monsters: ["cairn", "cairn", "cairn", "cairn", "canopic-jar", "canopic-jar", "canopic-jar", "scarab", "scarab", "mummy", "mummy", "gargoyle"],
    start: FOUR_COURTS.at(26, 16.9),
    portals: [
      { to: "ruins1", ...FOUR_COURTS.at(29.2, 16.6), side: "E", title: "The Ruins 1" },
      { to: "ruins3", ...FOUR_COURTS.at(7, 21.2), side: "S", title: "The Ruins 3" },
      { to: "outpost", ...FOUR_COURTS.at(7.4, 0.6), side: "N", title: "The Outpost" },
    ],
    signpost: { ...FOUR_COURTS.at(26.2, 14.4), quests: "ruins2" },
    trees: fieldTrees("ruins2", ["pine", "round"], TREES_RUINS2),
    maxKillsPerMinute: 20,
  },
  ruins3: {
    title: "The Ruins 3",
    layout: THRONE_HALL.layout,
    recommended: [31, 35],
    monsters: ["gargoyle", "gargoyle", "gargoyle", "jackal", "jackal", "jackal", "asp", "asp", "stone-golem", "stone-golem", "ushabti"],
    start: THRONE_HALL.at(7.4, 4.2),
    // A dead end (Daniel, 10 Dec: "the ruins 3 should lead to nothing else"): The Mountains are reached through The Outpost.
    portals: [{ to: "ruins2", ...THRONE_HALL.at(7.4, 0.6), side: "N", title: "The Ruins 2" }],
    signpost: { ...THRONE_HALL.at(4.4, 3.2), quests: "ruins3" },
    trees: fieldTrees("ruins3", ["pine", "round"], TREES_RUINS3),
    maxKillsPerMinute: 20,
    // It wakes at the hall's far end and keeps to the hall: the antechamber and the passage are the hunters'.
    boss: { kind: GOLEM_KING_KIND, banner: GOLEM_KING_BANNER, drops: GOLEM_KING_DROPS, dropChance: BOSS_DROP_CHANCE, weaponLevel: 30, at: THRONE_HALL.at(27.7, 9.9), keep: { minX: THRONE_HALL.at(21, 0).x, maxX: THRONE_HALL.at(34.25, 0).x, minZ: THRONE_HALL.at(0, 5).z, maxZ: THRONE_HALL.at(0, 14.5).z }, doorGap: 1.5, door: "W", hall: { minX: THRONE_HALL.at(19.75, 0).x, maxX: THRONE_HALL.at(36, 0).x, minZ: THRONE_HALL.at(0, 0).z, maxZ: THRONE_HALL.at(0, 17).z } },
  },
  mountains1: {
    title: "The Mountains 1",
    layout: PASS_ROAD.layout,
    recommended: [35, 39],
    monsters: ["blossom-hare", "blossom-hare", "mountain-goat", "mountain-goat", "mountain-goat", "ptarmigan", "ptarmigan", "wolf", "wolf", "marmot"],
    start: PASS_ROAD.at(5.4, 2.7),
    portals: [
      { to: "outpost", ...PASS_ROAD.at(0.8, 2.9), side: "W", title: "The Outpost" },
      { to: "mountains2", ...PASS_ROAD.at(24.2, 21.4), side: "S", title: "The Mountains 2" },
    ],
    signpost: { ...PASS_ROAD.at(3.9, 4.6), quests: "mountains1" },
    trees: [],
    snowfall: 10,
    // Beside the road where it turns, so cutting a corner is a wade.
    snow: snowPatches([[1.6, 3.7, 2.4, 0.75], [-0.6, 13.1, 2.8, 0.75]]),
    maxKillsPerMinute: 20,
  },
  mountains2: {
    title: "The Mountains 2",
    layout: HORSESHOE.layout,
    recommended: [39, 43],
    monsters: ["marmot", "marmot", "marmot", "ice-beetle", "ice-beetle", "dango", "dango", "eagle", "eagle", "snow-penguin", "snow-penguin"],
    start: HORSESHOE.at(4.8, 3.5),
    portals: [
      { to: "mountains1", ...HORSESHOE.at(4.6, 0.6), side: "N", title: "The Mountains 1" },
      { to: "mountains3", ...HORSESHOE.at(24.6, 0.6), side: "N", title: "The Mountains 3" },
      { to: "terraces4", ...HORSESHOE.at(0.8, 7.6), side: "W", title: "The Terraces 4" },
    ],
    signpost: { ...HORSESHOE.at(7.3, 3.4), quests: "mountains2" },
    trees: fieldTrees("mountains2", ["pine"], TREES_MOUNTAINS2),
    snowfall: 18,
    // Under the spur, where the road bends round: cutting the corner means wading.
    snow: snowPatches([[-0.4, 7, 3.4, 1.1]]),
    alone: 6,
    maxKillsPerMinute: 20,
  },
  mountains3: {
    title: "The Mountains 3",
    layout: SUMMIT_SHELF.layout,
    recommended: [43, 47],
    monsters: ["snow-penguin", "snow-penguin", "snow-penguin", "snow-fox", "snow-fox", "snow-fox", "snowman", "snowman", "yeti", "yeti", "snow-yak"],
    start: SUMMIT_SHELF.at(3.3, 13.6),
    portals: [
      { to: "mountains2", ...SUMMIT_SHELF.at(3.5, 17.2), side: "S", title: "The Mountains 2" },
      { to: "desert1", ...SUMMIT_SHELF.at(3.5, 0.6), side: "N", title: "The Desert 1" },
      // The cave mouth in the pass's west cliff, opposite the gap to the shelf, so nobody crosses the Great Yeti to
      // reach it. Leaving west, you come into The Caverns 1 on its east.
      { to: "caverns1", ...SUMMIT_SHELF.at(0.8, 9), side: "W", title: "The Caverns 1" },
    ],
    signpost: { ...SUMMIT_SHELF.at(5, 14.4), quests: "mountains3" },
    trees: fieldTrees("mountains3", ["pine"], TREES_MOUNTAINS3),
    snowfall: 30,
    snow: snowPatches([[5.9, -5.5, 2.6, 1.3], [8.9, 5.6, 2, 1.3]]),
    maxKillsPerMinute: 20,
    // It wakes in the middle of its shelf and keeps to it: the pass, with all three gates, is the hunters'.
    boss: { kind: GREAT_YETI_KIND, banner: GREAT_YETI_BANNER, drops: GREAT_YETI_DROPS, dropChance: BOSS_DROP_CHANCE, weaponLevel: 40, at: SUMMIT_SHELF.at(18, 9), keep: { minX: SUMMIT_SHELF.at(11, 0).x, maxX: SUMMIT_SHELF.at(23.5, 0).x, minZ: SUMMIT_SHELF.at(0, 0).z, maxZ: SUMMIT_SHELF.at(0, 18).z }, doorGap: 1.6, door: "W", hall: { minX: SUMMIT_SHELF.at(11, 0).x, maxX: SUMMIT_SHELF.at(29, 0).x, minZ: SUMMIT_SHELF.at(0, 0).z, maxZ: SUMMIT_SHELF.at(0, 18).z } },
  },
  desert1: {
    title: "The Desert 1",
    layout: OASIS.layout,
    recommended: [47, 52],
    monsters: ["scorpion", "scorpion", "scorpion", "scorpion", "antlion", "antlion", "glow-worm", "tumbleweed", "tumbleweed", "mole", "sand-worm"],
    start: OASIS.at(32.6, 15.6),
    portals: [
      { to: "mountains3", ...OASIS.at(33.2, 19.7), side: "S", title: "The Mountains 3" },
      { to: "desert2", ...OASIS.at(37.7, 7.9), side: "E", title: "The Desert 2" },
    ],
    signpost: { ...OASIS.at(30.2, 17), quests: "desert1" },
    trees: fieldTrees("desert1", ["palm", "cactus"], TREES_DESERT1),
    maxKillsPerMinute: 20,
  },
  desert2: {
    title: "The Desert 2",
    layout: CANYON.layout,
    recommended: [52, 57],
    monsters: ["sand-worm", "sand-worm", "sand-worm", "pale-newt", "pale-newt", "glowcap", "prickly-pear", "prickly-pear", "crystal-crab", "vulture", "vulture"],
    start: CANYON.at(5.4, 7.6),
    portals: [
      { to: "desert1", ...CANYON.at(0.8, 8.2), side: "W", title: "The Desert 1" },
      { to: "desert3", ...CANYON.at(36.2, 8.2), side: "E", title: "The Desert 3" },
      // The way down to The Caverns 2: a sinkhole on the east basin's south edge, at the end of a fork of the road.
      { to: "caverns2", ...CANYON.at(30.35, 16.7), side: "S", title: "The Caverns 2" },
    ],
    signpost: { ...CANYON.at(4, 5.8), quests: "desert2" },
    trees: fieldTrees("desert2", ["cactus"], TREES_DESERT2),
    maxKillsPerMinute: 20,
  },
  desert3: {
    title: "The Desert 3",
    layout: SINK.layout,
    recommended: [57, 62],
    monsters: ["vulture", "vulture", "vulture", "boulder-bug", "boulder-bug", "quartz-tortoise", "quartz-tortoise", "pangolin", "pangolin", "cave-wisp", "dust-devil"],
    start: SINK.at(5.6, 11.2),
    portals: [
      { to: "desert2", ...SINK.at(0.8, 11.6), side: "W", title: "The Desert 2" },
      // Station stairs in the bowl's north-west, between its mesa and the road round: nobody crosses the Sand Wyrm's
      // middle to reach them. Leaving north, you come into The Metro 1 on its south.
      { to: "metro1", ...SINK.at(8.3, 0.6), side: "N", title: "The Metro 1" },
    ],
    signpost: { ...SINK.at(4, 8.3), quests: "desert3" },
    trees: fieldTrees("desert3", ["cactus", "cactus", "palm"], TREES_DESERT3),
    maxKillsPerMinute: 20,
    boss: { kind: SAND_WYRM_KIND, banner: SAND_WYRM_BANNER, drops: SAND_WYRM_DROPS, dropChance: BOSS_DROP_CHANCE, weaponLevel: 60, at: SINK.at(15, 11.6) },
  },
  outpost: {
    title: "The Outpost",
    layout: OUTPOST.layout,
    recommended: [30, null],
    monsters: [],
    start: OUTPOST.at(9.6, 5.3),
    // In the middle of the maps it joins (Daniel, 10 Dec): The Ruins 2 below, The Mountains 1 above, The Highlands 3 east.
    portals: [
      { to: "ruins2", ...OUTPOST.at(4.45, 13.8), side: "S", title: "The Ruins 2" },
      { to: "mountains1", ...OUTPOST.at(15.9, 0.6), side: "N", title: "The Mountains 1" },
      { to: "highlands3", ...OUTPOST.at(19, 6.8), side: "E", title: "The Highlands 3" },
      { to: "terraces1", ...OUTPOST.at(0.8, 8.6), side: "W", title: "The Terraces 1" },
    ],
    trees: [],
    trodden: [{ ...OUTPOST.at(13.3, 9), rx: 4.3, rz: 3.7 }, { ...OUTPOST.at(6.4, 5.4), rx: 3.4, rz: 2.3 }, { ...OUTPOST.at(9.4, 7), rx: 9, rz: 1.5 }],
    maxKillsPerMinute: 0,
    keeper: { x: DANIEL_KIM.x, z: DANIEL_KIM.z },
  },
  caverns1: {
    title: "The Caverns 1",
    layout: CAVERNS_1.layout,
    recommended: [48, 50],
    monsters: ["antlion", "antlion", "glow-worm", "glow-worm", "glow-worm", "firefly"],
    start: CAVERNS_1.at(27.6, 7.6),
    portals: [
      { to: "mountains3", ...CAVERNS_1.at(30.2, 7.4), side: "E", title: "The Mountains 3" },
      { to: "cavecamp", ...CAVERNS_1.at(0.8, 9.6), side: "W", title: "The Lantern Camp" },
    ],
    signpost: { ...CAVERNS_1.at(27.4, 4.4), quests: "caverns1" },
    trees: [],
    maxKillsPerMinute: 20,
    cave: {
      crystals: [
        { id: "caverns1-crystal-0", ...CAVERNS_1.at(21.6, 5.6) },
        { id: "caverns1-crystal-1", ...CAVERNS_1.at(12.2, 13) },
        { id: "caverns1-crystal-2", ...CAVERNS_1.at(5, 8.6) },
      ],
      // Round the gate, and far enough in that the signpost stands in it: the first thing done in the dark is by choice.
      daylight: { ...CAVERNS_1.at(30.2, 7.4), reach: 4.8 },
      glow: { ...CAVERNS_1.at(12.8, 6.6), reach: 3.8 },
    },
  },
  caverns2: {
    title: "The Caverns 2",
    layout: CAVERNS_2.layout,
    recommended: [50, 55],
    // Three of the easiest, two of the middle, one of the hardest: half the map is the kind met on the map before.
    monsters: ["firefly", "firefly", "firefly", "firefly", "mole", "mole", "mole", "sand-worm", "sand-worm", "pale-newt", "pale-newt", "glowcap", "cave-slug"],
    start: CAVERNS_2.at(31.6, 5.9),
    portals: [
      { to: "cavecamp", ...CAVERNS_2.at(34.2, 5.6), side: "E", title: "The Lantern Camp" },
      { to: "caverns3", ...CAVERNS_2.at(0.8, 6.7), side: "W", title: "The Caverns 3" },
      { to: "desert2", ...CAVERNS_2.at(17.4, 0.6), side: "N", title: "The Desert 2" },
    ],
    signpost: { ...CAVERNS_2.at(31.4, 8.4), quests: "caverns2" },
    trees: [],
    maxKillsPerMinute: 20,
    cave: {
      crystals: [
        { id: "caverns2-crystal-0", ...CAVERNS_2.at(30, 10.2) },
        { id: "caverns2-crystal-1", ...CAVERNS_2.at(18.4, 12) },
        { id: "caverns2-crystal-2", ...CAVERNS_2.at(5.2, 9.8) },
      ],
      // The sinkhole up to The Desert 2 lets the sky in, a little: the middle chamber's one patch of daylight.
      daylight: { ...CAVERNS_2.at(17.4, 0.6), reach: 3.5 },
      glow: { ...CAVERNS_2.at(10.4, 2), reach: 3.6 },
    },
  },
  caverns3: {
    title: "The Caverns 3",
    layout: CAVERNS_3.layout,
    recommended: [55, 60],
    monsters: ["cave-slug", "cave-slug", "cave-slug", "crystal-crab", "crystal-crab", "crystal-crab", "vulture", "boulder-bug", "boulder-bug", "quartz-tortoise", "quartz-tortoise", "pangolin"],
    start: CAVERNS_3.at(27.8, 10.7),
    portals: [
      { to: "caverns2", ...CAVERNS_3.at(30.2, 10.6), side: "E", title: "The Caverns 2" },
      { to: "caverns4", ...CAVERNS_3.at(0.8, 11), side: "W", title: "The Caverns 4" },
    ],
    signpost: { ...CAVERNS_3.at(27.6, 7.6), quests: "caverns3" },
    trees: [],
    maxKillsPerMinute: 20,
    cave: {
      crystals: [
        { id: "caverns3-crystal-0", ...CAVERNS_3.at(25.5, 9.9) },
        { id: "caverns3-crystal-1", ...CAVERNS_3.at(4.9, 7.2) },
        { id: "caverns3-crystal-2", ...CAVERNS_3.at(6.1, 15.4) },
        // The Geode's own, in the pocket in the middle.
        { id: "caverns3-crystal-3", ...CAVERNS_3.at(15.3, 11.4) },
      ],
      glow: { ...CAVERNS_3.at(16.6, 8), reach: 3.8 },
    },
  },
  caverns4: {
    title: "The Caverns 4",
    layout: CAVERNS_4.layout,
    recommended: [60, 65],
    monsters: ["pangolin", "pangolin", "pangolin", "cave-wisp", "cave-wisp", "cave-wisp", "dust-devil", "spiderling", "spiderling", "cave-toad", "stalagmite"],
    start: CAVERNS_4.at(30.6, 7.8),
    portals: [{ to: "caverns3", ...CAVERNS_4.at(33.2, 10), side: "E", title: "The Caverns 3" }],
    signpost: { ...CAVERNS_4.at(29.8, 10.4), quests: "caverns4" },
    trees: [],
    maxKillsPerMinute: 20,
    // It wakes in the middle of the hollow and keeps to it: the tunnel and the antechamber are the hunters'.
    boss: { kind: CRYSTAL_SPIDER_KIND, banner: CRYSTAL_SPIDER_BANNER, drops: CRYSTAL_SPIDER_DROPS, dropChance: BOSS_DROP_CHANCE, weaponLevel: 60, at: CAVERNS_4.at(10, 11), keep: { minX: CAVERNS_4.at(3, 0).x, maxX: CAVERNS_4.at(17, 0).x, minZ: CAVERNS_4.at(0, 4.25).z, maxZ: CAVERNS_4.at(0, 16.5).z }, hall: { minX: CAVERNS_4.at(0, 0).x, maxX: CAVERNS_4.at(19, 0).x, minZ: CAVERNS_4.at(0, 0).z, maxZ: CAVERNS_4.at(0, 20).z }, door: "E", doorGap: 1.1, prize: CRYSTAL_HELMET_PRIZE },
    cave: {
      crystals: [
        { id: "caverns4-crystal-0", ...CAVERNS_4.at(28.4, 5.6) },
        // The hollow's ring of five, round where the spider wakes.
        { id: "caverns4-crystal-1", ...CAVERNS_4.at(10, 6.3) },
        { id: "caverns4-crystal-2", ...CAVERNS_4.at(15.5, 8.3) },
        { id: "caverns4-crystal-3", ...CAVERNS_4.at(13.1, 15.6) },
        { id: "caverns4-crystal-4", ...CAVERNS_4.at(6.9, 15.6) },
        { id: "caverns4-crystal-5", ...CAVERNS_4.at(4.5, 8.4) },
      ],
      glow: { ...CAVERNS_4.at(10, -0.4), reach: 4.2 },
    },
  },
  cavecamp: {
    title: "The Lantern Camp",
    layout: CAVE_CAMP.layout,
    recommended: [50, null],
    monsters: [],
    // A teleport sets you down by Wilfred's stall, where a phone shows him clear of the minimap.
    start: CAVE_CAMP.at(8.4, 3.2),
    // Back to The Caverns 1 the way you came in, on to The Caverns 2 across the chamber.
    portals: [
      { to: "caverns1", ...CAVE_CAMP.at(27.2, 9.3), side: "E", title: "The Caverns 1" },
      { to: "caverns2", ...CAVE_CAMP.at(0.8, 9.3), side: "W", title: "The Caverns 2" },
    ],
    // Two stalagmites, clear of the path between the gates, the campfire and Wilfred's stall.
    trees: fieldTrees("cavecamp", ["stalagmite"], [[8.9, -2.8], [8.4, 4.9]]),
    maxKillsPerMinute: 0,
    keeper: { x: WILFRED_CAMP.x, z: WILFRED_CAMP.z },
  },
  metro1: {
    title: "The Metro 1",
    layout: METRO_1.layout,
    recommended: [65, 67],
    monsters: ["stalagmite", "stalagmite", "tunnel-rat", "tunnel-rat", "tunnel-rat", "tunnel-rat", "pigeon", "pigeon"],
    alone: 8,
    start: METRO_1.at(9.6, 14.6),
    // The stairs up to The Desert 3, and the way on east from the north platform to The Metro 2.
    portals: [
      { to: "desert3", ...METRO_1.at(9.6, 16.2), side: "S", title: "The Desert 3" },
      { to: "metro2", ...METRO_1.at(30.2, 3.4), side: "E", title: "The Metro 2" },
    ],
    signpost: { ...METRO_1.at(12.8, 13.9), quests: "metro1" },
    trees: [],
    maxKillsPerMinute: 20,
    tracks: [trackAcross(METRO_1, 7.5)],
  },
  metro2: {
    title: "The Metro 2",
    layout: METRO_2.layout,
    recommended: [67, 70],
    monsters: ["pigeon", "pigeon", "pigeon", "pigeon", "lamp-moth", "lamp-moth", "lamp-moth", "mop-bucket", "mop-bucket", "raccoon"],
    start: METRO_2.at(2.6, 6.2),
    // Back west to The Metro 1, and on east to The Metro 3 from the north-east platform.
    portals: [
      { to: "metro1", ...METRO_2.at(0.8, 6.2), side: "W", title: "The Metro 1" },
      { to: "metro3", ...METRO_2.at(34.2, 6.2), side: "E", title: "The Metro 3" },
    ],
    signpost: { ...METRO_2.at(4.4, 7.4), quests: "metro2" },
    trees: [],
    maxKillsPerMinute: 20,
    // Two lines crossing in the middle; their trains take turns (`runTrains`).
    tracks: [trackAcross(METRO_2, 9), trackDown(METRO_2, 16.25)],
    drains: [METRO_2.at(9.4, 14.4), METRO_2.at(25.2, 6.6), METRO_2.at(25.4, 14.6)],
    lamps: [METRO_2.at(6.4, 3.2), METRO_2.at(13.6, 6.3), METRO_2.at(21.4, 5.9), METRO_2.at(28.9, 3.4), METRO_2.at(5, 15.6), METRO_2.at(13.6, 14.4), METRO_2.at(21.4, 14.3), METRO_2.at(28.6, 15)],
  },
  metro3: {
    title: "The Metro 3",
    layout: METRO_3.layout,
    recommended: [70, 73],
    monsters: ["raccoon", "raccoon", "raccoon", "track-cricket", "track-cricket", "track-cricket", "rust-centipede", "rust-centipede", "spanner-crab"],
    start: METRO_3.at(2.6, 2.6),
    // Back west to The Metro 2, and on east to The Metro 4 from the south-east platform.
    portals: [
      { to: "metro2", ...METRO_3.at(0.8, 2.6), side: "W", title: "The Metro 2" },
      { to: "metro4", ...METRO_3.at(34.2, 17.8), side: "E", title: "The Metro 4" },
      { to: "cloudtop", ...METRO_3.at(16.9, 19.7), side: "S", title: "The Cloudtop 1" },
    ],
    signpost: { ...METRO_3.at(5, 3.4), quests: "metro3" },
    trees: [],
    maxKillsPerMinute: 20,
    tracks: [trackAcross(METRO_3, 9)],
    sidings: [trackAcross(METRO_3, 5), trackAcross(METRO_3, 13)],
    drains: [METRO_3.at(8.4, 2.6), METRO_3.at(27, 3), METRO_3.at(3.6, 17.2), METRO_3.at(25, 18)],
  },
  metro4: {
    title: "The Metro 4",
    layout: METRO_4.layout,
    recommended: [73, 75],
    monsters: ["suitcase-mimic", "suitcase-mimic", "suitcase-mimic", "clockwork-porter", "clockwork-porter", "clockwork-porter", "fuse-sprite", "fuse-sprite"],
    start: METRO_4.at(33.5, 10.5),
    // A dead end: the way back is through the concourse's gate in the east (layouts.mjs).
    portals: [{ to: "metro3", ...METRO_4.at(35.2, 10.5), side: "E", title: "The Metro 3" }],
    signpost: { ...METRO_4.at(32.6, 7.4), quests: "metro4" },
    trees: [],
    maxKillsPerMinute: 20,
    // No trains: the boss is the train.
    engine: METRO_4_RAILS,
    boss: { kind: RUNAWAY_ENGINE_KIND, banner: RUNAWAY_ENGINE_BANNER, drops: RUNAWAY_ENGINE_DROPS, dropChance: BOSS_DROP_CHANCE, weaponLevel: 70, at: METRO_4.at(16.5, 5.25), prize: ENGINEERS_PLATE_PRIZE },
  },
  cloudtop: {
    title: "The Cloudtop 1",
    layout: CLOUDTOP.layout,
    recommended: [70, 72],
    monsters: ["sky-jelly", "sky-jelly", "cloud-lamb", "cloud-lamb", "sky-snail"],
    start: CLOUDTOP.at(17.5, 16.8),
    portals: [
      { to: "metro3", ...CLOUDTOP.at(17.5, 19.5), side: "S", title: "The Metro 3" },
      { to: "cloudtop2", ...CLOUDTOP.at(25.6, 0.6), side: "N", title: "The Cloudtop 2" },
    ],
    signpost: { ...CLOUDTOP.at(14.2, 17.2), quests: "cloudtop" },
    trees: [],
    snow: [{ ...CLOUDTOP.at(5, 4.4), rx: 2.2, rz: 1.4 }, { ...CLOUDTOP.at(5.2, 16), rx: 2, rz: 1.3 }, { ...CLOUDTOP.at(29.8, 15.4), rx: 2.2, rz: 1.3 }],
    maxKillsPerMinute: 20,
  },
  temple: {
    title: "The Sunken Temple",
    layout: TEMPLE.layout,
    recommended: [30, null],
    monsters: [],
    start: TEMPLE_GROUND.chambers[0].arrive,
    portals: [],
    trees: [],
    maxKillsPerMinute: 60,
    dungeon: TEMPLE_GROUND,
  },
  cellar: {
    title: "The Café Cellar",
    layout: CELLAR.layout,
    recommended: [10, null],
    monsters: [],
    start: CELLAR_GROUND.chambers[0].arrive,
    portals: [],
    trees: [],
    maxKillsPerMinute: 60,
    dungeon: CELLAR_GROUND,
  },
  quarry: {
    title: "The Dark Quarry",
    layout: QUARRY.layout,
    recommended: [50, null],
    monsters: [],
    start: QUARRY_GROUND.chambers[0].arrive,
    portals: [],
    trees: [],
    maxKillsPerMinute: 60,
    dungeon: QUARRY_GROUND,
  },
  cloudtop2: {
    title: "The Cloudtop 2",
    layout: CLOUD_RING.layout,
    recommended: [71, 73],
    monsters: ["cloud-lamb", "cloud-lamb", "cloud-lamb", "sky-snail", "sky-snail", "sky-ray", "sky-ray"],
    start: CLOUD_RING.at(22, 17.8),
    portals: [
      { to: "cloudtop", ...CLOUD_RING.at(22, 20.4), side: "S", title: "The Cloudtop 1" },
      { to: "cloudtop3", ...CLOUD_RING.at(22, 0.6), side: "N", title: "The Cloudtop 3" },
    ],
    signpost: { ...CLOUD_RING.at(25.2, 17.4), quests: "cloudtop2" },
    trees: [],
    snow: [{ ...CLOUD_RING.at(27.8, 3.5), rx: 2.1, rz: 1.2 }, { ...CLOUD_RING.at(7.6, 16.6), rx: 2, rz: 1 }],
    maxKillsPerMinute: 20,
  },
  cloudtop3: {
    title: "The Cloudtop 3",
    layout: STORM_STEPS.layout,
    recommended: [73, 75],
    monsters: ["sky-ray", "sky-ray", "sky-koi", "thunderhead"],
    start: STORM_STEPS.at(16, 19),
    portals: [{ to: "cloudtop2", ...STORM_STEPS.at(16, 21.7), side: "S", title: "The Cloudtop 2" }],
    signpost: { ...STORM_STEPS.at(19.3, 18.8), quests: "cloudtop3" },
    trees: [],
    snow: [{ ...STORM_STEPS.at(5.4, 4.4), rx: 2.2, rz: 1.3 }, { ...STORM_STEPS.at(26.6, 4.4), rx: 2.2, rz: 1.3 }],
    maxKillsPerMinute: 20,
  },
  // The Blossom Terraces (docs/plains/plans/new-area.md).
  terraces1: {
    title: "The Terraces 1",
    layout: FIRST_STEPS.layout,
    recommended: [34, 36],
    monsters: ["stone-golem", "blossom-hare", "blossom-hare", "stray-kite"],
    start: FIRST_STEPS.at(27.9, 14),
    portals: [
      { to: "outpost", ...FIRST_STEPS.at(30.2, 14), side: "E", title: "The Outpost" },
      { to: "terraces2", ...FIRST_STEPS.at(0.8, 4.2), side: "W", title: "The Terraces 2" },
    ],
    signpost: { ...FIRST_STEPS.at(28.4, 11.6), quests: "terraces1" },
    trees: fieldTrees("terraces1", ["blossom"], TREES_TERRACES1),
    streams: [streamDown(FIRST_STEPS, [24.2, 1.5], [24.9, 6], [23.9, 11.5], [25, 17.6])],
    maxKillsPerMinute: 20,
  },
  terraces2: {
    title: "The Terraces 2",
    layout: TWIN_FALLS.layout,
    recommended: [36, 38],
    monsters: ["lantern-keeper", "stray-kite", "drum-panda"],
    start: TWIN_FALLS.at(29.6, 13.7),
    portals: [
      { to: "terraces1", ...TWIN_FALLS.at(32.2, 13.6), side: "E", title: "The Terraces 1" },
      { to: "terraces3", ...TWIN_FALLS.at(6.4, 0.6), side: "N", title: "The Terraces 3" },
    ],
    signpost: { ...TWIN_FALLS.at(30.2, 11), quests: "terraces2" },
    trees: fieldTrees("terraces2", ["blossom"], TREES_TERRACES2),
    streams: [streamDown(TWIN_FALLS, [12.3, 2.9], [11.7, 7.5], [12.5, 12], [11, 17.3]), streamDown(TWIN_FALLS, [22.6, 2.9], [23.3, 7.5], [22.5, 12], [24.4, 17.1])],
    maxKillsPerMinute: 20,
  },
  terraces3: {
    title: "The Terraces 3",
    layout: LANTERN_WALK.layout,
    recommended: [38, 40],
    monsters: ["drum-panda", "drum-panda", "drum-panda", "drum-panda", "tile-gecko", "tile-gecko", "paper-parasol"],
    start: LANTERN_WALK.at(18.9, 24.4),
    portals: [
      { to: "terraces2", ...LANTERN_WALK.at(18.9, 27.2), side: "S", title: "The Terraces 2" },
      { to: "terraces4", ...LANTERN_WALK.at(4.4, 0.6), side: "N", title: "The Terraces 4" },
    ],
    signpost: { ...LANTERN_WALK.at(20.8, 23.2), quests: "terraces3" },
    trees: [...fieldTrees("terraces3", ["blossom"], TREES_TERRACES3), ...fieldLanterns("terraces3", LANTERNS_TERRACES3)],
    streams: [streamDown(LANTERN_WALK, [12, 1.8], [11.4, 4.6], [12.3, 7.7]), streamDown(LANTERN_WALK, [12.6, 13], [13.2, 17], [11.9, 21.6], [12.7, 26.9])],
    maxKillsPerMinute: 20,
  },
  terraces4: {
    title: "The Terraces 4",
    layout: FESTIVAL_GROUND.layout,
    recommended: [40, 42],
    monsters: ["petal-mantis", "petal-mantis", "petal-mantis", "petal-mantis", "tile-gecko", "tile-gecko", "dango"],
    start: FESTIVAL_GROUND.at(14.5, 17.2),
    portals: [
      { to: "terraces3", ...FESTIVAL_GROUND.at(14.5, 19.7), side: "S", title: "The Terraces 3" },
      { to: "mountains2", ...FESTIVAL_GROUND.at(28.2, 10.3), side: "E", title: "The Mountains 2" },
    ],
    boss: { kind: PAPER_DRAGON_KIND, banner: PAPER_DRAGON_BANNER, drops: PAPER_DRAGON_DROPS, dropChance: BOSS_DROP_CHANCE, weaponLevel: 40, at: FESTIVAL_GROUND.at(14.5, 10.2) },
    signpost: { ...FESTIVAL_GROUND.at(17, 16.2), quests: "terraces4" },
    trees: [...fieldTrees("terraces4", ["blossom"], TREES_TERRACES4), ...fieldLanterns("terraces4", LANTERNS_TERRACES4)],
    maxKillsPerMinute: 20,
  },
};

const SOLIDS = new WeakMap<MapSpec, readonly Spot[]>();
/** The trunks and the keeper you walk round. Kept by the map's spec, so they go with it if a test draws another map. */
const solidsOf = (map: PlainsMap): readonly Spot[] => {
  const spec = PLAINS[map];
  const known = SOLIDS.get(spec);
  if (known) return known;
  const solids = [...spec.trees, ...(spec.keeper ? [spec.keeper] : []), ...(spec.cave?.crystals ?? [])];
  SOLIDS.set(spec, solids);
  return solids;
};
const hasMonsters = (map: PlainsMap) => PLAINS[map].monsters.length > 0;
/** Every map with monsters, quests and a signpost: all but The Outpost and The Lantern Camp. */
export const HUNTING_MAPS = PLAINS_MAPS.filter(hasMonsters);

export const recommendedLabel = (map: PlainsMap) => {
  const [low, high] = PLAINS[map].recommended;
  return high === null ? `Lv. ${low}+` : `Lv. ${low}-${high}`;
};

const ARRIVE_STEP = 1.7;

export const arrivalSpot = (map: PlainsMap, from: unknown): Spot => {
  const portal = PLAINS[map].portals.find((p) => p.to === from);
  if (!portal) return PLAINS[map].start;
  if (portal.side) {
    const inward = INWARD[portal.side];
    return inBounds({ x: portal.x + inward.x * ARRIVE_STEP, z: portal.z + inward.z * ARRIVE_STEP }, map);
  }
  const length = Math.hypot(portal.x, portal.z);
  return inBounds({ x: portal.x - (portal.x / length) * ARRIVE_STEP, z: portal.z - (portal.z / length) * ARRIVE_STEP }, map);
};

const PORTAL_REACH = 0.8;
export const SIGNPOST_REACH = 2;

/**
 * Monster touches and moves hit 15% harder than their table says (docs/plains/plans/skills-layer3.md, round 2 Q5), with
 * your HP and Defence as they were. A monster's numbers are its own level's, whoever fights it: until 17 Dec 2026 a
 * monster above you took 5% less a level and hit 8% harder a level (round 2 Q3, round 3 Q2).
 */
export const MONSTER_STRENGTH = 1.15;
/**
 * The highest monster level that keeps its old strength (Daniel, 18 Dec 2026: "Keep Plains 1 easy": monsters up to about
 * Lv. 3 hit as before, so a new player's first minutes feel the same, and the curve takes over after that). The green
 * (Lv. 1) and blue (Lv. 3) snails; the red snail (Lv. 5) is the first monster 15% harder.
 */
export const GENTLE_UP_TO = 3;
/** How much harder than its table a monster of `kind` hits: 1 up to Lv. `GENTLE_UP_TO`, `MONSTER_STRENGTH` above. */
export const strengthOf = (kind: MonsterKind) => (MONSTERS[kind].level <= GENTLE_UP_TO ? 1 : MONSTER_STRENGTH);

/**
 * How long after a snail last hurt you a map teleport is refused (Daniel, 4 Dec: "can't click on a place to tp
 * to if you have been attacked recently"). Six seconds: longer than a snail's chase reaches, short enough to
 * walk off and try again. Leaving through a portal or the menu is never refused.
 */
export const TELEPORT_CALM_MS = 6000;
export const mayTeleport = (f: Pick<Fighter, "dead" | "hurtAt">, now: number) => !f.dead && (f.hurtAt === null || now - f.hurtAt >= TELEPORT_CALM_MS);

/** The lowest level that may enter a map: its recommended range's low end (Daniel, 5 Dec: "only being able to tp to places your level or under"). */
export const levelToEnter = (map: PlainsMap) => PLAINS[map].recommended[0];
/** Whether `level` is below the map's entry level: Convex's travel, the room's portals and teleports all refuse it. */
export const tooLowFor = (level: number, to: Portal["to"]) => isPlainsMap(to) && levelToEnter(to) > level;
/** A map with no monsters (The Outpost, The Lantern Camp) only shuts its teleport below its level: its portal takes anyone (Daniel, 8 Dec, Q13). */
export const isDungeon = isDungeonPlace;
export const walksInAtAnyLevel = (to: Portal["to"]) => isPlainsMap(to) && !hasMonsters(to) && !isDungeon(to);
export const tooLowNotice = (to: PlainsMap) => `Reach Lv. ${levelToEnter(to)} to go to ${PLAINS[to].title}.`;

type Progress = { level: number; exp: number };

export const gainExp = (progress: Progress, amount: number): Progress & { levels: number } => {
  let { level, exp } = progress;
  let levels = 0;
  exp += Math.max(0, amount);
  while (level < MAX_LEVEL && exp >= expToNext(level)) {
    exp -= expToNext(level);
    level += 1;
    levels += 1;
  }
  if (level >= MAX_LEVEL) exp = 0;
  return { level, exp, levels };
};

export const settledProgress = (progress: Progress): Progress => {
  const settled = gainExp({ level: Math.min(MAX_LEVEL, Math.max(1, progress.level)), exp: progress.exp }, 0);
  return { level: settled.level, exp: settled.exp };
};


export const deathPenalty = (progress: Progress): Progress & { lost: number } => {
  const lost = Math.floor(progress.exp / 2);
  return { level: progress.level, exp: progress.exp - lost, lost };
};

type Stick = { x: number; z: number };
export type Input = { stick: Stick | null; walkTo: Spot | null; attack: boolean };

export type Fighter = {
  id: string;
  x: number;
  z: number;
  heading: number;
  walking: boolean;
  /** (room only) Which way they last stepped while walking: lock-on can turn `heading` to face something else. */
  strideHeading?: number;
  /** (room only) Their phone is from before 19 Dec 2026 and draws only the fliers' old dives (`newFlierMove`). */
  flyersBefore?: true;
  questWants?: Readonly<Partial<Record<MonsterKind, number>>>;
  level: number;
  exp: number;
  hp: number;
  input: Input;
  swingAt: number | null;
  swingLanded: boolean;
  /** When attack was last pressed, until a swing starts for it or PRESS_KEEP_MS (and the room's slack) runs out. */
  pressedAt: number | null;
  /** The room hasn't heard from this phone for AWAY_MS. */
  away: boolean;
  /** Where the phone showed you when you pressed attack, and when the room heard it. */
  aim: (Spot & { heading: number; at: number }) | null;
  /** The phone's aim for this swing, as an offset from the room's own copy of you: the swing lands from there. */
  swingFrom: { dx: number; dz: number; heading: number } | null;
  nextSwingAt: number;
  potions: Potions;
  nextDrinkAt: number;
  unseen?: readonly MonsterKind[];
  drinking: PotionId | null;
  guardUntil: number;
  /** Which monster's burst or bones left the guard running now (`burstGuard`), so only its own next bite or bone passes it. */
  guardBy?: number;
  lockedOn: number | null;
  facingHold: number | null;
  autoLock: boolean;
  push: Push | null;
  portalSince: number | null;
  /** A monster's push put it where it stands, and it hasn't moved itself since: a gate there doesn't count down (`standOnPortal`). */
  shoved: boolean;
  /** The Metro 4: the lever it stands on and since when (`throwLevers`); a push onto one never starts it, as at a gate. */
  leverSince?: { n: number; at: number; thrown?: true };
  /** The Runaway Engine ran you over and you are still under it, so it hits once a pass (`runOver`). The room's own; not sent to phones. */
  underEngine?: true;
  dead: boolean;
  gear: Equipped;
  reportsTouch: boolean;
  reported: number | null;
  contactSince: number | null;
  /** When a snail last hurt you: a teleport waits TELEPORT_CALM_MS after it. */
  hurtAt: number | null;
  rewind: number;
  lead: number;
  skills: Learned;
  job?: Job;
  jobSkills?: LearnedJobSkills;
  leechedAt?: number;
  stolen?: { at: number; healed: number };
  blessedAt?: number;
  embers?: { monster: number; next: number; left: number; damage: number }[];
  readyAt: Partial<Record<CastSkill, number>>;
  cast: Cast | null;
  /** When this fighter last Blinked or Warped: the cast is gone at once, and a train spares Blink's moment. */
  blinkedAt?: number;
  charging: number | null;
  charged: CastSkill | null;
  /** Tempest: how many of its hits this hold has landed (it hits as you start to hold it, then every `spinMs`). */
  spun?: number;
  safe: { from: number; until: number } | null;
  /** Iron Wall or an upgrade of it, or a War Cry another Warrior shared: how much less damage, until when, and (Fortress) nothing knocks you back meanwhile. */
  /** A guard (Iron Wall and what grows from it). Thornwall's `thorns`: what each monster that hurts them takes back, in weapon hits. */
  wall: { until: number; cut: number; steady?: boolean; thorns?: number } | null;
  /** Rallying Cry from another player: until when they hit `more` harder and walk `more` quicker. */
  rally?: { until: number; more: number; by: string; /** False for a phone from before round 9: it gets the damage, not the pace, which it couldn't predict. */ walk?: false } | null;
  /** Their phone is from before Rallying Cry (round 9): a lift doesn't hurry them, as the phone wouldn't walk them faster. */
  paceBefore9?: true;
  /** Arcane Orb's orb, rolling (`orbRoll`). */
  orb?: OrbRolling | null;
  /** Hawk Companion's hawk (or an upgrade's), while it stays (`hawkFly`). Undefined on a fighter saved before it. */
  hawk?: HawkFlying | null;
  /** Shadow Clone's shadows (or an upgrade's), while they stay (`shadowCopies`). Undefined on a fighter saved before them. */
  shadows?: ShadowsOut | null;
  /** Aftershock's second ring, still to come where the Warrior landed (`aftershock`). Undefined on a fighter saved before it. */
  quake?: Quake | null;
  /** Last Stand: until when nothing knocks this Warrior back (`standsFirm`), whatever guard they have. */
  steadyUntil?: number;
  /**
   * The monster this fighter last aimed a hit at (`hitLast`): what their hawk pecks. A rain, a wall or a star moves it
   * only when nothing is there. Forgotten when they die or call a hawk.
   */
  lastHit?: { id: number; at: number } | null;
  /** Guardian Light's shield: the HP it still soaks up, until it runs out or its time is up. */
  shield?: { until: number; left: number } | null;
  volley: Volley | null;
  /**
   * The Mage's Meteor Orb or Meteor Shower, falling: a volley of its own, so a meteor and a Warp or Singularity cast
   * after it don't cancel each other (Fable on #1025). Undefined on a fighter saved before it.
   */
  meteor?: Volley | null;
  /** The Sanctuary this Mage laid, while it heals. */
  haven?: Haven | null;
  /** The monster this Mage's last Pyroblast left burning, while it burns. */
  burning?: Burning | null;
  /** Lifeward's ward: until when a hit that would fell this fighter leaves them at 1 HP and heals `heal` of their top HP instead, once. */
  ward?: { until: number; heal: number; /** The Mage who cast it: a save's heal is theirs. */ by: string } | null;
  /** Shadow Step: until when the Rogue's next stab is a sure critical hit, and what it adds to the critical multiplier. */
  /** `left`: how many stabs it still primes (Twin Shadows' two); one when not given. */
  primed?: { until: number; bonus: number; left?: number } | null;
  /** Juggernaut: the next swing on this monster, before `until`, is a sure critical hit. */
  sureSwing?: { monster: number; until: number } | null;
  /** Smoke Screen's cloud, where the Rogue stepped from: every player in it is lost to the monsters chasing them until `until`. */
  cloud?: Spot & { radius: number; at: number; until: number };
  chilledUntil?: number;
  /** Until when the Crystal Spider's lights out keeps their own light at DIMMED_SHARE of its reach. */
  dimmedUntil?: number;
  /** When the last Pierce lunge began, kept past the cast so a late touch report can tell the lunge was shielded. */
  lungedAt: number | null;
  /**
   * The last Trample: its way, and the monsters it has hit so far. Each is hit as the Warrior reaches it, and bumps
   * reported for its run don't count, even after its cast is over (CodeRabbit on #867).
   */
  trample?: Trample | null;
  asks: CastAsk[];
  party?: PartyView | null;
  ult: number;
  ultimate: UltimateOn | null;
  /** A scorpion's poison: the monster that stung, how many hits of it are left and when the next lands. */
  poison?: Poisoned | null;
  /** Since when they've stood at the map's healing spot (The Outpost's bonfire), counted on by one tick per heal. */
  restSince?: number | null;
  reviveSince?: number;
};
type Poisoned = { monster: number; kind: MonsterKind; left: number; next: number };

type GaleFlight = Spot & { heading: number; launch: number; length: number; flown: number; hit: number[] };
export type UltimateOn = { skill: UltimateId; at: number; until: number; next?: number; arrow?: GaleFlight };

const ultimateNow = (f: { ultimate?: Pick<UltimateOn, "skill" | "until"> | null }, skill: UltimateId, now: number) => f.ultimate !== undefined && f.ultimate !== null && f.ultimate.skill === skill && now < f.ultimate.until;
export const ultimateHaste = (f: { ultimate?: Pick<UltimateOn, "skill" | "until"> | null }, now: number) => (ultimateNow(f, "rage", now) ? RAGE.swing : 1);
export const ultimatePace = (f: { ultimate?: Pick<UltimateOn, "skill" | "until"> | null }, now: number) => (ultimateNow(f, "rage", now) ? RAGE.walk : ultimateNow(f, "arcanebeam", now) ? BEAM.walk : 1);
export const CHILLED_PACE = 0.55;
/** How fast someone walks for the moment: an Ultimate's pace, and the Great Yeti's ice breath on them. */
export const walkPace = (f: { ultimate?: Pick<UltimateOn, "skill" | "until"> | null; chilledUntil?: number; rally?: Pick<Rally, "until" | "more" | "walk"> | null }, now: number) =>
  ultimatePace(f, now) * (f.chilledUntil !== undefined && now < f.chilledUntil ? CHILLED_PACE : 1) * (f.rally?.walk === false ? 1 : rallied(f.rally, now));
type Rally = NonNullable<Fighter["rally"]>;
/** Rallying Cry's lift, on someone it covers: 1 and its share more while it lasts, else 1. */
export const rallied = (rally: Pick<Rally, "until" | "more"> | null | undefined, now: number) => (rally && now < rally.until ? 1 + rally.more : 1);
export const veiled = (f: { ultimate?: Pick<UltimateOn, "skill" | "until"> | null }, now: number) => ultimateNow(f, "shadowveil", now);
export const raging = (f: { ultimate?: Pick<UltimateOn, "skill" | "until"> | null }, now: number) => ultimateNow(f, "rage", now);

export type CastPhase = "cast" | "charge" | "release" | "cancel";
export const CAST_PHASES: readonly CastPhase[] = ["cast", "charge", "release", "cancel"];
export type Cast = { skill: CastSkill; at: number; heading: number; level: number; landed: boolean; target?: number | null; hitsAt?: number[]; size?: number; share?: number; moveMs?: number; /** Where Nova Step landed, or Dagger Volley was thrown from: its burst or fan is there, wherever the caster has been moved since. */ spot?: Spot; /** Guardian Leap (or Last Stand): the party member it leapt to, guarded on landing. */ friend?: string };
/** Aftershock's second ring: where, when, and what it does. */
export type Quake = Spot & { at: number; share: number; radius: number; skill: LeapSkill };
type CastAsk = { skill: CastSkill; phase: CastPhase; aim: Spot | null; steered?: boolean; heldMs?: number; spot?: Spot; at: number };
/** Pulses on a spot: Arrow Rain's volleys, or (`skill: "warp"`) a wormhole, whose pulses drag `pull` units toward its middle. */
/**
 * Arcane Orb's orb (or Orb Explosion's, Chain Reaction's): it rolls from (`x`, `z`) along `heading`, `rolled` units so
 * far of `length`. Each monster it has touched, when, and how many of its hits have landed on it.
 */
/**
 * Hawk Companion's hawk: it stays until `until`, its next peck at `next`, on the monster its Archer hit last (`on`, null
 * while there is none in reach). `pecks` landed so far (Sky Hunter's every fourth a dive); Eagle Eye's marks, newest first.
 */
export type HawkFlying = { skill: HawkSkill; level: number; at: number; until: number; next: number; pecks: number; on: number | null; marked: number[] };

/** Shadow Clone's shadows (or an upgrade's), while they stay (`shadowCopies`). */
export type ShadowsOut = { skill: CloneSkill; level: number; at: number; until: number };
/** A hit of the Rogue's the shadows copy once it is done (`shadowCopies`): its monster, and what it did before the monster's own cuts. */
type Copied = {
  by: string;
  monster: Monster;
  struck: number;
  /** `struck` as it would have been without its crit: what a shadow copies but Shadow Dance's. */
  plain: number;
  crit: boolean;
  /** The skill whose hit it copies (none, a basic stab): a copy that kills what Assassinate struck makes it ready again. */
  skill?: CastSkill;
  /** Whether Twin Fang's and Shadow Dance's shadows copy it: a hit on one monster always, an area's only on the target. */
  onTarget: boolean;
};

export type OrbRolling = Spot & { skill: "arcaneorb" | "orbexplosion" | "chainreaction"; level: number; heading: number; at: number; length: number; rolled: number; touched: { id: number; at: number; landed: number }[] };

export type Volley = Spot & { at: number; every: number; ticks: number; landed: number; radius: number; share: number; skill?: JobSkillId; pull?: number; /** Singularity: its last pulse is a collapse of this share, and drags nothing. */ collapse?: number; /** Storm Wall: its volleys land on a wall across the aim, `dx`/`dz` the way from the Archer to the spot, not on a circle. */ wall?: { dx: number; dz: number; length: number; depth: number }; /** Starfall: where each great arrow lands, one a tick, in place of the spot. */ marks?: Spot[] };
/** A healing circle that stays: heals everyone on it each `every` ms, `ticks` times. Hallowed Ground's also burns every monster on it for `burn` of a weapon hit. */
export type Haven = Spot & { at: number; every: number; ticks: number; landed: number; radius: number; amount: number; others: number; burn?: number };
/** Pyroblast's burn on the monster it hit: `share` of a weapon hit each `every` ms, `ticks` times. */
export type Burning = { monster: number; at: number; every: number; ticks: number; landed: number; share: number };

/** `shoved`: a monster's push on a fighter, not its own dash or lunge. */
/** `over`: a Leap in the air, which passes over the trees (not the blocks) and comes down out of them, where `pushEnd` says. */
export type Push = { x: number; z: number; speed: number; left: number; wait: number; shoved?: boolean; over?: true };

type Barb = { by: string; prefix: string; more: number; until: number };

export type Monster = {
  id: number;
  kind: MonsterKind;
  x: number;
  z: number;
  heading: number;
  moving: boolean;
  hp: number;
  chasing: string | null;
  farSince: number | null;
  wanderTo: Spot | null;
  restUntil: number;
  damage: Record<string, number>;
  hitAt: number;
  /** Who last hit it, and when (not a burn's tick or a torn barb): Smoke Screen doesn't hide a player from a monster they hit while in it. The room's own. */
  struck?: { by: string; at: number };
  stunUntil: number;
  push: Push | null;
  bornAt: number;
  /** Which of the map's `drains` it lives in (the drain eel). The room's own: phones aren't sent it. */
  drain?: number;
  stompAt?: number | null;
  /** The stomp it is winding up is its second in a row (`StompSpec.again`). */
  stompAgain?: boolean;
  nextStompAt?: number;
  /** The special move it's making (MoveSpec), and when it may start the next. */
  move?: Move | null;
  nextMoveAt?: number;
  aloftSince?: number | null;
  /** The HP the bat's last bites drained (`drainFrom`): `hp` in all, from whom, the last at `at`. */
  drained?: { at: number; hp: number; from: string[] };
  /** (room only) Which end of its pass the vulture is gliding to (`glidePast`). */
  passSide?: 1 | -1;
  lowUntil?: number;
  trampled?: string[];
  /** Until when a Pinning Shot holds it where it is: it can't walk, chase, be knocked back or start a move, but still hurts whoever touches it. */
  pinnedUntil?: number;
  /** When the pin it is under began, so the phone draws it arriving once, not again with each later hit. */
  pinnedAt?: number;
  /** Nailing Shot: the Archer whose own hits on it do `more` more, until when. A boss too, though it is never pinned. */
  nailed?: { by: string; until: number; more: number };
  /** Scout Hawk's or Eagle Eye's mark: until then it takes `more` more from everyone's hits. */
  spotted?: { by: string; until: number; more: number };
  exposed?: { until: number; more: number };
  /** Barbed Volley's barb, thrown by `by`: the next hit on it tears it out for `more` of their weapon hit (`tearBarb`). */
  barb?: Barb;
  /** Until when a Suppressing Fire arrow keeps it from starting a move. Never a boss. */
  hushedUntil?: number;
  /** Smoke Bomb: the fighter it lost, and until when. It chases them again then, or at once if they hit it. */
  lost?: { fighter: string; until: number };
  /** Until when a Stunning Charge stuns it: it can't walk, chase, start a move or hurt anyone it touches. Never a boss. */
  dazedUntil?: number;
  /** War Cry: the Warrior it has turned on, and until when. Until then a hit from anyone else doesn't turn it away. */
  taunt?: { fighter: string; until: number };
  /** It went after whoever it chases by itself (`MonsterSpec.hunts`), not because they hit it: a blind one in light lets them go. */
  hunting?: true;
  /** Blind and in the light (the pale newt), it sleeps where it is until something hits it. Sent to phones, which draw a "z z". */
  asleep?: true;
  /** When its next lights out is due (`MonsterSpec.lightsOut`), from when it first chases someone. */
  nextLightsOutAt?: number;
  /** The crystals that have dazzled it since its last lights out: each does once between two. */
  dazzledBy?: string[];
  /** When it next blinks (`MonsterSpec.blinks`), and when it last did: phones fade it out and in round that. */
  nextBlinkAt?: number;
  blinkAt?: number;
  /** How many moves it has made (`MonsterSpec.windsDown`, the clockwork porter). The room's own. */
  wound?: number;
  slammedLast?: true;
  /** Where its string is tied (`MonsterSpec.tether`): where it came. Phones draw the post and the string. */
  post?: Spot;
  /**
   * The Runaway Engine on its rails (`runEngine`), the room's own: how far it is round its loop clockwise from the first
   * corner, until when it stands at a corner, and the spur it is out on, how far along and whether it is backing out.
   */
  level?: number;
  top?: number;
  sealed?: true;
  called?: true;
  rail?: { along: number; stopUntil: number; spur?: { n: number; out: number; back: boolean } };
};

export const pinned = (m: Pick<Monster, "pinnedUntil">, now: number) => m.pinnedUntil !== undefined && now < m.pinnedUntil;
const dazed = (m: Pick<Monster, "dazedUntil">, now: number) => m.dazedUntil !== undefined && now < m.dazedUntil;
/**
 * Under ground (the mole): all the time it isn't up, dizzy, after coming up under someone. Nobody can hit it, aim at it
 * or lock on to it, and it touches nobody; it still chases, as a mound. Phones tell it the same way, from `dazedUntil`.
 */
export const buried = (m: Pick<Monster, "kind" | "dazedUntil">, now: number) => MONSTERS[m.kind].digs !== undefined && !dazed(m, now);
/** Up on the roof (the Crystal Spider, from its screech until its drop lands): nobody can hit it, aim at it or lock on to it. */
export const onRoof = (m: Pick<Monster, "kind" | "aloftSince">, now: number) => MONSTERS[m.kind].lightsOut !== undefined && outOfReach(m, now);
/** Out of every hit's way: a mole under ground, or the Crystal Spider on the roof. */
const unreachable = (m: Pick<Monster, "kind" | "dazedUntil" | "aloftSince" | "sealed">, now: number) => buried(m, now) || onRoof(m, now) || m.sealed === true;
/** The share of a hit a shell takes (docs/plains/plans/caverns.md, "Monsters"). */
export const SHELL_TAKES = 0.4;
/** A crystal crab's shell covers all but the back: a hit from within this angle of straight behind it gets through. */
const SHELL_OPEN = Math.PI / 4;
/** Whether a monster's shell takes some of a hit from `from`: a crab's from the front or sides, a boulder bug's while it is curled up. */
export const shellTakes = (m: Pick<Monster, "kind" | "x" | "z" | "heading" | "move">, from: Spot) => {
  const shell = MONSTERS[m.kind].shell;
  if (shell === "curled") return moving(m);
  if (shell !== "front") return false;
  const toward = Math.atan2(from.x - m.x, from.z - m.z);
  const off = Math.abs(Math.atan2(Math.sin(toward - m.heading), Math.cos(toward - m.heading)));
  return Math.hypot(from.x - m.x, from.z - m.z) < 1e-6 || off < Math.PI - SHELL_OPEN;
};

export const outOfReach = (m: Pick<Monster, "aloftSince">, at: number) => m.aloftSince !== undefined && m.aloftSince !== null && at >= m.aloftSince;

export type FieldEvent =
  | DungeonEvent
  | { kind: "hit"; monster: number; by: string; damage: number; x: number; z: number; at: number; skill?: CastSkill; left?: number; crit?: boolean; from?: Spot; /** Its shell took SHELL_TAKES of it (the crystal crab, the boulder bug curled up): drawn grey, with a small shield. */ shell?: true; /** How wide the burst around this hit is drawn (Fireball). */ burst?: number; /** Where that burst is drawn, when not on this hit's monster: a Chain Reaction burst round a monster it killed. */ burstFrom?: Spot; /** Where this hit pushes its monster from, when that isn't the fighter: the middle of a burst. */ pushedFrom?: Spot; /** The spot this hit drags its monster toward, instead of knocking it back: the middle of a wormhole (Warp). */ pull?: Spot; /** A burn's tick (Pyroblast, Hallowed Ground): it neither stuns nor pushes its monster, so the phone plays no knockback for it. */ burn?: true; /** Barbed Volley's barb torn out (`tearBarb`): a red tear. */ torn?: true; /** Stagger Blow broke the move this monster was making, and it can't start another for a while: its wind-up ring shatters. */ staggered?: true; /** Battering Ram carries this monster: the room moves it, so the phone plays no knockback for it. */ carried?: true; /** Aftershock's landing holds this monster where it stands for its second ring: the phone plays no knockback for it (CodeRabbit on #1032). */ held?: true; /** Assassinate killed: it is ready again at once. */ again?: true; /** The sure crit of a skill that has one (Deadeye's third arrow): the phone draws its arrow gold, and a lucky crit plain. */ sure?: true; /** Sky Hunter's dive: phones draw a burst on the ground under its monster, and stars over it while it is stunned (`dazedUntil`). */ dive?: true }
  | { kind: "cast"; fighter: string; skill: CastSkill; at: number; x: number; z: number; heading: number; to?: Spot; target?: number | null; size?: number; lasts?: number; spot?: Spot }
  | { kind: "fizzle"; fighter: string; skill: CastSkill }
  | { kind: "heal"; fighter: string; by: string; healed: number; /** A healing spot's tick (The Outpost's bonfire), not a skill's. */ rest?: true; /** Lifeward's ward kept them from falling: `healed` counts the 1 HP they were left on. */ saved?: true }
  | { kind: "miss"; fighter: string; from?: Spot; to?: Spot }
  | { kind: "shot"; fighter: string; skill: CastSkill; from: Spot; to: Spot; /** When it was loosed on the room's clock, which a catch-up batch's stamp may be past: its hits carry the same. */ at?: number }
  /** `blocked`: how much of the hit a shield took (Guardian Light); `damage` is what got through, 0 when it took it all. */
  | { kind: "hurt"; fighter: string; damage: number; blocked?: number; /** A scorpion's poison, not a hit: phones show it green. */ poison?: true; /** A train's, on The Metro: it took TRAIN_HURT_SHARE and threw you off the line. */ train?: true }
  /** A train ran a monster over (The Metro): TRAIN_MONSTER_SHARE of its most HP, by nobody; `left` is what it has after. */
  | { kind: "run-over"; monster: number; damage: number; x: number; z: number; left: number }
  /** A lever on The Metro 4 thrown: its spur's points are set for POINTS_SET_MS. */
  | { kind: "lever"; lever: number; by: string }
  /** The Runaway Engine hit a buffer stop: dazed, it takes ENGINE_DAZED_TAKES of a hit for BUFFER_DAZE_MS. */
  | { kind: "buffer"; monster: number; x: number; z: number }
  /** A fuse sprite's shock jumped from the one it hurt to another near them (`MonsterSpec.arcs`). */
  | { kind: "arc"; monster: number; from: string; to: string }
  /** `to` and `wait`: where the lethal hit's knockback ends and its hit-stop, so phones play it before the fade (added 5 Dec; older rooms leave them out). */
  | { kind: "kill"; monster: number; monsterKind: MonsterKind; x: number; z: number; exp: Record<string, number>; to?: Spot; wait?: number; level?: number; when?: number }
  | { kind: "spoil"; item: SpoilId; to: string; x: number; z: number }
  | { kind: "gear"; item: GearId; to: string; x: number; z: number }
  | { kind: "drink"; fighter: string; potion: PotionId; healed: number; left: number }
  | { kind: "level"; fighter: string; level: number }
  | { kind: "died"; fighter: string; lost: number }
  | { kind: "portal"; fighter: string; to: Portal["to"] | DungeonDoor }
  | { kind: "boss"; monsterKind: MonsterKind; message: string }
  | { kind: "stomp"; monster: number; x: number; z: number; radius: number }
  /** A monster's special move landed at (x, z): a coconut, or a snake's lunge ending there. */
  | { kind: "landed"; monster: number; move: MoveKind; x: number; z: number; radius: number; step?: number };

export type Field = {
  map: PlainsMap;
  now: number;
  fighters: Record<string, Fighter>;
  monsters: Monster[];
  /** Barbed monsters hit this step, each with the barb it had, torn out once the hit that tore it is done (`tearBarbs`). */
  tears?: { target: Monster; barb: Barb }[];
  /** Hits this step that a Rogue's shadows copy once each is done (`shadowCopies`). */
  copies?: Copied[];
  /** Monsters that hurt a Warrior in a Thornwall this step, hurt back once the step's moves and touches are done (`thornsBack`). */
  thorns?: { fighter: string; monster: Monster; share: number }[];
  respawns: number[];
  /**
   * The kind each kill took, oldest first, beside `respawns` (every respawn
   * waits the same RESPAWN_MS, so they come due in this order): a kill brings
   * back its own kind, and a map never drifts to one kind (Daniel, 7 Dec:
   * "sometimes there's just one type of mob").
   */
  owed: MonsterKind[];
  nextId: number;
  seed: number;
  trail: Trail[];
  /** Swings the room didn't land, and why, for the dev room's log. */
  refused: string[];
  bossAt?: number | null;
  /** When the map's mini boss comes next: null while it is out. */
  miniAt?: number | null;
  /** A dark map's crystals that have been hit: until when each is lit (`CRYSTAL_LIT_MS` from its last hit). */
  lit?: Record<string, number>;
  /** The Metro: each track's next train, by its place in `MapSpec.tracks`, and whether it has come out yet (`struck`). */
  trains?: Train[];
  /** The Metro's drains, by their place in `MapSpec.drains`: when each one's eel comes back, null while it is out. */
  drainEels?: (number | null)[];
  /** The Metro 4's levers, by their place in `EngineRails.levers`: until when its points are set, and when it can be thrown again. */
  levers?: Lever[];
  dungeon?: DungeonRun;
};

export type Lever = { setUntil: number | null; readyAt: number };

export type Train = { at: number; struck?: true };

type Trail = { at: number; monsters: Map<number, Spot>; fighters: Map<string, Spot>; aloft: ReadonlySet<number> };

export const STEP_MS = 50;
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
/**
 * Trees standing in every field map (Daniel, 4 Dec: "make them an actual thing
 * that you have to go around and collision"). Only the trunk is solid, so you
 * can walk behind a canopy; the field fades a tree you're near or behind.
 * Clear of the portals, where you arrive and the signpost.
 */
export const TREE_TRUNK = 0.45;
export const treesOf = (map: PlainsMap) => PLAINS[map].trees;

/** Out of any trunk you'd be inside, to its edge: walking into a tree stops you, and walking past it slides you round. */
const outOfTrees = (at: Spot, map: PlainsMap): Spot => {
  for (const tree of solidsOf(map)) {
    const dx = at.x - tree.x;
    const dz = at.z - tree.z;
    const gap = Math.hypot(dx, dz);
    if (gap >= TREE_TRUNK) continue;
    const outward = gap < 1e-6 ? { x: tree.x + TREE_TRUNK, z: tree.z } : { x: tree.x + (dx / gap) * TREE_TRUNK, z: tree.z + (dz / gap) * TREE_TRUNK };
    return inMap(outward, map);
  }
  return at;
};

const inMap = (at: Spot, map: PlainsMap): Spot => {
  const { minX, maxX, minZ, maxZ } = edgesOf(map);
  return { x: clamp(at.x, minX, maxX), z: clamp(at.z, minZ, maxZ) };
};

/** Inside the field, out of its blocks and out of the trees: the nearest open ground to a spot, in the room and on the phone alike. */
export const inBounds = (at: Spot, map: PlainsMap): Spot => outOfTrees(outOfBlocks(PLAINS[map].layout, inMap(at, map)), map);

/** Where a move from one spot toward another ends up: every step, push and teleport goes through here, so none of them crosses a block, but the Mage's blinks (`blinkEnd`). */
export const moveTo = (from: Spot, to: Spot, map: PlainsMap): Spot => inBounds(glide(PLAINS[map].layout, from, to), map);
/** `moveTo` in the air: the blocks stop it, the trees don't. */
const overTrees = (from: Spot, to: Spot, map: PlainsMap): Spot => outOfBlocks(PLAINS[map].layout, inMap(glide(PLAINS[map].layout, from, to), map));
/** A move while a push is under way: `overTrees` while a Leap is still in the air, else `moveTo`. The room's slide and the phone's correction both go through here. */
export const pushedMoveTo = (from: Spot, to: Spot, map: PlainsMap, push: Push | null): Spot => (push?.over === true ? overTrees(from, to, map) : moveTo(from, to, map));

const random = (field: Field) => {
  field.seed = (field.seed + 0x6d2b79f5) | 0;
  let t = field.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const between = (field: Field, low: number, high: number) => low + random(field) * (high - low);

const facing = (heading: number) => ({ x: Math.sin(heading), z: Math.cos(heading) });

const hashShare = (text: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0) / 4294967296;
};

const rollBetween = (share: number, low: number, high: number) => low + Math.floor(share * (high - low + 1));

export const gapAfter = (gap: Gap, monsterId: number, now: number) => rollBetween(hashShare(`gap:${monsterId}:${now}`), gap.min, gap.max);

type Armed = { gear?: unknown; job?: Job };

/**
 * One sword roll, for a swing (share 1) and for each skill (its share), so
 * the phone and the room can't work them out differently. The roll is a hash
 * of who, what and the monster's HP, so both get the same number.
 */
const weaponRoll = (fighter: Pick<Fighter, "id" | "level"> & Armed, monster: Pick<Monster, "id" | "kind" | "hp">, prefix: string, share: number) => {
  const { min, max } = swordDamage(fighter.level, gearSeen(fighter.gear).sword);
  const roll = rollBetween(hashShare(`${prefix}:${fighter.id}:${monster.id}:${monster.hp}`), min, max);
  return Math.max(1, Math.round(roll * share));
};

/** `own`: a skill's own chance (Backstab), in place of the class's; Shadow Veil's is higher still. */
export const isCrit = (fighter: Pick<Fighter, "id"> & { job?: Job; ultimate?: UltimateOn | null }, monster: Pick<Monster, "id" | "hp">, prefix: string, now = -Infinity, own?: number) => {
  const veil = fighter.ultimate?.skill === "shadowveil" && now < fighter.ultimate.until;
  // Awakening: 25 points more, on whatever the hit's chance is.
  const awake = fighter.ultimate?.skill === "rage" && now < fighter.ultimate.until ? RAGE.crit : 0;
  const chance = (veil ? Math.max(VEIL.crit, own ?? 0) : (own ?? critChanceOf(fighter.job))) + awake;
  return chance > 0 && hashShare(`crit:${prefix}:${fighter.id}:${monster.id}:${monster.hp}`) < chance;
};

const weaponHit = (fighter: Pick<Fighter, "id" | "level"> & Armed & { ultimate?: UltimateOn | null; rally?: Fighter["rally"] }, monster: Pick<Monster, "id" | "kind" | "hp">, prefix: string, share: number, now?: number, critChance?: number) => {
  // Rallying Cry: every hit of someone it covers does its share more while it lasts.
  const base = Math.max(1, Math.round(weaponRoll(fighter, monster, prefix, share) * (now === undefined ? 1 : rallied(fighter.rally, now))));
  const crit = isCrit(fighter, monster, prefix, now, critChance);
  return { damage: crit ? Math.max(1, Math.round(base * critMultiplierOf(fighter.job))) : base, crit, base };
};

export const swordRoll = (fighter: Pick<Fighter, "id" | "level"> & Armed, monster: Pick<Monster, "id" | "kind" | "hp">) => weaponHit(fighter, monster, "sword", basicShareOf(fighter.job)).damage;

export const touchRoll = (fighter: Pick<Fighter, "id" | "level" | "hp"> & Armed, monster: Pick<Monster, "id" | "kind" | "level">) => {
  const spec = MONSTERS[monster.kind];
  const roll = rollBetween(hashShare(`touch:${fighter.id}:${monster.id}:${fighter.hp}`), spec.touch.min, spec.touch.max);
  return hitTaken(roll, strengthOf(monster.kind) * levelStrength(MONSTERS[monster.kind].level, monster.level), defenceOf(gearSeen(fighter.gear)));
};

const stompRoll = (fighter: Pick<Fighter, "id" | "level" | "hp"> & Armed, monster: Pick<Monster, "id" | "kind" | "level">) => {
  const spec = MONSTERS[monster.kind];
  const damage = spec.stomp?.damage ?? { min: 0, max: 0 };
  const roll = rollBetween(hashShare(`stomp:${fighter.id}:${monster.id}:${fighter.hp}`), damage.min, damage.max);
  return hitTaken(roll, strengthOf(monster.kind) * levelStrength(MONSTERS[monster.kind].level, monster.level), defenceOf(gearSeen(fighter.gear)));
};

const moveRoll = (fighter: Pick<Fighter, "id" | "level" | "hp"> & Armed, monster: Pick<Monster, "id" | "kind" | "level">, damage: { min: number; max: number }) => {
  const roll = rollBetween(hashShare(`move:${fighter.id}:${monster.id}:${fighter.hp}`), damage.min, damage.max);
  return hitTaken(roll, strengthOf(monster.kind) * levelStrength(MONSTERS[monster.kind].level, monster.level), defenceOf(gearSeen(fighter.gear)));
};

const bossOf = (kind: MonsterKind): BossSpec | undefined => PLAINS_MAPS.map((map) => PLAINS[map].boss).find((boss) => boss?.kind === kind);
/** The class weapons a boss can drop, one for each class. */
const bossWeapons = (boss: BossSpec): GearId[] => (boss.weaponLevel === undefined ? [] : JOB_IDS.flatMap((job) => classWeaponAt(boss.weaponLevel ?? 0, job) ?? []));
/** Every piece a boss of this kind can drop, for any class. */
export const bossDrops = (kind: MonsterKind): GearId[] => {
  const boss = bossOf(kind);
  return boss ? [...boss.drops, ...bossWeapons(boss), ...(boss.prize ? [boss.prize.item] : [])] : [];
};

/** A boss's own prize (the Crystal Spider's Crystal helmet): its own roll of the kill, to the top damage dealer alone. */
export const bossPrizeFor = (kind: MonsterKind, monsterId: number, to: string, at: number): GearId | null => {
  const prize = bossOf(kind)?.prize;
  return prize && hashShare(`boss-prize:${kind}:${monsterId}:${to}:${at}`) < prize.chance ? prize.item : null;
};

/**
 * A boss kill's drop: a 1 in 10 roll of the kill, from `to` (the top damage dealer), so their mates get the same roll.
 * It picks evenly among the boss's armour and, for a boss with `weaponLevel`, a class weapon: then each gets their own
 * class's (`job`); someone with no class gets one of the armour pieces instead.
 */
export const bossDropFor = (kind: MonsterKind, monsterId: number, to: string, at: number, job?: Job): GearId | null => {
  const boss = bossOf(kind);
  if (!boss) return null;
  if (hashShare(`boss-drop:${kind}:${monsterId}:${to}:${at}`) >= boss.dropChance) return null;
  const pieces = boss.drops.length + (boss.weaponLevel === undefined ? 0 : 1);
  const pick = Math.min(pieces - 1, Math.floor(hashShare(`boss-pick:${kind}:${monsterId}:${to}:${at}`) * pieces));
  if (pick < boss.drops.length) return boss.drops[pick];
  const weapon = job && boss.weaponLevel !== undefined ? classWeaponAt(boss.weaponLevel, job) : undefined;
  return weapon ?? boss.drops[Math.min(boss.drops.length - 1, Math.floor(hashShare(`boss-armour:${kind}:${monsterId}:${to}:${at}`) * boss.drops.length))];
};

export const skillRoll = (fighter: Pick<Fighter, "id" | "level"> & Armed, monster: Pick<Monster, "id" | "kind" | "hp">, skill: SkillId, level: number) =>
  weaponHit(fighter, monster, skill, damageShare(skill, level)).damage;

export const jobSkillRoll = (fighter: Pick<Fighter, "id" | "level"> & Armed, monster: Pick<Monster, "id" | "kind" | "hp">, skill: JobSkillId, level: number, hit: number) =>
  weaponHit(fighter, monster, `${skill}:${hit}`, skill === "arrowrain" ? rainVolley(level, 0).share : jobDamageShare(skill, level)).damage;

export const castLasts = (skill: CastSkill) => (isUltimateId(skill) ? ULTIMATES[skill].castMs : isJobSkillId(skill) ? jobSkillRow(skill).lastsMs : skill === "heavy" ? HEAVY_MS : skill === "dash" ? DASH_MS : PIERCE_MS);
/** Skills aimed at one monster in reach, by the lock or the closest: the claws, the Fireball, and the Archer's shots and their upgrades. */
const AIMED_SHOTS: readonly CastSkill[] = ["twinclaw", "tripleclaw", "fireball", "clawbarrage", "pyroblast", "doubleshot", "tripleshot", "piercingarrow", "rollshot", "pinningshot", "scattershot", "deadeye", "ballistabolt", "nailingshot", "suppressingfire"];
/** The Mage's aimed skills, and Backstab: with no monster in reach there is nothing to cast at. */
const NEEDS_TARGET: readonly CastSkill[] = ["twinclaw", "tripleclaw", "fireball", "clawbarrage", "pyroblast", "backstab", "assassinate"];
export const needsTarget = (skill: CastSkill) => NEEDS_TARGET.includes(skill);
// A Leap roots its Warrior in the air too: its push carries them, and one that goes nowhere (a friend already beside
// them) mustn't let them walk off the spot it lands on (CodeRabbit on #1032).
export const castRoots = (skill: CastSkill) => skill === "heavy" || NEEDS_TARGET.includes(skill) || skill === "doubleshot" || isTripleArrow(skill) || isPierceSkill(skill) || isDaggerFan(skill) || isHeldSwing(skill) || skill === "galearrow" || isLeapSkill(skill);
const castHoldsFacing = (skill: CastSkill) => skill === "heavy" || skill === "pierce" || skill === "galearrow" || (isJobSkillId(skill) && !isBlinkSkill(skill) && !isDodgeSkill(skill) && !isGuardSkill(skill));
const ultimateKnockback = (skill: UltimateId) => (skill === "galearrow" ? GALE.knockback : skill === "arcanebeam" ? BEAM.knockback : HIT_KNOCKBACK);
export const castKnockback = (skill: CastSkill) => (isUltimateId(skill) ? ultimateKnockback(skill) : isJobSkillId(skill) ? (jobSkillRow(skill).knockback ?? HIT_KNOCKBACK) : skill === "pierce" ? PIERCE_KNOCKBACK : HEAVY_KNOCKBACK);
export const chargeNeeds = (skill: CastSkill) => (isUltimateId(skill) ? 0 : isJobSkillId(skill) ? (jobSkillRow(skill).minHoldMs ?? 0) : PIERCE_MIN_HOLD_MS);
const legacyChargeNeeds = (skill: CastSkill) => (isJobSkillId(skill) || isUltimateId(skill) ? chargeNeeds(skill) : PIERCE_CHARGE_MS);

const fourPlaces = (n: number) => Math.round(n * 10000) / 10000;
const pierceGrowth = (heldMs: number) => Math.min(1, Math.max(0, (heldMs - PIERCE_MIN_HOLD_MS) / (PIERCE_CHARGE_MS - PIERCE_MIN_HOLD_MS)));
export const pierceCharge = (level: number, heldMs: number) => {
  const grown = pierceGrowth(heldMs);
  const scaled = (floor: number) => floor + (1 - floor) * grown;
  return { reach: fourPlaces(PIERCE_DISTANCE * scaled(PIERCE_SMALLEST)), share: fourPlaces(damageShare("pierce", level) * scaled(PIERCE_WEAKEST)) };
};
export const pierceSafeMs = (heldMs: number) => (pierceCharge(1, heldMs).reach / PIERCE_DISTANCE) * PIERCE_MS + PIERCE_SAFE_LEEWAY_MS;

export const chargeHeldMs = (skill: CastSkill, roomHeldMs: number, sentHeldMs: number | undefined) => {
  if (sentHeldMs !== undefined) return Math.max(0, Math.min(sentHeldMs, roomHeldMs + CHARGE_SLACK_MS));
  return isJobSkillId(skill) ? legacyGrowthHold(skill, roomHeldMs) : isUltimateId(skill) ? roomHeldMs : PIERCE_CHARGE_MS;
};

export const aimHeading = (aim: Spot | null, heading: number) => (aim && Math.hypot(aim.x, aim.z) > 1e-6 ? Math.atan2(aim.x, aim.z) : heading);

export const stickPushed = (stick: Spot | null): stick is Spot => stick !== null && Math.hypot(stick.x, stick.z) > STICK_DEAD_ZONE;

export const skillAim = (skill: CastSkill, stick: Spot | null, me: Spot & { heading: number }, locked: Spot | undefined): Spot => {
  if (stickPushed(stick)) return stick;
  if (isDodgeSkill(skill)) return facing(me.heading + Math.PI / 2);
  const toLock = locked && skill !== "dash" && !isBlinkSkill(skill) ? { x: locked.x - me.x, z: locked.z - me.z } : null;
  if (toLock && Math.hypot(toLock.x, toLock.z) > 1e-6 && Math.hypot(toLock.x, toLock.z) <= LOCK_RANGE) return toLock;
  return facing(me.heading);
};

export const dashPush = (heading: number): Push => ({ ...facing(heading), speed: DASH_DISTANCE / (DASH_MS / 1000), left: DASH_DISTANCE, wait: 0 });

export const lungePush = (heading: number, distance: number): Push | null =>
  distance > 1e-6 ? { ...facing(heading), speed: PIERCE_DISTANCE / (PIERCE_MS / 1000), left: distance, wait: 0 } : null;

export const lungeMs = (distance: number) => (distance / PIERCE_DISTANCE) * PIERCE_MS;

export const pushEnd = (at: Spot, push: Push | null, map: PlainsMap): Spot => (push ? moveTo(at, { x: at.x + push.x * push.left, z: at.z + push.z * push.left }, map) : { x: at.x, z: at.z });

/** How far past its full distance a blink looks for ground beyond a wall it would end inside, and in what steps. */
export const BLINK_PAST = 0.6;
const BLINK_LOOK = 0.05;
/**
 * How far off a wall a blink over it lands, where there is room. The thinnest wall is 1.5 units, so a phone that guessed
 * the near side (an app from before blinks crossed walls) is more than its 1.5 units of slack out and jumps to the
 * room's spot; any nearer, and it would ease into the wall and stay on the wrong side.
 */
const BLINK_CLEAR = 0.1;
/** Where there isn't that room, how far from the near side it must land instead, for the same reason: a hair over the slack (CodeRabbit on #1054). */
const BLINK_APART = 1.51;
/**
 * Maps whose walls stop a blink: those with a boss that can't leave its ground (`BossSpec.keep`) or its rails. Every wall
 * there parts its hall from the way in, or is one it can't come round, so you go in by the door, and nobody hops out of
 * its reach.
 */
export const wallsStopBlinks = (map: PlainsMap) => PLAINS[map].dungeon !== undefined || PLAINS[map].boss?.keep !== undefined || PLAINS[map].engine !== undefined;

/**
 * Where a Mage's blink lands (Blink and its upgrades), as the room and the phone both work it out (Daniel, 23 Dec 2026):
 * its full distance off, over whatever wall, rock or water is between, if that is ground you could walk to. If it isn't,
 * the first such ground up to BLINK_PAST further on; if there is none, the furthest short of it that is beyond a wall
 * (two walls, and it would end in the second); and if there is none of that, as far as the near side goes (`pushEnd`).
 */
export const blinkEnd = (from: Spot, push: Push, map: PlainsMap): Spot => {
  const { layout } = PLAINS[map];
  const near = pushEnd(from, push, map);
  const along = (reach: number) => inMap({ x: from.x + push.x * reach, z: from.z + push.z * reach }, map);
  if (wallsStopBlinks(map) || clearWay(layout, from, along(push.left))) return near;
  const openGround = (steps: number, step: number) => Array.from({ length: steps }, (_, n) => outOfTrees(along(push.left + n * step), map)).filter((spot) => !isBlocked(layout, spot) && canWalk(layout, from, spot));
  const best = (open: Spot[]) => open.find((spot) => isClearBy(layout, spot, BLINK_CLEAR)) ?? open.find((spot) => Math.hypot(spot.x - near.x, spot.z - near.z) > BLINK_APART);
  const past = best(openGround(Math.round(BLINK_PAST / BLINK_LOOK) + 1, BLINK_LOOK));
  return past ?? best(openGround(Math.ceil(push.left / BLINK_LOOK), -BLINK_LOOK).filter((spot) => !clearWay(layout, from, spot))) ?? near;
};

/** Where a teleport (`isTeleportSkill`) puts you: only the Mage's cross walls; Backstab stops at one, as any push does. */
export const teleportEnd = (skill: CastSkill, from: Spot, push: Push, map: PlainsMap): Spot => (isBlinkSkill(skill) ? blinkEnd(from, push, map) : pushEnd(from, push, map));

type Targetable = Pick<Monster, "id" | "x" | "z" | "bornAt">;

const arcTargets = <M extends Targetable>(now: number, f: Pick<Fighter, "x" | "z" | "heading">, monsters: readonly M[], reach: number): M[] => {
  const ahead = facing(f.heading);
  return monsters.filter((m) => {
    if (spawning({ now }, m)) return false;
    const dx = m.x - f.x;
    const dz = m.z - f.z;
    const distance = Math.hypot(dx, dz);
    if (distance > reach) return false;
    return distance <= 0.3 || (dx * ahead.x + dz * ahead.z) / distance >= HEAVY_ARC;
  });
};

export const heavyTargets = <M extends Targetable>(now: number, f: Pick<Fighter, "x" | "z" | "heading">, monsters: readonly M[]): M[] => arcTargets(now, f, monsters, HEAVY_REACH);

const ringTargets = <M extends Targetable>(now: number, at: Spot, monsters: readonly M[], radius: number): M[] =>
  monsters.filter((m) => !spawning({ now }, m) && Math.hypot(m.x - at.x, m.z - at.z) <= radius);

const rangedTarget = <M extends Targetable>(now: number, from: Spot & { lockedOn: number | null }, monsters: readonly M[], reach: number): M | null => {
  const locked = from.lockedOn === null ? undefined : monsters.find((m) => m.id === from.lockedOn);
  if (locked && !spawning({ now }, locked) && Math.hypot(locked.x - from.x, locked.z - from.z) <= reach) return locked;
  let best: M | null = null;
  let bestDistance = Infinity;
  for (const m of monsters) {
    if (spawning({ now }, m)) continue;
    const distance = Math.hypot(m.x - from.x, m.z - from.z);
    if (distance > reach || distance >= bestDistance) continue;
    best = m;
    bestDistance = distance;
  }
  return best;
};

const LINE_WIDTH = 0.45;
/** How far either side of its line a Piercing Arrow reaches a monster. */
const PIERCING_WIDTH = 0.6;
/** How wide the shock ring is where a Ballista Bolt first hits, in units: drawn only. */
export const BALLISTA_RING = 0.9;

/** The chance of a crit a hit of `skill` gets: 1 for its sure one (Deadeye's third arrow, `prefix` ending in its number), else the class's. */
const sureCritAt = (skill: JobSkillId, prefix: string) => {
  const sure = sureCritOf(skill);
  return sure !== undefined && prefix === `${skill}:${sure}` ? 1 : undefined;
};
/** Marks the hit just struck on `m` as its skill's sure crit, when it is one, so the phone golds that arrow alone (Fable on #1017). */
const markSure = (events: FieldEvent[], m: Monster, skill: JobSkillId, prefix: string) => {
  if (sureCritAt(skill, prefix) === undefined) return;
  const landed = events.findLast((event) => event.kind === "hit" && event.monster === m.id);
  if (landed?.kind === "hit") landed.sure = true;
};

/** Every monster on a Storm Wall: within half its depth of its middle line, between its ends (as `ringTargets`, by where it stands). */
const wallTargets = <M extends Targetable>(now: number, centre: Spot, wall: { dx: number; dz: number; length: number; depth: number }, monsters: readonly M[]): M[] =>
  monsters.filter((m) => {
    if (spawning({ now }, m)) return false;
    const along = (m.x - centre.x) * -wall.dz + (m.z - centre.z) * wall.dx;
    const across = (m.x - centre.x) * wall.dx + (m.z - centre.z) * wall.dz;
    return Math.abs(along) <= wall.length / 2 && Math.abs(across) <= wall.depth / 2;
  });
/** Scatter Shot's fan: how far either side of straight ahead it finds a monster, and how far apart its arrows fly when they have none. */
const SCATTER_HALF = Math.PI / 4;
const SCATTER_SPREAD = 0.35;

const lineTarget = <M extends Targetable>(now: number, from: Spot, heading: number, monsters: readonly M[], reach: number): M | null => {
  const dir = facing(heading);
  let target: M | null = null;
  let nearest = Infinity;
  for (const m of monsters) {
    if (spawning({ now }, m)) continue;
    const dx = m.x - from.x;
    const dz = m.z - from.z;
    const along = dx * dir.x + dz * dir.z;
    if (along < 0 || along >= nearest || Math.hypot(dx, dz) > reach || Math.abs(dx * dir.z - dz * dir.x) > LINE_WIDTH) continue;
    target = m;
    nearest = along;
  }
  return target;
};

/** Every monster within `width` of the line from `from` along `heading`, up to `reach` away, the nearest along it first. */
const lineTargets = <M extends Targetable>(now: number, from: Spot, heading: number, monsters: readonly M[], reach: number, width: number): M[] => {
  const dir = facing(heading);
  return monsters
    .flatMap((m) => {
      const dx = m.x - from.x;
      const dz = m.z - from.z;
      const along = dx * dir.x + dz * dir.z;
      return spawning({ now }, m) || along < 0 || Math.hypot(dx, dz) > reach || Math.abs(dx * dir.z - dz * dir.x) > width ? [] : [{ m, along }];
    })
    .sort((a, b) => a.along - b.along)
    .map(({ m }) => m);
};

/** Every monster within `reach` and no more than `half` either side of `heading` (Scatter Shot's fan unless told), the closest first. */
const fanTargets = <M extends Targetable>(now: number, from: Spot, heading: number, monsters: readonly M[], reach: number, half = SCATTER_HALF): M[] => {
  const dir = facing(heading);
  return monsters
    .flatMap((m) => {
      const dx = m.x - from.x;
      const dz = m.z - from.z;
      const distance = Math.hypot(dx, dz);
      return spawning({ now }, m) || distance > reach || (distance > 0.3 && (dx * dir.x + dz * dir.z) / distance < Math.cos(half)) ? [] : [{ m, distance }];
    })
    .sort((a, b) => a.distance - b.distance)
    .map(({ m }) => m);
};

const shotEnd = (from: Spot, heading: number, reach: number): Spot => ({ x: from.x + Math.sin(heading) * reach, z: from.z + Math.cos(heading) * reach });

export const rainSpot = (from: Spot, heading: number, locked: Spot | undefined, reach: number, map: PlainsMap, steered = false): Spot =>
  !steered && locked && Math.hypot(locked.x - from.x, locked.z - from.z) <= reach ? { x: locked.x, z: locked.z } : inMap(shotEnd(from, heading, reach), map);

export const aimedGroundSpot = (from: Spot, offset: Spot, locked: Spot | undefined, reach: number, map: PlainsMap): Spot => inMap(groundAimSpot(from, offset, locked, reach), map);

const skillPush = (heading: number, full: number, ms: number, distance = full): Push | null =>
  distance > 1e-6 ? { ...facing(heading), speed: full / (ms / 1000), left: distance, wait: 0 } : null;

export const pierceTarget = <M extends Targetable>(now: number, from: Spot, heading: number, monsters: readonly M[], reach: number = PIERCE_DISTANCE): { target: M | null; distance: number } => {
  const dir = facing(heading);
  let target: M | null = null;
  let nearest = Infinity;
  for (const m of monsters) {
    if (spawning({ now }, m)) continue;
    const dx = m.x - from.x;
    const dz = m.z - from.z;
    const along = dx * dir.x + dz * dir.z;
    const side = Math.abs(dx * dir.z - dz * dir.x);
    if (along < 0 || along > reach + PIERCE_STOP || side > PIERCE_WIDTH || along >= nearest) continue;
    target = m;
    nearest = along;
  }
  return { target, distance: target ? clamp(nearest - PIERCE_STOP, 0, reach) : reach };
};

const headingTo = (from: Spot, to: Spot, fallback: number) => (Math.hypot(to.x - from.x, to.z - from.z) > 1e-6 ? Math.atan2(to.x - from.x, to.z - from.z) : fallback);

type JobMotion<M> = { heading: number; push: Push | null; target: M | null; moveMs: number };

/** Backstab: vanish and reappear just behind `target`, on the far side from `from`, facing it. */
const behind = (from: Spot, target: Spot, aimed: number, moveMs: number) => {
  const toward = headingTo(from, target, aimed);
  const spot = { x: target.x + Math.sin(toward) * BACKSTAB_BEHIND, z: target.z + Math.cos(toward) * BACKSTAB_BEHIND };
  return { heading: toward + Math.PI, push: skillPush(toward, Math.hypot(spot.x - from.x, spot.z - from.z), moveMs) };
};

export const jobMotion = <M extends Targetable>(skill: JobSkillId, level: number, from: Spot & { lockedOn: number | null }, aimed: number, now: number, monsters: readonly M[]): JobMotion<M> => {
  const row = jobSkillRow(skill);
  const moveMs = row.moveMs ?? 0;
  const full = jobDistance(skill, level);
  if (isBlinkSkill(skill) || isDodgeSkill(skill)) return { heading: aimed, push: skillPush(aimed, full, moveMs), target: null, moveMs };
  if (isBackstab(skill)) {
    const target = rangedTarget(now, from, monsters, jobReach(skill, level));
    return target ? { ...behind(from, target, aimed, moveMs), target, moveMs } : { heading: aimed, push: null, target: null, moveMs };
  }
  if (AIMED_SHOTS.includes(skill)) {
    const target = rangedTarget(now, from, monsters, jobReach(skill, level));
    const heading = target ? headingTo(from, target, aimed) : aimed;
    return { heading, push: isRollSkill(skill) ? skillPush(heading + Math.PI, full, moveMs) : null, target, moveMs };
  }
  // Trample (and Battering Ram) runs its whole way, through whatever is in it.
  if (isTrampleRun(skill)) return { heading: aimed, push: skillPush(aimed, full, moveMs), target: null, moveMs };
  if (isLungeStab(skill) || isRushSkill(skill)) {
    const { target, distance } = pierceTarget(now, from, aimed, monsters, full);
    return { heading: aimed, push: skillPush(aimed, full, moveMs, distance), target, moveMs: full > 0 ? (distance / full) * moveMs : 0 };
  }
  return { heading: aimed, push: null, target: null, moveMs: 0 };
};

/**
 * Charge and its upgrades: nothing hurts or knocks the Warrior back from the press until a moment after the rush
 * stops (Daniel, 11 Dec 2026: "make it so the warrior becomes invincible ... so bad i always get recoil"). A longer
 * safe time already running (a Pierce's) is kept.
 */
const keepSafe = (f: Pick<Fighter, "safe">, from: number, until: number) => {
  if (f.safe === null || f.safe.until < until) f.safe = { from: f.safe !== null && f.safe.until >= from ? Math.min(f.safe.from, from) : from, until };
};
const isSafe = (f: Pick<Fighter, "safe" | "ultimate">, at: number) => (f.safe !== null && at >= f.safe.from && at < f.safe.until) || (f.ultimate !== null && f.ultimate.skill === "shadowveil" && at >= f.ultimate.at && at < f.ultimate.until);
export const wallTaken = (damage: number, wall: Fighter["wall"], now: number, rage = false) => {
  const cut = damageCut(wall && now < wall.until ? wall.cut : 0, rage);
  return cut > 0 ? Math.max(1, Math.round(damage * (1 - cut))) : damage;
};
/** How much of a hit the fighter's shield takes; the shield is that much smaller after, and gone at 0 or when its time is up. */
const shieldTakes = (f: Pick<Fighter, "shield">, damage: number, now: number) => {
  const shield = f.shield;
  if (!shield || now >= shield.until || shield.left <= 0) {
    f.shield = null;
    return 0;
  }
  const blocked = Math.min(shield.left, damage);
  f.shield = shield.left > blocked ? { ...shield, left: shield.left - blocked } : null;
  return blocked;
};
export const shieldLeft = (f: Pick<Fighter, "shield">, now: number) => (f.shield && now < f.shield.until ? f.shield.left : 0);

export const skillBusy = (f: Pick<Fighter, "cast" | "charging" | "swingAt" | "swingLanded">, now: number) =>
  (f.cast !== null && now < f.cast.at + castLasts(f.cast.skill)) || f.charging !== null || (f.swingAt !== null && !f.swingLanded);

export const newFighter = (id: string, progress: Progress, at: Spot, now: number, gear: Equipped = BARE, potions: Potions = {}, skills: Learned = [], job?: Job, jobSkills: LearnedJobSkills = []): Fighter => ({
  id,
  x: at.x,
  z: at.z,
  heading: 0,
  walking: false,
  level: progress.level,
  exp: progress.exp,
  hp: maxHp(progress.level, job),
  input: { stick: null, walkTo: null, attack: false },
  swingAt: null,
  swingLanded: false,
  pressedAt: null,
  away: false,
  aim: null,
  swingFrom: null,
  nextSwingAt: now,
  potions: potionsOf(potions),
  nextDrinkAt: now,
  drinking: null,
  guardUntil: now,
  lockedOn: null,
  facingHold: null,
  autoLock: true,
  push: null,
  portalSince: null,
  shoved: false,
  dead: false,
  gear: { ...gear },
  reportsTouch: false,
  reported: null,
  contactSince: null,
  hurtAt: null,
  rewind: 0,
  lead: 0,
  skills,
  ...(job ? { job, jobSkills } : {}),
  readyAt: {},
  cast: null,
  charging: null,
  charged: null,
  safe: null,
  wall: null,
  shield: null,
  volley: null,
  haven: null,
  lungedAt: null,
  asks: [],
  ult: 0,
  ultimate: null,
});

const spawnSpot = (field: Field): Spot => {
  const people = Object.values(field.fighters).filter((f) => !f.dead);
  const entrances = PLAINS[field.map].portals;
  const { minX, maxX, minZ, maxZ } = edgesOf(field.map);
  let best: Spot | null = null;
  let bestGap = -1;
  for (let i = 0; i < 24; i++) {
    const drawn = { x: between(field, minX + 1, maxX - 1), z: between(field, minZ + 1, maxZ - 1) };
    // Drawn again rather than pushed out, or monsters would line the walls.
    if (isBlocked(PLAINS[field.map].layout, drawn)) continue;
    const spot = inBounds(drawn, field.map);
    const gap = Math.min(...[...people, ...entrances].map((p) => Math.hypot(p.x - spot.x, p.z - spot.z)), Infinity);
    if (gap >= SPAWN_CLEAR) return spot;
    if (gap > bestGap) {
      best = spot;
      bestGap = gap;
    }
  }
  return best ?? inBounds(PLAINS[field.map].start, field.map);
};

const PACK_SPREAD = { min: 1.2, max: 2.4 } as const;

/** Wolves spawn near each other: beside a wolf already on the field, unless that is too close to someone or a gate. */
const packSpot = (field: Field, kind: MonsterKind): Spot | null => {
  if (MONSTERS[kind].pack === undefined) return null;
  const mate = field.monsters.find((m) => m.kind === kind && m.hp > 0);
  if (!mate) return null;
  const angle = between(field, -Math.PI, Math.PI);
  const reach = between(field, PACK_SPREAD.min, PACK_SPREAD.max);
  const spot = moveTo(mate, { x: mate.x + Math.sin(angle) * reach, z: mate.z + Math.cos(angle) * reach }, field.map);
  const near = [...Object.values(field.fighters).filter((f) => !f.dead), ...PLAINS[field.map].portals];
  return near.every((p) => Math.hypot(p.x - spot.x, p.z - spot.z) >= SPAWN_CLEAR) ? spot : null;
};

export const questWantsOn = (map: PlainsMap, quests: Readonly<Record<string, QuestState | undefined>> | undefined, unsaved: readonly KillTimes[] = []): Partial<Record<MonsterKind, number>> => {
  const wanted: Partial<Record<MonsterKind, number>> = {};
  for (const id of questsOn(map)) {
    const saved = quests?.[id];
    if (!saved || saved.doneAt !== undefined || questReady(id, saved)) continue;
    const progress = questProgress(id, saved, {}) ?? {};
    for (const [kind, count] of questTargetsOf(id, saved)) {
      const since = unsaved.reduce((sum, times) => sum + (times[kind] ?? []).filter((at) => at >= saved.acceptedAt).length, 0);
      const left = count - (progress[kind] ?? 0) - since;
      if (left > 0) wanted[kind] = (wanted[kind] ?? 0) + left;
    }
  }
  return wanted;
};

const MOST_ALONE = 14;
export const monstersFor = (map: PlainsMap, people: number) => {
  const byGround = Math.max(people <= 1 ? (PLAINS[map].alone ?? 0) : 0, monsterCount(people, groundShare(PLAINS[map].layout) * (PLAINS[map].layout.crowd ?? 1)));
  return people <= 1 ? Math.min(MOST_ALONE, byGround) : byGround;
};
const monstersWanted = (field: Field) => (hasMonsters(field.map) ? monstersFor(field.map, Object.keys(field.fighters).length) : 0);

const levelsAway = (kind: MonsterKind, f: Pick<Fighter, "level">) => Math.abs(MONSTERS[kind].level - f.level);
const OWN_LEVEL_SHARE = 0.6;
const QUEST_SHARE = 0.5;
const QUEST_PLACES = 2;

const add = (shares: Map<MonsterKind, number>, kind: MonsterKind, places: number) => shares.set(kind, (shares.get(kind) ?? 0) + places);
const spread = (shares: Map<MonsterKind, number>, kinds: readonly MonsterKind[], places: number) => {
  for (let place = 0; place < places; place++) add(shares, kinds[place % kinds.length], 1);
};
const byWeight = (shares: Map<MonsterKind, number>, weights: readonly (readonly [MonsterKind, number])[], places: number) => {
  const total = weights.reduce((sum, [, weight]) => sum + weight, 0);
  const exact = weights.map(([kind, weight], order) => ({ kind, exact: (places * weight) / total, order }));
  for (const { kind, exact: e } of exact) add(shares, kind, Math.floor(e));
  let left = places - exact.reduce((sum, { exact: e }) => sum + Math.floor(e), 0);
  for (const { kind } of [...exact].sort((a, b) => b.exact - Math.floor(b.exact) - (a.exact - Math.floor(a.exact)) || a.order - b.order)) {
    if (left <= 0) break;
    add(shares, kind, 1);
    left--;
  }
};

export const kindsNear = (kinds: readonly MonsterKind[], f: Pick<Fighter, "level">) => {
  const own = kinds.filter((kind) => levelsAway(kind, f) === 0);
  const beside = kinds.filter((kind) => levelsAway(kind, f) === 1);
  if (own.length > 0) return { own, beside };
  if (beside.length > 0) return { own: beside, beside: [] };
  const least = Math.min(...kinds.map((kind) => levelsAway(kind, f)));
  return { own: kinds.filter((kind) => levelsAway(kind, f) === least), beside: [] };
};

export const nearLevelShares = (kinds: readonly MonsterKind[], want: number, people: readonly Pick<Fighter, "id" | "level" | "unseen" | "questWants">[]): Map<MonsterKind, number> => {
  const shares = new Map<MonsterKind, number>();
  if (kinds.length === 0 || want <= 0) return shares;
  const order = [...people].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  if (order.length === 0) {
    spread(shares, kinds, want);
    return shares;
  }
  order.forEach((f, i) => {
    const part = Math.floor(want / order.length) + (i < want % order.length ? 1 : 0);
    const seen = kinds.filter((kind) => fightsWith(f, { kind }));
    const choice = seen.length > 0 ? seen : kinds;
    const wants = (Object.entries(f.questWants ?? {}) as [MonsterKind, number][]).filter(([kind, left]) => left > 0 && choice.includes(kind));
    const questPlaces = wants.length > 0 ? Math.round(part * QUEST_SHARE) : 0;
    byWeight(shares, wants, questPlaces);
    const { own, beside } = kindsNear(choice, f);
    const nearPlaces = part - questPlaces;
    const ownPlaces = beside.length > 0 ? Math.ceil(nearPlaces * OWN_LEVEL_SHARE) : nearPlaces;
    spread(shares, own, ownPlaces);
    spread(shares, beside, nearPlaces - ownPlaces);
  });
  const needed = [...new Set(order.flatMap((f) => Object.keys(f.questWants ?? {}) as MonsterKind[]))].filter((kind) => kinds.includes(kind));
  const least = needed.length * QUEST_PLACES <= want ? QUEST_PLACES : 1;
  const floorOf = (kind: MonsterKind) => (needed.includes(kind) ? least : 0);
  for (const kind of needed) {
    while ((shares.get(kind) ?? 0) < least) {
      const [most, count] = [...shares].filter(([other, n]) => n > floorOf(other)).reduce<[MonsterKind | null, number]>((a, b) => (b[1] > a[1] ? b : a), [null, 0]);
      if (most === null) break;
      shares.set(most, count - 1);
      add(shares, kind, 1);
    }
  }
  for (const [kind, n] of [...shares]) if (n <= 0) shares.delete(kind);
  return shares;
};

/** Each regular kind's count: alive, plus owed respawns not yet due. */
const kindsHeld = (field: Field) => {
  const fought = foughtHere(field);
  const held = new Map<MonsterKind, number>();
  for (const m of field.monsters) if (listedKind(m.kind) && fought(m.kind)) held.set(m.kind, (held.get(m.kind) ?? 0) + 1);
  for (const kind of field.owed) if (fought(kind)) held.set(kind, (held.get(kind) ?? 0) + 1);
  return held;
};

export const sharesHere = (field: Field): Map<MonsterKind, number> => {
  const fought = foughtHere(field);
  const listed = [...new Set(PLAINS[field.map].monsters)];
  const kinds = listed.filter(fought);
  return nearLevelShares(kinds.length > 0 ? kinds : listed, monstersWanted(field), Object.values(field.fighters));
};

/**
 * The kind to spawn next: `owed` (the kind a kill took) while it is under its
 * share, else the kind furthest under its share. A field left lopsided (by
 * people leaving, or a room from before shares) evens out as kills happen.
 */
const kindToSpawn = (field: Field, owed: MonsterKind | undefined): MonsterKind => {
  const listed = PLAINS[field.map].monsters;
  const shares = sharesHere(field);
  const held = kindsHeld(field);
  if (owed !== undefined && (held.get(owed) ?? 0) < (shares.get(owed) ?? 0)) return owed;
  let best = [...shares.keys()][0] ?? listed[0];
  let bestShort = -Infinity;
  for (const [kind, share] of shares) {
    const short = share - (held.get(kind) ?? 0);
    if (short > bestShort) {
      best = kind;
      bestShort = short;
    }
  }
  return best;
};

const freshMonster = (kind: MonsterKind, { id, x, z, heading, restUntil, bornAt }: Pick<Monster, "id" | "x" | "z" | "heading" | "restUntil" | "bornAt">): Monster => ({
  id,
  kind,
  x,
  z,
  heading,
  moving: false,
  hp: MONSTERS[kind].hp,
  chasing: null,
  farSince: null,
  wanderTo: null,
  restUntil,
  damage: {},
  hitAt: 0,
  stunUntil: 0,
  push: null,
  bornAt,
});

/** `back`: `owed` itself, on a map still over its count since people left. */
const spawn = (field: Field, owed?: MonsterKind, back = false) => {
  const kind = back && owed !== undefined ? owed : kindToSpawn(field, owed);
  // The draw that used to pick the kind, kept so spots, headings and every pinned replay stay as they were.
  random(field);
  const at = packSpot(field, kind) ?? spawnSpot(field);
  field.monsters.push(
    freshMonster(kind, { id: field.nextId++, x: at.x, z: at.z, heading: between(field, -Math.PI, Math.PI), restUntil: field.now + between(field, 0, 2000), bornAt: field.now }),
  );
};

/** Each of a map's drains gets its eel back once it is due (`Field.drainEels`): at its own grate, never anywhere else. */
const fillDrains = (field: Field) => {
  const drains = PLAINS[field.map].drains;
  if (!drains || !field.drainEels) return;
  for (const [drain, at] of drains.entries()) {
    const due = field.drainEels[drain];
    if (due === null || field.now < due) continue;
    field.drainEels[drain] = null;
    field.monsters.push({
      id: field.nextId++,
      kind: DRAIN_KIND,
      x: at.x,
      z: at.z,
      heading: between(field, -Math.PI, Math.PI),
      moving: false,
      hp: MONSTERS[DRAIN_KIND].hp,
      chasing: null,
      farSince: null,
      wanderTo: null,
      restUntil: field.now,
      damage: {},
      hitAt: 0,
      stunUntil: 0,
      push: null,
      bornAt: field.now,
      drain,
    });
  }
};

const nextBossAt = (field: Field) => field.now + Math.round(between(field, BOSS_RESPAWN_MIN_MS, BOSS_RESPAWN_MAX_MS));
const firstBossAt = (field: Field) => field.now + Math.round(between(field, BOSS_FIRST_MIN_MS, BOSS_FIRST_MAX_MS));

const spawnBoss = (field: Field, events: FieldEvent[]) => {
  const boss = PLAINS[field.map].boss;
  if (!boss) return;
  const at = boss.at ?? spawnSpot(field);
  field.monsters.push({
    id: field.nextId++,
    kind: boss.kind,
    x: at.x,
    z: at.z,
    heading: between(field, -Math.PI, Math.PI),
    moving: false,
    hp: MONSTERS[boss.kind].hp,
    chasing: null,
    farSince: null,
    wanderTo: null,
    restUntil: field.now + between(field, 0, 2000),
    damage: {},
    hitAt: 0,
    stunUntil: 0,
    push: null,
    bornAt: field.now,
    stompAt: null,
    nextStompAt: field.now + SPAWN_MS,
    nextMoveAt: field.now + SPAWN_MS,
  });
  field.bossAt = null;
  events.push({ kind: "boss", monsterKind: boss.kind, message: boss.banner });
};

/**
 * Drawn from its own hashes, not `random`, so the ordinary monsters come and go as they did. A room already open when
 * this shipped has no `miniAt`, and gets its mini boss with its next opening.
 */
const miniShare = (field: Field, what: string) => hashShare(`${what}:${field.now}:mini:${field.map}:${field.nextId}`);
const gateGap = (map: PlainsMap, at: Spot) => Math.min(...PLAINS[map].portals.map((gate) => Math.hypot(gate.x - at.x, gate.z - at.z)));
const miniSpot = (field: Field): Spot => {
  const people = Object.values(field.fighters).filter((f) => !f.dead);
  const { minX, maxX, minZ, maxZ } = edgesOf(field.map);
  let best: Spot | null = null;
  let bestGap = -Infinity;
  for (let i = 0; i < 40; i++) {
    const drawn = { x: minX + 1.5 + miniShare(field, `x${i}`) * (maxX - minX - 3), z: minZ + 1.5 + miniShare(field, `z${i}`) * (maxZ - minZ - 3) };
    if (isBlocked(PLAINS[field.map].layout, drawn) || PLAINS[field.map].tracks?.some((track) => inLane(track, drawn))) continue;
    const at = inBounds(drawn, field.map);
    // How far inside both rules it is: clear of the gates, and not on top of anyone.
    const gap = Math.min(gateGap(field.map, at) - MINI_GATE_CLEAR, ...people.map((f) => Math.hypot(f.x - at.x, f.z - at.z) - SPAWN_CLEAR));
    if (gap >= 0) return at;
    if (gap > bestGap) [best, bestGap] = [at, gap];
  }
  return best ?? inBounds(PLAINS[field.map].start, field.map);
};
const spawnMini = (field: Field, kind: MiniKind) => {
  const at = miniSpot(field);
  field.monsters.push({
    id: field.nextId++,
    kind,
    x: at.x,
    z: at.z,
    heading: (miniShare(field, "heading") * 2 - 1) * Math.PI,
    moving: false,
    hp: MONSTERS[kind].hp,
    chasing: null,
    farSince: null,
    wanderTo: null,
    restUntil: field.now + 1000,
    damage: {},
    hitAt: 0,
    stunUntil: 0,
    push: null,
    bornAt: field.now,
    nextMoveAt: field.now + SPAWN_MS,
  });
  field.miniAt = null;
};
const nextMiniAt = (field: Field) => field.now + Math.round(MINI_RESPAWN_MIN_MS + miniShare(field, "next") * (MINI_RESPAWN_MAX_MS - MINI_RESPAWN_MIN_MS));

export const newField = (map: PlainsMap, now: number, seed: number, run?: DungeonStart): Field => {
  const field: Field = { map, now, fighters: {}, monsters: [], respawns: [], owed: [], nextId: 1, seed, trail: [], refused: [] };
  if (PLAINS[map].boss) field.bossAt = firstBossAt(field);
  if (miniOn(map)) field.miniAt = now + MINI_FIRST_MS;
  const tracks = PLAINS[map].tracks;
  if (tracks) {
    // One after another: with two lines the second's first train comes in the gap after the first's.
    field.trains = [];
    for (const _ of tracks) field.trains.push({ at: nextTrainAt(field, field.trains.at(-1)?.at ?? now, tracks.length) });
  }
  const drains = PLAINS[map].drains;
  if (drains) field.drainEels = drains.map(() => now);
  const engine = PLAINS[map].engine;
  if (run && isDungeonPlace(map)) field.dungeon = startDungeon(map, run, now);
  if (engine) field.levers = engine.levers.map(() => ({ setUntil: null, readyAt: now }));
  return field;
};

export const addFighter = (field: Field, fighter: Fighter) => {
  const empty = Object.keys(field.fighters).length === 0;
  field.fighters[fighter.id] = fighter;
  if (field.dungeon) delete field.dungeon.gone[fighter.id];
  if (field.dungeon?.down[fighter.id]) fallDown(fighter, field.now);
  const before = new Set(field.monsters);
  if (empty && hasMonsters(field.map)) dealFor(field);
  fillMonsters(field);
  if (hasMonsters(field.map)) nearestFirst(fighter, empty ? field.monsters : field.monsters.filter((m) => !before.has(m)));
};

/** `stale`: this message sat in a stalled link, so a press in it is old news and isn't kept (what is held now still counts). */
export const steer = (field: Field, id: string, input: Partial<Input>, stale = false) => {
  const f = field.fighters[id];
  if (!f || f.dead) return;
  // A press is kept, so a release that reaches the room in the same step doesn't undo it.
  if (input.attack === true && !f.input.attack && !stale) f.pressedAt = field.now;
  Object.assign(f.input, input);
};

/**
 * Marks a fighter whose phone has gone quiet (or is back). While away it neither walks nor swings, but keeps the
 * stick and attack it was last told: when the phone is heard again it carries on with them, even if no new input
 * comes (only the phone's sending side may have stalled, so it may never know it was away; Greptile on #774).
 * A tap-to-walk target, a kept press and a swing not yet landed are dropped: they'd land seconds late.
 */
export const setAway = (field: Field, id: string, away: boolean) => {
  const f = field.fighters[id];
  if (!f || f.away === away) return;
  f.away = away;
  if (!away) return;
  f.input.walkTo = null;
  f.pressedAt = null;
  f.walking = false;
  if (f.swingAt !== null && !f.swingLanded) {
    f.swingAt = null;
    if (f.cast === null) f.facingHold = null;
  }
};

/**
 * How far the phone's own place can be from the room's copy of you and still
 * be trusted to aim a swing. Under lag the room's copy trails what the phone
 * shows, so it used to miss snails the phone saw in reach (Daniel, 4 Dec).
 * Further than this is a phone out of step (or lying), and the room aims from
 * its own copy as before.
 */
const AIM_SLACK = 1.5;
const AIM_FRESH_MS = 1000;

/** The phone's place and heading when it pressed attack. */
export const claimAim = (field: Field, id: string, aim: Spot & { heading: number }) => {
  const f = field.fighters[id];
  if (f && !f.dead && Number.isFinite(aim.x) && Number.isFinite(aim.z) && Number.isFinite(aim.heading)) f.aim = { x: aim.x, z: aim.z, heading: aim.heading, at: field.now };
};

export const lockOn = (field: Field, id: string, monster: number | null) => {
  const f = field.fighters[id];
  if (!f || f.dead) return;
  f.lockedOn = monster !== null && field.monsters.some((m) => m.id === monster && hittable(field, f, m)) ? monster : null;
};

export const askDrink = (field: Field, id: string, potion: PotionId) => {
  const f = field.fighters[id];
  if (f && !f.dead) f.drinking = potion;
};

export const askCast = (field: Field, id: string, skill: CastSkill, phase: CastPhase, aim: Spot | null, steered = false, heldMs?: number, spot?: Spot | null) => {
  const f = field.fighters[id];
  const held = heldMs !== undefined && Number.isFinite(heldMs) ? { heldMs } : {};
  // An app from before upgrades presses the skill it knows: that casts the upgrade taken from it.
  const aimed = spot ? { spot } : {};
  if (!f || f.dead) return;
  const cast = castAs(f, skill);
  // It holds and lets go of a skill whose upgrade is a single press (Group Heal for Guardian Light): the letting go casts it.
  const pressOnly = cast !== skill && isChargeSkill(skill) && !isChargeSkill(cast);
  if (pressOnly && phase !== "release") return;
  f.asks = [...f.asks, { skill: cast, phase: pressOnly ? "cast" : phase, aim, steered, ...held, ...aimed, at: field.now }].slice(-CAST_ASKS);
};

export const setSkills = (field: Field, id: string, skills: Learned) => {
  const f = field.fighters[id];
  if (f) f.skills = skills;
};

export const setJob = (field: Field, id: string, job: Job | undefined, jobSkills: LearnedJobSkills = [], gear?: Equipped) => {
  const f = field.fighters[id];
  if (!f) return;
  const was = f.job;
  if (job) {
    f.job = job;
    f.jobSkills = jobSkills;
  } else {
    delete f.job;
    delete f.jobSkills;
  }
  if (gear) f.gear = { ...gear };
  if (was !== job) {
    f.ult = 0;
    f.ultimate = null;
    // A hawk is an Archer's, shadows a Rogue's: each leaves with the class.
    hawkGone(field, f);
    f.shadows = null;
    // Aftershock's ring is a Warrior's: it doesn't shake on for another class.
    f.quake = null;
  }
  // A charge the new class doesn't grant could never be released: drop it (the phone cancels its own, usePlainsRoom).
  const held = chargedSkill(f);
  if (held !== null && castLevelOf(f, held) < 1) {
    letGo(f, field.now);
  }
  const cap = maxHp(f.level, f.job);
  if (!f.dead && f.hp > cap) f.hp = cap;
};

export const setAutoLock = (field: Field, id: string, on: boolean) => {
  const f = field.fighters[id];
  if (f) f.autoLock = on;
};

export const setRewind = (field: Field, id: string, rewind: number) => {
  const f = field.fighters[id];
  if (f && Number.isFinite(rewind)) f.rewind = clamp(rewind, 0, MAX_REWIND_MS);
};

export const setLead = (field: Field, id: string, lead: number) => {
  const f = field.fighters[id];
  if (f && Number.isFinite(lead)) f.lead = clamp(lead, 0, MAX_LEAD_MS);
};

export const reportTouch = (field: Field, id: string, monster: number) => {
  const f = field.fighters[id];
  if (f && !f.dead && f.reportsTouch) f.reported = monster;
};

const endDive = (field: Field, m: Monster, gap: Gap) => {
  m.move = null;
  m.nextMoveAt = notHushed(m, field.now + gapAfter(gap, m.id, field.now));
  setDown(field, m);
};

/**
 * A flier's attack that has already let go of what lands: a vulture with bones falling. It still lands when whoever it chased is gone; only an attack not yet let go is called off.
 */
const committed = (m: Monster) => m.move !== null && m.move !== undefined && (m.move.shots?.length ?? 0) > 0;

export const removeFighter = (field: Field, id: string) => {
  delete field.fighters[id];
  for (const m of field.monsters) {
    const dive = flightOf(m.kind);
    if (dive && m.move?.chases === id && !committed(m)) endDive(field, m, dive.gapMs);
    if (m.chasing === id) stopChasing(m);
  }
};

/** A map's listed monsters: not its boss or mini boss, nor a drain's eel, which comes back to its own grate (`fillDrains`). */
const listedKind = (kind: MonsterKind) => !isBossKind(kind) && !isMiniKind(kind) && MONSTERS[kind].drain === undefined;
const foughtHere = (field: Field) => {
  const here = Object.values(field.fighters);
  const fought = (kind: MonsterKind) => here.length === 0 || here.some((f) => fightsWith(f, { kind }));
  return PLAINS[field.map].monsters.some(fought) ? fought : () => true;
};
const regularMonsterCount = (field: Field) => {
  const fought = foughtHere(field);
  return field.monsters.filter((m) => listedKind(m.kind) && fought(m.kind)).length;
};

const dealFor = (field: Field) => {
  const shares = sharesHere(field);
  const hurt = (m: Monster) => m.hp < MONSTERS[m.kind].hp || m.chasing !== null;
  const kept = new Map<MonsterKind, number>();
  for (const m of field.monsters) if (listedKind(m.kind) && hurt(m)) kept.set(m.kind, (kept.get(m.kind) ?? 0) + 1);
  field.monsters = field.monsters.filter((m) => {
    if (!listedKind(m.kind) || hurt(m)) return true;
    kept.set(m.kind, (kept.get(m.kind) ?? 0) + 1);
    return (kept.get(m.kind) ?? 0) <= (shares.get(m.kind) ?? 0);
  });
};

const nearestFirst = (f: Fighter, theirs: readonly Monster[]) => {
  const free = theirs.filter((m) => listedKind(m.kind) && MONSTERS[m.kind].pack === undefined && m.hp >= MONSTERS[m.kind].hp && m.chasing === null);
  const rank = (kind: MonsterKind) => (fightsWith(f, { kind }) ? levelsAway(kind, f) : Infinity);
  const kinds = free.map((m) => m.kind).sort((a, b) => rank(a) - rank(b));
  const away = (m: Monster) => Math.hypot(m.x - f.x, m.z - f.z);
  for (const [n, m] of [...free].sort((a, b) => away(a) - away(b)).entries()) {
    if (m.kind === kinds[n]) continue;
    const fresh = freshMonster(kinds[n], m);
    for (const key of Object.keys(m) as (keyof Monster)[]) if (!(key in fresh)) delete m[key as "post"];
    Object.assign(m, fresh);
  }
};

const fillMonsters = (field: Field) => {
  const want = monstersWanted(field);
  while (regularMonsterCount(field) + field.respawns.length < want) spawn(field);
};

const stopChasing = (m: Monster) => {
  m.chasing = null;
  m.farSince = null;
  m.wanderTo = null;
  delete m.hunting;
};

/** Moves a thing up to `distance` toward a spot, turning it to face the way it goes; true once it is there. `aloft`: in the air, over any block. */
const moveToward = (thing: { x: number; z: number; heading: number }, to: Spot, distance: number, map: PlainsMap, aloft = false) => {
  const dx = to.x - thing.x;
  const dz = to.z - thing.z;
  const length = Math.hypot(dx, dz);
  if (length < 1e-6) return true;
  thing.heading = Math.atan2(dx, dz);
  const step = Math.min(distance, length);
  const ahead = { x: thing.x + (dx / length) * step, z: thing.z + (dz / length) * step };
  const next = aloft ? outOfTrees(inMap(ahead, map), map) : moveTo(thing, ahead, map);
  thing.x = next.x;
  thing.z = next.z;
  return step >= length;
};

/** Tap to walk: toward a spot by the way round any block, up to `distance`; true once there. The phone predicts with this too, so both walk the same way. */
export const walkToward = (thing: { x: number; z: number; heading: number }, spot: Spot, distance: number, map: PlainsMap) => {
  const to = inBounds(spot, map);
  const via = wayRound(PLAINS[map].layout, thing, to);
  return moveToward(thing, via, distance, map) && via === to;
};

const TREE_SKIRT = 0.35;

/** `keep`: the ground a boss won't leave. It goes round a trunk on the side that keeps it there, if one does. */
export const aroundTrees = (from: Spot, to: Spot, map: PlainsMap, keep?: MapBox): Spot => {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const length = Math.hypot(dx, dz);
  if (length < 1e-6) return to;
  const ux = dx / length;
  const uz = dz / length;
  const wide = TREE_TRUNK + TREE_SKIRT;
  let blocker: { tree: Spot; side: number; along: number } | null = null;
  for (const tree of solidsOf(map)) {
    const cx = tree.x - from.x;
    const cz = tree.z - from.z;
    const along = cx * ux + cz * uz;
    const side = ux * cz - uz * cx;
    if (along <= 0 || along > length || Math.abs(side) >= wide) continue;
    if (!blocker || along < blocker.along) blocker = { tree, side, along };
  }
  if (!blocker) return to;
  const { tree } = blocker;
  const side = (away: number) => ({ x: tree.x + away * -uz * (wide + 0.1), z: tree.z + away * ux * (wide + 0.1) });
  const near = side(blocker.side > 0 ? -1 : 1);
  return keep && !sameSpot(inKeep(keep, near), near) ? side(blocker.side > 0 ? 1 : -1) : near;
};
const sameSpot = (a: Spot, b: Spot) => a.x === b.x && a.z === b.z;

/** `keep`: no step takes it out of that ground, whichever way round it goes. */
const walkRound = (thing: { x: number; z: number; heading: number }, to: Spot, distance: number, map: PlainsMap, aloft = false, keep?: MapBox) => {
  const via = aroundTrees(thing, aloft ? to : wayRound(PLAINS[map].layout, thing, to), map, keep);
  const arrived = moveToward(thing, via, distance, map, aloft) && via === to;
  if (keep) Object.assign(thing, inBounds(inKeep(keep, thing), map));
  return arrived;
};

export const knockFor = (from: Spot, to: Spot, fallback: number, distance: number, wait = 0): Push => {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const length = Math.hypot(dx, dz);
  const dir = length > 1e-6 ? { x: dx / length, z: dz / length } : facing(fallback);
  return { x: dir.x, z: dir.z, speed: distance / (KNOCK_MS / 1000), left: distance, wait };
};

const KNOCK_PER_SHARE = 3;
const KNOCK_PER_LEVEL = 0.06;

/**
 * How far a hit knocks a monster: further for a bigger share of its top HP, and for a fighter above it. `top` is the
 * top HP the room sends (`SeenMonster.top`), so a phone's guess follows the room's HP when a later release changes it,
 * where one from before 17 Dec 2026 divided the new hits by its own old table (Fable on #1003).
 */
export const knockScale = (fighterLevel: number, kind: MonsterKind, damage: number, top: number = MONSTERS[kind].hp, level: number = MONSTERS[kind].level) => {
  const byDamage = Math.max(0.5, Math.min(1.5, 0.5 + (KNOCK_PER_SHARE * damage) / top));
  const byLevel = Math.max(0.4, Math.min(1.4, 1 + KNOCK_PER_LEVEL * (fighterLevel - level)));
  return byDamage * byLevel;
};

export const scaledPush = (push: Push, by: number): Push => ({ ...push, speed: push.speed * by, left: push.left * by });

export const hitPush = (aimed: Push, fighterLevel: number, kind: MonsterKind, damage: number, skill?: CastSkill, top?: number, level?: number) => {
  const scale = knockScale(fighterLevel, kind, damage, top, level);
  return scaledPush(aimed, isLungeStab(skill) ? Math.min(1, scale) : scale);
};

export const slideStep = (at: Spot, push: Push, dt: number, map: PlainsMap): { at: Spot; push: Push | null } => {
  const waited = Math.min(push.wait, dt * 1000);
  const moving = dt - waited / 1000;
  const step = Math.min(push.left, push.speed * moving);
  const left = push.left - step;
  const to = { x: at.x + push.x * step, z: at.z + push.z * step };
  // A Leap clears the trunks on its way and lands out of them, so it comes down where its ring is (Fable on #1032).
  const after = left <= 1e-9 ? null : { ...push, left, wait: push.wait - waited };
  return { at: pushedMoveTo(at, to, map, after), push: after };
};

const slide = (thing: { x: number; z: number; push: Push | null }, dt: number, map: PlainsMap) => {
  if (!thing.push) return false;
  const { at, push } = slideStep(thing, thing.push, dt, map);
  thing.x = at.x;
  thing.z = at.z;
  thing.push = push;
  return true;
};

export const walkStep = (at: Spot, stick: Spot, dt: number, map: PlainsMap, job?: Job, pace = 1): Spot | null => {
  const tilt = Math.hypot(stick.x, stick.z);
  const push = Math.min(1, tilt);
  if (push <= STICK_DEAD_ZONE) return null;
  const step = (push * walkSpeed(job) * pace * snowPace(map, at) * dt) / tilt;
  return moveTo(at, { x: at.x + stick.x * step, z: at.z + stick.z * step }, map);
};

const moveFighter = (f: Fighter, dt: number, map: PlainsMap, now: number) => {
  // Still steering through the push counts as moving yourself: they'd walk on the moment it ends.
  if (f.push) f.shoved = f.push.shoved === true && !stickPushed(f.input.stick);
  if (slide(f, dt, map)) {
    f.walking = false;
    return;
  }
  const held = f.facingHold;
  const { stick, walkTo } = f.input;
  const tilt = stick ? Math.hypot(stick.x, stick.z) : 0;
  const push = Math.min(1, tilt);
  // Every held skill roots you until you let go, but Tempest, which you walk with at its pace.
  if (f.swingAt !== null || (f.charging !== null && !spinsWhileHeld(f.charged)) || (f.cast !== null && castRoots(f.cast.skill))) {
    f.walking = false;
    if (held === null && stick && push > STICK_DEAD_ZONE) f.heading = Math.atan2(stick.x, stick.z);
    return;
  }
  // Cyclone's spin slows the walk to 60% while it lasts, and Tempest's to half while it is held.
  const pace = walkPace(f, now) * (f.cast !== null ? castPace(f.cast.skill) : 1) * (f.charging !== null && spinsWhileHeld(f.charged) ? heldPace(f.charged) : 1);
  const walked = stick ? walkStep(f, stick, dt, map, f.job, pace) : null;
  if (stick && walked) {
    f.input.walkTo = null;
    if (held === null) f.heading = Math.atan2(stick.x, stick.z);
    f.x = walked.x;
    f.z = walked.z;
    f.walking = true;
    f.shoved = false;
    return;
  }
  if (walkTo) {
    const arrived = walkToward(f, walkTo, walkSpeed(f.job) * pace * snowPace(map, f) * dt, map);
    if (held !== null) f.heading = held;
    f.walking = !arrived;
    f.shoved = false;
    if (arrived) f.input.walkTo = null;
    return;
  }
  f.walking = false;
};

const topDamage = (m: Monster, eligible: (id: string) => boolean) => {
  let top: string | null = null;
  for (const [id, d] of Object.entries(m.damage)) if (eligible(id) && (top === null || d > m.damage[top])) top = id;
  return top;
};

export const matesIn = (field: Pick<Field, "fighters">, id: string): string[] => {
  const parties = new Map<string, PartyView>();
  for (const f of Object.values(field.fighters)) if (f.party) parties.set(f.id, f.party);
  return partyMates(parties, id, (other) => field.fighters[other] !== undefined);
};

export const setParty = (field: Field, id: string, party: PartyView | null) => {
  const f = field.fighters[id];
  if (f) f.party = party;
};

export const spawning = (field: Pick<Field, "now">, m: Pick<Monster, "bornAt">) => field.now - m.bornAt < SPAWN_MS;

const lockedTarget = (field: Field, f: Fighter) => (f.lockedOn === null ? undefined : field.monsters.find((m) => m.id === f.lockedOn && !unreachable(m, field.now)));

export const headingToLock = (lock: Spot | undefined, from: Spot): number | null =>
  lock && Math.hypot(lock.x - from.x, lock.z - from.z) > 1e-3 ? Math.atan2(lock.x - from.x, lock.z - from.z) : null;

const faceLock = (field: Field, f: Fighter) => {
  const target = lockedTarget(field, f);
  if (!target || Math.hypot(target.x - f.x, target.z - f.z) > LOCK_RANGE) {
    f.lockedOn = null;
    return;
  }
  if (f.cast && castHoldsFacing(f.cast.skill)) return;
  const heading = headingToLock(target, f);
  if (heading === null) return;
  f.heading = heading;
  if (f.swingAt !== null) f.facingHold = heading;
};

const releaseFacingHold = (f: Fighter) => {
  if (f.facingHold === null) return;
  f.facingHold = null;
  const stick = f.input.stick;
  if (stick && Math.hypot(stick.x, stick.z) > STICK_DEAD_ZONE) f.heading = Math.atan2(stick.x, stick.z);
};

type SwingTargetable = Pick<Monster, "id" | "x" | "z" | "bornAt">;

const pickSwingTarget = <M extends SwingTargetable>(
  now: number,
  f: Pick<Fighter, "x" | "z" | "heading" | "lockedOn">,
  monsters: readonly M[],
  reach = SWORD_REACH,
): M | null => {
  const locked = f.lockedOn === null ? undefined : monsters.find((m) => m.id === f.lockedOn);
  if (locked && !spawning({ now }, locked) && Math.hypot(locked.x - f.x, locked.z - f.z) <= reach) return locked;
  const ahead = facing(f.heading);
  let best: M | null = null;
  let bestDistance = Infinity;
  for (const m of monsters) {
    if (spawning({ now }, m)) continue;
    const dx = m.x - f.x;
    const dz = m.z - f.z;
    const distance = Math.hypot(dx, dz);
    if (distance > reach || distance >= bestDistance) continue;
    if (distance > 0.3 && dx * ahead.x + dz * ahead.z <= 0) continue;
    best = m;
    bestDistance = distance;
  }
  return best;
};

const trailAt = <K>(field: Field, at: number, pick: (t: Trail) => Map<K, Spot>, id: K, fallback: Spot): Spot => {
  const trail = field.trail;
  const after = trail.findIndex((t) => t.at >= at);
  if (after === -1) return fallback;
  const b = pick(trail[after]).get(id);
  if (after === 0 || !b) return b ?? fallback;
  const a = pick(trail[after - 1]).get(id);
  if (!a) return b;
  const share = (at - trail[after - 1].at) / (trail[after].at - trail[after - 1].at);
  return { x: a.x + (b.x - a.x) * share, z: a.z + (b.z - a.z) * share };
};

const monsterAt = (field: Field, m: Monster, at: number) => trailAt(field, at, (t) => t.monsters, m.id, m);
const fighterAt = (field: Field, f: Fighter, at: number) => trailAt(field, at, (t) => t.fighters, f.id, f);

const ledRewind = (f: Fighter) => Math.max(0, f.rewind - f.lead);

const aloftThen = (field: Field, id: number, at: number) => {
  let then: Trail | undefined;
  for (const t of field.trail) if (t.at <= at) then = t;
  return then?.aloft.has(id) === true;
};

const outOfReachThen = (field: Field, m: Monster, at: number) => outOfReach(m, at) || (at < field.now && aloftThen(field, m.id, at));

const aloftSinceThen = (field: Field, m: Monster, at: number) => outOfReach(m, field.now) || (at < field.now && (aloftThen(field, m.id, at) || field.trail.some((t) => t.at >= at && t.aloft.has(m.id))));

const seenBy = (field: Field, f: Fighter, rewind = f.rewind) => field.monsters.filter((m) => hittable(field, f, m)).map((m) => ({ ...m, ...(rewind > 0 ? monsterAt(field, m, field.now - rewind) : { x: m.x, z: m.z }), real: m }));

const keepTrail = (field: Field) => {
  field.trail = field.trail.filter((t) => t.at >= field.now - TRAIL_MS);
  field.trail.push({
    at: field.now,
    monsters: new Map(field.monsters.map((m) => [m.id, { x: m.x, z: m.z }])),
    fighters: new Map(Object.values(field.fighters).map((f) => [f.id, { x: f.x, z: f.z }])),
    aloft: new Set(field.monsters.filter((m) => outOfReach(m, field.now)).map((m) => m.id)),
  });
};

const award = (f: Fighter, amount: number, events: FieldEvent[]) => {
  const next = gainExp(f, amount);
  f.exp = next.exp;
  if (next.levels > 0) {
    f.level = next.level;
    if (!f.dead) f.hp = maxHp(f.level, f.job);
    events.push({ kind: "level", fighter: f.id, level: f.level });
  }
};

/** A wolf waits this long after a packmate starts its lunge at the same fighter before it starts its own. */
export const PACK_APART_MS = 900;
const packmateLunging = (field: Field, m: Monster) =>
  MONSTERS[m.kind].pack !== undefined && field.monsters.some((mate) => mate !== m && mate.kind === m.kind && mate.move && (mate.move.chases ?? mate.chasing) === m.chasing && field.now - mate.move.at < PACK_APART_MS);

/**
 * Wolves hunt in packs (Daniel, 9 Dec: "when one wolf starts chasing someone, every wolf near it joins the chase"):
 * every wolf within `pack` of it that is chasing no one turns on the same fighter.
 */
const rallyPack = (field: Field, leader: Monster, fighter: string) => {
  const { pack: radius, move } = MONSTERS[leader.kind];
  if (radius === undefined) return;
  for (const m of field.monsters) {
    if (m === leader || m.kind !== leader.kind || m.hp <= 0 || m.chasing !== null || m.lost !== undefined || spawning(field, m)) continue;
    if (Math.hypot(m.x - leader.x, m.z - leader.z) > radius) continue;
    m.chasing = fighter;
    m.farSince = null;
    m.wanderTo = null;
    if (move) m.nextMoveAt = Math.max(m.nextMoveAt ?? 0, field.now + gapAfter({ min: 0, max: move.gapMs.max }, m.id, field.now));
  }
};

/**
 * Hits that land on whatever is in their circle or line over time, not on a monster the Archer aimed at: a rain, a
 * storm, a wall, a star, the Gale Arrow (Fable on #1026: each volley moved the hawk off the boss onto the adds); and the
 * Rogue's rings round them, Fan of Knives and a spin's ticks (Fable on #1028: each tick moved Twin Fang's target).
 */
const VOLLEY_HITS: ReadonlySet<CastSkill> = new Set<CastSkill>(["arrowrain", "arrowstorm", "stormwall", "fallingstar", "starfall", "galearrow", "fanofknives", "bladestorm", "cyclone"]);
/**
 * The Rogue's hits that land on several monsters at once: with the rings above, Dagger Volley's and Barbed Volley's fans.
 * Like a volley, a fan moves the Rogue's target (`hitLast`) only when there is none (CodeRabbit on #1028).
 */
const SPREAD_HITS: ReadonlySet<CastSkill> = new Set<CastSkill>(["daggervolley", "barbedvolley"]);

/**
 * `f` hit `target`. An aimed hit makes it the monster their hawk pecks, the first one a shot hits when it hits several
 * at once (a Piercing Arrow's line, a Scatter Shot's fan); a volley's only when there is none (not on the lock either:
 * the room locks a monster that comes near, often an add under the rain). With Eagle Eye's hawk up every hit marks its monster, and past three marks the oldest is let go,
 * never the one the hawk pecks.
 */
const hitLast = (field: Field, f: Fighter, target: Monster, skill: CastSkill | undefined) => {
  const was = f.lastHit ?? null;
  const volley = skill !== undefined && (VOLLEY_HITS.has(skill) || SPREAD_HITS.has(skill));
  const open = was === null || !field.monsters.some((m) => m.id === was.id && m.hp > 0);
  const firstThisTick = was === null || was.at < field.now || was.id === target.id;
  if (volley ? open : firstThisTick || open) f.lastHit = { id: target.id, at: field.now };
  const flying = f.hawk;
  if (!flying || field.now >= flying.until) return;
  const hawk = hawkOf(flying.level, flying.skill);
  if (hawk.marks === 0) return;
  markSpotted(target, f.id, hawk.spot, Math.min(field.now + hawk.markMs, flying.until));
  flying.marked = [target.id, ...flying.marked.filter((id) => id !== target.id)];
  while (flying.marked.length > hawk.marks) {
    const kept = f.lastHit?.id;
    const at = flying.marked.findLastIndex((id) => id !== kept);
    const [id] = flying.marked.splice(at, 1);
    const gone = field.monsters.find((m) => m.id === id);
    if (gone?.spotted?.by === f.id) gone.spotted.until = Math.min(gone.spotted.until, field.now);
  }
};

const markSpotted = (m: Monster, by: string, more: number, until: number) => {
  const was = m.spotted;
  m.spotted = was && was.by !== by && was.until > until ? was : { by, until, more: Math.max(more, was && was.until > until ? was.more : 0) };
};

/** The hawk leaves (its time is up, its Archer died, changed class or called another): its marks go with it. */
const hawkGone = (field: Field, f: Fighter) => {
  if (!f.hawk) return;
  for (const m of field.monsters) if (m.spotted?.by === f.id) m.spotted.until = Math.min(m.spotted.until, field.now);
  f.hawk = null;
};

/**
 * The hawk, each tick: every `gapMs` it pecks the monster its Archer hit last, when that one is alive and within its
 * leash of them; none that second when not. Sky Hunter's every fourth peck is a dive, stunning (a boss or a monster
 * mid-move not); Scout Hawk marks what it pecks. It leaves when its time is up (or with its Archer's class: `setJob`).
 */
const hawkFly = (field: Field, f: Fighter, events: FieldEvent[]) => {
  const flying = f.hawk;
  if (!flying) return;
  const hawk = hawkOf(flying.level, flying.skill);
  const last = f.lastHit?.id;
  const target = last === undefined ? undefined : field.monsters.find((m) => m.id === last && m.hp > 0 && hittable(field, f, m) && !spawning(field, m) && Math.hypot(m.x - f.x, m.z - f.z) <= hawk.reach);
  flying.on = target?.id ?? null;
  while (flying.next <= Math.min(field.now, flying.until)) {
    flying.next += hawk.gapMs;
    if (!target || target.hp <= 0) continue;
    flying.pecks += 1;
    const dive = hawk.diveEvery > 0 && flying.pecks % hawk.diveEvery === 0;
    const { damage, crit } = weaponHit(f, target, `${flying.skill}:${flying.pecks}`, dive ? hawk.dive : hawk.share, field.now);
    strike(field, f, target, damage, knockFor(f, target, f.heading, 0), events, flying.skill, crit, undefined, field.now);
    const landed = events.findLast((event) => event.kind === "hit" && event.monster === target.id);
    if (landed?.kind === "hit" && dive) landed.dive = true;
    if (dive && target.hp > 0 && !isBossKind(target.kind) && MONSTERS[target.kind].steady !== true && !moving(target) && (target.stompAt === undefined || target.stompAt === null)) {
      target.stunUntil = Math.max(target.stunUntil, field.now + hawk.diveStunMs);
      // Phones draw the stun's stars from `dazedUntil` (Fable on #1026: nothing showed why it stopped). Not on a
      // monster a daze does more to: it would bring a digger up, or make the Runaway Engine take twice.
      const spec = MONSTERS[target.kind];
      if (spec.digs === undefined && spec.engine !== true) target.dazedUntil = Math.max(target.dazedUntil ?? 0, field.now + hawk.diveStunMs);
    }
    if (hawk.spot > 0 && hawk.marks === 0) markSpotted(target, f.id, hawk.spot, Math.min(field.now + hawk.markMs, flying.until));
  }
  if (field.now >= flying.until) hawkGone(field, f);
};

const healShare = (f: Fighter, share: number, events: FieldEvent[]) => {
  const top = maxHp(f.level, f.job);
  const healed = f.dead ? 0 : Math.min(Math.round(top * share), top - f.hp);
  if (healed <= 0) return false;
  f.hp += healed;
  events.push({ kind: "heal", fighter: f.id, by: f.id, healed });
  return true;
};

const leechHit = (field: Field, f: Fighter, mastered: Mastered, events: FieldEvent[]) => {
  if (field.now < (f.leechedAt ?? -Infinity) + LEECH_EVERY_MS) return;
  if (healShare(f, perkOf(mastered, "leech"), events)) f.leechedAt = field.now;
};

const monstersBeside = (field: Field, target: Monster) => field.monsters.filter((m) => m !== target && m.hp > 0 && !spawning(field, m) && Math.hypot(m.x - target.x, m.z - target.z) <= BESIDE);

const lightEmber = (field: Field, f: Fighter, target: Monster, total: number) => {
  const was = f.embers?.find(({ monster }) => monster === target.id);
  const damage = (total + (was ? was.damage * was.left : 0)) / EMBER_TICKS;
  f.embers = [...(f.embers ?? []).filter((ember) => ember !== was), { monster: target.id, next: field.now + EMBER_EVERY_MS, left: EMBER_TICKS, damage }];
};

const burnEmbers = (field: Field, f: Fighter, events: FieldEvent[]) => {
  if (!f.embers) return;
  for (const ember of f.embers) {
    const target = field.monsters.find((m) => m.id === ember.monster && m.hp > 0);
    if (!target) ember.left = 0;
    else if (field.now >= ember.next) {
      ember.next += EMBER_EVERY_MS;
      ember.left -= 1;
      if (hittable(field, f, target)) strike(field, f, target, Math.max(1, Math.round(ember.damage)), STILL, events, undefined, false, undefined, field.now, true);
    }
  }
  f.embers = f.embers.filter(({ left }) => left > 0);
};

const exposedMore = (m: Monster, now: number) => (m.exposed && now < m.exposed.until ? m.exposed.more : 0);

const masteredHit = (field: Field, f: Fighter, target: Monster, mastered: Mastered, own: number, events: FieldEvent[]) => {
  leechHit(field, f, mastered, events);
  const burn = perkOf(mastered, "burn");
  if (burn > 0 && target.hp > 0) lightEmber(field, f, target, own * burn);
  const expose = perkOf(mastered, "expose");
  if (expose > 0) target.exposed = { until: field.now + EXPOSE_MS, more: Math.max(expose, exposedMore(target, field.now)) };
  const splash = perkOf(mastered, "splash");
  if (splash > 0)
    for (const m of monstersBeside(field, target)) if (hittable(field, f, m)) strike(field, f, m, Math.max(1, Math.round(own * splash)), STILL, events, undefined, false, undefined, field.now, true);
};

const stealHit = (f: Fighter, skill: CastSkill | undefined, dealt: number, events: FieldEvent[]) => {
  const share = stealOf(skill);
  const cast = f.cast;
  if (share <= 0 || f.dead || cast === null) return;
  const top = maxHp(f.level, f.job);
  const spent = f.stolen?.at === cast.at ? f.stolen.healed : 0;
  const healed = Math.min(Math.round(dealt * share), Math.round(top * stealCapOf(skill)) - spent, top - f.hp);
  if (healed <= 0) return;
  f.stolen = { at: cast.at, healed: spent + healed };
  f.hp += healed;
  events.push({ kind: "heal", fighter: f.id, by: f.id, healed });
};

const blessAround = (field: Field, f: Fighter, middle: Spot, mastered: Mastered | null, events: FieldEvent[]) => {
  if (!mastered || field.now < (f.blessedAt ?? -Infinity) + BLESS_EVERY_MS) return;
  const top = maxHp(f.level, f.job);
  const [mend, shield, cut] = [Math.round(top * perkOf(mastered, "mend")), Math.round(top * perkOf(mastered, "shield")), perkOf(mastered, "guard")];
  if (mend + shield + cut === 0) return;
  f.blessedAt = field.now;
  if (mend > 0) healAround(field, f, middle, { radius: BLESS_RADIUS, amount: mend, others: mend }, events);
  const until = field.now + BLESS_MS;
  for (const other of Object.values(field.fighters)) {
    if (other.dead || Math.hypot(other.x - middle.x, other.z - middle.z) > BLESS_RADIUS) continue;
    if (shield > shieldLeft(other, field.now)) other.shield = { until, left: shield };
    if (cut > 0 && !(other.wall && field.now < other.wall.until && other.wall.cut >= cut)) other.wall = { until, cut };
  }
};

const strike = (field: Field, f: Fighter, target: Monster, struck: number, aimed: Push, events: FieldEvent[], skill?: CastSkill, crit = false, from?: Spot, seenAt = field.now - f.rewind, burn = false, torn = false, plainStruck?: number) => {
  const spec = MONSTERS[target.kind];
  const shell = shellTakes(target, from ?? f);
  const echo = burn && skill === undefined;
  // Nailed by this Archer: their own hits on it do more while it lasts, whatever the hit.
  const nail = !echo && target.nailed !== undefined && target.nailed.by === f.id && field.now < target.nailed.until ? target.nailed.more : 0;
  const mastered = masteredOf(f.jobSkills, skill);
  const own = mastered ? Math.max(1, Math.round(struck * masteryPower(mastered, { health: target.hp / topHp(target.kind, target.top), boss: isBossKind(target.kind), beside: monstersBeside(field, target).length }))) : struck;
  const nailedHit = nail > 0 ? Math.max(1, Math.round(own * (1 + nail))) : own;
  // Marked by a hawk (Scout Hawk, Eagle Eye): everyone's hits on it do more while it lasts.
  const spot = echo ? 0 : (target.spotted !== undefined && field.now < target.spotted.until ? target.spotted.more : 0) + exposedMore(target, field.now);
  const spottedHit = spot > 0 ? Math.max(1, Math.round(nailedHit * (1 + spot))) : nailedHit;
  const shelled = shell ? Math.max(1, Math.round(spottedHit * (1 - SHELL_TAKES))) : spottedHit;
  // The Runaway Engine running takes a quarter, standing all, dazed at a buffer twice (`engineTakes`); drawn as a shell's while it runs.
  const engine = spec.engine === true;
  const damage = engine ? Math.max(1, Math.round(shelled * engineTakes(target, field.now))) : shelled;
  const armoured = shell || (engine && engineTakes(target, field.now) < 1);
  const push = hitPush(aimed, f.level, target.kind, damage, skill, target.top, target.level);
  // A steady boss (the Giant Monkey, the Giant Bull) is never stunned or pushed by a hit, as a monster mid-move isn't.
  const stomping = (target.stompAt !== undefined && target.stompAt !== null) || moving(target) || spec.steady === true;
  // What the hit took off, after the shell and no more than it had left: Awakening's lifesteal heals from this.
  const dealt = Math.min(damage, Math.max(0, target.hp));
  if (!echo && (skill === undefined || !isUltimateId(skill))) fillMeter(field, f, dealt);
  target.hp -= damage;
  target.hitAt = field.now;
  if (!burn) target.struck = { by: f.id, at: field.now };
  // The Archer's own hit (not a burn's tick, a torn barb or their hawk's peck): their hawk goes for it next. A Rogue's
  // shadow's copy is no more theirs than a peck is: it neither stuns nor pushes, and isn't copied again.
  const peck = isHawkSkill(skill) || isCloneSkill(skill);
  if (!burn && !torn && !peck) hitLast(field, f, target, skill);
  // A burn's tick only hurts: it doesn't stun its monster or stop a push under way (Fable on #1013: Hallowed Ground's
  // ticks took the sword's 800 ms stun, holding every monster on the circle 80% of its 6 s).
  if (!stomping && !burn) {
    // A hawk's peck doesn't stun (Sky Hunter's dive does, on its own: `hawkFly`).
    if (!peck) target.stunUntil = Math.max(target.stunUntil, field.now + (hitStunOf(f.job, skill) ?? HIT_STUN_MS));
    // A pinned monster stays where it is: the hit stuns it and nothing more.
    // A tick of the Arcane Beam doesn't cut short a harder push it is already sliding from, as long as that one carries
    // it along the beam and away from the Mage too: one towards the Mage gives way to the tick's (Fable on #973). Both,
    // as a push slanting up the beam can still carry one beside the Mage nearer them (CodeRabbit on #973).
    const kept = target.push;
    const harder = skill === "arcanebeam" && kept !== null && kept.left >= push.left && kept.x * push.x + kept.z * push.z > 0 && (target.x - f.x) * kept.x + (target.z - f.z) * kept.z >= 0;
    // A hawk's peck pushes nothing, nor cuts short a push under way.
    if (!aloftSinceThen(field, target, seenAt) && !pinned(target, field.now) && !harder && !peck) target.push = push;
  }
  target.damage[f.id] = (target.damage[f.id] ?? 0) + damage;
  // A hit wakes a sleeping pale newt.
  delete target.asleep;
  // Hit by the Rogue it lost in the smoke: it has found them again. A torn barb doesn't find them.
  if (target.lost?.fighter === f.id && !torn) delete target.lost;
  // A monster a War Cry turned on its Warrior stays on them until the cry is over, whoever else hits it.
  const taunted = target.taunt !== undefined && target.taunt.fighter !== f.id && field.now < target.taunt.until && field.fighters[target.taunt.fighter]?.dead === false;
  // A torn barb is the thrower's hit, but whoever tore it keeps the monster: it doesn't turn on the thrower (Fable on #1020).
  if (!veiled(f, field.now) && !taunted && !torn) {
    const starts = target.chasing !== f.id;
    target.chasing = f.id;
    target.farSince = null;
    target.wanderTo = null;
    delete target.hunting;
    if (starts) rallyPack(field, target, f.id);
  }
  events.push({ kind: "hit", monster: target.id, by: f.id, damage, x: target.x, z: target.z, at: field.now, ...(skill ? { skill } : {}), left: Math.max(0, target.hp), ...(crit ? { crit: true } : {}), ...(armoured ? { shell: true } : {}), ...(from ? { from: { x: from.x, z: from.z } } : {}), ...(burn ? { burn: true as const } : {}), ...(torn ? { torn: true as const } : {}) });
  if (mastered && !burn && !torn) masteredHit(field, f, target, mastered, own, events);
  if (!burn && !torn) stealHit(f, skill, dealt, events);
  if (target.hp > 0) {
    // Any hit on a barbed monster, from anyone, tears Barbed Volley's barb out: once this fighter's own hit is done
    // (`tearBarbs`), so what their skill marks on its hit (Assassinate's `again`, a sure crit, a burst) marks that hit,
    // and a kill the barb makes isn't taken for theirs (CodeRabbit on #1020).
    // A shadow's copy doesn't tear it: with shadows out, the copy of the very hit that planted it would (Fable on #1028).
    // The barb it had when hit: one this hit's volley then plants in its place stays in for the next, and the old
    // one's tear doesn't tear that.
    if (target.barb && !torn && !echo && !isCloneSkill(skill)) (field.tears ??= []).push({ target, barb: target.barb });
    // Not a burn's tick or a torn barb either: struck as the Rogue's own hit, a copy of a tear would turn the monster on
    // them and find them in the smoke, as the tear itself doesn't (Fable on #1028).
    if (!peck && !burn && !torn && f.shadows && field.now < f.shadows.until) {
      // A hit on one monster is on the Rogue's target whatever they are locked on; an area's, only on the lock, else
      // the monster they hit last (Fable on #1028: locked on a boss out of reach, stabs on the add were copied by none).
      const area = skill !== undefined && (VOLLEY_HITS.has(skill) || SPREAD_HITS.has(skill));
      const onTarget = !area || target.id === (f.lockedOn ?? f.lastHit?.id);
      // What the hit would have been without its crit, for the shadows that copy it so: the stab's own unrounded base
      // where its caller has it (a basic stab, primed or not), else the hit over the class's multiplier.
      const plain = plainStruck ?? (crit ? struck / critMultiplierOf(f.job) : struck);
      (field.copies ??= []).push({ by: f.id, monster: target, struck, plain, crit, ...(skill === undefined ? {} : { skill }), onTarget });
    }
    return dealt;
  }
  slay(field, target, f.id, push, events);
  if (mastered) healShare(f, perkOf(mastered, "feast"), events);
  return dealt;
};

const dungeonBar = (dungeon: DungeonPlace, level: number) => expToNext(Math.min(paidLevel(DUNGEON_SPECS[dungeon], level), MAX_LEVEL - 1));

const weaponMiddle = (level: number) => {
  const best = JOB_IDS.flatMap((job) => classWeaponAt(Math.floor(level / 10) * 10, job) ?? [])[0];
  const { min, max } = swordDamage(level, best);
  return (min + max) / 2;
};
const TREE_POWER_TOP = 1.42;
export const dungeonHp = (dungeon: DungeonPlace, kind: MonsterKind, level: number, size: number) => Math.round((dungeonHits(DUNGEON_SPECS[dungeon], kind, size) * weaponMiddle(level) * treePower(level)) / TREE_POWER_TOP);

const SPAWN_OFF_WALL = 0.6;
const dungeonKit = (field: Field, run: DungeonRun, ground: DungeonGround): DungeonKit => ({
  ground,
  random: () => random(field),
  isOpen: (at) => isClearBy(PLAINS[field.map].layout, at, SPAWN_OFF_WALL),
  topHp: (f) => maxHp(f.level, f.job),
  bar: dungeonBar(run.dungeon, run.level),
  topOf: (m) => topHp(m.kind, m.top),
  hpOf: (kind) => dungeonHp(run.dungeon, kind, run.level, run.size),
  spawn: (kind, at, sealed) => {
    const hp = dungeonHp(run.dungeon, kind, run.level, run.size);
    const spot = inBounds(at, field.map);
    const m: Monster = { id: field.nextId++, kind, x: spot.x, z: spot.z, heading: 0, moving: false, hp, top: hp, level: run.level, chasing: null, farSince: null, wanderTo: null, restUntil: field.now, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: field.now, stompAt: null, nextStompAt: field.now + 2 * SPAWN_MS, nextMoveAt: field.now + 2 * SPAWN_MS, ...(sealed ? { sealed: true as const } : {}) };
    field.monsters.push(m);
    return m;
  },
  carry: (f, to) => {
    Object.assign(f, inBounds(to, field.map), { push: null, walking: false, lockedOn: null, facingHold: null });
    f.input.walkTo = null;
  },
  safe: (f, ms) => keepSafe(f, field.now, field.now + ms),
  gearFor: (f) => gearDropAt(f.level, f.job, random(field)),
});

const awardBoss = (field: Field, rewards: Record<string, DungeonReward>, paid: Record<string, number>, events: FieldEvent[]) => {
  for (const [id, { exp }] of Object.entries(rewards)) {
    paid[id] = exp;
    award(field.fighters[id], exp, events);
  }
};

const payLate = (field: Field, run: DungeonRun, ground: DungeonGround, events: FieldEvent[]) => {
  const rewards = payOwed(field, run, dungeonKit(field, run, ground), events);
  if (Object.keys(rewards).length === 0) return;
  const paid: Record<string, number> = {};
  const { boss, angry } = DUNGEON_SPECS[run.dungeon];
  events.push({ kind: "kill", monster: field.nextId++, monsterKind: angry ?? boss, ...ground.hall.boss, exp: paid, ...(run.wonAt === null ? {} : { when: run.wonAt }) });
  awardBoss(field, rewards, paid, events);
};

const slayInDungeon = (field: Field, run: DungeonRun, target: Monster, push: Push | null, events: FieldEvent[]) => {
  const ground = PLAINS[field.map].dungeon;
  if (!ground) return;
  field.monsters = field.monsters.filter((m) => m !== target);
  const people = Object.values(field.fighters);
  const kit = dungeonKit(field, run, ground);
  const thrown = MONSTERS[target.kind].steady ? null : push;
  const killed = (exp: Record<string, number>) => events.push({ kind: "kill", monster: target.id, monsterKind: target.kind, level: run.level, x: target.x, z: target.z, exp, to: pushEnd(target, thrown, field.map), wait: thrown?.wait ?? 0 });
  if (isLastBoss(target.kind)) {
    const paid: Record<string, number> = {};
    killed(paid);
    awardBoss(field, winDungeon(field, run, kit, events), paid, events);
    return;
  }
  if (isIdolArm(target.kind) || target.called) {
    killed({});
    return;
  }
  const each = mobExp(DUNGEON_SPECS[run.dungeon], kit.bar, run.size);
  killed(Object.fromEntries(people.map((f) => [f.id, each])));
  for (const f of people) {
    award(f, each, events);
    if (random(field) < GEAR_DROP_CHANCE) events.push({ kind: "gear", item: kit.gearFor(f), to: f.id, x: target.x, z: target.z });
  }
};

/**
 * A monster's death and what it pays: `striker` is whoever landed the last hit, who rolls for its gear (a boss's goes
 * by damage instead); null when a train finished it (docs/plains/plans/metro.md, "Picked" 5), which rolls for the top
 * damage dealer as if they had struck it. One nobody hit pays nothing.
 */
const slay = (field: Field, target: Monster, striker: string | null, push: Push | null, events: FieldEvent[]) => {
  if (field.dungeon) {
    slayInDungeon(field, field.dungeon, target, push, events);
    return;
  }
  const spec = MONSTERS[target.kind];
  const boss = isBossKind(target.kind);
  // Credit goes to whoever hit it and is alive on the map when it dies, for a boss too (Daniel, 9 Dec: "only alive,
  // not dead"; a boss used to credit the dead as well).
  const eligible = (id: string) => field.fighters[id]?.dead === false;
  const mates = (id: string) => matesIn(field, id);
  const exp = partyExp(spec.exp, target.damage, eligible, mates);
  // A steady boss falls where it stands: the killing hit doesn't push it either.
  const thrown = spec.steady ? null : push;
  events.push({ kind: "kill", monster: target.id, monsterKind: target.kind, x: target.x, z: target.z, exp, to: pushEnd(target, thrown, field.map), wait: thrown?.wait ?? 0 });
  const top = topDamage(target, eligible);
  const sharers = top ? [top, ...mates(top).filter(eligible)] : [];
  if (top && random(field) < spec.spoil.chance) for (const to of sharers) events.push({ kind: "spoil", item: spec.spoil.id, to, x: target.x, z: target.z });
  if (boss) {
    for (const to of sharers) {
      const bossGear = top ? bossDropFor(target.kind, target.id, top, field.now, field.fighters[to].job) : null;
      if (bossGear) events.push({ kind: "gear", item: bossGear, to, x: target.x, z: target.z });
    }
    const prize = top ? bossPrizeFor(target.kind, target.id, top, field.now) : null;
    if (top && prize) events.push({ kind: "gear", item: prize, to: top, x: target.x, z: target.z });
  } else {
    const finder = striker ?? top;
    if (finder && random(field) < GEAR_DROP_CHANCE * (spec.loot ?? 1)) {
      for (const to of [finder, ...mates(finder).filter(eligible)]) events.push({ kind: "gear", item: gearDropAt(spec.level, field.fighters[to].job, random(field)), to, x: target.x, z: target.z });
    }
  }
  field.monsters = field.monsters.filter((m) => m !== target);
  if (boss) field.bossAt = nextBossAt(field);
  else if (isMiniKind(target.kind)) field.miniAt = nextMiniAt(field);
  else if (target.drain !== undefined && field.drainEels) field.drainEels[target.drain] = field.now + RESPAWN_MS;
  else {
    field.respawns.push(field.now + RESPAWN_MS);
    field.owed.push(target.kind);
  }
  for (const [id, amount] of Object.entries(exp)) award(field.fighters[id], amount, events);
};

const alwaysLit = ({ daylight, glow }: CaveSpec, at: Spot) => [daylight, glow].some((light) => light !== undefined && Math.hypot(at.x - light.x, at.z - light.z) <= light.reach);

/**
 * Whether a monster is in light on a dark map, as the phones draw it: near anyone (their own light), near a lit
 * crystal, in the daylight, or glowing itself. Everywhere on a map that isn't dark. A puddle's light is left out: it
 * is the phone's, drawn from the kill, and lasts 8 seconds.
 */
/** In a lit crystal's light or the daylight, not just someone's own: where a blind pale newt sleeps. */
const inCrystalLight = (field: Pick<Field, "map" | "lit" | "now">, at: Spot) => {
  const cave = PLAINS[field.map].cave;
  if (!cave) return true;
  const near = (spot: Spot, reach: number) => Math.hypot(at.x - spot.x, at.z - spot.z) <= reach;
  if (alwaysLit(cave, at)) return true;
  return cave.crystals.some((crystal) => (field.lit?.[crystal.id] ?? 0) > field.now && near(crystal, CAVE_REACH.crystal));
};

export const inLight = (field: Pick<Field, "map" | "fighters" | "lit" | "now"> & { monsters?: readonly Pick<Monster, "kind" | "x" | "z">[] }, m: Spot & { kind: MonsterKind }) => {
  const cave = PLAINS[field.map].cave;
  if (!cave || MONSTERS[m.kind].glows || MONSTERS[m.kind].light !== undefined) return true;
  const near = (at: Spot, reach: number) => Math.hypot(m.x - at.x, m.z - at.z) <= reach;
  if (alwaysLit(cave, m)) return true;
  if (Object.values(field.fighters).some((f) => !f.dead && near(f, CAVE_REACH.own * ownLightShare(f, field.now)))) return true;
  // A cave wisp lights what is near it.
  if (field.monsters?.some((other) => { const light = MONSTERS[other.kind].light; return light !== undefined && near(other, light); })) return true;
  return cave.crystals.some((crystal) => (field.lit?.[crystal.id] ?? 0) > field.now && near(crystal, CAVE_REACH.crystal));
};

const followHits = (field: Field, f: Fighter, struck: readonly Monster[]) => {
  if (!f.autoLock || struck.length === 0) return;
  // Auto-lock picks only monsters you can see (docs/plains/plans/caverns.md, "Light and dark"); a hit lands either way.
  const alive = struck.filter((m) => field.monsters.includes(m) && inLight(field, m));
  if (alive.some((m) => m.id === f.lockedOn)) return;
  let nearest: Monster | null = null;
  for (const m of alive) if (!nearest || Math.hypot(m.x - f.x, m.z - f.z) < Math.hypot(nearest.x - f.x, nearest.z - f.z)) nearest = m;
  if (nearest) f.lockedOn = nearest.id;
  else if (!field.monsters.some((m) => m.id === f.lockedOn)) f.lockedOn = null;
};

const swingFromAim = (field: Field, f: Fighter): Fighter["swingFrom"] => {
  const aim = f.aim;
  f.aim = null;
  if (!aim || field.now - aim.at > AIM_FRESH_MS) return null;
  const dx = aim.x - f.x;
  const dz = aim.z - f.z;
  if (Math.hypot(dx, dz) <= AIM_SLACK) return { dx, dz, heading: aim.heading };
  field.refused.push(`${f.id} aimed ${Math.hypot(dx, dz).toFixed(2)} from the room's copy (over ${AIM_SLACK}): swung from the room's copy`);
  return null;
};

/**
 * How far a basic attack reaches, from the fighter's foot to a monster's: the Warrior's swing, the Rogue's stab, the
 * Archer's and Mage's shot, and with no class the sword's. `basicTargets` hits by it and the phone draws its ring.
 */
export const basicReach = (job?: Job) => (job ? JOB_BASICS[job].reach : SWORD_REACH);

/**
 * Who a basic attack hits and how far it knocks them, for the room landing it and the phone showing it first
 * (Daniel, 4 Dec: "show the knockback on the client first"). No class: the sword's one target.
 */
export const basicTargets = <M extends SwingTargetable>(now: number, aimer: Spot & { heading: number; lockedOn: number | null }, monsters: readonly M[], job?: Job): { targets: M[]; knock: number } => {
  const reach = basicReach(job);
  if (!job) {
    const one = pickSwingTarget(now, aimer, monsters, reach);
    return { targets: one ? [one] : [], knock: HIT_KNOCKBACK };
  }
  const basic = JOB_BASICS[job];
  const one = basic.shape === "ranged" ? rangedTarget(now, aimer, monsters, reach) : basic.shape === "stab" ? pickSwingTarget(now, aimer, monsters, reach) : null;
  return { targets: basic.shape === "arc" ? arcTargets(now, aimer, monsters, reach) : one ? [one] : [], knock: basicKnockbackOf(job) ?? HIT_KNOCKBACK };
};

const landBasic = (field: Field, f: Fighter, job: Job, aimer: Spot & { heading: number; lockedOn: number | null }, events: FieldEvent[]) => {
  const basic = JOB_BASICS[job];
  const rewind = ledRewind(f);
  const seen = seenBy(field, f, rewind);
  const { targets, knock } = basicTargets(field.now, aimer, seen, job);
  const ranged = basic.shape === "ranged";
  if (targets.length === 0) {
    field.refused.push(`${f.id} swung at nothing in reach from (${aimer.x.toFixed(2)}, ${aimer.z.toFixed(2)})`);
    const flies = job === "archer" ? { from: { x: aimer.x, z: aimer.z }, to: shotEnd(aimer, aimer.heading, basic.reach) } : {};
    events.push({ kind: "miss", fighter: f.id, ...flies });
    return;
  }
  const struck: Monster[] = [];
  let dealt = 0;
  for (const hit of targets) {
    if (!field.monsters.includes(hit.real)) continue;
    const sure = f.sureSwing && f.sureSwing.monster === hit.real.id && field.now < f.sureSwing.until;
    // `base`: the stab before its crit (and a primed stab's bonus on it), unrounded, for a shadow's copy (CodeRabbit on #1028).
    const { damage, crit, base } = primedStab(f, hit.real, basic.share, field.now) ?? weaponHit(f, hit.real, "sword", basic.share, field.now, sure ? 1 : undefined);
    if (sure) f.sureSwing = null;
    // The stab that lands spends the priming, primed or not by now; Twin Shadows' first of two leaves the second.
    if (f.primed) f.primed = f.primed.left !== undefined && f.primed.left > 1 && field.now < f.primed.until ? { ...f.primed, left: f.primed.left - 1 } : null;
    struck.push(hit.real);
    dealt += strike(field, f, hit.real, damage, knockFor(aimer, hit, aimer.heading, knock, HIT_STOP_MS), events, undefined, crit, ranged ? aimer : undefined, field.now - rewind, false, false, base);
    if (sure) {
      const landed = events.findLast((event) => event.kind === "hit" && event.monster === hit.real.id);
      if (landed?.kind === "hit") landed.sure = true;
    }
  }
  if (raging(f, field.now)) {
    dealt += awakeCleave(field, f, struck, basic.share, knock, events);
    lifesteal(f, dealt, events);
  }
  followHits(field, f, struck);
};

/**
 * Awakening's cleave: every monster within `RAGE.cleaveRadius` of one the swing struck, and not struck itself, takes
 * `RAGE.cleave` of the swing's share, knocked away from the monster beside it. Each is hit once a swing. Returns the
 * damage dealt.
 */
const awakeCleave = (field: Field, f: Fighter, struck: readonly Monster[], share: number, knock: number, events: FieldEvent[]) => {
  let dealt = 0;
  const hit = new Set<Monster>(struck);
  for (const from of struck) {
    // A kill takes the monster out of `field.monsters`: walk a copy, and skip any already gone.
    for (const m of [...field.monsters]) {
      if (hit.has(m) || !field.monsters.includes(m) || spawning(field, m) || !hittable(field, f, m) || Math.hypot(m.x - from.x, m.z - from.z) > RAGE.cleaveRadius) continue;
      hit.add(m);
      const { damage, crit } = weaponHit(f, m, "cleave", share * RAGE.cleave, field.now);
      dealt += strike(field, f, m, damage, knockFor(from, m, f.heading, knock, HIT_STOP_MS), events, undefined, crit);
      // Pushed away from the monster beside it, not from the Warrior: the phone knocks it back the same way.
      const landed = events.findLast((event) => event.kind === "hit" && event.monster === m.id);
      if (landed?.kind === "hit") landed.pushedFrom = { x: from.x, z: from.z };
    }
  }
  return dealt;
};

/** Awakening's lifesteal: `RAGE.lifesteal` of what a swing dealt heals the Warrior, at most `RAGE.stealCap` of their max HP. */
const lifesteal = (f: Fighter, dealt: number, events: FieldEvent[]) => {
  if (f.dead) return;
  const top = maxHp(f.level, f.job);
  const healed = Math.min(Math.round(dealt * RAGE.lifesteal), Math.round(top * RAGE.stealCap), top - f.hp);
  if (healed <= 0) return;
  f.hp += healed;
  events.push({ kind: "heal", fighter: f.id, by: f.id, healed });
};

/**
 * The stab a Shadow Step primed: a sure critical hit, with its bonus on top of the critical multiplier (1.5 + 0.5
 * at rank 1). Null when nothing is primed: the stab rolls as any does.
 */
const primedStab = (f: Fighter, monster: Monster, share: number, now: number) => {
  if (!f.job || !f.primed || now >= f.primed.until) return null;
  // Rallying Cry lifts a primed stab as any other hit (Fable and CodeRabbit on #1023).
  const base = weaponRoll(f, monster, "sword", share) * rallied(f.rally, now);
  return { damage: Math.max(1, Math.round(base * (critMultiplierOf(f.job) + f.primed.bonus))), crit: true, base };
};

/**
 * Lights every crystal an attack reaches (docs/plains/plans/caverns.md, "Crystals": "any hit lights it"): within the
 * class's basic reach, or the sword's if that is longer, and ahead of whoever made it, measured to the crystal's edge.
 * A skill counts from where it was cast. A crystal hit while lit starts its 20 seconds again.
 */
const lightCrystals = (field: Field, by: Spot & { heading: number }, job: Job | undefined) => {
  const crystals = PLAINS[field.map].cave?.crystals;
  if (!crystals) return;
  const reach = Math.max(SWORD_REACH, job ? JOB_BASICS[job].reach : SWORD_REACH) + TREE_TRUNK;
  const ahead = facing(by.heading);
  for (const crystal of crystals) {
    const dx = crystal.x - by.x;
    const dz = crystal.z - by.z;
    const distance = Math.hypot(dx, dz);
    if (distance > reach || (distance > TREE_TRUNK + 0.3 && dx * ahead.x + dz * ahead.z <= 0)) continue;
    lightCrystal(field, crystal);
  }
};

/**
 * Lights a crystal for CRYSTAL_LIT_MS. A monster that dazzles (the Crystal Spider) standing in its light is dazzled:
 * it stops what it was doing, stands still and does nothing for `dazzle.ms`, once a crystal between two lights-outs.
 * Up on the roof it is out of every light.
 */
const lightCrystal = (field: Field, crystal: Crystal) => {
  field.lit = { ...field.lit, [crystal.id]: field.now + CRYSTAL_LIT_MS };
  for (const m of field.monsters) {
    const dazzle = MONSTERS[m.kind].dazzle;
    if (!dazzle || outOfReach(m, field.now) || m.dazzledBy?.includes(crystal.id) || Math.hypot(m.x - crystal.x, m.z - crystal.z) > CAVE_REACH.crystal) continue;
    m.dazzledBy = [...(m.dazzledBy ?? []), crystal.id];
    m.dazedUntil = Math.max(m.dazedUntil ?? 0, field.now + dazzle.ms);
    m.stunUntil = Math.max(m.stunUntil, m.dazedUntil);
    m.move = null;
    m.stompAt = null;
    delete m.stompAgain;
  }
};

/**
 * An area skill's hit lights the crystals in its own shape, measured to each crystal's edge as a swing is: Cleave's
 * and Crushing Blow's arc at the size they were released at, a ring round where it lands. A charged Cleave reaches
 * further than a swing (CodeRabbit on #935). Skills that pick out one monster, or fly in a line, light only what the
 * cast's start reaches (`lightCrystals`).
 */
const lightCrystalsInArea = (field: Field, f: Fighter, cast: Cast, skill: JobSkillId, middle: Spot) => {
  const crystals = PLAINS[field.map].cave?.crystals.map((crystal, id) => ({ id, x: crystal.x, z: crystal.z, bornAt: -Infinity, crystal }));
  if (!crystals) return;
  const lit =
    skill === "fanofknives" || isBladeRing(skill) || skill === "novastep" || skill === "shockstep" || isLeapSkill(skill)
      ? ringTargets(field.now, middle, crystals, jobRadius(skill, cast.level) + TREE_TRUNK)
      : skill === "whirlwind"
        ? ringTargets(field.now, middle, crystals, (cast.size ?? 0) + TREE_TRUNK)
        : skill === "cleave" || isGreatBlow(skill)
          ? arcTargets(field.now, { x: f.x, z: f.z, heading: cast.heading }, crystals, (cast.size ?? 0) + TREE_TRUNK)
          : [];
  for (const { crystal } of lit) lightCrystal(field, crystal);
};

/** The crystals lit now, and until when; null on a map with none lit. */
export const litCrystals = (field: Pick<Field, "lit" | "now">): Record<string, number> | null => {
  if (!field.lit) return null;
  const lit = Object.entries(field.lit).filter(([, until]) => until > field.now);
  return lit.length > 0 ? Object.fromEntries(lit) : null;
};

/**
 * The Metro's trains (docs/plains/plans/metro.md, "Trains"): one along each track every 20 to 30 s, its lane red for
 * TRAIN_WARN_MS before it comes out of its tunnel at `at`. Whoever is in the lane at that instant is hit once, however
 * long it takes to pass.
 */
export const TRAIN_GAP_MS = { min: 20_000, max: 30_000 } as const;
export const TRAIN_WARN_MS = 2500;
export const TRAIN_PASS_MS = 1000;
/** A fighter loses this share of their most HP, never their last point: a train never kills you or costs you EXP. */
export const TRAIN_HURT_SHARE = 0.2;
/** A monster loses this share of its most HP, which can kill it. A boss or a mini boss is never hit. */
export const TRAIN_MONSTER_SHARE = 0.3;
/** How far past the lane's edge a train throws whoever it hits. */
const TRAIN_CLEAR = 0.6;
const TRAIN_LOOK = 0.5;

/**
 * On a step of the room's, so the warning and the hit fall on the same step for everyone. With `lines` tracks they take
 * turns (The Metro 2): one train every 20 to 30 s split between them, so each line still has one every 20 to 30 s.
 */
const nextTrainAt = (field: Field, after: number, lines = 1) => after + Math.round(between(field, TRAIN_GAP_MS.min / lines, TRAIN_GAP_MS.max / lines) / STEP_MS) * STEP_MS;

export const inLane = (track: MapBox, p: Spot) => p.x >= track.minX && p.x <= track.maxX && p.z >= track.minZ && p.z <= track.maxZ;

/**
 * The nearest open ground off the lane, straight out from `p` to either side: on the walk grid (out of every block and
 * trunk), and off the lane. In The Metro 1 that is the platform's edge; beside a carriage, the strip by it.
 */
export const offTrack = (track: Track, p: Spot, map: PlainsMap): Spot => {
  const across = track.along === "x" ? "z" : "x";
  const low = track.along === "x" ? track.minZ : track.minX;
  const high = track.along === "x" ? track.maxZ : track.maxX;
  const steps = Math.ceil(TRACK_WIDTH / TRAIN_LOOK) * 4;
  const candidates: Spot[] = [];
  for (let n = 0; n <= steps; n++) {
    for (const edge of [low - TRAIN_CLEAR - n * TRAIN_LOOK, high + TRAIN_CLEAR + n * TRAIN_LOOK]) candidates.push(across === "z" ? { x: p.x, z: edge } : { x: edge, z: p.z });
  }
  const open = candidates
    .map((spot) => ({ spot, settled: inBounds(spot, map) }))
    .filter(({ spot, settled }) => Math.hypot(settled.x - spot.x, settled.z - spot.z) < 1e-6 && !inLane(track, settled))
    .sort((a, b) => Math.hypot(a.spot.x - p.x, a.spot.z - p.z) - Math.hypot(b.spot.x - p.x, b.spot.z - p.z));
  return open[0]?.spot ?? inBounds(p, map);
};

const throwOff = (track: Track, p: Spot & { heading: number }, map: PlainsMap): Push => {
  const to = offTrack(track, p, map);
  return knockFor(p, to, p.heading, Math.hypot(to.x - p.x, to.z - p.z));
};

/**
 * Blink's moment, which a train spares as it does Dodge's (`isSafe`): Blink and Warp land at once, set no `safe` and
 * their cast is gone by the next step, so a Blink this recent (`blinkedAt`) counts (CodeRabbit on #967).
 */
const TRAIN_BLINK_MS = 300;
const blinking = (f: Pick<Fighter, "blinkedAt">, now: number) => f.blinkedAt !== undefined && now - f.blinkedAt < TRAIN_BLINK_MS;

/** A track cricket in the air, between its wind-up and landing: a train passes under it (Fable on #976). */
const leaping = (m: Monster, now: number) => {
  const spec = MONSTERS[m.kind].move;
  if (spec?.kind !== "leap" || !m.move) return false;
  const flying = now - m.move.at - spec.windupMs;
  return flying >= 0 && flying < spec.flightMs;
};

const trainHits = (field: Field, track: Track, events: FieldEvent[]) => {
  for (const f of Object.values(field.fighters)) {
    // Dodge's and Blink's moment, Shadow Veil and a stalled link spare you; the guard after a bump doesn't.
    if (f.dead || f.away || isSafe(f, field.now) || blinking(f, field.now) || !inLane(track, f)) continue;
    const damage = Math.max(0, Math.min(f.hp - 1, Math.round(maxHp(f.level, f.job) * TRAIN_HURT_SHARE)));
    f.hp -= damage;
    // At 1 HP the train takes nothing: no "0" over you, and the World map's teleport isn't held for it (Fable on #967).
    if (damage > 0) f.hurtAt = field.now;
    f.contactSince = null;
    if (!standsFirm(f, field.now)) {
      f.input.walkTo = null;
      f.push = { ...throwOff(track, f, field.map), shoved: true };
    }
    if (f.portalSince !== null) f.portalSince = field.now;
    if (damage > 0) events.push({ kind: "hurt", fighter: f.id, damage, train: true });
  }
  for (const m of [...field.monsters]) {
    if (isBossKind(m.kind) || isMiniKind(m.kind) || m.hp <= 0 || spawning(field, m) || unreachable(m, field.now) || leaping(m, field.now) || !inLane(track, m)) continue;
    const damage = Math.round(MONSTERS[m.kind].hp * TRAIN_MONSTER_SHARE);
    const push = throwOff(track, m, field.map);
    m.hp -= damage;
    m.hitAt = field.now;
    if (!pinned(m, field.now)) m.push = push;
    events.push({ kind: "run-over", monster: m.id, damage, x: m.x, z: m.z, left: Math.max(0, m.hp) });
    if (m.hp <= 0) slay(field, m, null, push, events);
  }
};

const runTrains = (field: Field, events: FieldEvent[]) => {
  const tracks = PLAINS[field.map].tracks;
  if (!tracks || !field.trains) return;
  for (const [i, track] of tracks.entries()) {
    const train = field.trains[i];
    if (!train.struck && field.now >= train.at) {
      train.struck = true;
      trainHits(field, track, events);
    }
    // 20 to 30 s from this train's coming, not from its passing, so the gap between trains is the gap (CodeRabbit on #967).
    // With two lines, the next on this one comes in the gap after the other line's next: they take turns.
    if (train.struck && field.now >= train.at + TRAIN_PASS_MS) {
      const others = field.trains.filter((_, j) => j !== i).map((other) => other.at);
      field.trains[i] = { at: nextTrainAt(field, Math.max(train.at, ...others), tracks.length) };
    }
  }
};

/** The trains phones are shown, by track: each from its warning until it has passed, when it comes out of its tunnel. */
export const trainsSeen = (field: Pick<Field, "trains" | "now">): Record<string, number> | null => {
  if (!field.trains) return null;
  const seen = field.trains.flatMap((train, i) => (field.now >= train.at - TRAIN_WARN_MS ? [[String(i), train.at] as const] : []));
  return seen.length > 0 ? Object.fromEntries(seen) : null;
};

/** The Runaway Engine's pace round its loop and backing out of a spur, in units a second. */
export const ENGINE_SPEED = 3.25;
const ENGINE_BACK_SPEED = 2;
/** How long it stands at each corner: its vent (its stomp, 1.2 s), then a moment standing still. */
export const CORNER_STOP_MS = 2500;
/** How long a buffer stop dazes it, when it takes ENGINE_DAZED_TAKES of a hit. */
export const BUFFER_DAZE_MS = 4000;
export const ENGINE_RUNNING_TAKES = 0.25;
export const ENGINE_DAZED_TAKES = 2;
/** Half its length: anyone in its lane this near its middle, along its way, is run over. */
const ENGINE_HALF = 1.7;
/** How far from its lever's middle you stand on it, how long you stand to throw it, how long its points stay set, and when it can be thrown again. */
export const LEVER_REACH = 0.8;
export const LEVER_STAND_MS = 500;
export const POINTS_SET_MS = 5000;
export const LEVER_GAP_MS = 10_000;

/** What share of a hit the Runaway Engine takes: twice dazed at a buffer, a quarter running, all of it standing. */
export const engineTakes = (m: Pick<Monster, "moving" | "dazedUntil">, now: number) => (dazed(m, now) ? ENGINE_DAZED_TAKES : m.moving ? ENGINE_RUNNING_TAKES : 1);

const sides = (loop: readonly Spot[]) => loop.map((from, i) => ({ from, to: loop[(i + 1) % loop.length], length: Math.hypot(loop[(i + 1) % loop.length].x - from.x, loop[(i + 1) % loop.length].z - from.z) }));
export const loopLength = (loop: readonly Spot[]) => sides(loop).reduce((sum, side) => sum + side.length, 0);
/** How far round the loop each corner is, clockwise from the first. */
export const cornerAlongs = (loop: readonly Spot[]) => {
  const out: number[] = [];
  let sum = 0;
  for (const side of sides(loop)) {
    out.push(sum);
    sum += side.length;
  }
  return out;
};
/** The spot `along` round the loop, the side it is on and the way it faces there. */
export const onLoop = (loop: readonly Spot[], along: number) => {
  const all = sides(loop);
  const total = loopLength(loop);
  let left = ((along % total) + total) % total;
  let i = 0;
  while (i < all.length - 1 && left > all[i].length) left -= all[i++].length;
  const side = all[i];
  const t = side.length > 0 ? Math.min(1, left / side.length) : 0;
  return { spot: { x: side.from.x + (side.to.x - side.from.x) * t, z: side.from.z + (side.to.z - side.from.z) * t }, side: i, heading: Math.atan2(side.to.x - side.from.x, side.to.z - side.from.z) };
};
/** How far round the loop the point of it nearest `p` is. */
export const alongOf = (loop: readonly Spot[], p: Spot) => {
  let best = { along: 0, off: Number.POSITIVE_INFINITY };
  let sum = 0;
  for (const side of sides(loop)) {
    const t = side.length > 0 ? clamp(((p.x - side.from.x) * (side.to.x - side.from.x) + (p.z - side.from.z) * (side.to.z - side.from.z)) / (side.length * side.length), 0, 1) : 0;
    const off = Math.hypot(side.from.x + (side.to.x - side.from.x) * t - p.x, side.from.z + (side.to.z - side.from.z) * t - p.z);
    if (off < best.off) best = { along: sum + t * side.length, off };
    sum += side.length;
  }
  return best.along;
};
/** Where the Runaway Engine is on its rails: its spot, the way it faces and the band it is on (to throw anyone in it off). */
const engineAt = (rails: EngineRails, rail: NonNullable<Monster["rail"]>) => {
  if (rail.spur) {
    const spur = rails.spurs[rail.spur.n];
    const length = Math.hypot(spur.buffer.x - spur.junction.x, spur.buffer.z - spur.junction.z);
    const t = length > 0 ? rail.spur.out / length : 0;
    return { spot: { x: spur.junction.x + (spur.buffer.x - spur.junction.x) * t, z: spur.junction.z + (spur.buffer.z - spur.junction.z) * t }, heading: Math.atan2(spur.buffer.x - spur.junction.x, spur.buffer.z - spur.junction.z), lane: spur.track, length };
  }
  const at = onLoop(rails.loop, rail.along);
  return { spot: at.spot, heading: at.heading, lane: rails.lanes[at.side], length: 0 };
};

/** The levers whose points are set now, and until when: phones draw the lever thrown and its spur's lane red. Null on a map without. */
export const leversSeen = (field: Pick<Field, "levers" | "now">): Record<string, number> | null => {
  if (!field.levers) return null;
  const set = Object.fromEntries(field.levers.flatMap((lever, n) => (lever.setUntil !== null && field.now < lever.setUntil ? [[String(n), lever.setUntil]] : [])));
  return Object.keys(set).length > 0 ? set : null;
};

/**
 * A lever is thrown by standing on it for LEVER_STAND_MS, having walked there yourself: a push onto it never starts
 * the wait, as at a gate. Thrown, its spur's points are set for POINTS_SET_MS or until the engine takes them, and it
 * can't be thrown again for LEVER_GAP_MS (docs/plains/plans/metro.md, "The Runaway Engine").
 */
const throwLevers = (field: Field, events: FieldEvent[]) => {
  const rails = PLAINS[field.map].engine;
  if (!rails || !field.levers) return;
  for (const lever of field.levers) if (lever.setUntil !== null && field.now >= lever.setUntil) lever.setUntil = null;
  for (const f of Object.values(field.fighters)) {
    const n = f.dead || f.away ? -1 : rails.levers.findIndex((l) => Math.hypot(f.x - l.x, f.z - l.z) <= LEVER_REACH);
    if (n < 0 || (f.leverSince?.n !== n && f.shoved)) {
      delete f.leverSince;
      continue;
    }
    if (f.leverSince?.n !== n) f.leverSince = { n, at: field.now };
    const lever = field.levers[n];
    // One throw a step on: staying there doesn't throw it again when its gap is over (Fable on #985).
    if (f.leverSince.thrown || field.now - f.leverSince.at < LEVER_STAND_MS || field.now < lever.readyAt) continue;
    f.leverSince.thrown = true;
    lever.setUntil = field.now + POINTS_SET_MS;
    lever.readyAt = field.now + LEVER_GAP_MS;
    events.push({ kind: "lever", lever: n, by: f.id });
  }
};

/**
 * Anyone in the Runaway Engine's band near its middle is run over: its touch, thrown off the band. As a train: Dodge's and
 * Blink's moment and Shadow Veil spare you, the guard after a bump doesn't, so nobody stands in its lane on a porter's
 * bump (Fable on #985). Once a pass: it hits you as it reaches you, and not again until you and it have parted
 * (`underEngine`), however long that takes; a steady Warrior walking along its lane stays under it for more than 2 s
 * (CodeRabbit on #985). Standing, it hits nobody, but still notes who has stepped out from under it.
 */
const runOver = (field: Field, m: Monster, lane: Track, heading: number, events: FieldEvent[]) => {
  const ux = Math.sin(heading);
  const uz = Math.cos(heading);
  for (const f of Object.values(field.fighters)) {
    const under = !f.dead && !f.away && inLane(lane, f) && Math.abs((f.x - m.x) * ux + (f.z - m.z) * uz) <= ENGINE_HALF;
    if (!under) {
      delete f.underEngine;
      continue;
    }
    if (f.underEngine || !m.moving) continue;
    // A Rogue's lunge (`piercing`) spares you, as from every other monster's harm (CodeRabbit on #985).
    if (isSafe(f, field.now) || blinking(f, field.now) || piercing(field, f) || !fightsWith(f, m)) continue;
    f.underEngine = true;
    hurtWith(field, f, m, touchRoll(f, m), KNOCKBACK, events);
    if (!f.dead && f.push) f.push = { ...throwOff(lane, f, field.map), shoved: true };
  }
};

/**
 * The Runaway Engine (docs/plains/plans/metro.md, "The Runaway Engine"): it laps its loop clockwise at ENGINE_SPEED and
 * stands CORNER_STOP_MS at each corner, venting (its stomp) as it stops. A junction whose lever is set takes it out
 * along that spur to the buffer stop, where it is dazed for BUFFER_DAZE_MS; then it backs out and goes on round. Running
 * (out or back) it runs over anyone in its band near it. Standing or running, it throws coal (its `move`) at anyone in
 * reach, every 3 to 6 s.
 */
const runEngine = (field: Field, m: Monster, dt: number, events: FieldEvent[]) => {
  const rails = PLAINS[field.map].engine;
  if (!rails) return;
  const rail = (m.rail ??= { along: alongOf(rails.loop, m), stopUntil: 0 });
  const was = engineAt(rails, rail);
  m.moving = false;
  if (!spawning(field, m) && !dazed(m, field.now) && field.now >= rail.stopUntil && (m.stompAt === undefined || m.stompAt === null)) {
    m.moving = true;
    const spur = rail.spur;
    if (spur && !spur.back) {
      spur.out = Math.min(was.length, spur.out + ENGINE_SPEED * dt);
      if (spur.out >= was.length) {
        spur.back = true;
        m.moving = false;
        m.dazedUntil = field.now + BUFFER_DAZE_MS;
        const at = engineAt(rails, rail).spot;
        events.push({ kind: "buffer", monster: m.id, x: round2(at.x), z: round2(at.z) });
      }
    } else if (spur) {
      spur.out = Math.max(0, spur.out - ENGINE_BACK_SPEED * dt);
      if (spur.out <= 0) delete rail.spur;
    } else {
      const total = loopLength(rails.loop);
      const from = rail.along;
      const to = from + ENGINE_SPEED * dt;
      // The first corner or set junction it reaches this step, if any: a mark at or before `from` was this lap's or done.
      const ahead = (mark: number) => {
        const next = mark > from ? mark : mark + total;
        return next <= to ? next : null;
      };
      const corner = Math.min(...cornerAlongs(rails.loop).map((c) => ahead(c) ?? Number.POSITIVE_INFINITY));
      const set = (n: number) => rails.levers.some((lever, i) => lever.spur === n && field.now < (field.levers?.[i]?.setUntil ?? 0));
      // Junctions are far apart, so at most one is passed in a step.
      const junction = rails.spurs.map((s, n) => ({ n, at: ahead(alongOf(rails.loop, s.junction)) })).find((j): j is { n: number; at: number } => j.at !== null && set(j.n));
      if (junction && junction.at < corner) {
        rail.along = junction.at % total;
        rail.spur = { n: junction.n, out: 0, back: false };
        // The points take it: they go back once it is through.
        for (const [i, lever] of rails.levers.entries()) if (lever.spur === junction.n && field.levers?.[i]) field.levers[i].setUntil = null;
      } else if (corner < Number.POSITIVE_INFINITY) {
        rail.along = corner % total;
        rail.stopUntil = field.now + CORNER_STOP_MS;
        m.stompAt = field.now;
        m.moving = false;
      } else rail.along = to % total;
    }
  }
  const now = engineAt(rails, rail);
  m.x = now.spot.x;
  m.z = now.spot.z;
  // Backing out of a spur, it still faces the buffer stop.
  m.heading = now.heading;
  runOver(field, m, now.lane, now.heading, events);
  // Coal at anyone in reach, when it isn't dazed or already throwing.
  if (m.move || dazed(m, field.now) || spawning(field, m) || field.now < (m.nextMoveAt ?? 0)) return;
  const target = Object.values(field.fighters)
    .filter((f) => !f.dead && !f.away && fightsWith(f, m) && !inBox(rails.concourse, f))
    .map((f) => ({ f, distance: Math.hypot(f.x - m.x, f.z - m.z) }))
    .sort((a, b) => a.distance - b.distance)
    .find(({ f, distance }) => pickMove(m, f, distance, field.now, field.map) !== undefined);
  if (!target) return;
  const coal = pickMove(m, target.f, target.distance, field.now, field.map);
  if (!coal) return;
  const running = m.moving;
  startMove(field, m, coal, target.f);
  m.heading = now.heading;
  m.moving = running;
};

const landSwing = (field: Field, f: Fighter, events: FieldEvent[]) => {
  const from = f.swingFrom;
  const aimer = from ? { x: f.x + from.dx, z: f.z + from.dz, heading: from.heading, lockedOn: f.lockedOn } : f;
  lightCrystals(field, aimer, f.job);
  if (f.job) {
    landBasic(field, f, f.job, aimer, events);
    return;
  }
  const rewind = ledRewind(f);
  const target = pickSwingTarget(field.now, aimer, seenBy(field, f, rewind))?.real ?? null;
  if (!target) {
    field.refused.push(`${f.id} swung at nothing in reach from (${aimer.x.toFixed(2)}, ${aimer.z.toFixed(2)})`);
    events.push({ kind: "miss", fighter: f.id });
    return;
  }
  const seenAt = rewind > 0 ? monsterAt(field, target, field.now - rewind) : target;
  const { damage, crit } = weaponHit(f, target, "sword", 1, field.now);
  strike(field, f, target, damage, knockFor(aimer, seenAt, aimer.heading, HIT_KNOCKBACK, HIT_STOP_MS), events, undefined, crit, undefined, field.now - rewind);
  followHits(field, f, [target]);
};

const landHeavy = (field: Field, f: Fighter, cast: Cast, events: FieldEvent[]) => {
  const seen = seenBy(field, f, ledRewind(f));
  const struck: Monster[] = [];
  for (const hit of heavyTargets(field.now, { x: f.x, z: f.z, heading: cast.heading }, seen)) {
    if (!field.monsters.includes(hit.real)) continue;
    const { damage, crit } = weaponHit(f, hit.real, "heavy", damageShare("heavy", cast.level), field.now);
    struck.push(hit.real);
    strike(field, f, hit.real, damage, knockFor(f, hit, cast.heading, HEAVY_KNOCKBACK, HIT_STOP_MS), events, "heavy", crit, undefined, field.now - ledRewind(f));
  }
  followHits(field, f, struck);
};

const beginCast = (field: Field, f: Fighter, ask: CastAsk & { skill: SkillId }, level: number, held: number, events: FieldEvent[]) => {
  const at = field.now;
  if (ask.phase === "charge") {
    f.charging = at;
    f.charged = ask.skill;
    f.input.walkTo = null;
    return;
  }
  const heading = aimHeading(ask.aim, f.heading);
  f.heading = heading;
  f.facingHold = ask.skill === "dash" ? null : heading;
  f.swingAt = null;
  f.input.walkTo = null;
  f.readyAt[ask.skill] = at + cooldownOf(ask.skill, level);
  f.cast = { skill: ask.skill, at, heading, level, landed: ask.skill !== "heavy" };
  const from = { x: f.x, z: f.z };
  if (ask.skill === "heavy") {
    events.push({ kind: "cast", fighter: f.id, skill: "heavy", at, ...from, heading });
    return;
  }
  if (ask.skill === "dash") {
    f.push = dashPush(heading);
    events.push({ kind: "cast", fighter: f.id, skill: "dash", at, ...from, heading, to: pushEnd(from, f.push, field.map) });
    return;
  }
  letGo(f, field.now);
  const seen = seenBy(field, f);
  const charged = pierceCharge(level, held);
  const { target, distance } = pierceTarget(at, from, heading, seen, charged.reach);
  f.push = lungePush(heading, distance);
  f.lungedAt = at;
  f.safe = { from: at, until: at + pierceSafeMs(held) };
  events.push({ kind: "cast", fighter: f.id, skill: "pierce", at, ...from, heading, to: pushEnd(from, f.push, field.map), target: target?.id ?? null });
  if (target) {
    const { damage, crit } = weaponHit(f, target.real, "pierce", charged.share, field.now);
    strike(field, f, target.real, damage, knockFor(from, target, heading, PIERCE_KNOCKBACK, lungeMs(distance)), events, "pierce", crit);
    followHits(field, f, [target.real]);
  }
};

const chargedSkill = (f: Fighter) => (f.charging === null ? null : (f.charged ?? "pierce"));

const castOk = (f: Fighter, ask: CastAsk, now: number) => {
  const charge = isChargeSkill(ask.skill);
  if (ask.phase === "release") {
    if (!charge || f.charging === null || chargedSkill(f) !== ask.skill) return false;
    const sent = ask.heldMs;
    const needs = sent === undefined ? legacyChargeNeeds(ask.skill) : chargeNeeds(ask.skill);
    return now - f.charging >= needs - CHARGE_SLACK_MS && (sent === undefined || sent >= needs);
  }
  if (charge !== (ask.phase === "charge")) return false;
  if (isUltimateId(ask.skill)) return ultimateReady(f, now);
  return now >= (f.readyAt[ask.skill] ?? 0) - CAST_SLACK_MS;
};

const TWIN_STAB_REACH = 1.5;
/** How far behind its monster a Backstab puts the Rogue. */
const BACKSTAB_BEHIND = 0.9;
/** How wide Smoke Bomb's cloud is drawn, in units: it hides you from every monster chasing you, wherever they are. */
export const SMOKE_RADIUS = 1.6;
const RANGED_SLACK = 1.5;

const castEvent = (f: Fighter, cast: Cast, from: Spot, extra: Partial<Extract<FieldEvent, { kind: "cast" }>> = {}): FieldEvent => ({ kind: "cast", fighter: f.id, skill: cast.skill, at: cast.at, x: from.x, z: from.z, heading: cast.heading, ...extra });

const healAround = (field: Field, f: Fighter, at: Spot, circle: { radius: number; amount: number; others: number }, events: FieldEvent[]) => {
  for (const other of Object.values(field.fighters)) {
    if (other.dead || Math.hypot(other.x - at.x, other.z - at.z) > circle.radius) continue;
    const healed = Math.min(other.id === f.id ? circle.amount : circle.others, maxHp(other.level, other.job) - other.hp);
    if (healed <= 0) continue;
    other.hp += healed;
    events.push({ kind: "heal", fighter: other.id, by: f.id, healed });
  }
};

/** Lifeward's ward on everyone it reaches: a new one replaces the last, as shields do. */
const wardAround = (field: Field, at: Spot, radius: number, ward: { until: number; heal: number; by: string }) => {
  for (const other of Object.values(field.fighters)) {
    if (other.dead || Math.hypot(other.x - at.x, other.z - at.z) > radius) continue;
    other.ward = { ...ward };
  }
};

const shieldAround = (field: Field, at: Spot, light: { radius: number; shield: number; shieldMs: number }) => {
  for (const other of Object.values(field.fighters)) {
    if (other.dead || Math.hypot(other.x - at.x, other.z - at.z) > light.radius) continue;
    // A new shield replaces the last one, amount and time both; two don't add up.
    other.shield = { until: field.now + light.shieldMs, left: light.shield };
  }
};

/**
 * Backstab picks its monster where this phone saw it (rewound), within its reach, but its stab looks for that monster
 * where it is now: land behind it there, so a chasing monster isn't already out of the stab's reach, even if it has
 * since walked past the reach (the pick was fair; the reach isn't asked again). If it has gone, the rewound landing
 * stands.
 */
const landBehindNow = <M extends Targetable>(field: Field, skill: JobSkillId, from: Spot, motion: JobMotion<M>): JobMotion<M> => {
  if (!isBackstab(skill) || !motion.target) return motion;
  const picked = motion.target;
  const live = field.monsters.find((m) => m.id === picked.id);
  return live ? { ...motion, ...behind(from, live, motion.heading + Math.PI, motion.moveMs) } : motion;
};

/** Who Guardian Leap can leap to: a player as the room or a phone sees them. */
export type LeapFriend = Spot & { id: string; hp: number; level: number; job?: Job; dead?: boolean; away?: boolean; party?: string };
/**
 * Guardian Leap's friend: the party member within `reach` who has the smallest share of their HP left, of those hurt;
 * nearer first on a tie. None outside a party, or with no one hurt: the leap lands where aimed. The room and the phone
 * both pick with it, the phone from what it is shown, so it leaps where the room will.
 */
export const friendInTrouble = <F extends LeapFriend>(me: Spot & { id: string; party?: string }, others: readonly F[], reach: number): F | null => {
  if (me.party === undefined) return null;
  let best: { friend: F; left: number; gap: number } | null = null;
  for (const other of others) {
    if (other.id === me.id || other.party !== me.party || other.dead === true || other.away === true) continue;
    const gap = Math.hypot(other.x - me.x, other.z - me.z);
    const left = other.hp / maxHp(other.level, other.job);
    if (gap > reach || left >= 1) continue;
    if (!best || left < best.left - 1e-9 || (Math.abs(left - best.left) <= 1e-9 && gap < best.gap)) best = { friend: other, left, gap };
  }
  return best?.friend ?? null;
};
/** How far short of a friend Guardian Leap lands: beside them, not on them. */
export const LEAP_BESIDE = 0.7;
/**
 * Where a Leap lands, as the room and the phone both work it out: beside the friend Guardian Leap picked (on the
 * Warrior's side of them), else the aimed spot, and stopped where anything in the way stops a push.
 */
export const leapLanding = (from: Spot, aimed: Spot, friend: Spot | null, airMs: number, map: PlainsMap): { to: Spot; push: Push | null } => {
  const gapToFriend = friend ? Math.hypot(friend.x - from.x, friend.z - from.z) : 0;
  const spot = friend ? (gapToFriend > LEAP_BESIDE ? { x: friend.x - ((friend.x - from.x) / gapToFriend) * LEAP_BESIDE, z: friend.z - ((friend.z - from.z) / gapToFriend) * LEAP_BESIDE } : { x: from.x, z: from.z }) : aimed;
  const gap = Math.hypot(spot.x - from.x, spot.z - from.z);
  if (gap <= 1e-6 || airMs <= 0) return { to: { x: from.x, z: from.z }, push: null };
  const push: Push = { x: (spot.x - from.x) / gap, z: (spot.z - from.z) / gap, speed: gap / (airMs / 1000), left: gap, wait: 0, over: true };
  return { to: pushEnd(from, push, map), push };
};

/**
 * Leap's landing (and its upgrades'), and Aftershock's second ring: every monster within `radius` of where the Warrior
 * landed is hit for `share` and knocked back `knock`, and stunned `dazeMs` (a boss isn't).
 */
const leapRing = (field: Field, f: Fighter, skill: LeapSkill, middle: Spot, radius: number, share: number, dazeMs: number, knock: number, prefix: string, events: FieldEvent[]) => {
  const struck: Monster[] = [];
  for (const hit of ringTargets(field.now, middle, seenBy(field, f, ledRewind(f)), radius)) {
    if (!field.monsters.includes(hit.real)) continue;
    const { damage, crit } = weaponHit(f, hit.real, prefix, share, field.now);
    struck.push(hit.real);
    strike(field, f, hit.real, damage, knockFor(middle, hit, f.heading, knock, HIT_STOP_MS), events, skill, crit, undefined, field.now - ledRewind(f));
    // The phone knocks it back from the ring's middle, as the room does, not from where the Warrior is by then; or not at
    // all, on Aftershock's landing (CodeRabbit on #1032).
    const landed = events.findLast((event) => event.kind === "hit" && event.monster === hit.real.id);
    if (landed?.kind === "hit") Object.assign(landed, { pushedFrom: { x: middle.x, z: middle.z } }, knock === 0 ? { held: true as const } : {});
    if (dazeMs > 0) daze(field, hit.real, dazeMs);
  }
  followHits(field, f, struck);
};

/** A Leap lands: its ring, then Aftershock's second to come, and Guardian Leap's guard on the friend it leapt to. */
const landLeap = (field: Field, f: Fighter, cast: Cast, skill: LeapSkill, prefix: string, events: FieldEvent[]) => {
  const leap = leapOf(cast.level, skill);
  const middle = cast.spot ?? { x: f.x, z: f.z };
  lightCrystalsInArea(field, f, cast, skill, middle);
  blessAround(field, f, middle, masteredOf(f.jobSkills, skill), events);
  const knock = jobSkillRow(skill).knockback ?? HIT_KNOCKBACK;
  // Aftershock's landing holds what it stuns where it is, so its second ring finds them; the ring knocks them back.
  leapRing(field, f, skill, middle, leap.radius, leap.share, leap.dazeMs, leap.ring ? 0 : knock, prefix, events);
  // From when the landing was due, not when it ran: it runs early by the Warrior's lead, which `aftershock` takes off
  // again (CodeRabbit on #1032).
  if (leap.ring) f.quake = { ...middle, at: cast.at + (jobSkillRow(skill).hitsAtMs?.[0] ?? 0) + leap.ring.afterMs, share: leap.ring.share, radius: leap.ring.radius, skill };
  const guard = leap.guard;
  if (!guard) return;
  const friend = cast.friend === undefined ? undefined : field.fighters[cast.friend];
  const there = friend && !friend.dead && !friend.away ? friend : null;
  // Monsters round the friend turn on the Warrior; with no friend to guard, those round where they land.
  turnOnMe(field, f, there ?? middle, guard.tauntRadius, field.now + guard.tauntMs);
  if (guard.wallMs <= 0) return;
  f.steadyUntil = field.now + guard.wallMs;
  // Last Stand's cut on the friend, unless a bigger guard of theirs is still on (as War Cry's shared guard). A smaller one
  // that would outlast it isn't cut short: the friend keeps the bigger cut until the later of the two ends.
  if (!there || (there.wall && field.now < there.wall.until && there.wall.cut >= guard.cut)) return;
  const still = there.wall && field.now < there.wall.until ? there.wall : null;
  there.wall = { ...still, until: Math.max(still?.until ?? 0, field.now + guard.wallMs), cut: guard.cut };
};

/** Aftershock's second ring, once its time comes. */
const aftershock = (field: Field, f: Fighter, events: FieldEvent[]) => {
  const quake = f.quake;
  if (!quake || field.now < quake.at - f.lead) return;
  f.quake = null;
  // The second ring lights the crystals it reaches, as the landing's does (CodeRabbit on #1032).
  const crystals = PLAINS[field.map].cave?.crystals.map((crystal, id) => ({ id, x: crystal.x, z: crystal.z, bornAt: -Infinity, crystal })) ?? [];
  for (const { crystal } of ringTargets(field.now, quake, crystals, quake.radius + TREE_TRUNK)) lightCrystal(field, crystal);
  leapRing(field, f, quake.skill, quake, quake.radius, quake.share, 0, jobSkillRow(quake.skill).knockback ?? HIT_KNOCKBACK, `${quake.skill}:2`, events);
};

const beginJobCast = (field: Field, f: Fighter, ask: CastAsk, skill: JobSkillId, level: number, held: number, events: FieldEvent[]) => {
  const at = field.now;
  const row = jobSkillRow(skill);
  const from = { x: f.x, z: f.z };
  const seen = seenBy(field, f);
  const locked = seen.find((m) => m.id === f.lockedOn && !spawning(field, m));
  const aim = groundAimOf(skill, level);
  const aimed = aim && ask.spot ? aimedGroundSpot(from, ask.spot, aim.lockWins ? locked : undefined, aim.reach, field.map) : null;
  const motion = landBehindNow(field, skill, from, jobMotion(skill, level, { ...from, lockedOn: f.lockedOn }, aimHeading(ask.aim, isDodgeSkill(skill) ? f.heading + Math.PI / 2 : f.heading), at, seen));
  if (NEEDS_TARGET.includes(skill) && !motion.target) return false;
  const heading = motion.heading;
  letGo(f, field.now);
  f.heading = heading;
  f.facingHold = castHoldsFacing(skill) ? heading : null;
  f.swingAt = null;
  f.input.walkTo = null;
  f.readyAt[skill] = at + learnedCooldownOf(f.jobSkills, skill, level);
  const cast: Cast = { skill, at, heading, level, landed: true, target: motion.target?.id ?? null, hitsAt: (row.hitsAtMs ?? []).map((ms) => at + ms) };
  f.cast = cast;
  const landed = motion.push ? teleportEnd(skill, from, motion.push, field.map) : null;
  const to = landed ? { to: landed } : {};
  if (isBlinkSkill(skill)) f.blinkedAt = at;
  if (isTeleportSkill(skill) && landed) {
    f.x = landed.x;
    f.z = landed.z;
    f.push = null;
    f.shoved = false;
  } else if (motion.push) f.push = motion.push;
  if (!isLeapSkill(skill)) blessAround(field, f, skill === "smokescreen" ? from : (aimed ?? f), masteredOf(f.jobSkills, skill), events);
  // Dodge's sidesteps, and Backstab for its stab: it lands touching the monster, which mustn't bump it off first.
  if (isDodgeSkill(skill) || isBackstab(skill)) f.safe = { from: at, until: at + jobSafeMs(skill, level) };
  if (isPrimeSkill(skill)) {
    // Twin Shadows primes its two stabs: each that lands spends one (`primedStab`).
    const step = shadowStepOf(level, skill);
    f.primed = { until: at + step.ms, bonus: step.bonus, ...(step.stabs > 1 ? { left: step.stabs } : {}) };
  }
  if (skill === "smokescreen") {
    // A cloud that stays where the Rogue stepped from: every player in it is lost to the monsters chasing them (`hideInSmoke`).
    const cloud = smokeScreenOf(level);
    f.cloud = { x: from.x, z: from.z, radius: cloud.radius, at, until: at + cloud.ms };
    hideInSmoke(field);
    events.push(castEvent(f, cast, from, { ...to, spot: from, size: cloud.radius, lasts: cloud.ms }));
    return true;
  }
  if (skill === "smokebomb") {
    const lostMs = smokeMsOf(level);
    loseChasers(field, f, at + lostMs);
    events.push(castEvent(f, cast, from, { ...to, spot: from, size: SMOKE_RADIUS, lasts: lostMs }));
    return true;
  }
  if (isLeapSkill(skill)) {
    const leap = leapOf(level, skill);
    const friend = leap.guard ? friendInTrouble({ ...from, id: f.id, party: f.party?.id }, Object.values(field.fighters).map((o) => ({ id: o.id, x: o.x, z: o.z, hp: o.hp, level: o.level, job: o.job, dead: o.dead, away: o.away, party: o.party?.id })), leap.guard.reach) : null;
    const ahead = aimedGroundSpot(from, { x: Math.sin(heading) * leap.reach, z: Math.cos(heading) * leap.reach }, aim?.lockWins ? locked : undefined, leap.reach, field.map);
    const landing = leapLanding(from, aimed ?? ahead, friend, leap.airMs, field.map);
    f.push = landing.push;
    f.shoved = false;
    keepSafe(f, at, at + jobSafeMs(skill, level));
    cast.spot = landing.to;
    if (friend) cast.friend = friend.id;
    events.push(castEvent(f, cast, from, { to: landing.to, spot: landing.to, size: leap.radius, lasts: leap.airMs }));
    return true;
  }
  if (skill === "novastep" || skill === "shockstep") {
    f.safe = { from: at, until: at + jobSafeMs(skill, level) };
    cast.spot = { x: f.x, z: f.z };
    events.push(castEvent(f, cast, from, { ...to, size: jobRadius(skill, level) }));
    return true;
  }
  if (isWormholeSkill(skill)) {
    const hole = wormhole(level, skill);
    f.volley = { ...from, at: at + hole.firstMs, every: hole.everyMs, ticks: hole.ticks, landed: 0, radius: hole.radius, share: hole.share, skill, pull: hole.pull, ...(hole.collapse === undefined ? {} : { collapse: hole.collapse }) };
    events.push(castEvent(f, cast, from, { ...to, spot: from, size: hole.radius, lasts: hole.lastsMs }));
    return true;
  }
  if (isHavenSkill(skill)) {
    const circle = sanctuaryCircle(level, skill);
    // A phone that can't aim it (one from before this upgrade, holding Group Heal) lays it where it stands.
    const spot = aimed ?? from;
    f.haven = { ...spot, at: at + circle.firstMs, every: circle.everyMs, ticks: circle.ticks, landed: 0, radius: circle.radius, amount: circle.amount, others: circle.others, ...(circle.burn === undefined ? {} : { burn: circle.burn }) };
    events.push(castEvent(f, cast, from, { spot, size: circle.radius, lasts: circle.lastsMs }));
    return true;
  }
  if (isLightSkill(skill)) {
    const light = guardianLight(level, skill);
    events.push(castEvent(f, cast, from, { size: light.radius }));
    healAround(field, f, from, light, events);
    shieldAround(field, from, light);
    if (light.wardMs !== undefined) wardAround(field, from, light.radius, { until: at + light.wardMs, heal: light.wardHeal ?? 0, by: f.id });
    return true;
  }
  if (isGuardSkill(skill)) {
    const guard = guardOf(skill, level);
    f.wall = { until: at + guard.ms, cut: guard.cut, ...(guard.steady ? { steady: true } : {}), ...(skill === "thornwall" ? { thorns: thornsOf(level) } : {}) };
    if (isWarCry(skill)) {
      shareGuard(field, f, from, guard, at);
      turnOnMe(field, f, from, guard.radius, at + guard.ms);
      if (skill === "rallyingcry") rallyAround(field, f, from, guard.radius, { until: at + guard.ms, more: rallyOf(level), by: f.id });
    }
    events.push(castEvent(f, cast, from, { lasts: guard.ms, ...(isWarCry(skill) ? { size: guard.radius } : {}) }));
    return true;
  }
  if (skill === "groupheal") {
    const circle = healCircle(level, held);
    events.push(castEvent(f, cast, from, { size: circle.radius }));
    healAround(field, f, from, circle, events);
    return true;
  }
  if (isRainSkill(skill)) {
    const volley = rainVolley(level, held, skill);
    const spot = aimed ?? rainSpot(from, heading, locked, jobReach(skill, level), field.map, ask.steered);
    f.volley = { ...spot, at: at + volley.firstMs, every: volley.everyMs, ticks: volley.ticks, landed: 0, radius: volley.radius, share: volley.share, ...(skill === "arrowstorm" ? { skill } : {}) };
    events.push(castEvent(f, cast, from, { spot, size: volley.radius, lasts: volley.lastsMs }));
    return true;
  }
  if (isOneStar(skill)) {
    // One volley of one arrow (a Meteor Orb's burning star): it lands on the mark, on whatever stands there by then.
    const star = fallingStar(level, skill);
    const spot = aimed ?? rainSpot(from, heading, locked, jobReach(skill, level), field.map, ask.steered);
    const falling: Volley = { ...spot, at: at + star.landsMs, every: star.landsMs, ticks: 1, landed: 0, radius: star.radius, share: star.share, skill };
    if (skill === "meteororb") f.meteor = falling;
    else f.volley = falling;
    events.push(castEvent(f, cast, from, { spot, size: star.radius, lasts: star.landsMs }));
    return true;
  }
  if (isStarLine(skill)) {
    // Three great arrows (a Meteor Shower's three stars) on three marks along the aim (`starfallMarks`), each a volley of
    // one: phones work the marks out from the spot and the cast's heading, as the room does.
    const fall = starfall(level, skill);
    const spot = aimed ?? rainSpot(from, heading, locked, jobReach(skill, level), field.map, ask.steered);
    const along = headingFromTo(from, spot, heading);
    const marks = starfallMarks(spot, along, fall.stars, fall.step);
    const falling: Volley = { ...spot, at: at + fall.landsMs, every: fall.gapMs, ticks: fall.stars, landed: 0, radius: fall.radius, share: fall.share, skill, marks };
    if (skill === "meteorshower") f.meteor = falling;
    else f.volley = falling;
    events.push(castEvent(f, cast, from, { spot, size: fall.radius, lasts: fall.lastsMs, heading: along }));
    return true;
  }
  if (isCloneSkill(skill)) {
    // The shadows come at once and stay, copying the Rogue's hits (`shadowCopies`), whatever they do meanwhile.
    f.shadows = { skill, level, at, until: at + cloneOf(level, skill).ms };
    events.push(castEvent(f, cast, from, { lasts: cloneOf(level, skill).ms }));
    return true;
  }
  if (isHawkSkill(skill)) {
    // The hawk comes at once and stays, pecking what the Archer hits (`hawkFly`), whatever they do meanwhile.
    const hawk = hawkOf(level, skill);
    // A new hawk starts from the Archer's next hit, not one long before the call (Fable on #1026).
    hawkGone(field, f);
    f.lastHit = null;
    f.hawk = { skill, level, at, until: at + hawk.ms, next: at + hawk.gapMs, pecks: 0, on: null, marked: [] };
    events.push(castEvent(f, cast, from, { lasts: hawk.ms }));
    return true;
  }
  if (isOrbSkill(skill)) {
    // The orb rolls out ahead and hits what it passes (`orbRoll`), whatever the Mage does meanwhile.
    const orb = orbOf(level, skill);
    const length = reachInMap(from, Math.sin(heading), Math.cos(heading), orb.length, field.map);
    f.orb = { skill, level, x: from.x, z: from.z, heading, at, length, rolled: 0, touched: [] };
    events.push(castEvent(f, cast, from, { to: shotEnd(from, heading, length), size: orb.radius, lasts: Math.round((length / orb.speed) * 1000) }));
    return true;
  }
  if (skill === "stormwall") {
    // A wall across the aim, square to the line from the Archer to the spot; aimed at their own feet, across their facing.
    const wall = stormWall(level);
    const spot = aimed ?? rainSpot(from, heading, locked, jobReach(skill, level), field.map, ask.steered);
    // Its heading is the way from the Archer to the spot: phones draw the wall square to it.
    const along = headingFromTo(from, spot, heading);
    const way = facing(along);
    f.volley = { ...spot, at: at + wall.firstMs, every: wall.everyMs, ticks: wall.ticks, landed: 0, radius: wall.depth / 2, share: wall.share, skill, wall: { dx: way.x, dz: way.z, length: wall.length, depth: wall.depth } };
    events.push(castEvent(f, cast, from, { spot, size: wall.length, lasts: wall.lastsMs, heading: along }));
    return true;
  }
  if (isHeldSwing(skill)) {
    const area = heldSwing(skill, level, held);
    cast.size = area.reach;
    cast.share = area.share;
    events.push(castEvent(f, cast, from, { size: area.reach }));
    return true;
  }
  if (isTrampleRun(skill)) {
    cast.moveMs = motion.moveMs;
    keepSafe(f, at, at + motion.moveMs + RUSH_GRACE_MS);
    events.push(castEvent(f, cast, from, { ...to, target: null }));
    f.trample = { skill, at, moveMs: motion.moveMs, from, to: pushEnd(from, motion.push, field.map), heading, level, hit: [], done: false, ...(skill === "batteringram" ? { carried: [] } : {}) };
    trampleThrough(field, f, events);
    return true;
  }
  if (isDaggerFan(skill)) cast.spot = { ...from };
  // Blade Storm's (and Cyclone's) spin and Dagger Volley's throw are drawn for as long as their cast lasts.
  const size = skill === "fanofknives" ? { size: jobRadius(skill, level) } : isBladeRing(skill) ? { size: jobRadius(skill, level), lasts: row.lastsMs } : isDaggerFan(skill) ? { size: jobReach(skill, level), lasts: row.lastsMs } : {};
  events.push(castEvent(f, cast, from, { ...to, ...size, ...(motion.target || isLungeStab(skill) || isRushSkill(skill) || isRollSkill(skill) ? { target: motion.target?.id ?? null } : {}) }));
  if (isLungeStab(skill) || isRushSkill(skill)) {
    cast.moveMs = motion.moveMs;
    if (isRushSkill(skill)) keepSafe(f, at, at + motion.moveMs + RUSH_GRACE_MS);
    f.lungedAt = isLungeStab(skill) ? at : f.lungedAt;
    if (isLungeStab(skill)) cast.hitsAt = (row.hitsAtMs ?? []).map((ms) => at + motion.moveMs + ms);
    const target = motion.target;
    if (!target) {
      cast.hitsAt = [];
      return true;
    }
    const share = jobDamageShare(skill, level);
    const stopAt = pushEnd(from, motion.push, field.map);
    const struck = skill === "rush" ? [target, ...ringTargets(at, stopAt, seen, jobRadius(skill, level)).filter((m) => m !== target)] : [target];
    const landed: Monster[] = [];
    for (const hit of struck) {
      if (!field.monsters.includes(hit.real)) continue;
      const { damage, crit } = weaponHit(f, hit.real, `${skill}:0`, share, field.now);
      landed.push(hit.real);
      strike(field, f, hit.real, damage, knockFor(hit === target ? from : stopAt, hit, heading, row.knockback ?? HIT_KNOCKBACK, motion.moveMs), events, skill, crit);
      if (isStunRush(skill)) daze(field, hit.real, dazeMsOf(level, skill));
      // Juggernaut: the Warrior's next swing on it, within a while of the rush's end, is a sure critical hit.
      if (skill === "juggernaut" && field.monsters.includes(hit.real)) f.sureSwing = { monster: hit.real.id, until: at + motion.moveMs + SURE_SWING_MS };
      if (skill === "rush") daze(field, hit.real, chargeDazeMsOf(level), CHARGE_BOSS_DAZE);
    }
    followHits(field, f, landed);
  }
  return true;
};

const landLineShot = (field: Field, f: Fighter, cast: Cast, skill: JobSkillId, prefix: string, events: FieldEvent[]) => {
  const reach = jobReach(skill, cast.level);
  const hit = lineTarget(field.now, f, cast.heading, seenBy(field, f, ledRewind(f)), reach);
  if (!hit || !field.monsters.includes(hit.real)) {
    events.push({ kind: "shot", fighter: f.id, skill, from: { x: f.x, z: f.z }, to: shotEnd(f, cast.heading, reach) });
    return;
  }
  const { damage, crit } = weaponHit(f, hit.real, prefix, jobDamageShare(skill, cast.level), field.now, sureCritAt(skill, prefix));
  pin(field, cast, hit.real);
  strike(field, f, hit.real, damage, knockFor(f, hit, cast.heading, jobSkillRow(skill).knockback ?? HIT_KNOCKBACK, HIT_STOP_MS), events, skill, crit, f, field.now - ledRewind(f));
  markSure(events, hit.real, skill, prefix);
  nail(field, f, cast, hit.real);
  followHits(field, f, [hit.real]);
};

/**
 * Pinning Shot holds what it hits where it is, from the hit itself: no knockback, no walking, no new move. A boss
 * is never pinned, and one already pinned for longer keeps the longer time.
 */
const pin = (field: Field, cast: Cast, target: Monster) => {
  if (!isPinShot(cast.skill) || isBossKind(target.kind)) return;
  if (!pinned(target, field.now)) target.pinnedAt = field.now;
  target.pinnedUntil = Math.max(target.pinnedUntil ?? 0, field.now + pinMsOf(cast.level, cast.skill));
  target.push = null;
};

/**
 * Nailing Shot, after its own arrow: the Archer's hits on what it held do more for as long as the pin. A boss isn't
 * held but takes the extra as long; a later nail, by anyone, takes the place of the one before.
 */
const nail = (field: Field, f: Fighter, cast: Cast, target: Monster) => {
  if (cast.skill !== "nailingshot" || !field.monsters.includes(target)) return;
  const { more, ms } = nailOf(cast.level);
  target.nailed = { by: f.id, until: field.now + ms, more };
};

/**
 * Suppressing Fire: a monster an arrow hits can't start a move (or a stomp) until `ms` from now; one under way goes on.
 * A boss's moves are its fight, so it is never held.
 */
/**
 * When a monster may next start a move or a stomp, `at` at the soonest: never before a Suppressing Fire hold ends. Each
 * place that sets the time afresh (a move, a dive or a stomp ending) goes through here, or a move under way when the
 * arrow hit would end and start the next one early (Fable on #1017).
 */
const notHushed = (m: Monster, at: number) => Math.max(at, m.hushedUntil ?? 0);

const hush = (field: Field, m: Monster, ms: number, bossMs = 0) => {
  if (!field.monsters.includes(m) || MONSTERS[m.kind].engine) return;
  const until = field.now + (isBossKind(m.kind) ? bossMs : ms);
  if (until <= field.now) return;
  m.hushedUntil = Math.max(m.hushedUntil ?? 0, until);
  m.nextMoveAt = Math.max(m.nextMoveAt ?? 0, m.hushedUntil);
  if (MONSTERS[m.kind].stomp) m.nextStompAt = Math.max(m.nextStompAt ?? 0, m.hushedUntil);
};

/**
 * Piercing Arrow: one arrow along a line from the Archer, toward the monster it was cast at (where the Archer sees
 * it now) or straight ahead. The first monster on the line takes the full hit and each one behind it the smaller.
 * The `shot` is the arrow's whole flight, which the phone draws once, however many it hits.
 */
const landPiercingArrow = (field: Field, f: Fighter, cast: Cast, skill: JobSkillId, prefix: string, events: FieldEvent[]) => {
  const reach = jobReach(skill, cast.level);
  const seen = seenBy(field, f, ledRewind(f));
  const aimedAt = seen.find((m) => m.id === cast.target && !spawning(field, m));
  const heading = aimedAt ? headingTo(f, aimedAt, cast.heading) : cast.heading;
  events.push({ kind: "shot", fighter: f.id, skill, from: { x: f.x, z: f.z }, to: shotEnd(f, heading, reach), at: field.now });
  const struck: Monster[] = [];
  for (const hit of lineTargets(field.now, f, heading, seen, reach, PIERCING_WIDTH)) {
    if (!field.monsters.includes(hit.real)) continue;
    const first = struck.length === 0;
    const { damage, crit } = weaponHit(f, hit.real, first ? prefix : `${prefix}:through`, first ? jobDamageShare(skill, cast.level) : jobSplashShare(skill, cast.level), field.now);
    struck.push(hit.real);
    // A Ballista Bolt throws the first monster well back; those behind it go only as far as a Piercing Arrow's.
    const knock = first ? castKnockback(skill) : castKnockback("piercingarrow");
    strike(field, f, hit.real, damage, knockFor(f, hit, heading, knock, HIT_STOP_MS), events, skill, crit, f, field.now - ledRewind(f));
    // Its first hit is told as a burst, which phones draw as a shock ring there.
    const landed = first && skill === "ballistabolt" ? events.findLast((event) => event.kind === "hit" && event.monster === hit.real.id) : undefined;
    if (landed?.kind === "hit") landed.burst = BALLISTA_RING;
  }
  followHits(field, f, struck);
};

/**
 * Scatter Shot: three arrows, one each at up to three monsters in a fan in front: the one it was cast at first,
 * then the closest. An arrow with no monster to go to flies on as a `shot`, so three always leave the bow.
 */
const landScatterShot = (field: Field, f: Fighter, cast: Cast, skill: JobSkillId, prefix: string, events: FieldEvent[]) => {
  const reach = jobReach(skill, cast.level);
  const arrows = jobSkillRow(skill).fan ?? 1;
  const seen = seenBy(field, f, ledRewind(f));
  const aimedAt = seen.find((m) => m.id === cast.target && !spawning(field, m) && Math.hypot(m.real.x - f.x, m.real.z - f.z) <= reach + RANGED_SLACK);
  const heading = aimedAt ? headingTo(f, aimedAt, cast.heading) : cast.heading;
  const targets = [...(aimedAt ? [aimedAt] : []), ...fanTargets(field.now, f, heading, seen, reach).filter((m) => m !== aimedAt)].slice(0, arrows);
  const struck: Monster[] = [];
  for (const hit of targets) {
    if (!field.monsters.includes(hit.real)) continue;
    const { damage, crit } = weaponHit(f, hit.real, `${prefix}:${struck.length}`, jobDamageShare(skill, cast.level), field.now);
    struck.push(hit.real);
    strike(field, f, hit.real, damage, knockFor(f, hit, heading, castKnockback(skill), HIT_STOP_MS), events, skill, crit, f, field.now - ledRewind(f));
    if (skill === "suppressingfire") hush(field, hit.real, hushMsOf(cast.level));
  }
  const spare = arrows - targets.length;
  for (let n = 0; n < spare; n++) {
    // The spare arrows fan out either side of the middle: one goes straight ahead only when all three are spare.
    const side = spare === arrows ? n - (arrows - 1) / 2 : n % 2 === 0 ? 1 + Math.floor(n / 2) : -1 - Math.floor(n / 2);
    events.push({ kind: "shot", fighter: f.id, skill, from: { x: f.x, z: f.z }, to: shotEnd(f, heading + side * SCATTER_SPREAD, reach), at: field.now });
  }
  followHits(field, f, struck);
};

/** Dagger Volley: one dagger each at every monster in a fan in front, as far as its reach. */
const landDaggerVolley = (field: Field, f: Fighter, cast: Cast, skill: JobSkillId, prefix: string, events: FieldEvent[]) => {
  const seen = seenBy(field, f, ledRewind(f));
  const struck: Monster[] = [];
  // From where it was thrown, as the fan is drawn: a knockback during the throw doesn't move it.
  const origin = cast.spot ?? f;
  for (const hit of fanTargets(field.now, origin, cast.heading, seen, jobReach(skill, cast.level), jobSkillRow(skill).halfAngle)) {
    if (!field.monsters.includes(hit.real)) continue;
    const { damage, crit } = weaponHit(f, hit.real, prefix, jobDamageShare(skill, cast.level), field.now);
    struck.push(hit.real);
    strike(field, f, hit.real, damage, knockFor(origin, hit, cast.heading, castKnockback(skill), HIT_STOP_MS), events, skill, crit, undefined, field.now - ledRewind(f));
    // Barbed Volley leaves its barb in what it hit and lives through it, after its own hit, so that hit doesn't tear it.
    if (skill === "barbedvolley" && field.monsters.includes(hit.real)) {
      const barb = barbOf(cast.level);
      hit.real.barb = { by: f.id, prefix, more: barb.more, until: field.now + barb.ms };
    }
  }
  followHits(field, f, struck);
};

/**
 * Barbed Volley's barb: the next hit on its monster, from anyone, tears it out for `more` of a weapon hit of the Rogue
 * who threw it, credited to them. Torn, it only hurts: no stun, no push, as a burn's tick. A barb outstays its 5 s unused.
 */
/** The barbs hits tore out this step, struck now, after the hits that tore them. */
const tearBarbs = (field: Field, events: FieldEvent[]) => {
  const tears = field.tears;
  if (!tears || tears.length === 0) return;
  delete field.tears;
  const torn = new Set<Barb>();
  for (const { target, barb } of tears) {
    if (torn.has(barb)) continue;
    torn.add(barb);
    tearBarb(field, target, barb, events);
  }
};

const tearBarb = (field: Field, target: Monster, barb: Barb, events: FieldEvent[]) => {
  if (target.barb === barb) delete target.barb;
  const thrower = field.fighters[barb.by];
  if (field.now >= barb.until || !thrower || thrower.dead || !field.monsters.includes(target) || target.hp <= 0) return;
  const { damage, crit } = weaponHit(thrower, target, barb.prefix, barb.more, field.now);
  strike(field, thrower, target, damage, { x: 0, z: 0, speed: 0, left: 0, wait: HIT_STOP_MS }, events, "barbedvolley", crit, undefined, field.now, true, true);
};

/**
 * The hits this step that a Rogue's shadows copy, struck once each is done: each shadow strikes the same monster for its
 * share of the hit (`cloneShare`), as it was before the monster's cuts, which the copy takes in its turn. Twin Fang's
 * and Shadow Dance's copy only hits on their Rogue's target (`Copied.onTarget`). A critical
 * hit is copied as the hit it would have been, but by Shadow Dance, which copies it as one.
 */
const shadowCopies = (field: Field, events: FieldEvent[]) => {
  const copies = field.copies;
  if (!copies || copies.length === 0) return;
  delete field.copies;
  for (const copy of copies) {
    const f = field.fighters[copy.by];
    const out = f?.shadows;
    if (!f || !out || f.dead || field.now >= out.until) continue;
    const clone = cloneOf(out.level, out.skill);
    if (clone.onTarget && !copy.onTarget) continue;
    const share = cloneShare(clone, field.now - out.at);
    const crit = copy.crit && clone.crits;
    const struck = clone.crits ? copy.struck : copy.plain;
    for (let n = 0; n < clone.clones; n++) {
      if (!field.monsters.includes(copy.monster) || copy.monster.hp <= 0) break;
      strike(field, f, copy.monster, Math.max(1, Math.round(struck * share)), { x: 0, z: 0, speed: 0, left: 0, wait: HIT_STOP_MS }, events, out.skill, crit, undefined, field.now);
      // The copy finished what Assassinate struck: it is ready again, as if the stab had (Fable on #1028).
      if (copy.skill === "assassinate" && copy.monster.hp <= 0) readyAgain(f, "assassinate", copy.monster, events);
    }
  }
};

/**
 * Assassinate killed its target: it is ready again at once, and its hit tells the Rogue's phone so (`again`). Its own
 * hit, not a shadow's copy that finished the kill: the phone resets the skill the hit names (CodeRabbit on #1028).
 */
const readyAgain = (f: Fighter, skill: JobSkillId, target: Monster, events: FieldEvent[]) => {
  f.readyAt[skill] = 0;
  const landed = events.findLast((event) => event.kind === "hit" && event.monster === target.id && event.by === f.id && event.skill === skill);
  if (landed?.kind === "hit") landed.again = true;
};

/** How long after a player steps out of Smoke Screen's cloud the monsters it hid them from take up the chase again, in ms. */
const SMOKE_LINGER_MS = 500;
/**
 * Smoke Screen: while its cloud stays, every player in it is lost to the monsters chasing them (never a boss), as
 * Smoke Bomb's Rogue is, until SMOKE_LINGER_MS after they step out of it or it clears.
 */
const hideInSmoke = (field: Field) => {
  const clouds = Object.values(field.fighters).flatMap((owner) => {
    if (!owner.cloud) return [];
    if (field.now >= owner.cloud.until) {
      delete owner.cloud;
      return [];
    }
    return [owner.cloud];
  });
  if (clouds.length === 0) return;
  for (const p of Object.values(field.fighters)) {
    const inside = clouds.filter((cloud) => Math.hypot(p.x - cloud.x, p.z - cloud.z) <= cloud.radius);
    if (p.dead || p.away || inside.length === 0) continue;
    const until = field.now + SMOKE_LINGER_MS;
    // A monster this player has hit since the cloud they stand in was thrown has found them: it keeps the chase (Fable on #1020).
    const laid = Math.min(...inside.map((cloud) => cloud.at));
    loseChasers(field, p, until, (m) => m.struck !== undefined && m.struck.by === p.id && m.struck.at >= laid);
    for (const m of field.monsters) if (m.lost?.fighter === p.id && m.lost.until < until) m.lost.until = until;
  }
};

/**
 * Smoke Bomb: every monster chasing the Rogue stops and loses them until `until`, when it takes up the chase again
 * if it has no one else to chase. Hitting it before then ends that at once (`strike`). A boss is never fooled.
 */
const loseChasers = (field: Field, f: Fighter, until: number, spared: (m: Monster) => boolean = () => false) => {
  for (const m of field.monsters) {
    if (m.chasing !== f.id || isBossKind(m.kind) || spared(m)) continue;
    stopChasing(m);
    m.lost = { fighter: f.id, until };
  }
};

/**
 * Charge and Stunning Charge: the monster it hits can't walk, chase, start a move or hurt by touch for `ms`. A boss
 * is stunned for `boss` of that: Stunning Charge never stuns one, Charge for half as long.
 */
const daze = (field: Field, m: Monster, ms: number, boss = 0) => {
  // Only a buffer stop dazes the Runaway Engine: a skill's daze would be its double damage for nothing.
  if (MONSTERS[m.kind].engine) return;
  const lasts = isBossKind(m.kind) ? Math.round(ms * boss) : ms;
  if (lasts <= 0 || !field.monsters.includes(m)) return;
  m.dazedUntil = Math.max(m.dazedUntil ?? 0, field.now + lasts);
  m.stunUntil = Math.max(m.stunUntil, m.dazedUntil);
};

/** How far either side of its way Trample hits a monster. */
const TRAMPLE_WIDTH = 1;

/** A Trample's (or Battering Ram's) run. Battering Ram's `carried` are the monsters it carries along, in the order it met them. */
type Trample = { skill: "trample" | "batteringram"; at: number; moveMs: number; from: Spot; to: Spot; heading: number; level: number; hit: number[]; done: boolean; carried?: number[] };

/** Where Battering Ram carries a monster: just ahead of the Warrior, the later ones a little to either side. */
const CARRY_AHEAD = 0.9;
const CARRY_SPREAD = 0.55;
/** How long the monsters Battering Ram carried stay where they land, in a heap, before they move again. */
export const HEAP_MS = 500;
const carrySpot = (field: Field, at: Spot, heading: number, nth: number): Spot => {
  const ahead = facing(heading);
  const side = nth === 0 ? 0 : (nth % 2 === 1 ? 1 : -1) * Math.ceil(nth / 2) * CARRY_SPREAD;
  const back = Math.ceil(nth / 2) * 0.25;
  return moveTo(at, { x: at.x + ahead.x * (CARRY_AHEAD - back) + ahead.z * side, z: at.z + ahead.z * (CARRY_AHEAD - back) - ahead.x * side }, field.map);
};

/**
 * Trample, each tick of its run: every monster within `TRAMPLE_WIDTH` of the way run so far (measured to the way
 * itself, not past its ends) and not hit yet is hit once, as the Warrior reaches it, and knocked aside off the way.
 * One that steps into the way behind the Warrior is passed by.
 */
const trampleThrough = (field: Field, f: Fighter, events: FieldEvent[]) => {
  const run = f.trample;
  if (!run || run.done) return;
  const share = run.moveMs > 0 ? Math.max(0, Math.min(1, (field.now - run.at + f.lead) / run.moveMs)) : 1;
  const reached = { x: run.from.x + (run.to.x - run.from.x) * share, z: run.from.z + (run.to.z - run.from.z) * share };
  const knock = jobSkillRow(run.skill).knockback ?? HIT_KNOCKBACK;
  const ahead = facing(run.heading);
  const struck: Monster[] = [];
  const due = seenBy(field, f)
    .flatMap((hit) => {
      if (spawning(field, hit) || run.hit.includes(hit.real.id) || !field.monsters.includes(hit.real)) return [];
      const along = (hit.x - run.from.x) * ahead.x + (hit.z - run.from.z) * ahead.z;
      const near = nearestOn(hit, run.from, reached, true);
      return along >= 0 && Math.hypot(hit.x - near.x, hit.z - near.z) <= TRAMPLE_WIDTH ? [{ hit, along }] : [];
    })
    .sort((a, b) => a.along - b.along);
  const carry = run.carried ? carryOf(run.level) : null;
  for (const { hit } of due) {
    // Battering Ram: the first monster it meets takes the whole hit, each after it a share of that.
    const first = run.hit.length === 0;
    const dealt = jobDamageShare(run.skill, run.level) * (carry && !first ? carry.share : 1);
    const { damage, crit } = weaponHit(f, hit.real, `${run.skill}:0`, dealt, field.now);
    run.hit.push(hit.real.id);
    struck.push(hit.real);
    // Carried along to where the Warrior stops, up to the most it can, if a hit could move it at all (`carriable`).
    if (run.carried && carry && run.carried.length < carry.most && carriable(field, hit.real, field.now - f.rewind)) {
      run.carried.push(hit.real.id);
      strike(field, f, hit.real, damage, knockFor(f, hit, run.heading, 0, 0), events, run.skill, crit);
      hit.real.push = null;
      // The room moves it, not a knock: the phone plays none (Fable on #1023).
      const landed = events.findLast((event) => event.kind === "hit" && event.monster === hit.real.id);
      if (landed?.kind === "hit") landed.carried = true;
      continue;
    }
    // Thrown aside, off the way, never on ahead where the Warrior stops: one in the middle of it goes to a side by its id.
    const side = (hit.x - run.from.x) * ahead.z - (hit.z - run.from.z) * ahead.x;
    const sign = Math.abs(side) > 0.05 ? Math.sign(side) : hit.real.id % 2 === 0 ? 1 : -1;
    const pushedFrom = { x: hit.x - ahead.z * sign, z: hit.z + ahead.x * sign };
    strike(field, f, hit.real, damage, knockFor(pushedFrom, hit, run.heading, knock, 0), events, run.skill, crit);
    const landed = events.findLast((event) => event.kind === "hit" && event.monster === hit.real.id);
    if (landed?.kind === "hit") landed.pushedFrom = pushedFrom;
  }
  if (run.carried) carryAlong(field, run, reached, share >= 1);
  if (share >= 1) run.done = true;
  if (struck.length > 0) followHits(field, f, struck);
};

/**
 * Whether Battering Ram can carry a monster: only one a hit could push (`strike`). Never a boss, the Runaway Engine, a
 * pinned monster (Pinning or Nailing Shot), one mid-move or winding up a stomp, or one up in the air (Fable on #1023).
 */
const carriable = (field: Field, m: Monster, seenAt: number) =>
  !isBossKind(m.kind) && !MONSTERS[m.kind].engine && MONSTERS[m.kind].steady !== true && !moving(m) && (m.stompAt ?? null) === null && !pinned(m, field.now) && !aloftSinceThen(field, m, seenAt);

/**
 * Battering Ram's carried monsters, each tick of its run: held just ahead of where the Warrior has reached, stunned, and
 * at its end left there in a heap, still a moment (`HEAP_MS`). One killed on the way, or pushed off by a later hit, is
 * let go.
 */
const carryAlong = (field: Field, run: Trample, reached: Spot, end: boolean) => {
  const ends = run.at + run.moveMs;
  let nth = 0;
  // Let go for good: one killed, pinned since, winding up a stomp or moving, or pushed by another hit (the carry clears
  // its push each tick, so a push now is someone else's) (CodeRabbit on #1023).
  run.carried = (run.carried ?? []).filter((id) => {
    const m = field.monsters.find((monster) => monster.id === id);
    return m !== undefined && m.push === null && carriable(field, m, field.now);
  });
  for (const id of run.carried) {
    const m = field.monsters.find((monster) => monster.id === id);
    if (!m) continue;
    const spot = carrySpot(field, reached, run.heading, nth++);
    m.x = spot.x;
    m.z = spot.z;
    // A stray kite goes no further than its string, carried or not.
    holdString(field, m);
    m.push = null;
    m.stunUntil = Math.max(m.stunUntil, end ? field.now + HEAP_MS : ends + HEAP_MS);
  }
  if (end) run.carried = [];
};

/**
 * Crushing Blow (or Stagger Blow): one great blow on your locked monster if it's in front of you and in reach, else the
 * closest that is. Stagger Blow breaks the move it is making, a boss's too, and it can't start another for a while.
 */
const landCrushingBlow = (field: Field, f: Fighter, cast: Cast, skill: "crushingblow" | "staggerblow", seen: ReturnType<typeof seenBy>, prefix: string, events: FieldEvent[]) => {
  const inFront = arcTargets(field.now, { x: f.x, z: f.z, heading: cast.heading }, seen, cast.size ?? 0);
  const hit = rangedTarget(field.now, { x: f.x, z: f.z, lockedOn: f.lockedOn }, inFront, cast.size ?? 0);
  if (!hit || !field.monsters.includes(hit.real)) return;
  const { damage, crit } = weaponHit(f, hit.real, prefix, cast.share ?? 0, field.now);
  // Its move is broken first, so a monster mid-lunge (which a hit doesn't push) is knocked back as any other.
  if (skill === "staggerblow") breakMove(field, hit.real, true);
  strike(field, f, hit.real, damage, knockFor(f, hit, cast.heading, castKnockback(skill), HIT_STOP_MS), events, skill, crit, undefined, field.now - ledRewind(f));
  if (skill === "staggerblow" && field.monsters.includes(hit.real)) {
    const stagger = staggerOf(cast.level);
    hush(field, hit.real, stagger.ms, stagger.boss);
    const landed = events.findLast((event) => event.kind === "hit" && event.monster === hit.real.id);
    if (landed?.kind === "hit") landed.staggered = true;
  }
  followHits(field, f, [hit.real]);
};

/**
 * War Cry's guard on every other player within `guard.radius`, party or not. A guard they already have that cuts
 * more, and is still on, stays.
 */
const shareGuard = (field: Field, f: Fighter, at: Spot, guard: { cut: number; ms: number; others: number; radius: number }, now: number) => {
  for (const other of Object.values(field.fighters)) {
    if (other === f || other.dead || other.away || Math.hypot(other.x - at.x, other.z - at.z) > guard.radius) continue;
    if (other.wall && now < other.wall.until && other.wall.cut >= guard.others) continue;
    other.wall = { until: now + guard.ms, cut: guard.others };
  }
};

/**
 * Rallying Cry's lift on every other player within `radius`, party or not: they hit harder and walk quicker while it
 * lasts. A lift they already have that is bigger, and still on, stays.
 */
const rallyAround = (field: Field, f: Fighter, at: Spot, radius: number, rally: Rally) => {
  for (const other of Object.values(field.fighters)) {
    if (other === f || other.dead || other.away || Math.hypot(other.x - at.x, other.z - at.z) > radius) continue;
    if (other.rally && field.now < other.rally.until && other.rally.more > rally.more) continue;
    // A phone from before round 9 doesn't walk its player faster, so the room doesn't either: it would be out of step
    // for the whole cry, corrected state by state (Fable on #1023). It still gets the damage.
    other.rally = other.paceBefore9 ? { ...rally, walk: false } : { ...rally };
  }
};

/**
 * Thornwall: each monster that hurt a Warrior whose guard has thorns this step takes them back, once the step's moves
 * and touches are done (a kill mid-way would take it out of the list being walked). A thorn neither stuns nor pushes.
 */
const thornsBack = (field: Field, events: FieldEvent[]) => {
  const due = field.thorns;
  if (!due || due.length === 0) return;
  delete field.thorns;
  for (const { fighter, monster, share } of due) {
    const f = field.fighters[fighter];
    if (!f || f.dead || !field.monsters.includes(monster)) continue;
    const { damage, crit } = weaponHit(f, monster, `thorns:${field.now}`, share, field.now);
    strike(field, f, monster, damage, knockFor(f, monster, f.heading, 0, 0), events, "thornwall", crit, undefined, field.now, true);
  }
};

/** War Cry: every monster within `radius`, a boss too, turns on the Warrior and stays on them until `until`. */
const turnOnMe = (field: Field, f: Fighter, at: Spot, radius: number, until: number) => {
  for (const m of field.monsters) {
    if (spawning(field, m) || !fightsWith(f, m) || Math.hypot(m.x - at.x, m.z - at.z) > radius) continue;
    delete m.lost;
    const starts = m.chasing !== f.id;
    m.chasing = f.id;
    m.farSince = null;
    m.wanderTo = null;
    m.taunt = { fighter: f.id, until };
    // Turned on the Warrior as a hit would: a pale newt it held is no longer only hunting, so the light doesn't send it
    // back to sleep, and one asleep wakes (CodeRabbit on #938).
    delete m.hunting;
    delete m.asleep;
    // A War Cry that turns a wolf calls its pack, as a hit does (CodeRabbit on #877).
    if (starts) rallyPack(field, m, f.id);
  }
};

const followUpTarget = (field: Field, f: Fighter, cast: Cast, skill: "twinclaw" | "tripleclaw" | "fireball" | "clawbarrage" | "pyroblast" | "doubleshot" | "tripleshot" | "deadeye" | "twinstab" | "triplestab" | "flurry"): Monster | undefined => {
  if (cast.target === undefined || cast.target === null) return undefined;
  const seen = seenBy(field, f, ledRewind(f)).filter((m) => m.id !== cast.target);
  const stab = isLungeStab(skill);
  const from = stab ? pushEnd(f, f.push, field.map) : { x: f.x, z: f.z };
  const reach = stab ? TWIN_STAB_REACH : jobReach(skill, cast.level);
  const lands = stab ? TWIN_STAB_REACH : reach + RANGED_SLACK;
  const landable = seen.filter((m) => Math.hypot(m.real.x - from.x, m.real.z - from.z) <= lands);
  const nearby = stab ? arcTargets(field.now, { ...from, heading: cast.heading }, landable, reach) : landable;
  const next = rangedTarget(field.now, { ...from, lockedOn: f.lockedOn }, nearby, reach);
  if (!next) return undefined;
  cast.target = next.id;
  return next.real;
};

/** The Fireball's burst: every other monster around the one it hit takes the smaller share, pushed away from the burst. */
/**
 * The smaller hits of a burst (Fireball): every monster within its radius of the one it landed on, pushed away
 * from that one. `seen` is the monsters where the caster saw them, the burst's centre among them, so the centre
 * and the monsters around it are measured at the same moment (CodeRabbit on #854). Returns the monsters it struck.
 */
const burstAround = (field: Field, f: Fighter, cast: Cast, hit: Monster, at: Spot, seen: readonly (Monster & { real: Monster })[], prefix: string, events: FieldEvent[]): Monster[] => {
  if (!isJobSkillId(cast.skill)) return [];
  const share = jobSplashShare(cast.skill, cast.level);
  const centre = seen.find((m) => m.real === hit) ?? at;
  const struck: Monster[] = [];
  for (const near of ringTargets(field.now, centre, seen, jobRadius(cast.skill, cast.level))) {
    if (near.real === hit || !field.monsters.includes(near.real)) continue;
    const { damage, crit } = weaponHit(f, near.real, `${prefix}:burst`, share, field.now);
    strike(field, f, near.real, damage, knockFor(centre, near, cast.heading, castKnockback(cast.skill), HIT_STOP_MS), events, cast.skill, crit, undefined, field.now - ledRewind(f));
    // The phone predicts its own skill's push from the caster: this one is from the burst's middle.
    const landed = events.findLast((event) => event.kind === "hit" && event.monster === near.real.id);
    if (landed?.kind === "hit") landed.pushedFrom = { x: at.x, z: at.z };
    struck.push(near.real);
  }
  return struck;
};

const landJobHit = (field: Field, f: Fighter, cast: Cast, n: number, events: FieldEvent[]) => {
  if (!isJobSkillId(cast.skill)) return;
  const skill = cast.skill;
  const row = jobSkillRow(skill);
  const prefix = `${skill}:${n + 1}`;
  const knock = row.knockback ?? HIT_KNOCKBACK;
  if (isPierceSkill(skill)) {
    landPiercingArrow(field, f, cast, skill, prefix, events);
    return;
  }
  if (isFanShot(skill)) {
    landScatterShot(field, f, cast, skill, prefix, events);
    return;
  }
  if (isDaggerFan(skill)) {
    landDaggerVolley(field, f, cast, skill, prefix, events);
    return;
  }
  if (isLeapSkill(skill)) {
    landLeap(field, f, cast, skill, prefix, events);
    return;
  }
  if (skill === "twinclaw" || skill === "tripleclaw" || skill === "fireball" || skill === "clawbarrage" || skill === "pyroblast" || skill === "doubleshot" || isTripleArrow(skill) || skill === "rollshot" || isPinShot(skill) || isLungeStab(skill) || isBackstab(skill)) {
    const arrow = skill === "doubleshot" || isTripleArrow(skill) || skill === "rollshot" || isPinShot(skill);
    if (arrow && (cast.target ?? null) === null) {
      landLineShot(field, f, cast, skill, prefix, events);
      return;
    }
    const target = field.monsters.find((m) => m.id === cast.target && !unreachable(m, field.now)) ?? (skill === "rollshot" || isPinShot(skill) || isBackstab(skill) ? undefined : followUpTarget(field, f, cast, skill));
    const stab = isLungeStab(skill) || isBackstab(skill);
    const reach = stab ? TWIN_STAB_REACH : jobReach(skill, cast.level) + RANGED_SLACK;
    const from = isLungeStab(skill) ? pushEnd(f, f.push, field.map) : f;
    if (!target || spawning(field, target) || Math.hypot(target.x - from.x, target.z - from.z) > reach) return;
    const { damage, crit } = weaponHit(f, target, prefix, jobDamageShare(skill, cast.level), field.now, isBackstab(skill) ? stabCritOf(skill, cast.level) : sureCritAt(skill, prefix));
    const burstAt = { x: target.x, z: target.z };
    // Where the caster saw every monster, read before the hit moves the target.
    const burstSeen = skill === "fireball" || skill === "pyroblast" ? seenBy(field, f, ledRewind(f)) : [];
    pin(field, cast, target);
    strike(field, f, target, damage, knockFor(f, target, cast.heading, knock, HIT_STOP_MS), events, skill, crit, stab ? undefined : f, field.now - ledRewind(f));
    markSure(events, target, skill, prefix);
    if (skill === "assassinate" && target.hp <= 0) readyAgain(f, skill, target, events);
    nail(field, f, cast, target);
    if (skill === "fireball" || skill === "pyroblast") {
      const landed = events.findLast((event) => event.kind === "hit" && event.monster === target.id);
      if (landed?.kind === "hit") landed.burst = jobRadius(skill, cast.level);
      if (skill === "pyroblast" && field.monsters.includes(target)) {
        const burn = pyroblastBurn(cast.level);
        f.burning = { monster: target.id, at: field.now + burn.everyMs, every: burn.everyMs, ticks: burn.ticks, landed: 0, share: burn.share };
      }
      // A burst that kills its target leaves the lock on a monster it also hit, as any hit on several does.
      followHits(field, f, [target, ...burstAround(field, f, cast, target, burstAt, burstSeen, prefix, events)]);
      return;
    }
    followHits(field, f, [target]);
    return;
  }
  const seen = seenBy(field, f, ledRewind(f));
  const middle = { x: cast.spot?.x ?? f.x, z: cast.spot?.z ?? f.z };
  lightCrystalsInArea(field, f, cast, skill, middle);
  if (isGreatBlow(skill)) {
    landCrushingBlow(field, f, cast, skill, seen, prefix, events);
    return;
  }
  const hits =
    skill === "fanofknives" || isBladeRing(skill) || skill === "novastep" || skill === "shockstep"
      ? ringTargets(field.now, middle, seen, jobRadius(skill, cast.level))
      : skill === "whirlwind"
        ? ringTargets(field.now, middle, seen, cast.size ?? 0)
        : skill === "cleave"
          ? arcTargets(field.now, { x: f.x, z: f.z, heading: cast.heading }, seen, cast.size ?? 0)
          : [];
  const share = isHeldSwing(skill) ? (cast.share ?? 0) : jobDamageShare(skill, cast.level);
  const struck: Monster[] = [];
  for (const hit of hits) {
    if (!field.monsters.includes(hit.real)) continue;
    const { damage, crit } = weaponHit(f, hit.real, prefix, share, field.now);
    struck.push(hit.real);
    strike(field, f, hit.real, damage, knockFor(middle, hit, cast.heading, knock, HIT_STOP_MS), events, skill, crit, undefined, field.now - ledRewind(f));
    // Shock Step's burst stuns what it hits and lives through it; a boss is never stunned.
    if (skill === "shockstep") daze(field, hit.real, shockDazeMsOf(cast.level));
  }
  followHits(field, f, struck);
};

/** The phone's drag for a wormhole's pulse: `pullFor`, and for a monster already at the middle a push that moves it nowhere, where no push at all would get a hit's usual knockback. */
export const dragFor = (to: Spot, from: Spot, distance: number): Push => pullFor(to, from, distance) ?? { x: 0, z: 0, speed: 0, left: 0, wait: HIT_STOP_MS };

/** A drag toward `to`, never past it: what a wormhole's pulse does in place of a knockback. */
export const pullFor = (to: Spot, from: Spot, distance: number): Push | null => {
  const gap = Math.hypot(to.x - from.x, to.z - from.z);
  if (gap <= 1e-6) return null;
  return { x: (to.x - from.x) / gap, z: (to.z - from.z) / gap, speed: distance / (KNOCK_MS / 1000), left: Math.min(distance, gap), wait: HIT_STOP_MS };
};

/**
 * Arcane Orb's orb, each tick: rolls on, and each monster it comes within its radius of for the first time is touched,
 * then takes its hits `gapMs` apart from then. Orb Explosion's (and Chain Reaction's) touch bursts as well, hurting every
 * monster round the one touched; a monster a Chain Reaction burst kills bursts again, once.
 */
const orbRoll = (field: Field, f: Fighter, events: FieldEvent[]) => {
  const roll = f.orb;
  if (!roll) return;
  const orb = orbOf(roll.level, roll.skill);
  const way = facing(roll.heading);
  const was = roll.rolled;
  roll.rolled = Math.min(roll.length, ((field.now - roll.at) / 1000) * orb.speed);
  const struck: Monster[] = [];
  for (const m of field.monsters) {
    // Not one still rising from the ground (as a rain's ring), nor one a burst has just killed (Fable on #1025).
    if (!hittable(field, f, m) || spawning(field, m) || m.hp <= 0 || roll.touched.some((touch) => touch.id === m.id)) continue;
    const near = nearestOn(m, { x: roll.x + way.x * was, z: roll.z + way.z * was }, { x: roll.x + way.x * roll.rolled, z: roll.z + way.z * roll.rolled }, true);
    if (Math.hypot(m.x - near.x, m.z - near.z) > orb.radius) continue;
    roll.touched.push({ id: m.id, at: field.now, landed: 0 });
    if (orb.burst > 0) orbBurst(field, f, roll, m, orb.burst, orb.burstRadius, events, struck);
  }
  for (const touch of roll.touched) {
    while (touch.landed < orb.hits && field.now >= touch.at + touch.landed * orb.gapMs) {
      const n = touch.landed;
      touch.landed += 1;
      const m = field.monsters.find((monster) => monster.id === touch.id);
      if (!m || !hittable(field, f, m)) continue;
      const { damage, crit } = weaponHit(f, m, `${roll.skill}:${n}`, orb.share, field.now);
      struck.push(m);
      strike(field, f, m, damage, knockFor({ x: m.x - way.x, z: m.z - way.z }, m, roll.heading, castKnockback(roll.skill), HIT_STOP_MS), events, roll.skill, crit, undefined, field.now);
      // Pushed the way the orb rolls, not away from the Mage: the phone is told where from.
      const landed = events.findLast((event) => event.kind === "hit" && event.monster === m.id);
      if (landed?.kind === "hit") landed.pushedFrom = { x: m.x - way.x, z: m.z - way.z };
    }
  }
  if (roll.rolled >= roll.length && roll.touched.every((touch) => touch.landed >= orb.hits)) f.orb = null;
  // As a rain's: a hand-picked lock stays where it is, not moved onto what the orb passes (Fable on #1025).
  if (struck.length > 0 && f.lockedOn === null) followHits(field, f, struck);
};

/** A burst round `centre`: `share` to every monster within `radius` of it, it too. Chain Reaction: one it kills bursts again. */
const orbBurst = (field: Field, f: Fighter, roll: OrbRolling, centre: Monster, share: number, radius: number, events: FieldEvent[], struck: Monster[], chained: Set<number> = new Set()) => {
  const at = { x: centre.x, z: centre.z };
  const caught = ringTargets(field.now, at, field.monsters.filter((m) => hittable(field, f, m)), radius);
  const killed: Monster[] = [];
  const before = events.length;
  let ringed = false;
  for (const m of caught) {
    if (!field.monsters.includes(m) || m.hp <= 0) continue;
    const { damage, crit } = weaponHit(f, m, `${roll.skill}:burst:${centre.id}`, share, field.now);
    struck.push(m);
    strike(field, f, m, damage, knockFor(at, m, roll.heading, castKnockback(roll.skill), HIT_STOP_MS), events, roll.skill, crit, undefined, field.now);
    const landed = events.findLast((event) => event.kind === "hit" && event.monster === m.id);
    if (landed?.kind === "hit") {
      landed.pushedFrom = at;
      if (m === centre) {
        landed.burst = radius;
        ringed = true;
      }
    }
    if (m.hp <= 0 && !chained.has(m.id)) killed.push(m);
  }
  // A Chain Reaction burst round a monster already gone: its ring goes on the first hit it lands, drawn where that
  // monster fell (CodeRabbit on #1025).
  const first = ringed ? undefined : events.slice(before).find((event) => event.kind === "hit");
  if (first?.kind === "hit") {
    first.burst = radius;
    first.burstFrom = at;
  }
  const chain = orbOf(roll.level, roll.skill).chain;
  if (chain <= 0) return;
  for (const m of killed) {
    chained.add(m.id);
    orbBurst(field, f, roll, m, chain, radius, events, struck, chained);
  }
};

const rain = (field: Field, f: Fighter, events: FieldEvent[], which: "volley" | "meteor" = "volley") => {
  const volley = f[which];
  if (!volley) return;
  const skill = volley.skill ?? "arrowrain";
  // A Falling Star lands when its mark says, 800 ms after the release, however far ahead the Archer's phone runs:
  // a monster that walks onto the mark before then is still hit (CodeRabbit on #864).
  // Starfall's stars too, each on its own mark.
  const lead = isStarSkill(skill) ? 0 : f.lead;
  while (volley.landed < volley.ticks && field.now >= volley.at + volley.landed * volley.every - lead) {
    const n = volley.landed;
    volley.landed += 1;
    const struck: Monster[] = [];
    const centre = volley.marks?.[n] ?? volley;
    const hittableNow = field.monsters.filter((target) => hittable(field, f, target));
    const targets = volley.wall ? wallTargets(field.now, volley, volley.wall, hittableNow) : ringTargets(field.now, centre, hittableNow, volley.radius);
    for (const m of targets) {
      if (!field.monsters.includes(m)) continue;
      const collapsing = volley.collapse !== undefined && n === volley.ticks - 1;
      const { damage, crit } = weaponHit(f, m, `${skill}:${n}`, collapsing ? (volley.collapse ?? 0) : volley.share, field.now);
      struck.push(m);
      const pushed = m.push;
      // A wall nudges what it hits away from the Archer, square to the wall, so a monster walking at them is held in it
      // (Fable on #1017: thrown out on its own side, a free monster took one or two of the eight volleys).
      const knockedFrom = volley.wall ? { x: m.x - volley.wall.dx, z: m.z - volley.wall.dz } : centre;
      strike(field, f, m, damage, knockFor(knockedFrom, m, volley.wall ? Math.atan2(volley.wall.dx, volley.wall.dz) : 0, castKnockback(skill), HIT_STOP_MS), events, skill, crit, undefined, field.now);
      if (volley.wall || volley.marks) {
        // The phone predicts its own skill's push from the caster: this one is from the wall or the star's mark.
        const landed = events.findLast((event) => event.kind === "hit" && event.monster === m.id);
        if (landed?.kind === "hit") landed.pushedFrom = { x: knockedFrom.x, z: knockedFrom.z };
        continue;
      }
      // A collapse knocks outwards from the hole, as any burst: the phone is told where from, as the Mage has blinked away
      // (Fable on #1013). Only the pulses before it drag.
      if (collapsing) {
        const burst = events.findLast((event) => event.kind === "hit" && event.monster === m.id);
        if (burst?.kind === "hit") burst.pushedFrom = { x: volley.x, z: volley.z };
        continue;
      }
      if (volley.pull === undefined || m.push === pushed) continue;
      // The hit pushed it (it wasn't stomping, mid-move or in the air): a wormhole drags it in instead. A boss is never dragged.
      m.push = isBossKind(m.kind) ? pushed : pullFor(volley, m, volley.pull);
      const landed = events.findLast((event) => event.kind === "hit" && event.monster === m.id);
      if (landed?.kind === "hit" && !isBossKind(m.kind)) landed.pull = { x: volley.x, z: volley.z };
    }
    if (f.lockedOn === null) followHits(field, f, struck);
  }
  if (volley.landed >= volley.ticks) f[which] = null;
};

/** Sanctuary's heals: everyone standing on the circle, each time it comes due. */
const shelter = (field: Field, f: Fighter, events: FieldEvent[]) => {
  const haven = f.haven;
  if (!haven) return;
  while (haven.landed < haven.ticks && field.now >= haven.at + haven.landed * haven.every) {
    const n = haven.landed;
    haven.landed += 1;
    healAround(field, f, haven, haven, events);
    if (haven.burn !== undefined) scorch(field, f, haven, haven.burn, `hallowedground:${n}`, events);
  }
  if (haven.landed >= haven.ticks) f.haven = null;
};

/** A burn's tick pushes nothing (`strike` with `burn`); its kill throws the monster nowhere either. */
const STILL: Push = { x: 0, z: 0, speed: 0, left: 0, wait: 0 };

/**
 * Hallowed Ground's burn: every monster on the circle takes `share` of a weapon hit. A burn doesn't knock back or
 * stop a monster, and it doesn't take the caster's lock.
 */
const scorch = (field: Field, f: Fighter, at: Spot, share: number, prefix: string, events: FieldEvent[]) => {
  for (const m of ringTargets(field.now, at, field.monsters.filter((target) => hittable(field, f, target)), (at as Haven).radius)) {
    if (!field.monsters.includes(m)) continue;
    const { damage, crit } = weaponHit(f, m, prefix, share, field.now);
    strike(field, f, m, damage, STILL, events, "hallowedground", crit, undefined, field.now, true);
  }
};

/** Pyroblast's burn: the monster it hit takes a small hit each second while it lives and can be hit. */
const burnOn = (field: Field, f: Fighter, events: FieldEvent[]) => {
  const burning = f.burning;
  if (!burning) return;
  while (burning.landed < burning.ticks && field.now >= burning.at + burning.landed * burning.every) {
    const n = burning.landed;
    burning.landed += 1;
    const m = field.monsters.find((target) => target.id === burning.monster);
    if (!m || !hittable(field, f, m) || spawning(field, m)) continue;
    const { damage, crit } = weaponHit(f, m, `pyroblast:burn:${n}`, burning.share, field.now);
    strike(field, f, m, damage, STILL, events, "pyroblast", crit, undefined, field.now, true);
  }
  if (burning.landed >= burning.ticks) f.burning = null;
};

/**
 * Tempest, held: a hit on every monster all round the Warrior as the hold starts, and every `everyMs` on, wherever they
 * have walked to, up to its most hits. Letting go ends it (the release starts its cooldown).
 */
/**
 * Ends what `f` holds. Tempest's hits land while it is held, so a hold that has landed one starts its cooldown however
 * it ends: let go too soon (the phone's cancel, a release the room refuses), another skill or an ultimate cast over it,
 * a class change, a death (Fable on #1023: taps were a free hit all round each). A full release sets the same in
 * `beginJobCast`.
 */
const letGo = (f: Fighter, now: number) => {
  if (f.charged === "tempest" && (f.spun ?? 0) > 0) {
    const level = castLevelOf(f, "tempest");
    if (level > 0) f.readyAt.tempest = Math.max(f.readyAt.tempest ?? 0, now + learnedCooldownOf(f.jobSkills, "tempest", level));
  }
  f.charging = null;
  f.charged = null;
};

const tempestSpin = (field: Field, f: Fighter, events: FieldEvent[]) => {
  if (f.charging === null || f.charged !== "tempest") return;
  const level = castLevelOf(f, "tempest");
  if (level < 1) return;
  const spin = tempestOf(level);
  const due = Math.min(spin.hits, Math.floor((field.now - f.charging + f.lead) / spin.everyMs) + 1);
  const seen = seenBy(field, f, ledRewind(f));
  const knock = jobSkillRow("tempest").knockback ?? HIT_KNOCKBACK;
  while ((f.spun ?? 0) < due) {
    const nth = f.spun ?? 0;
    f.spun = nth + 1;
    const middle = { x: f.x, z: f.z };
    // Each spin lights the crystals in its ring, as Whirlwind's does (CodeRabbit on #1023).
    const crystals = PLAINS[field.map].cave?.crystals.map((crystal, id) => ({ id, x: crystal.x, z: crystal.z, bornAt: -Infinity, crystal }));
    if (crystals) for (const { crystal } of ringTargets(field.now, middle, crystals, spin.radius + TREE_TRUNK)) lightCrystal(field, crystal);
    const struck: Monster[] = [];
    for (const hit of ringTargets(field.now, middle, seen, spin.radius)) {
      if (!field.monsters.includes(hit.real)) continue;
      const { damage, crit } = weaponHit(f, hit.real, `tempest:${nth}`, spin.share, field.now);
      struck.push(hit.real);
      strike(field, f, hit.real, damage, knockFor(middle, hit, f.heading, knock, HIT_STOP_MS), events, "tempest", crit, undefined, field.now - ledRewind(f));
    }
    followHits(field, f, struck);
  }
};

/** A cast's hits that are due land. */
const landDueHits = (field: Field, f: Fighter, events: FieldEvent[]) => {
  const cast = f.cast;
  if (!cast?.hitsAt || cast.hitsAt.length === 0) return;
  const total = isJobSkillId(cast.skill) ? (jobSkillRow(cast.skill).hitsAtMs ?? []).length : 0;
  while (cast.hitsAt.length > 0 && field.now >= cast.hitsAt[0] - f.lead) {
    cast.hitsAt = cast.hitsAt.slice(1);
    // A lunge's stabs come after the hit the lunge itself lands (hit 0).
    landJobHit(field, f, cast, isLungeStab(cast.skill) ? total - cast.hitsAt.length : total - cast.hitsAt.length - 1, events);
  }
};

const casting = (field: Field, f: Fighter, events: FieldEvent[]) => {
  tempestSpin(field, f, events);
  if (f.cast?.skill === "heavy" && !f.cast.landed && field.now - f.cast.at >= HEAVY_HIT_MS - f.lead) {
    f.cast.landed = true;
    landHeavy(field, f, f.cast, events);
  }
  landDueHits(field, f, events);
  trampleThrough(field, f, events);
  rain(field, f, events);
  rain(field, f, events, "meteor");
  aftershock(field, f, events);
  orbRoll(field, f, events);
  hawkFly(field, f, events);
  burnEmbers(field, f, events);
  shelter(field, f, events);
  burnOn(field, f, events);
  if (f.cast && field.now >= f.cast.at + castLasts(f.cast.skill)) {
    f.cast = null;
    if (f.swingAt === null) releaseFacingHold(f);
  }
  let waiting: CastAsk[] = [];
  for (const ask of f.asks) {
    if (ask.phase === "cancel") {
      if (!isChargeSkill(ask.skill)) continue;
      if (chargedSkill(f) === null || chargedSkill(f) === ask.skill) {
        letGo(f, field.now);
      }
      const cancelled = ask.skill;
      waiting = waiting.filter((held) => held.skill !== cancelled);
      continue;
    }
    const level = castLevelOf(f, ask.skill);
    const busy = ask.phase === "release" ? f.cast !== null : skillBusy(f, field.now);
    if (busy && level > 0 && field.now - ask.at < castWaitMs(f.job)) {
      waiting.push(ask);
      continue;
    }
    if (level < 1 || busy || !castOk(f, ask, field.now)) {
      if (ask.phase === "release" && (chargedSkill(f) === ask.skill || level < 1)) {
        letGo(f, field.now);
      }
      events.push({ kind: "fizzle", fighter: f.id, skill: ask.skill });
      continue;
    }
    const skill = ask.skill;
    const held = ask.phase === "release" && f.charging !== null ? chargeHeldMs(skill, field.now - f.charging, ask.heldMs) : 0;
    if (isUltimateId(skill)) {
      if (ask.phase === "charge") {
        f.charging = field.now;
        f.charged = skill;
        f.input.walkTo = null;
      } else beginUltimate(field, f, ask, skill, events);
    } else if (!isJobSkillId(skill)) beginCast(field, f, { ...ask, skill }, level, held, events);
    else if (ask.phase !== "charge") {
      if (!beginJobCast(field, f, ask, skill, level, held, events)) events.push({ kind: "fizzle", fighter: f.id, skill });
    } else {
      f.charging = field.now;
      f.charged = skill;
      f.input.walkTo = null;
      f.spun = 0;
    }
    if (f.cast?.at === field.now) lightCrystals(field, { x: f.x, z: f.z, heading: f.cast.heading }, f.job);
  }
  f.asks = waiting;
};


export const basicDps = (f: Pick<Fighter, "level" | "gear"> & { job?: Job }) => {
  if (!f.job) return 0;
  const basic = JOB_BASICS[f.job];
  const { min, max } = swordDamage(f.level, gearSeen(f.gear).sword);
  return (((min + max) / 2) * basic.share * 1000 * swingSpeedOf(f.job) * (1 + critChanceOf(f.job) * (critMultiplierOf(f.job) - 1))) / basic.ms;
};

export const meterSize = (f: Pick<Fighter, "level" | "gear"> & { job?: Job }) => basicDps(f) * METER_FILL_SECONDS;

const ultimateBusy = (f: Pick<Fighter, "ultimate" | "cast">, now: number) => (f.ultimate !== null && now < f.ultimate.until) || (f.cast !== null && isUltimateId(f.cast.skill) && now < f.cast.at + castLasts(f.cast.skill));

export const ultimateReady = (f: Pick<Fighter, "ult" | "ultimate" | "cast" | "dead"> & { job?: Job }, now: number) => f.job !== undefined && !f.dead && meterFull(f.ult) && !ultimateBusy(f, now);

const fillMeter = (field: Field, f: Fighter, dealt: number) => {
  if (!f.job || f.dead || ultimateBusy(f, field.now)) return;
  f.ult = meterAfter(f.ult, dealt, meterSize(f));
};

export const galeLength = (from: Spot, heading: number, map: PlainsMap) => reachInMap(from, Math.sin(heading), Math.cos(heading), 100, map);

const beginUltimate = (field: Field, f: Fighter, ask: CastAsk, skill: UltimateId, events: FieldEvent[]) => {
  const at = field.now;
  const from = { x: f.x, z: f.z };
  const steered = skill === "galearrow" ? aimHeading(ask.spot ?? ask.aim, f.heading) : f.heading;
  const heading = skill === "arcanebeam" ? (headingToLock(lockedTarget(field, f), f) ?? aimHeading(ask.aim, f.heading)) : steered;
  letGo(f, field.now);
  f.heading = heading;
  f.facingHold = castHoldsFacing(skill) ? heading : null;
  f.swingAt = null;
  f.pressedAt = null;
  f.input.walkTo = null;
  f.ult = 0;
  const cast: Cast = { skill, at, heading, level: 1, landed: true };
  f.cast = cast;
  if (skill === "galearrow") {
    const length = galeLength(from, heading, field.map);
    const launch = at + GALE.gatherMs;
    f.ultimate = { skill, at, until: launch + (length / GALE.speed) * 1000, arrow: { ...from, heading, launch, length, flown: 0, hit: [] } };
    events.push(castEvent(f, cast, from, { to: shotEnd(from, heading, length), size: GALE.width, lasts: GALE.gatherMs }));
    return;
  }
  if (skill === "shadowveil") {
    for (const m of field.monsters) {
      if (m.chasing !== f.id) continue;
      stopChasing(m);
      m.restUntil = at + 500;
    }
  }
  f.ultimate = { skill, at, until: at + ultimateLastsMs(skill), ...(skill === "arcanebeam" ? { next: at + BEAM.everyMs } : {}) };
  events.push(castEvent(f, cast, from, { lasts: ultimateLastsMs(skill) }));
};

/** Where the beam starts, along it from the Mage: just behind them. */
const BEAM_TAIL = -0.2;

const beamTargets = <M extends Targetable>(now: number, from: Spot, heading: number, monsters: readonly M[]): M[] => {
  const dir = facing(heading);
  return monsters.filter((m) => {
    if (spawning({ now }, m)) return false;
    const dx = m.x - from.x;
    const dz = m.z - from.z;
    const along = dx * dir.x + dz * dir.z;
    return along >= BEAM_TAIL && along <= BEAM.reach && Math.abs(dx * dir.z - dz * dir.x) <= BEAM.halfWidth;
  });
};

/** How far inside the beam's ends its push stops, so the next tick still reaches what it pushed there. */
const BEAM_END_SLACK = 0.1;

/**
 * The beam stops what a monster was about to do to the Mage: any move (a lunge, a charge or a burrow wherever it is,
 * mid-flight too) and a stomp winding up. Only a throw already flying flies on: the rock has left its hand. A boss keeps
 * its moves and stomps; a monster in the air or under the ground is out of the beam's reach anyway (Fable on #973).
 */
const breakMove = (field: Field, m: Monster, bosses = false) => {
  // The Runaway Engine's run is its whole fight: nothing breaks it.
  if ((isBossKind(m.kind) && !bosses) || MONSTERS[m.kind].engine) return;
  const stomp = MONSTERS[m.kind].stomp;
  if (stomp && m.stompAt !== undefined && m.stompAt !== null) {
    m.stompAt = null;
    delete m.stompAgain;
    m.nextStompAt = notHushed(m, field.now + gapAfter(stomp.gapMs, m.id, field.now));
  }
  const move = m.move;
  const spec = move ? moveSpecOf(m.kind, move.kind) : undefined;
  if (!move || !spec) return;
  if (move.kind === "throw" && field.now >= move.at + spec.windupMs) return;
  restAfterMove(field, m, spec.gapMs);
};

/**
 * How far a tick pushes a monster `along` the beam: up it, to no further than just inside its end, or, one just behind
 * the Mage, back the other way to no further than just inside the beam's tail, so it never goes through the Mage.
 */
const beamPushLeft = (along: number, left: number) => (along >= 0 ? Math.min(left, Math.max(0, BEAM.reach - BEAM_END_SLACK - along)) : Math.min(left, Math.max(0, along - BEAM_TAIL - BEAM_END_SLACK)));
const beamTick = (field: Field, f: Fighter, on: UltimateOn, events: FieldEvent[]) => {
  if (!f.job) return;
  const basic = JOB_BASICS[f.job];
  const share = beamShare(basic.share, basic.ms);
  while (on.next !== undefined && on.next <= on.until && field.now >= on.next - f.lead) {
    const n = Math.round((on.next - on.at) / BEAM.everyMs);
    on.next += BEAM.everyMs;
    const struck: Monster[] = [];
    const up = facing(f.heading);
    for (const hit of beamTargets(field.now, f, f.heading, seenBy(field, f, ledRewind(f)))) {
      if (!field.monsters.includes(hit.real)) continue;
      const { damage, crit } = weaponHit(f, hit.real, `arcanebeam:${n}`, share, field.now);
      struck.push(hit.real);
      breakMove(field, hit.real);
      const before = hit.real.push;
      const along = (hit.real.x - f.x) * up.x + (hit.real.z - f.z) * up.z;
      // Along the beam, away from the Mage: from the Mage to the monster would push one near the Mage's side sideways.
      const way = along >= 0 ? up : { x: -up.x, z: -up.z };
      strike(field, f, hit.real, damage, { ...way, speed: BEAM.knockback / (KNOCK_MS / 1000), left: BEAM.knockback, wait: HIT_STOP_MS }, events, "arcanebeam", crit, undefined, field.now - ledRewind(f));
      // No further than the beam's ends: pushed out of it, it would walk back in at the Mage between ticks.
      const pushed = hit.real.push;
      if (pushed && pushed !== before) hit.real.push = { ...pushed, left: beamPushLeft(along, pushed.left) };
    }
    followHits(field, f, struck);
  }
};

const GALE_SLACK = 0.5;
const GALE_PUSHED_BACK = 50;

const galeHits = <M extends Targetable>(now: number, arrow: GaleFlight, monsters: readonly M[], from: number, to: number): M[] => {
  const dir = facing(arrow.heading);
  return monsters.filter((m) => {
    if (spawning({ now }, m) || arrow.hit.includes(m.id)) return false;
    const dx = m.x - arrow.x;
    const dz = m.z - arrow.z;
    const along = dx * dir.x + dz * dir.z;
    return along >= Math.max(0, from - GALE_SLACK) && along <= to && Math.abs(dx * dir.z - dz * dir.x) <= GALE.width / 2;
  });
};

const galeTick = (field: Field, f: Fighter, arrow: GaleFlight, events: FieldEvent[]) => {
  if (!f.job || field.now < arrow.launch) return;
  const flown = Math.min(arrow.length, ((field.now - arrow.launch) / 1000) * GALE.speed);
  const share = galeShare(JOB_BASICS[f.job].share);
  const struck: Monster[] = [];
  const swept = arrow.flown;
  arrow.flown = flown;
  for (const m of galeHits(field.now, arrow, field.monsters.filter((target) => hittable(field, f, target)), swept, flown)) {
    arrow.hit.push(m.id);
    const { damage, crit } = weaponHit(f, m, "galearrow", share, field.now);
    struck.push(m);
    strike(field, f, m, damage, { ...facing(arrow.heading), speed: GALE.knockback / (KNOCK_MS / 1000), left: GALE.knockback, wait: HIT_STOP_MS }, events, "galearrow", crit, undefined, field.now);
    const landed = events.findLast((event) => event.kind === "hit" && event.monster === m.id);
    if (landed?.kind === "hit") landed.pushedFrom = { x: m.x - facing(arrow.heading).x * GALE_PUSHED_BACK, z: m.z - facing(arrow.heading).z * GALE_PUSHED_BACK };
  }
  if (f.lockedOn === null) followHits(field, f, struck);
};

const ultimateTick = (field: Field, f: Fighter, events: FieldEvent[]) => {
  const on = f.ultimate;
  if (!on) return;
  if (on.skill === "arcanebeam") beamTick(field, f, on, events);
  if (on.arrow) galeTick(field, f, on.arrow, events);
  if (field.now >= on.until) f.ultimate = null;
};

const swing = (field: Field, f: Fighter, events: FieldEvent[]) => {
  if (f.dead) return;
  const haste = ultimateHaste(f, field.now);
  const duration = swingMs(f.job, haste);
  if (f.swingAt !== null && field.now - f.swingAt >= duration) {
    f.swingAt = null;
    if (f.cast === null) releaseFacingHold(f);
  }
  const pressed = f.pressedAt !== null && field.now - f.pressedAt <= PRESS_KEEP_MS + PRESS_SLACK_MS;
  if (!pressed) f.pressedAt = null;
  if (f.swingAt === null && f.cast === null && f.charging === null && (f.input.attack || pressed) && field.now >= f.nextSwingAt) {
    f.pressedAt = null;
    f.swingAt = field.now;
    f.swingLanded = false;
    f.swingFrom = swingFromAim(field, f);
    f.facingHold = f.lockedOn !== null ? f.heading : null;
    f.nextSwingAt = field.now + duration;
  }
  if (f.swingAt === null) return;
  if (!f.swingLanded && field.now - f.swingAt >= hitAtMs(f.job, haste) - f.lead) {
    f.swingLanded = true;
    landSwing(field, f, events);
  }
};

const drink = (field: Field, f: Fighter, events: FieldEvent[]) => {
  const potion = f.drinking;
  f.drinking = null;
  if (potion === null || f.dead || field.now < f.nextDrinkAt) return;
  const held = f.potions[potion] ?? 0;
  const spec = POTIONS[potion];
  if (held < 1 || spec.restores !== "hp") return;
  const healed = Math.min(spec.amount, maxHp(f.level, f.job) - f.hp);
  if (healed <= 0) return;
  f.hp += healed;
  f.potions = afterDrinking(f.potions, { [potion]: 1 });
  f.nextDrinkAt = field.now + DRINK_GAP_MS;
  events.push({ kind: "drink", fighter: f.id, potion, healed, left: held - 1 });
};

const fallDown = (f: Fighter, now: number) => {
  f.dead = true;
  f.hp = 0;
  f.poison = null;
  f.walking = false;
  f.swingAt = null;
  f.lockedOn = null;
  f.facingHold = null;
  f.portalSince = null;
  f.push = null;
  f.input = { stick: null, walkTo: null, attack: false };
  f.pressedAt = null;
  f.drinking = null;
  f.cast = null;
  f.orb = null;
  f.shadows = null;
  f.quake = null;
  f.steadyUntil = 0;
  f.lastHit = null;
  letGo(f, now);
  f.safe = null;
  f.wall = null;
  f.shield = null;
  f.volley = null;
  f.meteor = null;
  f.haven = null;
  f.burning = null;
  delete f.embers;
  f.ward = null;
  f.asks = [];
  f.ult = 0;
  f.ultimate = null;
};

const die = (field: Field, f: Fighter, events: FieldEvent[]) => {
  // Lifeward: saved at 1 HP and healed, once, while its ward lasts.
  if (f.ward && field.now < f.ward.until) {
    const healed = Math.max(0, Math.round(maxHp(f.level, f.job) * f.ward.heal));
    f.hp = 1 + healed;
    const by = f.ward.by;
    f.ward = null;
    events.push({ kind: "heal", fighter: f.id, by, healed: healed + 1, saved: true });
    return;
  }
  fallDown(f, field.now);
  hawkGone(field, f);
  if (field.dungeon) {
    field.dungeon.down[f.id] = true;
    events.push({ kind: "down", fighter: f.id });
  } else {
    const after = deathPenalty(f);
    f.exp = after.exp;
    events.push({ kind: "died", fighter: f.id, lost: after.lost });
  }
  for (const m of field.monsters) if (m.chasing === f.id) stopChasing(m);
};

/** Rage, and Fortress while it lasts: nothing knocks you back, a train included. */
/**
 * Flurry stands firm while its stabs are still to land: its small push keeps the monster close, touching the Rogue,
 * and a touch's shove would carry them out of reach of the last three. A touch still hurts.
 */
const flurrying = (f: Fighter) => f.cast?.skill === "flurry" && (f.cast.hitsAt?.length ?? 0) > 0;
const standsFirm = (f: Fighter, now: number) => raging(f, now) || (f.wall?.steady === true && now < f.wall.until) || now < (f.steadyUntil ?? 0) || flurrying(f);

/** Hurts `f`, and returns the HP the hit took, before any Lifeward gives some back. `by`: the burst or bones it is part of. */
const hurtWith = (field: Field, f: Fighter, m: Monster, rolled: number, knockback: number, events: FieldEvent[], knockFrom: Spot = m, fallback = m.heading, by?: number) => {
  const rage = raging(f, field.now);
  const walled = wallTaken(rolled, f.wall, field.now, rage);
  const steady = standsFirm(f, field.now);
  const blocked = shieldTakes(f, walled, field.now);
  const damage = walled - blocked;
  const taken = Math.min(f.hp, damage);
  f.hp = Math.max(0, f.hp - damage);
  // Thornwall: what hurt them is hurt back, once this step's moves and touches are done (`thornsBack`).
  if (f.wall?.thorns !== undefined && field.now < f.wall.until && field.monsters.includes(m)) (field.thorns ??= []).push({ fighter: f.id, monster: m, share: f.wall.thorns });
  f.guardUntil = field.now + BUMP_GUARD_MS;
  if (by === undefined) delete f.guardBy;
  else f.guardBy = by;
  f.hurtAt = field.now;
  f.contactSince = null;
  if (!steady) {
    // Tapped a gate (older apps) and bumped on the way: it still meant to go, and the push has just ended its walk.
    const toGate = f.input.walkTo !== null && portalAt(field.map, f.input.walkTo) !== null;
    f.input.walkTo = null;
    f.push = { ...knockFor(knockFrom, f, fallback, knockback), shoved: !toGate };
  }
  if (f.portalSince !== null) f.portalSince = field.now;
  events.push({ kind: "hurt", fighter: f.id, damage, ...(blocked > 0 ? { blocked } : {}) });
  if (f.hp <= 0) die(field, f, events);
  return taken;
};

/** A guard that the same monster's burst or bones left: the next bite or bone of it passes it (CodeRabbit on #984). */
const burstGuard = (field: Field, f: Fighter, m: Monster) => field.now < f.guardUntil && f.guardBy === m.id;

const hurt = (field: Field, f: Fighter, m: Monster, events: FieldEvent[]) => {
  hurtWith(field, f, m, touchRoll(f, m), KNOCKBACK, events);
  const poison = MONSTERS[m.kind].poison;
  if (poison && !f.dead) f.poison = { monster: m.id, kind: m.kind, left: poison.ticks, next: field.now + poison.everyMs };
  // A fuse sprite's shock jumps to everyone near the one it hurt, knocking them out from them.
  const arcs = MONSTERS[m.kind].arcs;
  if (!arcs) return;
  for (const o of Object.values(field.fighters)) {
    if (o === f || o.dead || o.away || field.now < o.guardUntil || isSafe(o, field.now) || piercing(field, o) || !fightsWith(o, m)) continue;
    if (Math.hypot(o.x - f.x, o.z - f.z) > arcs) continue;
    events.push({ kind: "arc", monster: m.id, from: f.id, to: o.id });
    hurtWith(field, o, m, touchRoll(o, m), KNOCKBACK, events, f);
  }
};

const poisonRoll = (fighter: Pick<Fighter, "id" | "level">, poisoned: Poisoned) => {
  const spec = MONSTERS[poisoned.kind];
  const damage = spec.poison?.damage ?? { min: 0, max: 0 };
  return Math.max(1, Math.round(rollBetween(hashShare(`poison:${fighter.id}:${poisoned.monster}:${poisoned.left}:${poisoned.next}`), damage.min, damage.max) * strengthOf(poisoned.kind)));
};

/**
 * Each of a poison's hits as it comes: armour doesn't stop it, Iron Wall and a shield do as for any hit, and it
 * neither knocks you back nor guards you from the next bump. Nothing lands while you dodge, and it ends if you go away.
 */
const poisonTick = (field: Field, f: Fighter, events: FieldEvent[]) => {
  const poisoned = f.poison;
  if (!poisoned) return;
  if (f.away) {
    f.poison = null;
    return;
  }
  if (field.now < poisoned.next) return;
  const every = MONSTERS[poisoned.kind].poison?.everyMs ?? 1000;
  if (!isSafe(f, field.now)) {
    const walled = wallTaken(poisonRoll(f, poisoned), f.wall, field.now, raging(f, field.now));
    const blocked = shieldTakes(f, walled, field.now);
    const damage = walled - blocked;
    f.hp = Math.max(0, f.hp - damage);
    f.hurtAt = field.now;
    events.push({ kind: "hurt", fighter: f.id, damage, poison: true, ...(blocked > 0 ? { blocked } : {}) });
  }
  poisoned.left -= 1;
  poisoned.next += every;
  if (poisoned.left <= 0) f.poison = null;
  if (f.hp <= 0) die(field, f, events);
};

/**
 * Lunging with Pierce, bumping a monster doesn't hurt you (Daniel, 5 Dec: "while you're using Pierce, you shouldn't
 * take any damage if your player collides with a mob during that Pierce"). Only contact damage is skipped, and only
 * for the lunge: the charge can be held as long as you like, so it would make you untouchable.
 */
const piercing = (field: Field, f: Fighter) => f.cast !== null && (((f.cast.skill === "pierce" || isLungeStab(f.cast.skill)) && field.now < f.cast.at + castLasts("pierce")) || tramplingAt(f, field.now));
/** Running through a pack with Trample, bumping the monsters it passes doesn't hurt you. */
export const trampling = (cast: Pick<Cast, "skill" | "at" | "moveMs"> | null, now: number) => cast !== null && isTrampleRun(cast.skill) && now < cast.at + (cast.moveMs ?? 0);
/** Whether `at` falls in the Warrior's last Trample run, kept on the fighter so a late report still finds it. */
const tramplingAt = (f: Pick<Fighter, "trample">, at: number) => f.trample != null && at >= f.trample.at && at < f.trample.at + f.trample.moveMs;
const lungingAt = (f: Fighter, at: number) => f.lungedAt !== null && at >= f.lungedAt && at < f.lungedAt + PIERCE_MS;

const touchedLately = (field: Field, f: Fighter, m: Monster) => {
  const from = field.now - f.rewind - TOUCH_WINDOW_MS;
  const times = [...field.trail.map((t) => t.at).filter((at) => at >= from), field.now];
  return times.some((at) => {
    if (outOfReachThen(field, m, at)) return false;
    const seen = monsterAt(field, m, at);
    const when = Math.min(field.now, at + f.rewind);
    // A late report of a bump during Pierce's lunge, or Trample's run, doesn't count either (Greptile on #771).
    if (lungingAt(f, when) || isSafe(f, when) || tramplingAt(f, when)) return false;
    const me = fighterAt(field, f, when);
    return Math.hypot(me.x - seen.x, me.z - seen.z) < TOUCH_RANGE + TOUCH_SLACK;
  });
};

const touches = (field: Field, events: FieldEvent[]) => {
  for (const f of Object.values(field.fighters)) {
    const reported = f.reported === null ? undefined : field.monsters.find((m) => m.id === f.reported && hittable(field, f, m) && !outOfReach(m, field.now));
    f.reported = null;
    // A bump doesn't hurt someone whose phone has stalled (AWAY_MS) either: they can't see it or step away.
    if (f.dead || field.now < f.guardUntil || piercing(field, f) || f.away || isSafe(f, field.now)) {
      f.contactSince = null;
      continue;
    }
    // A pale newt asleep in the light fights only once hit: walking into it doesn't hurt (CodeRabbit on #938).
    if (reported && !MONSTERS[reported.kind].engine && !spawning(field, reported) && !moving(reported) && !dazed(reported, field.now) && !reported.asleep && touchedLately(field, f, reported)) {
      hurt(field, f, reported, events);
      continue;
    }
    // The Runaway Engine hurts by running you over (`runOver`), not by touch.
    const near = field.monsters.find((m) => !MONSTERS[m.kind].engine && !spawning(field, m) && !moving(m) && !dazed(m, field.now) && !m.asleep && !outOfReach(m, field.now) && hittable(field, f, m) && Math.hypot(f.x - m.x, f.z - m.z) < TOUCH_RANGE);
    if (!near) {
      f.contactSince = null;
      continue;
    }
    if (!f.reportsTouch) {
      hurt(field, f, near, events);
      continue;
    }
    f.contactSince ??= field.now;
    if (field.now - f.contactSince >= TOUCH_TRUST_MS) hurt(field, f, near, events);
  }
};

/** Mid-move (wind-up and flight): not stunned or pushed by a hit, and its body doesn't hurt on touch. */
const moving = (m: Pick<Monster, "move">) => m.move !== undefined && m.move !== null;

/** Distance from `p` to the segment a-b. */
const nearestOn = (p: Spot, a: Spot, b: Spot, clamp: boolean): Spot => {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const length2 = dx * dx + dz * dz;
  const along = length2 === 0 ? 0 : ((p.x - a.x) * dx + (p.z - a.z) * dz) / length2;
  const t = clamp ? Math.max(0, Math.min(1, along)) : along;
  return { x: a.x + dx * t, z: a.z + dz * t };
};

const toSegment = (p: Spot, a: Spot, b: Spot) => {
  const nearest = nearestOn(p, a, b, true);
  return Math.hypot(p.x - nearest.x, p.z - nearest.z);
};

/** Whether `p` stands in a move's red mark: the lunge's lane, or the throw's ring. */
const RIBBON_STEPS = 16;
/** How far short of its lantern the Paper Dragon tangles. */
const TANGLED = 1.1;
/** Where a ribbon is `t` (0 to 1) of the way along: an S from `from` to `to`, kept on the map. */
export const ribbonAt = (spec: Pick<MoveSpec, "swing">, move: Pick<Move, "from" | "to">, map: PlainsMap, t: number): Spot => {
  const dx = move.to.x - move.from.x;
  const dz = move.to.z - move.from.z;
  const long = Math.hypot(dx, dz) || 1;
  // A short one swings less, so it never doubles back on itself.
  const out = Math.min(spec.swing ?? 0, long * 0.3) * Math.sin(2 * Math.PI * t);
  return inMap({ x: move.from.x + dx * t + (dz / long) * out, z: move.from.z + dz * t - (dx / long) * out }, map);
};
/** The ribbon's middle line, start to end: what the phone marks, and the way the dragon flies. */
export const ribbonPath = (spec: Pick<MoveSpec, "swing">, move: Pick<Move, "from" | "to">, map: PlainsMap): Spot[] => Array.from({ length: RIBBON_STEPS + 1 }, (_, i) => ribbonAt(spec, move, map, i / RIBBON_STEPS));
const ribbonGap = (spec: MoveSpec, move: Pick<Move, "from" | "to">, map: PlainsMap, p: Spot) => {
  const path = ribbonPath(spec, move, map);
  return Math.min(...path.slice(1).map((end, i) => toSegment(p, path[i], end)));
};
/** Where a ribbon from `m` ends: by the stone lantern whose S passes nearest `target`; across them where there is none. */
const lanternEnd = (spec: MoveSpec, m: Spot, target: Spot, map: PlainsMap): Spot => {
  const ends = treesOf(map)
    .filter((tree) => tree.kind === "lantern" && Math.hypot(tree.x - m.x, tree.z - m.z) > 2 * TANGLED + 2)
    .map((tree) => {
      const long = Math.hypot(tree.x - m.x, tree.z - m.z);
      return inBounds({ x: tree.x - ((tree.x - m.x) * TANGLED) / long, z: tree.z - ((tree.z - m.z) * TANGLED) / long }, map);
    });
  const gaps = ends.map((to) => ribbonGap(spec, { from: m, to }, map, target));
  return ends[gaps.indexOf(Math.min(...gaps))] ?? inBounds({ x: 2 * target.x - m.x, z: 2 * target.z - m.z }, map);
};
/** The middle of a coil's ring: whoever it is after stands in the fire, the safe middle a short run toward the middle of the map. */
const coilMiddle = (spec: MoveSpec, target: Spot, map: PlainsMap): Spot => {
  const { minX, maxX, minZ, maxZ } = edgesOf(map);
  const off = ((spec.inner ?? 0) + spec.radius) / 2;
  const [dx, dz] = [(minX + maxX) / 2 - target.x, (minZ + maxZ) / 2 - target.z];
  const long = Math.hypot(dx, dz);
  return inBounds(long > 1e-6 ? { x: target.x + (dx * off) / long, z: target.z + (dz * off) / long } : { x: target.x + off, z: target.z }, map);
};
/** Where the dragon is `t` (0 to 1) of the way through its circling: out to the ring first, then once round it. */
const JOINS_RING = 0.25;
const coilAt = (spec: MoveSpec, move: Pick<Move, "from" | "to">, map: PlainsMap, t: number): Spot => {
  const mid = ((spec.inner ?? 0) + spec.radius) / 2;
  const start = Math.atan2(move.from.x - move.to.x, move.from.z - move.to.z);
  const on = (angle: number) => inMap({ x: move.to.x + Math.sin(angle) * mid, z: move.to.z + Math.cos(angle) * mid }, map);
  if (t >= JOINS_RING) return on(start + ((t - JOINS_RING) / (1 - JOINS_RING)) * 2 * Math.PI);
  const join = on(start);
  return { x: move.from.x + ((join.x - move.from.x) * t) / JOINS_RING, z: move.from.z + ((join.z - move.from.z) * t) / JOINS_RING };
};
/** Moves a monster along a way it flies, turned the way it goes. */
const flyTo = (m: Monster, to: Spot) => {
  if (Math.hypot(to.x - m.x, to.z - m.z) > 1e-6) m.heading = Math.atan2(to.x - m.x, to.z - m.z);
  m.x = to.x;
  m.z = to.z;
};

export const inMoveMark = (move: Pick<Move, "kind" | "from" | "to">, radius: number, p: Spot) =>
  markShape(move.kind) === "lane" ? toSegment(p, move.from, move.to) <= radius : Math.hypot(p.x - move.to.x, p.z - move.to.z) <= radius;

/**
 * Whether a flier's move is one it makes since 19 Dec 2026: the hawk's strafe, the vulture's bones and the bat's
 * later bites. A phone from before draws none of them.
 */
export const newFlierMove = (kind: MonsterKind, move: Pick<Move, "kind" | "step">) => flightOf(kind) !== undefined && (move.kind !== "dive" || (move.step ?? 0) > 0);
/** Whether `f` can be hurt by `m`'s move: nobody is hurt by what their phone can't draw (`flyersBefore`). */
const hurtByMove = (field: Field, f: Fighter, m: Monster, move: Pick<Move, "kind" | "step">, pastGuard = false) =>
  !(f.dead || f.away || (!pastGuard && field.now < f.guardUntil) || piercing(field, f) || isSafe(f, field.now) || !fightsWith(f, m) || (f.flyersBefore === true && newFlierMove(m.kind, move)));

const trample = (field: Field, m: Monster, from: Spot, move: Move, spec: MoveSpec, events: FieldEvent[]) => {
  const trampled = m.trampled ?? [];
  m.trampled = trampled;
  for (const f of Object.values(field.fighters)) {
    if (trampled.includes(f.id) || !hurtByMove(field, f, m, move) || toSegment(f, from, m) > spec.radius) continue;
    trampled.push(f.id);
    hurtWith(field, f, m, moveRoll(f, m, spec.damage), spec.knockback, events, nearestOn(f, move.from, move.to, false), m.heading + Math.PI / 2);
  }
};

/** After a move: when the next may start. A boss with a stomp as well waits as long before its next stomp. */
const restAfterMove = (field: Field, m: Monster, gap: Gap) => {
  m.move = null;
  m.nextMoveAt = notHushed(m, field.now + gapAfter(gap, m.id, field.now));
  // The clockwork porter winds down after every third move: it stands still and harmless, dazed, the time to hit it.
  const winds = MONSTERS[m.kind].windsDown;
  if (winds) {
    m.wound = (m.wound ?? 0) + 1;
    if (m.wound % winds.every === 0) {
      m.dazedUntil = field.now + winds.ms;
      m.stunUntil = Math.max(m.stunUntil, m.dazedUntil);
      m.nextMoveAt = Math.max(m.nextMoveAt, m.dazedUntil);
    }
  }
  if (MONSTERS[m.kind].stomp && MONSTERS[m.kind].moves) m.nextStompAt = Math.max(m.nextStompAt ?? 0, m.nextMoveAt);
};

/** Hits whoever is in a ring at `at` that a move landed in, knocking them out from its middle. */
const ringLands = (field: Field, m: Monster, spec: MoveSpec, at: Spot, hit: Set<string>, events: FieldEvent[], burst = false) => {
  events.push({ kind: "landed", monster: m.id, move: spec.kind, x: at.x, z: at.z, radius: spec.radius });
  for (const f of Object.values(field.fighters)) {
    if (hit.has(f.id) || !hurtByMove(field, f, m, spec, burst && burstGuard(field, f, m)) || Math.hypot(f.x - at.x, f.z - at.z) > spec.radius) continue;
    hit.add(f.id);
    hurtWith(field, f, m, moveRoll(f, m, spec.damage), spec.knockback, events, at, m.heading, burst ? m.id : undefined);
  }
};

/**
 * A barrage (the Giant Monkey): after the wind-up it throws `shots.count` coconuts `shots.everyMs` apart, each at
 * where whoever it chases stands as it throws (where the last went, if they're gone), each landing `flightMs` later.
 */
const stepBarrage = (field: Field, m: Monster, move: Move, spec: MoveSpec, events: FieldEvent[]) => {
  // A flier (the vulture) glides on round its circle as it drops its bones (`circle`), each from where it is then.
  const flier = flightOf(m.kind) === spec;
  if (!flier) m.moving = false;
  const count = spec.shots?.count ?? 1;
  const shots = (move.shots ??= []);
  const target = field.fighters[move.chases ?? ""];
  // Until it lets the first bone go, the vulture's mark (`move.to`, drawn from the start of the wind-up) follows
  // whoever it chases: the first bone falls where the mark is then (Fable on #984: no warning before the bone fell).
  if (flier && shots.length === 0 && target && !target.dead) move.to = inBounds({ x: target.x, z: target.z }, field.map);
  // The vulture lets no more bones go once whoever it chases is gone, but those already falling still land.
  const gone = flier && (!target || target.dead);
  while (!gone && shots.length < count && field.now >= shotAt(spec, move, shots.length)) {
    const aim = target && !target.dead ? inBounds({ x: target.x, z: target.z }, field.map) : (shots.at(-1)?.to ?? move.to);
    shots.push({ at: shotAt(spec, move, shots.length), to: aim, ...(flier ? { from: { x: m.x, z: m.z } } : {}) });
    if (!flier) m.heading = headingTo(m, aim, m.heading);
  }
  move.landed ??= 0;
  while (move.landed < shots.length && field.now >= shots[move.landed].at + spec.flightMs) {
    // The vulture's bones are one attack: the guard an earlier bone of it left doesn't stop the next.
    ringLands(field, m, spec, shots[move.landed].to, new Set(), events, flier);
    move.landed += 1;
  }
  if (move.landed < (gone ? shots.length : count)) return;
  restAfterMove(field, m, spec.gapMs);
  if (flier) landFlier(field, m, spec);
};

/** An avalanche's boulders, `share` of the way down the field: each hits whoever is in its lane where it rolls, once. */
const rollBoulders = (field: Field, m: Monster, move: Move, spec: MoveSpec, share: number, events: FieldEvent[]) => {
  const z = boulderZ(share, field.map);
  const trampled = (m.trampled ??= []);
  for (const lane of avalancheLanes(spec, move, field.map)) {
    for (const f of Object.values(field.fighters)) {
      if (trampled.includes(f.id) || !hurtByMove(field, f, m, move) || !onItsGround(field, m, f) || Math.abs(f.x - lane) > spec.radius || Math.abs(f.z - z) > BOULDER_RADIUS) continue;
      trampled.push(f.id);
      hurtWith(field, f, m, moveRoll(f, m, spec.damage), spec.knockback, events, { x: lane, z: z - 1 }, 0);
    }
  }
};

/** How far off the straight line a bat's swoop bows, at its middle. */
const SWOOP_BOW = 0.8;

/**
 * How long the eagle takes to cross to its mark (600 ms before Daniel, 23 Dec 2026: "take a bit longer"), and how long it
 * then hangs over it before it comes straight down.
 */
const STOOP_CROSS_MS = 1000;
const STOOP_HANG_MS = 200;
// The mark stays put throughout. Approach during the warning so even a max-range strike moves
// less than the old phone's snap threshold (1.5 units in a 100 ms broadcast interval).
const diveAt = (kind: MonsterKind, move: Move, left: number) => {
  const dx = move.to.x - move.from.x;
  const dz = move.to.z - move.from.z;
  const distance = Math.hypot(dx, dz);
  const along = (share: number) => ({ x: move.from.x + dx * share, z: move.from.z + dz * share });
  if (left <= 0) return move.to;
  if (kind === "eagle") {
    return along(clamp(1 - (left - STOOP_HANG_MS) / STOOP_CROSS_MS, 0, 1));
  }
  // Every other diver (the bat; the hawk and the vulture no longer dive) swoops: it curves in on an arc to the bite,
  // from one side and then the other in a burst, and pulls up after it. Stretch only long approaches.
  const t = Math.max(0, 1 - left / Math.max(250, distance * 105));
  const u = t ** 2 * (3 - 2 * t);
  const at = along(u);
  // Shorter swoops bow less, and one with no way to go (it is on the mark already) not at all.
  const bow = SWOOP_BOW * Math.min(1, distance / 2) * Math.sin(Math.PI * u) * ((move.step ?? 0) % 2 === 0 ? 1 : -1);
  const across = distance || 1;
  return { x: at.x - (dz / across) * bow, z: at.z + (dx / across) * bow };
};

/** HP a bite drained shows over the bat (`drained`) this long after its last bite. */
export const DRAIN_SHOWN_MS = 800;
/** A bite heals the bat by `share` of the HP it took (after shields), up to its full HP, shown over it for a moment. */
const drainFrom = (field: Field, m: Monster, f: Fighter, taken: number, share: number) => {
  const healed = Math.min(topHp(m.kind, m.top) - m.hp, Math.floor(taken * share));
  if (healed <= 0) return;
  m.hp += healed;
  const showing = m.drained && field.now - m.drained.at < DRAIN_SHOWN_MS ? m.drained : undefined;
  m.drained = { at: field.now, hp: (showing?.hp ?? 0) + healed, from: [...new Set([...(showing?.from ?? []), f.id])] };
};

/** Lands a flier after its attack: on the ground (if it isn't over a block) and low enough to hit for `lowMs`. */
const landFlier = (field: Field, m: Monster, spec: MoveSpec) => {
  m.aloftSince = null;
  m.lowUntil = field.now + (spec.lowMs ?? 0);
};

/** The move's wind-up and flight: a lunge carries the monster along its lane; whoever is in the mark when it lands is hit. */
const SPRING_SPEED = 9;
/** Throws it `far` along `dx`, `dz`: the kite back towards its post, the hare away from whoever it thumped at. */
const springTo = (m: Monster, dx: number, dz: number, far: number) => {
  const length = Math.hypot(dx, dz);
  if (length > 1e-6) m.push = { x: dx / length, z: dz / length, speed: SPRING_SPEED, left: far, wait: 0 };
};

/** The lantern keeper's flame as it turns: it hits each fighter once a sweep, as it passes them. */
const sweepOver = (field: Field, m: Monster, move: Move, spec: MoveSpec, events: FieldEvent[]) => {
  const burnt = (m.trampled ??= []);
  const aim = sweepAim(move, spec, field.now);
  m.heading = Math.atan2(aim.x - move.from.x, aim.z - move.from.z);
  for (const f of Object.values(field.fighters)) {
    if (burnt.includes(f.id) || !hurtByMove(field, f, m, move) || !inCone({ from: move.from, to: aim }, spec, f)) continue;
    burnt.push(f.id);
    hurtWith(field, f, m, moveRoll(f, m, spec.damage), spec.knockback, events, move.from);
  }
};

const stepMove = (field: Field, m: Monster, move: Move, spec: MoveSpec, events: FieldEvent[]) => {
  if (spec.kind === "barrage") {
    stepBarrage(field, m, move, spec, events);
    return;
  }
  const flyFrom = move.at + windupOf(spec, move);
  const runs = runsAlong(spec.kind);
  if (spec.kind !== "throw") m.moving = false;
  else if (field.now <= flyFrom) move.from = { x: m.x, z: m.z };
  if (spec.kind === "dive") {
    Object.assign(m, diveAt(m.kind, move, flyFrom + spec.flightMs - field.now));
  } else if (runs && field.now >= flyFrom) {
    const was = { x: m.x, z: m.z };
    const t = Math.min(1, (field.now - flyFrom) / spec.flightMs);
    m.x = move.from.x + (move.to.x - move.from.x) * t;
    m.z = move.from.z + (move.to.z - move.from.z) * t;
    if (spec.kind === "charge") trample(field, m, was, move, spec, events);
  }
  if (spec.kind === "ribbon" && field.now >= flyFrom) {
    const was = spot2(m);
    flyTo(m, ribbonAt(spec, move, field.map, Math.min(1, (field.now - flyFrom) / spec.flightMs)));
    trample(field, m, was, move, spec, events);
  }
  if (spec.kind === "coil") flyTo(m, coilAt(spec, move, field.map, Math.min(1, (field.now - move.at) / spec.windupMs)));
  if (spec.kind === "sweep" && field.now >= flyFrom) sweepOver(field, m, move, spec, events);
  if (spec.kind === "avalanche" && field.now >= flyFrom) rollBoulders(field, m, move, spec, (field.now - flyFrom) / spec.flightMs, events);
  if (field.now < flyFrom + spec.flightMs) return;
  if (spec.kind === "avalanche" || spec.kind === "sweep") {
    m.trampled = [];
    restAfterMove(field, m, spec.gapMs);
    return;
  }
  if (spec.kind === "ribbon") {
    // Tangled on its lantern: it can't move or strike, so this is the time to hit it.
    m.trampled = [];
    Object.assign(m, inBounds(m, field.map));
    restAfterMove(field, m, spec.gapMs);
    m.dazedUntil = field.now + (spec.recoverMs ?? 0);
    m.stunUntil = Math.max(m.stunUntil, m.dazedUntil);
    return;
  }
  if (spec.kind === "coil") {
    Object.assign(m, inBounds(m, field.map));
    restAfterMove(field, m, spec.gapMs);
    events.push({ kind: "landed", monster: m.id, move: spec.kind, x: move.to.x, z: move.to.z, radius: spec.radius });
    for (const f of Object.values(field.fighters)) {
      const off = Math.hypot(f.x - move.to.x, f.z - move.to.z);
      if (off < (spec.inner ?? 0) || off > spec.radius || !hurtByMove(field, f, m, move)) continue;
      hurtWith(field, f, m, moveRoll(f, m, spec.damage), spec.knockback, events, move.to);
    }
    return;
  }
  if (spec.kind === "breath") {
    restAfterMove(field, m, spec.gapMs);
    events.push({ kind: "landed", monster: m.id, move: spec.kind, x: move.to.x, z: move.to.z, radius: spec.reach });
    for (const f of Object.values(field.fighters)) {
      if (!hurtByMove(field, f, m, move) || !onItsGround(field, m, f) || !inCone(move, spec, f)) continue;
      hurtWith(field, f, m, moveRoll(f, m, spec.damage), spec.knockback, events, move.from);
      if (spec.chillMs !== undefined && !f.dead) f.chilledUntil = field.now + spec.chillMs;
    }
    return;
  }
  if (spec.kind === "star") {
    const sent = { from: spot2(move.from), to: spot2(move.to) };
    const volley = (move.step ?? 0) + 1;
    if (volley < (spec.volleys ?? 1)) aimStar(field, m, Math.atan2(sent.to.x - sent.from.x, sent.to.z - sent.from.z) + Math.PI / (spec.rays?.count ?? 1), volley);
    else restAfterMove(field, m, spec.gapMs);
    const hit = new Set<string>();
    for (const mark of starMarks(spec, sent, field.map)) ringLands(field, m, spec, mark, hit, events);
    return;
  }
  if (spec.kind === "fan") {
    restAfterMove(field, m, spec.gapMs);
    const hit = new Set<string>();
    // From the spots as phones are sent them, as the star's: near an edge a rounded ring can fall off the map.
    for (const mark of fanMarks(spec, { from: spot2(move.from), to: spot2(move.to) }, field.map)) ringLands(field, m, spec, mark, hit, events);
    return;
  }
  if (spec.kind === "cross") {
    restAfterMove(field, m, spec.gapMs);
    events.push({ kind: "landed", monster: m.id, move: spec.kind, x: move.to.x, z: move.to.z, radius: spec.arm ?? spec.radius });
    for (const f of Object.values(field.fighters)) {
      if (!hurtByMove(field, f, m, move) || !crossLanes(spec, move).some((cut) => toSegment(f, cut.from, cut.to) <= spec.radius)) continue;
      hurtWith(field, f, m, moveRoll(f, m, spec.damage), spec.knockback, events, move.to);
    }
    return;
  }
  if (spec.kind === "screech") {
    lightsOut(field, m, events);
    return;
  }
  restAfterMove(field, m, spec.gapMs);
  // Which bite of a burst landed (the bat's), so older phones can be sent the first, which they draw.
  events.push({ kind: "landed", monster: m.id, move: spec.kind, x: move.to.x, z: move.to.z, radius: spec.radius, ...(move.step ? { step: move.step } : {}) });
  // The hawk touches down at the far end of its strafe.
  if (spec === flightOf(m.kind) && spec.kind === "charge") landFlier(field, m, spec);
  if (spec.kind === "charge") {
    m.trampled = [];
    // A chain's next charge, aimed again at whoever it chases, straight after with its own short wind-up.
    const step = (move.step ?? 0) + 1;
    const target = m.chasing ? field.fighters[m.chasing] : undefined;
    if (spec.chain && step < spec.chain.count && target && !target.dead && fightsWith(target, m)) {
      startMove(field, m, spec, target, step);
      return;
    }
    // A roll stopped short by a wall turns off it and rolls on for what is left, once (the boulder bug).
    if (spec.bounce && step === 1 && bounceOff(field, m, move, spec)) return;
    // Rolled out, a boulder bug lies on its back: it touches nobody, as if dazed.
    // A longer daze it already had (a Stunning Charge's) is kept, as `daze` keeps it (CodeRabbit on #938).
    if (spec.bounce) m.dazedUntil = Math.max(m.dazedUntil ?? 0, field.now + (spec.recoverMs ?? 0));
    // A Charge's daze landed during the move outlasts the recovery (CodeRabbit on #895).
    m.stunUntil = Math.max(m.stunUntil, field.now + (spec.recoverMs ?? 0));
    return;
  }
  // The bat's burst: its next bite straight after, at where whoever it chases stands now, while they're in reach.
  const step = (move.step ?? 0) + 1;
  const chased = field.fighters[move.chases ?? ""];
  const bitesOn = spec.kind === "dive" && spec.chain !== undefined && step < spec.chain.count && chased !== undefined && !chased.dead && fightsWith(chased, m) && Math.hypot(chased.x - m.x, chased.z - m.z) <= spec.reach;
  if (spec.kind === "dive" && !bitesOn) landFlier(field, m, spec);
  // The wisp slips away after the ember lands. The regular blink step respects pins, stuns and walls.
  if (m.kind === "cave-wisp") m.nextBlinkAt = field.now;
  // Down off the roof where the Crystal Spider dropped.
  if (spec.kind === "drop") m.aloftSince = null;
  // A mole comes up where it lands and stays up, dizzy: the time it can be hit.
  const digs = MONSTERS[m.kind].digs;
  if (digs) {
    m.dazedUntil = Math.max(m.dazedUntil ?? 0, field.now + digs.upMs);
    m.stunUntil = Math.max(m.stunUntil, m.dazedUntil);
  }
  // Stuck after its snap (the crystal crab): it can't walk or turn, so whoever gets behind it is past its shell.
  if (spec.recoverMs !== undefined) m.stunUntil = Math.max(m.stunUntil, field.now + spec.recoverMs);
  // The Runaway Engine's coal lands on nobody east of its barrier, wherever it lands (CodeRabbit on #985).
  const concourse = MONSTERS[m.kind].engine ? PLAINS[field.map].engine?.concourse : undefined;
  for (const f of Object.values(field.fighters)) {
    // A burst is one attack in three bites: the guard its last bite left (in the step this bite began) doesn't stop the next.
    const burst = spec.chain !== undefined && spec.kind === "dive";
    if (!hurtByMove(field, f, m, move, burst && burstGuard(field, f, m)) || (spec.kind === "leap" && !onItsGround(field, m, f)) || !inMoveMark(move, spec.radius, f) || (concourse && inBox(concourse, f))) continue;
    const taken = hurtWith(field, f, m, moveRoll(f, m, spec.damage), spec.knockback, events, m, m.heading, burst ? m.id : undefined);
    if (spec.drains !== undefined) drainFrom(field, m, f, taken, spec.drains);
    // A web (the spiderling's, the Crystal Spider's) slows whoever it catches, as the Great Yeti's breath does.
    if (spec.chillMs !== undefined && !f.dead) {
      const fringe = plainKind(m.kind) === "lamp-moth" && !inMoveMark(move, MOTH_DUST_CORE, f);
      f.chilledUntil = Math.max(f.chilledUntil ?? 0, field.now + (fringe ? 1000 : spec.chillMs));
    }
  }
  if (spec.snaps !== undefined && m.post) springTo(m, m.post.x - m.x, m.post.z - m.z, Math.min(spec.snaps, Math.hypot(m.post.x - m.x, m.post.z - m.z)));
  if (!bitesOn) return;
  if (chased.dead) {
    landFlier(field, m, spec);
    return;
  }
  startMove(field, m, spec, chased, step);
  if (m.move) m.move.chases = chased.id;
};

/**
 * The Crystal Spider's screech is over: every lit crystal goes dark, everyone on the map has their own light dimmed,
 * the crystals may dazzle it again, and it climbs its thread to the roof. It drops `roofMs` later (`dropFromRoof`).
 */
const lightsOut = (field: Field, m: Monster, events: FieldEvent[]) => {
  const spec = MONSTERS[m.kind].lightsOut;
  m.move = null;
  if (!spec) return;
  events.push({ kind: "landed", monster: m.id, move: "screech", x: m.x, z: m.z, radius: 0 });
  delete field.lit;
  for (const f of Object.values(field.fighters)) if (!f.dead) f.dimmedUntil = field.now + spec.dimMs;
  m.dazzledBy = [];
  m.aloftSince = field.now;
  m.nextMoveAt = notHushed(m, field.now + spec.roofMs);
};

/**
 * On the roof, the Crystal Spider waits `roofMs`, then drops on whoever it chases (the nearest it fights, if they are
 * gone): it crosses the roof to above them, and `drop` winds up over a ring where they stand. With nobody to drop on it
 * comes down where it is.
 */
const dropFromRoof = (field: Field, m: Monster, spec: LightsOutSpec) => {
  m.moving = false;
  if (field.now < (m.nextMoveAt ?? 0)) return;
  const fights = (f: Fighter | undefined): f is Fighter => f !== undefined && !f.dead && !f.away && !isSafe(f, field.now) && fightsWith(f, m);
  const chased = m.chasing ? field.fighters[m.chasing] : undefined;
  const nearest = Object.values(field.fighters).filter(fights).sort((a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z))[0];
  const target = fights(chased) ? chased : nearest;
  if (!target) {
    m.aloftSince = null;
    restAfterMove(field, m, spec.drop.gapMs);
    return;
  }
  const to = inBounds(inKeep(standingGroundOf(field, m), target), field.map);
  m.x = to.x;
  m.z = to.z;
  m.move = { kind: "drop", at: field.now, from: to, to };
};

/**
 * How far along a straight line from `from` (heading `dx`, `dz`, a unit vector) you get before a tree trunk stops
 * you, up to `reach`: a lunge stops at the first trunk in its way rather than running through it (CodeRabbit on #787).
 */
const TRUNK_EDGE = 1e-6;

export const reachPastTrees = (from: Spot, dx: number, dz: number, reach: number, map: PlainsMap) => {
  let clear = reach;
  for (const tree of solidsOf(map)) {
    const cx = tree.x - from.x;
    const cz = tree.z - from.z;
    const along = cx * dx + cz * dz;
    const gap = along * along - (cx * cx + cz * cz - TREE_TRUNK * TREE_TRUNK);
    if (along <= 0 || gap < 0) continue;
    const enters = along - Math.sqrt(gap);
    const onEdge = cx * cx + cz * cz >= (TREE_TRUNK - TRUNK_EDGE) * (TREE_TRUNK - TRUNK_EDGE);
    if (enters >= 0 || onEdge) clear = Math.min(clear, Math.max(0, enters));
  }
  return clear;
};

const reachInMap = (from: Spot, dx: number, dz: number, reach: number, map: PlainsMap) => reachInBox(from, dx, dz, reach, edgesOf(map));

const reachInBox = (from: Spot, dx: number, dz: number, reach: number, { minX, maxX, minZ, maxZ }: MapBox) => {
  const toWall = (at: number, step: number, low: number, high: number) => (step > 0 ? (high - at) / step : step < 0 ? (low - at) / step : Infinity);
  return Math.max(0, Math.min(reach, toWall(from.x, dx, minX, maxX), toWall(from.z, dz, minZ, maxZ)));
};

/** The ground a boss won't leave, on a map that gives it some. */
const keepOf = (field: Field, m: Monster) => (isBossKind(m.kind) ? PLAINS[field.map].boss?.keep : undefined);
const standingGroundOf = (field: Field, m: Monster): MapBox | undefined => {
  const keep = keepOf(field, m);
  const { doorGap, door } = PLAINS[field.map].boss ?? {};
  if (!keep || doorGap === undefined) return keep;
  const edges = edgesOf(field.map);
  const gapAt = (side: GateSide, shortOfEdge: boolean) => (door === undefined ? shortOfEdge : door === side) ? doorGap : 0;
  return {
    minX: keep.minX + gapAt("W", keep.minX > edges.minX),
    maxX: keep.maxX - gapAt("E", keep.maxX < edges.maxX),
    minZ: keep.minZ + gapAt("N", keep.minZ > edges.minZ),
    maxZ: keep.maxZ - gapAt("S", keep.maxZ < edges.maxZ),
  };
};
const hallOf = (field: Field, m: Monster) => (isBossKind(m.kind) ? PLAINS[field.map].boss?.hall : undefined) ?? keepOf(field, m);
const inKeep = (keep: MapBox | undefined, to: Spot): Spot => (keep ? clampToBox(keep, to) : to);
/**
 * Whether `p` is on the ground a boss keeps to (anywhere, for any other monster). Its far-reaching moves, the breath and
 * the avalanche, start only at someone there and hurt nobody off it, and its leap starts only at someone there, so The
 * Mountains 3's pass stays clear of the Great Yeti on its shelf (Fable on #955). A throw still lands on someone outside,
 * in range (the Golem King's, #947), and the stomp round where it stands still hits whoever is next to it, so nobody
 * fights it from just off its ground unhurt.
 */
const startsOnItsGround = (kind: MoveKind) => kind === "breath" || kind === "avalanche" || kind === "leap";
const onItsGround = (field: Field, m: Monster, p: Spot) => {
  const keep = hallOf(field, m);
  return !keep || (p.x >= keep.minX && p.x <= keep.maxX && p.z >= keep.minZ && p.z <= keep.maxZ);
};
/** Out of reach of a monster on a string (the stray kite), even at the end of it. */
const beyondString = (m: Monster, target: Spot) => {
  const { tether, move } = MONSTERS[m.kind];
  return tether !== undefined && m.post !== undefined && Math.hypot(target.x - m.post.x, target.z - m.post.z) > tether + (move?.radius ?? 0);
};
/** The nearest its string lets it get to `to`. */
const onString = (m: Monster, to: Spot): Spot => {
  const { tether } = MONSTERS[m.kind];
  if (tether === undefined || !m.post) return to;
  const far = Math.hypot(to.x - m.post.x, to.z - m.post.z);
  return far <= tether ? to : { x: m.post.x + ((to.x - m.post.x) * tether) / far, z: m.post.z + ((to.z - m.post.z) * tether) / far };
};
/** Holds it to its string, whatever took it past the end: a knock, or the way round a tree. */
const holdString = (field: Field, m: Monster) => {
  const held = onString(m, m);
  if (held !== m) Object.assign(m, MONSTERS[m.kind].climbs ? held : inBounds(held, field.map));
};
/** How far it can go from where it is, heading `ux`, `uz`, before its string pulls tight. */
const stringLeft = (m: Monster, ux: number, uz: number) => {
  const { tether } = MONSTERS[m.kind];
  if (tether === undefined || !m.post) return Infinity;
  const [x, z] = [m.x - m.post.x, m.z - m.post.z];
  const along = x * ux + z * uz;
  return Math.max(0, -along + Math.sqrt(Math.max(0, along * along - (x * x + z * z) + tether * tether)));
};
/** Whoever it chases has gone out of its reach: too far off, or off the ground or the string it keeps to. */
const hasLeft = (field: Field, m: Monster, target: Spot, distance: number) => {
  const kept = inKeep(hallOf(field, m), target);
  return distance > GIVE_UP_DISTANCE || kept.x !== target.x || kept.z !== target.z || beyondString(m, target);
};

/** How far a lane from `from` heading `dx`, `dz` (a unit vector) gets before an edge, a trunk or a block stops it. */
const laneReach = (field: Field, m: Monster, from: Spot, dx: number, dz: number, reach: number) =>
  Math.min(reachInBox(from, dx, dz, reach, standingGroundOf(field, m) ?? edgesOf(field.map)), reachPastTrees(from, dx, dz, reach, field.map), reachPastBlocks(PLAINS[field.map].layout, from, dx, dz, reach));

/** How much shorter than its full reach a roll may stop and still count as having rolled it out. */
const BOUNCE_SLACK = 0.5;

/**
 * The boulder bug's bounce: when its roll stopped more than BOUNCE_SLACK short, it turns off what stopped it (across,
 * along, or straight back, whichever leaves it the most room) and rolls on for what is left, with no wind-up. False
 * when it rolled its whole way, or there is no room to roll on.
 */
const bounceOff = (field: Field, m: Monster, move: Move, spec: MoveSpec) => {
  const dx = move.to.x - move.from.x;
  const dz = move.to.z - move.from.z;
  const went = Math.hypot(dx, dz);
  const left = spec.reach - went;
  if (went < 1e-6 || left <= BOUNCE_SLACK) return false;
  const ux = dx / went;
  const uz = dz / went;
  const ways = [
    { x: -ux, z: uz },
    { x: ux, z: -uz },
    { x: -ux, z: -uz },
  ].map((way) => ({ ...way, room: laneReach(field, m, m, way.x, way.z, left) }));
  const best = ways.reduce((a, b) => (b.room > a.room + 1e-6 ? b : a));
  if (best.room <= BOUNCE_SLACK) return false;
  m.heading = Math.atan2(best.x, best.z);
  m.move = { kind: spec.kind, at: field.now - spec.windupMs, from: { x: m.x, z: m.z }, to: inBounds({ x: m.x + best.x * best.room, z: m.z + best.z * best.room }, field.map), step: 2 };
  m.trampled = [];
  return true;
};

/** Starts a move at whoever it chases: a lunge runs `reach` units their way (short of any trunk or block), a throw lands where they stand. */
const STAR_AIM = 2.5;
const aimStar = (field: Field, m: Monster, heading: number, step: number) => {
  const from = spot2(m);
  m.heading = heading;
  m.move = { kind: "star", at: field.now, from, to: spot2({ x: from.x + Math.sin(heading) * STAR_AIM, z: from.z + Math.cos(heading) * STAR_AIM }), ...(step > 0 ? { step } : {}) };
  m.moving = false;
};

const startMove = (field: Field, m: Monster, spec: MoveSpec, target: Spot & { id?: string }, step = 0) => {
  // The wisp reads a stride once. Its marked spark never tracks the walker after wind-up begins.
  const walker = m.kind === "cave-wisp" && target.id ? field.fighters[target.id] : undefined;
  // Along the way they last stepped, not the way they face: lock-on turns a strafing fighter to face what they fight.
  if (walker?.walking && walker.strideHeading !== undefined) {
    const lead = { x: walker.x + 0.9 * Math.sin(walker.strideHeading), z: walker.z + 0.9 * Math.cos(walker.strideHeading) };
    if (Math.hypot(lead.x - m.x, lead.z - m.z) <= spec.reach && clearWay(PLAINS[field.map].layout, walker, lead)) target = lead;
  }
  const dx = target.x - m.x;
  const dz = target.z - m.z;
  if (spec.kind === "ribbon" || spec.kind === "coil") {
    m.heading = Math.atan2(dx, dz);
    m.move = { kind: spec.kind, at: field.now, from: spot2(m), to: spec.kind === "ribbon" ? lanternEnd(spec, m, target, field.map) : coilMiddle(spec, target, field.map) };
    m.moving = false;
    m.trampled = [];
    return;
  }
  if (spec.kind === "star") {
    aimStar(field, m, Math.hypot(dx, dz) > 1e-6 ? Math.atan2(dx, dz) : m.heading, step);
    return;
  }
  const distance = Math.hypot(dx, dz) || 1;
  if (!spec.weave) m.heading = Math.atan2(dx, dz);
  const runs = markShape(spec.kind) === "lane";
  const keep = standingGroundOf(field, m);
  const ux = dx / distance;
  const uz = dz / distance;
  const lane = spec.past === undefined ? spec.reach : Math.min(spec.reach, distance + spec.past);
  const reach = runs ? Math.min(stringLeft(m, ux, uz), reachInBox(m, ux, uz, lane, keep ?? edgesOf(field.map)), reachPastTrees(m, ux, uz, spec.reach, field.map), reachPastBlocks(PLAINS[field.map].layout, m, ux, uz, spec.reach)) : 0;
  const to = spec.kind === "breath" || spec.kind === "sweep" ? { x: m.x + (dx / distance) * spec.reach, z: m.z + (dz / distance) * spec.reach } : runs ? inBounds({ x: m.x + (dx / distance) * reach, z: m.z + (dz / distance) * reach }, field.map) : inBounds(spec.kind === "burrow" || spec.kind === "leap" ? inKeep(keep, target) : { x: target.x, z: target.z }, field.map);
  m.move = { kind: spec.kind, at: field.now, from: { x: m.x, z: m.z }, to, ...(step > 0 ? { step } : {}), ...((spec.kind === "barrage" || MONSTERS[m.kind].pack !== undefined) && target.id !== undefined ? { chases: target.id } : {}), ...(flightOf(m.kind) === spec ? { flyers: true as const } : {}) };
  m.moving = false;
  if (spec.kind === "charge" || spec.kind === "sweep") m.trampled = [];
};

export const TAKEOFF_MS = 400;
/** How high the roof is: where the Crystal Spider hangs from its thread, and spiderlings come down from. */
export const ROOF_HIGH = 4;
/** How long the Crystal Spider takes to climb its thread to the roof after its screech. */
const CLIMB_MS = 600;
/**
 * How high the Crystal Spider hangs: climbing to the roof after its screech and up there till its drop, then lowering a
 * little over its ring as the drop winds up, and falling as it lands.
 */
const roofHeight = (m: Pick<Monster, "aloftSince" | "move">, spec: LightsOutSpec, now: number) => {
  if (m.move?.kind === "drop") {
    const lowered = Math.max(0, Math.min(1, (now - m.move.at) / spec.drop.windupMs));
    const fallen = Math.max(0, Math.min(1, (now - m.move.at - spec.drop.windupMs) / spec.drop.flightMs));
    return ROOF_HIGH * (1 - 0.3 * lowered) * (1 - fallen * fallen);
  }
  if (m.aloftSince === undefined || m.aloftSince === null) return 0;
  return ROOF_HIGH * Math.max(0, Math.min(1, (now - m.aloftSince) / CLIMB_MS));
};
/** How long a bird takes to get off the ground and fly out to `orbit` from whoever it circles. */
export const climbMs = (kind: MonsterKind, orbit: number) => TAKEOFF_MS + (orbit / MONSTERS[kind].chaseSpeed) * 1000;
export const ORBIT_RADIUS = 2.4;
const ORBIT_LEAD = 0.8;

/** A War Cry still holds this monster on its Warrior: it doesn't give up the chase however far they get. */
const tauntHolds = (field: Field, m: Monster) => m.taunt !== undefined && field.now < m.taunt.until && field.fighters[m.taunt.fighter]?.dead === false && m.chasing === m.taunt.fighter;

/** A flier's move (the hawk, the bat, the eagle, the vulture): the one it circles and attacks with, high in the air. */
export const flightOf = (kind: MonsterKind): MoveSpec | undefined => {
  const spec = MONSTERS[kind].move;
  return spec !== undefined && (spec.kind === "dive" || spec.high !== undefined) ? spec : undefined;
};

/** How high a flier circles: its own `high`, else HAWK_HIGH; 0 for anything that doesn't fly. */
export const flyHigh = (kind: MonsterKind) => {
  const spec = flightOf(kind);
  return spec ? (spec.high ?? HAWK_HIGH) : 0;
};

/** How low a hawk skims on its strafing pass. */
export const STRAFE_SKIM = 0.4;
/** How high a bat hops up between the bites of its burst. */
const NIP_HOP = 0.6;
const share01 = (n: number) => Math.max(0, Math.min(1, n));

export const hawkHeight = (m: Pick<Monster, "kind" | "aloftSince" | "move">, now: number) => {
  const lightsOut = MONSTERS[m.kind].lightsOut;
  if (lightsOut) return roofHeight(m, lightsOut, now);
  const flight = flightOf(m.kind);
  if (!flight) return 0;
  const high = flight.high ?? HAWK_HIGH;
  // The move's own spec: a room from before 19 Dec still sends the hawk's and the vulture's old dive (DIVES_BEFORE).
  const spec = m.move ? moveSpecFor(m.kind, m.move) : undefined;
  if (m.move && spec) {
    const wound = share01((now - m.move.at) / windupOf(spec, m.move));
    const flown = share01((now - m.move.at - windupOf(spec, m.move)) / spec.flightMs);
    // A strafe: it sinks to skimming height as it winds up, skims through and touches down at the far end.
    if (spec.kind === "charge") return flown > 0 ? STRAFE_SKIM * (1 - flown ** 4) : high - (high - STRAFE_SKIM) * wound * wound;
    // Bones: it holds its height until it lets the last go, then glides down after it.
    if (spec.kind === "barrage" && spec.shots) return high * (1 - share01((now - shotAt(spec, m.move, spec.shots.count - 1)) / spec.flightMs)) ** 2;
    // The bat's later bites: a little hop up off the last one, and down again.
    if (spec.weave && (m.move.step ?? 0) > 0) return flown > 0 ? NIP_HOP * (1 - flown) ** 3 : NIP_HOP * share01(wound * 2);
    // A bat folds low early and skims in. A vulture settles gradually while braking.
    if (spec.weave) return high * (1 - flown) ** 3;
    if (spec.glide) return high * (1 - flown) ** 2;
    // A stoop holds its height, then drops: steep at the end rather than a straight glide down.
    return high * (1 - (spec.stoop ? flown * flown * flown : flown));
  }
  if (m.aloftSince === undefined || m.aloftSince === null) return 0;
  return high * Math.max(0, Math.min(1, (now - m.aloftSince) / TAKEOFF_MS));
};

const land = (m: Monster) => {
  m.aloftSince = null;
  m.moving = false;
};

/** Lands, unless it is over a block: then it stays up, and `flies` brings it down at the nearest open ground. */
const setDown = (field: Field, m: Monster) => {
  if (!isBlocked(PLAINS[field.map].layout, m)) land(m);
};

// Even a full reversal takes ten room steps. Use the shortest arc across ±π.
const batHeading = (m: Monster, to: Spot, dt: number) => {
  const diff = headingTo(m, to, m.heading) - m.heading;
  const limit = 2 * Math.PI * dt;
  const next = m.heading + clamp(Math.atan2(Math.sin(diff), Math.cos(diff)), -limit, limit);
  return Math.atan2(Math.sin(next), Math.cos(next));
};

/** How far short of its prey a strafe may be stopped: prey pressed to a cliff stands on its border, where rounding ends the line a hair early. */
const LANE_SLACK = 1e-6;
/** Whether a strafe from one spot gets as far as another: to the very edge of every block, which `clearWay` lets a sight line graze. */
const laneOpen = (map: PlainsMap, from: Spot, to: Spot) => {
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  return length < 1e-6 || reachPastBlocks(PLAINS[map].layout, from, (to.x - from.x) / length, (to.z - from.z) / length, length) >= length - LANE_SLACK;
};

const flies = (field: Field, m: Monster, spec: MoveSpec, target: Fighter | undefined, dt: number) => {
  const now = field.now;
  if (m.lowUntil !== undefined && now < m.lowUntil) {
    slide(m, dt, field.map);
    m.moving = false;
    return true;
  }
  delete m.lowUntil;
  const aloft = m.aloftSince !== undefined && m.aloftSince !== null;
  if (!m.chasing || !target || target.dead) {
    if (!aloft) return false;
    if (isBlocked(PLAINS[field.map].layout, m)) {
      // Over a block: on to the nearest open ground before it lands.
      m.moving = true;
      moveToward(m, inBounds(m, field.map), MONSTERS[m.kind].chaseSpeed * dt, field.map, true);
      return true;
    }
    land(m);
    return true;
  }
  if (!aloft) {
    // A pinned hawk stays on the ground it was pinned to.
    if (spawning(field, m) || pinned(m, now)) return false;
    m.aloftSince = now;
    if ((m.nextMoveAt ?? 0) <= now) m.nextMoveAt = notHushed(m, now + gapAfter(spec.gapMs, m.id, now) - (spec.lowMs ?? 0));
    // A bird with its own wide orbit (the eagle) climbs back out to it before it dives again, so its dive always
    // comes from far off, not from where it landed (CodeRabbit on #877).
    if (spec.orbit !== undefined) m.nextMoveAt = Math.max(m.nextMoveAt ?? 0, now + climbMs(m.kind, spec.orbit));
    m.push = null;
    m.moving = false;
    return true;
  }
  if (now - (m.aloftSince ?? now) < TAKEOFF_MS || now < m.stunUntil || pinned(m, now)) {
    // Held by a stun or a pin, a bird with its own orbit can't climb out to it, so that time doesn't count towards its
    // next dive: pinned just after take-off, it would otherwise dive from near where it landed (CodeRabbit on #877).
    const held = now - (m.aloftSince ?? now) >= TAKEOFF_MS;
    if (held && spec.orbit !== undefined && (m.nextMoveAt ?? 0) > now) m.nextMoveAt = (m.nextMoveAt ?? 0) + dt * 1000;
    m.moving = false;
    return true;
  }
  const distance = Math.hypot(target.x - m.x, target.z - m.z);
  if (distance > GIVE_UP_DISTANCE && !tauntHolds(field, m)) {
    m.farSince ??= now;
    if (now - m.farSince >= GIVE_UP_MS) {
      stopChasing(m);
      setDown(field, m);
      m.restUntil = now + 1000;
      return true;
    }
  } else m.farSince = null;
  // A strafe (the hawk's) never starts over a block: from inside one it goes nowhere and would land the hawk in it
  // (Fable on #984); nor with a block between it and its prey, which stops it there every time (`hover` brings it round).
  // A dive lands where its target stands, so the eagle and the bat still strike from over one: the
  // eagle circles wide over The Mountains' rock (the plains-flyers check, when this held every flier).
  if (distance <= spec.triggerRange && now >= (m.nextMoveAt ?? 0) && (spec.kind !== "charge" || (!isBlocked(PLAINS[field.map].layout, m) && laneOpen(field.map, m, target)))) {
    startMove(field, m, spec, target);
    if (m.move) m.move.chases = target.id;
    return true;
  }
  circle(field, m, spec, target, dt);
  return true;
};

/** One step of a flier's circle round whoever it chases: its own orbit, pace and way round (`orbitNow`). */
const circle = (field: Field, m: Monster, spec: MoveSpec, target: Spot, dt: number) => {
  const now = field.now;
  // Daniel, 19 Dec 2026 7:18am: "there's like swooping and attacking in a straight line instead of a circle, etc.".
  // Only the eagle circles. The hawk hangs in the air off to one side of you, the vulture glides back and forth over you.
  if (spec.hover !== undefined) {
    hover(field, m, spec.hover, target, MONSTERS[m.kind].chaseSpeed * dt);
    return;
  }
  if (spec.passes !== undefined) {
    glidePast(field, m, spec.passes, target, MONSTERS[m.kind].chaseSpeed * (spec.glide?.pace ?? 1) * dt);
    return;
  }
  const retreating = spec.retreat !== undefined && now - (m.aloftSince ?? now) < TAKEOFF_MS + spec.retreat.ms;
  const speed = MONSTERS[m.kind].chaseSpeed * (retreating && spec.retreat ? spec.retreat.pace : spec.glide?.pace ?? 1);
  const { orbit, turn } = orbitNow(spec, m.id, now);
  // A weaving flier heads for a spot well along its circle (`lead`, in radians), so each leg carries it round whoever
  // it circles rather than only in and out: with the lead a steady orbit uses, the in-and-out took most of each step
  // and a bat's legs went 7 to 10 degrees round (the plains-flyers check on #886).
  const lead = spec.weave ? spec.weave.lead : (ORBIT_LEAD * speed * dt) / orbit;
  const angle = Math.atan2(m.x - target.x, m.z - target.z) + turn * lead;
  m.moving = true;
  const spot = orbitSpot(m, target, angle, orbit, field.map);
  if (spec.weave) {
    const heading = batHeading(m, aroundTrees(m, spot, field.map), dt);
    moveToward(m, { x: m.x + Math.sin(heading), z: m.z + Math.cos(heading) }, speed * dt, field.map, true);
  } else walkRound(m, spot, speed * dt, field.map, true);
};

/**
 * The hawk hangs in the air `off` from whoever it chases, on the side it is on, and keeps there as they move: no
 * circling, only the slow drift a hovering kestrel makes, until it strafes.
 */
const hover = (field: Field, m: Monster, off: number, target: Spot, step: number) => {
  const { layout } = PLAINS[field.map];
  // Rock between them (a Mage has blinked over it, or its prey stepped round a corner): round it, to where it can strafe.
  if (!isBlocked(layout, m) && !laneOpen(field.map, m, target)) {
    m.moving = true;
    walkRound(m, target, step, field.map);
    m.heading = headingTo(m, target, m.heading);
    return;
  }
  const away = Math.hypot(m.x - target.x, m.z - target.z);
  const out = away > 1e-6 ? { x: (m.x - target.x) / away, z: (m.z - target.z) / away } : facing(m.heading);
  const spot = inBounds({ x: target.x + out.x * off, z: target.z + out.z * off }, field.map);
  // All the way out from over a rock: left a hair inside its edge, it would never strafe (`flies`) and hang there for ever.
  m.moving = Math.hypot(spot.x - m.x, spot.z - m.z) > 0.05 || isBlocked(layout, m);
  if (m.moving) walkRound(m, spot, step, field.map, true);
  // It keeps its eye on its prey, whichever way it drifts.
  m.heading = headingTo(m, target, m.heading);
};

/**
 * The vulture glides in long straight passes over whoever it chases, `half` out past them each way along its own line
 * (from its id), turning back at each end: back and forth overhead rather than round and round.
 */
const glidePast = (field: Field, m: Monster, half: number, target: Spot, step: number) => {
  const axis = m.id * 2.4;
  const side = (m.passSide ??= 1);
  const end = inBounds({ x: target.x + Math.sin(axis) * half * side, z: target.z + Math.cos(axis) * half * side }, field.map);
  if (Math.hypot(end.x - m.x, end.z - m.z) < 0.6) m.passSide = side === 1 ? -1 : 1;
  m.moving = true;
  walkRound(m, end, step, field.map, true);
};

/**
 * How far off a flier circles now, and which way round (1 or -1): a steady orbit for most, and for a weaving one (the
 * bat) a zig-zag, turning back every `everyMs` while its distance swings `depth` either side of its orbit. From its id
 * and the time, so it needs nothing stored and every flier weaves out of step with the others.
 */
export const orbitNow = (spec: MoveSpec, id: number, now: number) => {
  if (spec.glide) return { orbit: spec.glide.radius, turn: -1 };
  const orbit = spec.orbit ?? ORBIT_RADIUS;
  if (!spec.weave) return { orbit, turn: 1 };
  const leg = Math.floor(now / spec.weave.everyMs + id * 0.37);
  const phase = (now / spec.weave.everyMs + id * 0.37) * Math.PI;
  return { orbit: orbit + spec.weave.depth * Math.sin(phase), turn: leg % 2 === 0 ? 1 : -1 };
};

/**
 * Where a flier heads on its orbit round `target`: `orbit` off at `angle`, or, when the field's edge clamps that spot
 * back onto the flier (landed on someone in a corner), `orbit` off toward the middle of the field, so it still climbs
 * away before it dives again (CodeRabbit on #877).
 */
const orbitSpot = (m: Monster, target: Spot, angle: number, orbit: number, map: PlainsMap): Spot => {
  const out = { x: target.x + Math.sin(angle) * orbit, z: target.z + Math.cos(angle) * orbit };
  const inside = inMap(out, map);
  if (Math.hypot(inside.x - m.x, inside.z - m.z) > 1e-3) return out;
  const { minX, maxX, minZ, maxZ } = edgesOf(map);
  const middle = { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2 };
  const toMiddle = Math.hypot(middle.x - target.x, middle.z - target.z);
  if (toMiddle < 1e-6) return out;
  return { x: target.x + ((middle.x - target.x) / toMiddle) * orbit, z: target.z + ((middle.z - target.z) / toMiddle) * orbit };
};

/**
 * The move it makes on someone `distance` off, if any: a monster's one move within its range, or, for a boss with
 * several, one picked at random among those it can make from there (`minRange` to `triggerRange`).
 */
const pickMove = (m: Monster, target: Spot, distance: number, now: number, map: PlainsMap): MoveSpec | undefined => {
  const inRange = movesOf(m.kind).filter((spec) => distance <= spec.triggerRange && distance >= (spec.minRange ?? 0));
  // Never a lunge, a charge or a burrow at someone behind a block: it walks round to them instead. A burrow runs
  // under the sand in a straight line, and the phone draws it sliding there: under The Desert 1's oasis or a mesa's
  // corner it would cross water and rock (Fable on #958).
  const can = inRange.filter((spec) => (markShape(spec.kind) !== "lane" && spec.kind !== "burrow" && spec.kind !== "leap") || clearWay(PLAINS[map].layout, m, target));
  if (can.length < 2) return can[0];
  const weights = can.map((spec) => spec.weight ?? 1);
  const roll = hashShare(`pick:${m.id}:${now}`) * weights.reduce((sum, weight) => sum + weight, 0);
  const index = weights.findIndex((_, n) => weights.slice(0, n + 1).reduce((sum, weight) => sum + weight, 0) > roll);
  return can[index < 0 ? can.length - 1 : index];
};

/** How far from its last bone the vulture lands, toward where it let it go. */
const BESIDE_BONE = 0.5;
/** The vulture's last bone is falling: it glides down after it, to land beside it as it lands. */
const settleBy = (field: Field, m: Monster, move: Move, spec: MoveSpec, dt: number) => {
  const last = move.shots?.at(-1);
  if (!last || move.shots?.length !== spec.shots?.count || field.now < m.stunUntil || pinned(m, field.now)) return;
  const from = last.from ?? m;
  const off = Math.hypot(from.x - last.to.x, from.z - last.to.z);
  const beside = off > BESIDE_BONE ? { x: last.to.x + ((from.x - last.to.x) * BESIDE_BONE) / off, z: last.to.z + ((from.z - last.to.z) * BESIDE_BONE) / off } : from;
  const left = Math.max(STEP_MS, last.at + spec.flightMs - field.now);
  const distance = Math.hypot(beside.x - m.x, beside.z - m.z);
  m.moving = distance > 0.05;
  if (m.moving) moveToward(m, inBounds(beside, field.map), (distance * dt * 1000) / left, field.map, true);
};

/** How often a lamp moth's flight jinks to a new angle, and how far off its way it can jink. */
const FLIT_MS = 260;
const FLIT_ANGLE = 0.75;
/** Nearer than this, a monster that veers comes straight on, so it still gets to you. */
const VEERS_FROM = 1.5;
/** `to`, turned `angle` radians round `m`. */
const turned = (m: Spot, to: Spot, angle: number): Spot => {
  const dx = to.x - m.x;
  const dz = to.z - m.z;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return { x: m.x + dx * cos + dz * sin, z: m.z - dx * sin + dz * cos };
};
/**
 * Where a fluttering flier (the lamp moth) heads to get to `to`: off at an angle that jinks every FLIT_MS, so it comes
 * at you in an erratic zig-zag (the bat's is a steady, controlled circle). From its id and the time, so nothing is stored.
 */
const flitToward = (m: Monster, to: Spot, now: number, map: PlainsMap): Spot => {
  const { veers } = MONSTERS[m.kind];
  if (veers && Math.hypot(to.x - m.x, to.z - m.z) > VEERS_FROM && clearWay(PLAINS[map].layout, m, to)) {
    const off = turned(m, to, veers.angle * (Math.floor((now + m.id * 173) / veers.everyMs) % 2 === 0 ? 1 : -1));
    // Only the clear spot just ahead: a far one can lie inside a wall, whose way round led it back where it came from.
    const way = Math.hypot(off.x - m.x, off.z - m.z);
    const ahead = { x: m.x + ((off.x - m.x) * VEERS_FROM) / way, z: m.z + ((off.z - m.z) * VEERS_FROM) / way };
    return clearWay(PLAINS[map].layout, m, ahead) ? ahead : to;
  }
  if (MONSTERS[m.kind].gait !== "flutter") return to;
  // The changing part first: FNV barely moves for a change in the last character alone.
  return turned(m, to, FLIT_ANGLE * (2 * hashShare(`${Math.floor(now / FLIT_MS)}:flit:${m.id}`) - 1));
};

/** The lamp moth's dust: over its wind-up it flutters in to hang right over its mark, there by the time it shakes it down. */
const hoverOver = (field: Field, m: Monster, move: Move, spec: MoveSpec, dt: number) => {
  m.moving = false;
  if (field.now < m.stunUntil || m.push || pinned(m, field.now)) return;
  const left = Math.max(STEP_MS, move.at + spec.windupMs - field.now);
  const distance = Math.hypot(move.to.x - m.x, move.to.z - m.z);
  if (distance < 0.05) return;
  m.moving = true;
  walkRound(m, move.to, (distance * dt * 1000) / left, field.map);
};

const closeIn = (field: Field, m: Monster, target: Fighter | undefined, dt: number) => {
  // A pinned monkey mid-throw stays put too; its coconut flies on (CodeRabbit on #864).
  if (!target || target.dead || field.now < m.stunUntil || m.push || pinned(m, field.now)) {
    m.moving = false;
    return;
  }
  const keep = standingGroundOf(field, m);
  if (MONSTERS[m.kind].rooted) {
    m.moving = false;
    m.heading = headingTo(m, target, m.heading);
    return;
  }
  const away = MONSTERS[m.kind].keepsAway;
  if (away !== undefined) {
    keepAway(field, m, target, away, dt, keep);
    return;
  }
  const to = onString(m, inKeep(keep, target));
  m.moving = Math.hypot(to.x - m.x, to.z - m.z) > TOUCH_RANGE * 0.6;
  if (m.moving) walkRound(m, flitToward(m, to, field.now, field.map), MONSTERS[m.kind].chaseSpeed * gaitPace(m.kind, m.id, field.now) * groundPace(field.map, m) * dt, field.map, MONSTERS[m.kind].climbs === true, keep);
  holdString(field, m);
  // A crystal crab scuttles sideways and keeps its shell to whoever it chases, walking or not.
  if (MONSTERS[m.kind].shell === "front" && Math.hypot(target.x - m.x, target.z - m.z) > 1e-6) m.heading = Math.atan2(target.x - m.x, target.z - m.z);
};

/**
 * Keeps `away` units from whoever it chases (the cave wisp): it backs off when they come closer and drifts in when they
 * go further, always facing them, so it throws from where it hangs.
 */
const keepAway = (field: Field, m: Monster, target: Fighter, away: number, dt: number, keep: MapBox | undefined) => {
  const distance = Math.hypot(m.x - target.x, m.z - target.z);
  const out = distance > 1e-6 ? { x: (m.x - target.x) / distance, z: (m.z - target.z) / distance } : facing(m.heading);
  const to = inBounds(inKeep(keep, { x: target.x + out.x * away, z: target.z + out.z * away }), field.map);
  m.moving = Math.abs(distance - away) > KEEP_AWAY_SLACK && Math.hypot(to.x - m.x, to.z - m.z) > KEEP_AWAY_SLACK;
  if (m.moving) walkRound(m, to, MONSTERS[m.kind].chaseSpeed * gaitPace(m.kind, m.id, field.now) * groundPace(field.map, m) * dt, field.map, false, keep);
  if (distance > 1e-6) m.heading = Math.atan2(target.x - m.x, target.z - m.z);
};
const KEEP_AWAY_SLACK = 0.5;

/** How far round a lit crystal or a lamp a monster drawn to light drifts, and how far off it sees one. */
const LAMP_HOVER = 2;
const LAMP_SEEN = 10;
/** How far round a lamp a lamp moth goes each leg of its loop (clockwise, seen from above): seven legs a loop. */
export const LAMP_LOOP_STEP = (2 * Math.PI) / 7;
/** The lit crystal (`crystal`) or the lamp nearest `m`, within LAMP_SEEN. */
const lightNear = (field: Field, m: Monster) => {
  const spec = PLAINS[field.map];
  const lit = (spec.cave?.crystals ?? []).filter((crystal) => (field.lit?.[crystal.id] ?? 0) > field.now).map((crystal) => ({ x: crystal.x, z: crystal.z, crystal: true }));
  const lamps = (spec.lamps ?? []).map((lamp) => ({ x: lamp.x, z: lamp.z, crystal: false }));
  return [...lit, ...lamps]
    .filter((light) => Math.hypot(light.x - m.x, light.z - m.z) <= LAMP_SEEN)
    .sort((a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z))[0];
};

/**
 * Blinks out and appears `reach` units off (the cave wisp), every `gapMs`: the way it goes is picked from the hash of
 * its id and the time, so the room's random draws are left as they were. Never through rock, nor into a tree or a
 * crystal. True when it blinked now.
 */
const BLINK_TRIES = 8;
const blink = (field: Field, m: Monster, spec: NonNullable<MonsterSpec["blinks"]>) => {
  m.nextBlinkAt ??= m.bornAt + SPAWN_MS + gapAfter(spec.gapMs, m.id, m.bornAt);
  if (field.now < m.nextBlinkAt || m.move) return false;
  m.nextBlinkAt = field.now + gapAfter(spec.gapMs, m.id, field.now);
  const turn = hashShare(`blink:${m.id}:${field.now}`) * 2 * Math.PI;
  for (let n = 0; n < BLINK_TRIES; n++) {
    const angle = turn + (n * 2 * Math.PI) / BLINK_TRIES;
    const to = inBounds(inKeep(standingGroundOf(field, m), { x: m.x + Math.sin(angle) * spec.reach, z: m.z + Math.cos(angle) * spec.reach }), field.map);
    if (Math.hypot(to.x - m.x, to.z - m.z) < spec.reach / 2 || !clearWay(PLAINS[field.map].layout, m, to)) continue;
    if (Object.values(field.fighters).some((f) => !f.dead && Math.hypot(to.x - f.x, to.z - f.z) <= TOUCH_RANGE + TOUCH_SLACK)) continue;
    m.x = to.x;
    m.z = to.z;
    m.blinkAt = field.now;
    m.wanderTo = null;
    return true;
  }
  return false;
};

/**
 * A monster that hunts (the mole, the pale newt) goes after the nearest fighter within `hunts` of it without being hit
 * first; a blind one only while it is in the dark. True when it has someone to chase now.
 */
const DUNGEON_HUNTS = 60;
const hunt = (field: Field, m: Monster) => {
  const spec = MONSTERS[m.kind];
  const reach = field.dungeon ? DUNGEON_HUNTS : spec.hunts;
  if (reach === undefined || m.lost !== undefined) return false;
  if (spec.blind && inCrystalLight(field, m)) return false;
  let found: Fighter | undefined;
  let best = reach;
  const taken = field.dungeon && !spec.rooted ? new Set(field.monsters.map((other) => other.chasing)) : null;
  for (const f of Object.values(field.fighters)) {
    if (taken?.has(f.id)) continue;
    if (f.dead || f.away || veiled(f, field.now) || isSafe(f, field.now) || !fightsWith(f, m)) continue;
    const distance = Math.hypot(f.x - m.x, f.z - m.z);
    if (distance > best) continue;
    best = distance;
    found = f;
  }
  if (!found) return false;
  m.chasing = found.id;
  m.hunting = true;
  m.farSince = null;
  m.wanderTo = null;
  return true;
};

/** How fast a drain eel slides back to its grate, under the floor. */
const DRAIN_SLIDE = WALK_SPEED * 0.8;
/** How close to its grate a drain eel is home. */
const DRAIN_HOME = 0.05;

/**
 * A drain eel (docs/plains/plans/metro.md, "Monsters"): it waits in its grate, where nothing can hit it, and lunges at
 * the nearest fighter within its move's reach. After its 2 s on the floor (`digs.upMs`) it slides back under to its
 * grate. It never wanders or chases.
 */
const DRAIN_OUT_MS = 300;
/**
 * A drain eel off its grate, past its 2 s, is still on the floor: pinned there by a Pinning Shot, stunned, or sliding
 * home. It stays down (`dazedUntil`, so `buried` is false) and can be hit, and phones draw it lying there, not as its eyes
 * over water on bare tiles (Fable on #975). Only once it is back at its grate does it go under. A lunge under way is left
 * alone: it surfaces when it lands (`digs.upMs`).
 */
const outOfItsGrate = (field: Field, m: Monster) => {
  const home = m.drain === undefined ? undefined : PLAINS[field.map].drains?.[m.drain];
  if (!home || m.move || Math.hypot(home.x - m.x, home.z - m.z) <= DRAIN_HOME) return;
  m.dazedUntil = Math.max(m.dazedUntil ?? 0, field.now + DRAIN_OUT_MS);
};
const lurk = (field: Field, m: Monster, dt: number) => {
  const home = m.drain === undefined ? undefined : PLAINS[field.map].drains?.[m.drain];
  const move = MONSTERS[m.kind].move;
  if (m.chasing !== null) stopChasing(m);
  if (!home || !move) {
    m.moving = false;
    return;
  }
  if (Math.hypot(home.x - m.x, home.z - m.z) > DRAIN_HOME) {
    m.moving = true;
    if (walkRound(m, home, DRAIN_SLIDE * dt, field.map)) m.moving = false;
    return;
  }
  // Back in: exactly on its grate, where phones draw its eyes.
  m.x = home.x;
  m.z = home.z;
  m.moving = false;
  if (field.now < (m.nextMoveAt ?? 0)) return;
  let target: Fighter | undefined;
  let best = move.triggerRange;
  for (const f of Object.values(field.fighters)) {
    if (f.dead || f.away || veiled(f, field.now) || isSafe(f, field.now) || !fightsWith(f, m)) continue;
    const distance = Math.hypot(f.x - m.x, f.z - m.z);
    if (distance > best) continue;
    best = distance;
    target = f;
  }
  const picked = target ? pickMove(m, target, best, field.now, field.map) : undefined;
  if (target && picked) startMove(field, m, picked, target);
};

const moveMonster = (field: Field, m: Monster, dt: number, events: FieldEvent[]) => {
  const spec = MONSTERS[m.kind];
  if (m.sealed) return;
  // A pin that has run out is forgotten, so phones stop being sent it.
  if (m.pinnedUntil !== undefined && field.now >= m.pinnedUntil) {
    delete m.pinnedUntil;
    delete m.pinnedAt;
  }
  if (m.dazedUntil !== undefined && field.now >= m.dazedUntil) delete m.dazedUntil;
  if (m.drained !== undefined && field.now - m.drained.at >= DRAIN_SHOWN_MS) delete m.drained;
  if (m.nailed !== undefined && field.now >= m.nailed.until) delete m.nailed;
  if (m.hushedUntil !== undefined && field.now >= m.hushedUntil) delete m.hushedUntil;
  if (m.taunt !== undefined && (field.now >= m.taunt.until || field.fighters[m.taunt.fighter]?.dead !== false)) delete m.taunt;
  if (m.lost !== undefined && field.now >= m.lost.until) {
    // The smoke has cleared: it goes back after the Rogue it lost, unless it has someone else to chase by now or the
    // Rogue is under Shadow Veil, which no monster follows.
    const found = field.fighters[m.lost.fighter];
    delete m.lost;
    if (m.chasing === null && found && !found.dead && !found.away && !veiled(found, field.now)) {
      m.chasing = found.id;
      m.farSince = null;
      m.wanderTo = null;
      // Back on the chase, a wolf calls its pack again (CodeRabbit on #877).
      rallyPack(field, m, found.id);
    }
  }
  if (spec.tether !== undefined) m.post ??= spot2(m);
  const target = m.chasing ? field.fighters[m.chasing] : undefined;
  if (m.chasing && (!target || target.dead)) stopChasing(m);
  // Back on its ground (or taunted): its 5 s to give up start again from the next time they leave. This runs before
  // anything that returns early, a move or a stomp under way or one starting this step, so a step spent back on its
  // ground always counts (CodeRabbit on #955). Its stomp still hits whoever is in reach, on its ground or not.
  if (m.chasing && target && !(hasLeft(field, m, target, Math.hypot(target.x - m.x, target.z - m.z)) && !tauntHolds(field, m))) m.farSince = null;
  const diveTarget = m.move?.chases === undefined ? m.chasing : m.move.chases;
  const diveTargetGone = !diveTarget || !field.fighters[diveTarget] || field.fighters[diveTarget].dead;
  const flight = flightOf(m.kind);
  if (flight && m.move && diveTargetGone && !committed(m)) {
    endDive(field, m, flight.gapMs);
    return;
  }
  const current = m.move ? moveSpecOf(m.kind, m.move.kind) : undefined;
  if (current && m.move) {
    // The Runaway Engine keeps to its rails while its coal flies; anything else throwing comes on.
    if (spec.engine) runEngine(field, m, dt, events);
    // A lamp moth flutters in over its mark while it winds up, and shakes its dust down from right above it.
    else if (plainKind(m.kind) === "lamp-moth" && field.now <= m.move.at + current.windupMs) hoverOver(field, m, m.move, current, dt);
    else if (current.kind === "throw") closeIn(field, m, target, dt);
    // The vulture glides on round its circle as it lets its bones go, then comes down beside the last to pick at it.
    if (current === flight && current.kind === "barrage") {
      const lastAt = shotAt(current, m.move, (current.shots?.count ?? 1) - 1);
      // Pinned or stunned, it hangs where it is, and its bones already falling still land (CodeRabbit on #984).
      if (field.now < m.stunUntil || pinned(m, field.now)) m.moving = false;
      else if (field.now < lastAt && target && !target.dead) circle(field, m, current, target, dt);
      else if (field.now >= lastAt) settleBy(field, m, m.move, current, dt);
    }
    // Face the fixed mark over the wind-up instead of snapping round on the first frame.
    if (current.weave && field.now <= m.move.at + windupOf(current, m.move)) m.heading = batHeading(m, m.move.to, dt);
    stepMove(field, m, m.move, current, events);
    return;
  }
  if (flight && flies(field, m, flight, target, dt)) return;
  if (spec.lightsOut && onRoof(m, field.now)) {
    dropFromRoof(field, m, spec.lightsOut);
    return;
  }
  const stomp = spec.stomp;
  if (stomp && m.stompAt !== undefined && m.stompAt !== null) {
    m.moving = false;
    if (field.now >= m.stompAt + stompWindupOf(m.kind, m.stompAgain)) {
      const band = stompBandOf(m.kind, m.stompAgain);
      events.push({ kind: "stomp", monster: m.id, x: m.x, z: m.z, radius: band?.outer ?? stomp.radius });
      for (const f of Object.values(field.fighters)) {
        if (f.dead || f.away || field.now < f.guardUntil || piercing(field, f) || isSafe(f, field.now) || !fightsWith(f, m)) continue;
        const off = Math.hypot(f.x - m.x, f.z - m.z);
        if (band ? off > band.inner && off <= band.outer : off <= stomp.radius) {
          hurtWith(field, f, m, stompRoll(f, m), stomp.knockback, events);
        }
      }
      // The Giant Bull stomps twice in a row: the second winds up where it stands as soon as the first lands.
      if (stomp.again && !m.stompAgain) {
        m.stompAt = field.now;
        m.stompAgain = true;
        return;
      }
      m.stompAt = null;
      delete m.stompAgain;
      if (stomp.springs !== undefined && target) springTo(m, m.x - target.x, m.z - target.z, stomp.springs);
      m.nextStompAt = notHushed(m, field.now + gapAfter(stomp.gapMs, m.id, field.now));
      if (spec.moves) m.nextMoveAt = Math.max(m.nextMoveAt ?? 0, m.nextStompAt);
    }
    return;
  }
  if (spec.engine) {
    runEngine(field, m, dt, events);
    return;
  }
  if (slide(m, dt, field.map)) {
    // Its string holds, however hard it is knocked.
    holdString(field, m);
    m.moving = false;
    return;
  }
  if (spawning(field, m)) {
    m.moving = false;
    return;
  }
  if (field.now < m.stunUntil) {
    m.moving = false;
    return;
  }
  // Pinned: it can't walk, chase or start a move. Whoever touches it is still hurt (`touches`).
  if (pinned(m, field.now)) {
    m.moving = false;
    return;
  }
  if (spec.blinks && blink(field, m, spec.blinks)) {
    m.moving = false;
    return;
  }
  if (spec.drain) {
    lurk(field, m, dt);
    return;
  }
  // Blind, in a crystal's light or the daylight (the pale newt): it lets go of whoever it hunted and sleeps where it is,
  // until someone hits it.
  if (spec.blind && inCrystalLight(field, m) && (m.hunting || m.chasing === null)) {
    if (m.chasing !== null) stopChasing(m);
    delete m.hunting;
    m.moving = false;
    m.asleep = true;
    return;
  }
  delete m.asleep;
  const hunted = m.chasing === null && hunt(field, m) ? field.fighters[m.chasing ?? ""] : undefined;
  const chased = hunted ?? (m.chasing ? field.fighters[m.chasing] : undefined);
  if (chased && !chased.dead && m.chasing) {
    const target = chased;
    const distance = Math.hypot(target.x - m.x, target.z - m.z);
    // Off its ground and not taunted: the 5 s to give up run (cleared above whenever they are back).
    const far = hasLeft(field, m, target, distance) && !tauntHolds(field, m);
    // About every 25 s of a fight the Crystal Spider screeches and puts the lights out.
    if (spec.lightsOut) {
      m.nextLightsOutAt ??= field.now + spec.lightsOut.everyMs;
      // A Stagger Blow's hush holds it too: the screech waits, due, until the hush ends (CodeRabbit on #1023).
      if (field.now >= m.nextLightsOutAt && field.now >= (m.hushedUntil ?? 0)) {
        m.nextLightsOutAt = field.now + spec.lightsOut.everyMs;
        m.moving = false;
        m.move = { kind: "screech", at: field.now, from: { x: m.x, z: m.z }, to: { x: m.x, z: m.z } };
        return;
      }
    }
    const picked = field.now >= (m.nextMoveAt ?? 0) && !packmateLunging(field, m) ? pickMove(m, target, distance, field.now, field.map) : undefined;
    // The kite only swoops at someone its string reaches; the gecko flicks its tiles from the ground, not off a wall.
    const next = picked && !beyondString(m, target) && !(spec.climbs && isBlocked(PLAINS[field.map].layout, m)) && (!startsOnItsGround(picked.kind) || onItsGround(field, m, target)) ? picked : undefined;
    const canSlam = stomp !== undefined && distance <= stomp.triggerRange && field.now >= (m.nextStompAt ?? 0) && (!spec.moves || field.now >= (m.nextMoveAt ?? 0));
    const turnAbout = canSlam && next !== undefined && (next.minRange ?? 0) < stomp.triggerRange;
    if (canSlam && !(turnAbout && m.slammedLast)) {
      if (movesOf(m.kind).some((move) => (move.minRange ?? 0) < stomp.triggerRange)) m.slammedLast = true;
      m.stompAt = field.now;
      m.moving = false;
      return;
    }
    if (turnAbout) delete m.slammedLast;
    if (next) {
      startMove(field, m, next, target);
      return;
    }
    if (far) {
      m.farSince ??= field.now;
      if (field.now - m.farSince >= GIVE_UP_MS) {
        stopChasing(m);
        // A boss that keeps to its ground goes back to where it woke.
        if (keepOf(field, m)) m.wanderTo = PLAINS[field.map].boss?.at ?? null;
        m.restUntil = field.now + 1000;
        m.moving = false;
        return;
      }
    }
    closeIn(field, m, target, dt);
    return;
  }
  if (spec.rooted || field.now < m.restUntil) {
    m.moving = false;
    return;
  }
  if (!m.wanderTo) {
    const angle = between(field, -Math.PI, Math.PI);
    const reach = between(field, 2, 5);
    const lamp = spec.drawnToLight ? lightNear(field, m) : undefined;
    // Drawn in close to a lit crystal (the cave wisp): it drifts about just round it. Round a lamp (the lamp moth) it
    // flutters in a loop: each leg goes on round from where it is, and it doesn't stop between legs.
    const looping = lamp !== undefined && !lamp.crystal;
    const round = looping ? Math.atan2(m.x - lamp.x, m.z - lamp.z) - LAMP_LOOP_STEP : angle;
    const from = lamp ? { x: lamp.x + Math.sin(round) * LAMP_HOVER, z: lamp.z + Math.cos(round) * LAMP_HOVER } : { x: m.x + Math.sin(angle) * reach, z: m.z + Math.cos(angle) * reach };
    m.wanderTo = inBounds(onString(m, inKeep(standingGroundOf(field, m), from)), field.map);
  }
  m.moving = true;
  const was = { x: m.x, z: m.z };
  const arrived = walkRound(m, m.wanderTo, spec.wanderSpeed * gaitPace(m.kind, m.id, field.now) * groundPace(field.map, m) * dt, field.map, spec.climbs === true, standingGroundOf(field, m));
  // A mini boss keeps off the gates all the way there, round walls too: it stops short, and may only walk away from one it is by already.
  if (isMiniKind(m.kind) && gateGap(field.map, m) < Math.min(MINI_GATE_CLEAR / 2, gateGap(field.map, was))) {
    Object.assign(m, was, { wanderTo: null, moving: false, restUntil: field.now + between(field, 1000, 3500) });
    return;
  }
  if (arrived) {
    m.wanderTo = null;
    const looping = spec.drawnToLight && lightNear(field, m)?.crystal === false;
    m.moving = looping === true;
    m.restUntil = looping ? field.now : field.now + between(field, 1000, 3500);
  }
  holdString(field, m);
};

/** Two decimals is a hundredth of a unit, under a pixel at any zoom: full precision was most of each message. */
export const round2 = (n: number) => Math.round(n * 100) / 100;
/** The spot phones are told something is at. */
export const spot2 = (at: Spot): Spot => ({ x: round2(at.x), z: round2(at.z) });

/**
 * A gate takes whoever stands on it for PORTAL_STAND_MS, but only once they have moved onto it themselves: a monster's
 * push never starts the wait (Daniel, 12 Dec 2026), it only starts again one already running.
 *
 * Judged on the spot the phones are told (`spot2`): a phone travels only when that spot is on the gate too, so a
 * fighter on the rim by the exact spot and off it by the told one waited for ever, the bar starting over (#920's CI).
 */
const standOnPortal = (field: Field, f: Fighter, events: FieldEvent[]) => {
  const portal = portalAt(field.map, spot2(f));
  // A portal takes you at any level (Daniel, 6 Dec, Q89): only the World map's teleport needs the map's level.
  if (!portal) {
    f.portalSince = null;
    return;
  }
  if (f.portalSince === null && f.shoved) return;
  f.shoved = false;
  f.portalSince ??= field.now;
  if (field.now - f.portalSince < PORTAL_STAND_MS) return;
  f.portalSince = null;
  events.push({ kind: "portal", fighter: f.id, to: portal.to });
};

/**
 * The Outpost's bonfire heals as the Garden's fountain does (Daniel, 11 Dec): standing in its reach, every
 * FOUNTAIN_EVERY_MS from arriving, healPerTick of your most HP. The room decides, as it holds HP and where you stand
 * in a map; leaving saves the HP to Convex as ever. Stepping out stops it; at full HP the count waits from now.
 */
const rest = (field: Field, f: Fighter, events: FieldEvent[]) => {
  if (!healingSpotAt(field.map, f)) {
    f.restSince = null;
    return;
  }
  const most = maxHp(f.level, f.job);
  if (f.restSince === undefined || f.restSince === null || f.hp >= most) {
    f.restSince = field.now;
    return;
  }
  if (field.now - f.restSince < FOUNTAIN_EVERY_MS) return;
  f.restSince += FOUNTAIN_EVERY_MS;
  const healed = Math.min(healPerTick(most), most - f.hp);
  f.hp += healed;
  events.push({ kind: "heal", fighter: f.id, by: f.id, healed, rest: true });
};

const tick = (field: Field, dt: number, events: FieldEvent[]) => {
  const due = field.respawns.filter((at) => at <= field.now);
  if (due.length > 0) {
    field.respawns = field.respawns.filter((at) => at > field.now);
    const want = monstersWanted(field);
    for (let i = 0; i < due.length; i++) {
      const owed = field.owed.shift();
      if (regularMonsterCount(field) < want) spawn(field, owed);
      else if (owed !== undefined && Object.keys(field.fighters).length < FULL_FROM && foughtHere(field)(owed) && !field.monsters.some((m) => m.kind === owed)) spawn(field, owed, true);
    }
  }
  fillMonsters(field);
  fillDrains(field);
  const boss = PLAINS[field.map].boss;
  if (boss && field.bossAt !== undefined && field.bossAt !== null && field.now >= field.bossAt && !field.monsters.some((m) => m.kind === boss.kind)) {
    spawnBoss(field, events);
  }
  const mini = miniOn(field.map);
  if (mini && field.miniAt !== undefined && field.miniAt !== null && field.now >= field.miniAt) spawnMini(field, mini);
  for (const f of Object.values(field.fighters)) {
    if (f.dead) continue;
    poisonTick(field, f, events);
    if (f.dead) continue;
    rest(field, f, events);
    if (f.away) {
      // A knockback already under way finishes; nothing new starts.
      if (f.push) moveFighter(f, dt, field.map, field.now);
      rain(field, f, events);
      // A meteor and an orb already on their way land as they would: only new casts wait for the player (CodeRabbit on #1025).
      rain(field, f, events, "meteor");
      orbRoll(field, f, events);
      // A Leap already in the air lands on time, and Aftershock's second ring keeps its time after it, not both landing
      // late on whatever stands there when they are back (CodeRabbit on #1032).
      if (f.cast && isLeapSkill(f.cast.skill)) landDueHits(field, f, events);
      aftershock(field, f, events);
      // A hawk already called stays its time, pecking what its Archer hit last.
      hawkFly(field, f, events);
      burnEmbers(field, f, events);
      shelter(field, f, events);
      burnOn(field, f, events);
      ultimateTick(field, f, events);
      continue;
    }
    const was = { x: f.x, z: f.z };
    const knocked = f.push !== null;
    moveFighter(f, dt, field.map, field.now);
    // Which way they last stepped, for the cave wisp's lead: lock-on can turn them to face something else.
    if (f.walking && (was.x !== f.x || was.z !== f.z)) f.strideHeading = Math.atan2(f.x - was.x, f.z - was.z);
    else delete f.strideHeading;
    // A knock carries them on its own.
    if (!knocked) Object.assign(f, streamStep(field.map, { x: f.x, z: f.z }, dt));
    faceLock(field, f);
    casting(field, f, events);
    ultimateTick(field, f, events);
    swing(field, f, events);
    drink(field, f, events);
    tearBarbs(field, events);
    shadowCopies(field, events);
  }
  tearBarbs(field, events);
  shadowCopies(field, events);
  hideInSmoke(field);
  for (const m of field.monsters) moveMonster(field, m, dt, events);
  // Trains after touches: a monster's bump in the same step would otherwise take the place of the train's throw and
  // leave you in the lane (CodeRabbit on #967).
  touches(field, events);
  runTrains(field, events);
  thornsBack(field, events);
  // Last, once everything that moves a monster this step has: a push (a hit's knockback, a train's throw) can carry an
  // eel off its grate after its own step (CodeRabbit on #975).
  for (const m of field.monsters) if (MONSTERS[m.kind].drain) outOfItsGrate(field, m);
  for (const f of Object.values(field.fighters)) if (!f.dead && !f.away) standOnPortal(field, f, events);
  throwLevers(field, events);
  const ground = PLAINS[field.map].dungeon;
  if (field.dungeon && ground) {
    runDungeon(field, field.dungeon, dungeonKit(field, field.dungeon, ground), events);
    payLate(field, field.dungeon, ground, events);
  }
  keepTrail(field);
};

export const advance = (field: Field, until: number): FieldEvent[] => {
  const events: FieldEvent[] = [];
  while (field.now + STEP_MS <= until) {
    field.now += STEP_MS;
    tick(field, STEP_MS / 1000, events);
  }
  return events;
};

const onGate = (gate: Spot & { side?: GateSide }, at: Spot) => {
  const inward = gate.side ? INWARD[gate.side] : { x: 0, z: 0 };
  const off = { x: at.x - gate.x, z: at.z - gate.z };
  const past = Math.min(0, off.x * inward.x + off.z * inward.z);
  return Math.hypot(off.x - inward.x * past, off.z - inward.z * past) < PORTAL_REACH;
};
export const portalAt = (map: PlainsMap, at: Spot) => PLAINS[map].portals.find((gate) => onGate(gate, at)) ?? null;

export const shutGateAt = (map: PlainsMap, at: Spot) => {
  const gate = PLAINS[map].shut;
  return gate && onGate(gate, at) ? gate : null;
};

export const atSignpost = (map: PlainsMap, at: Spot) => {
  const sign = PLAINS[map].signpost;
  return sign !== undefined && Math.hypot(sign.x - at.x, sign.z - at.z) <= SIGNPOST_REACH;
};

export type Kills = Partial<Record<MonsterKind, number>>;
export type KillTimes = Partial<Record<MonsterKind, number[]>>;
export type Claim = { visit?: number; batch: number; exp: number; kills: number; killsBy?: Kills; killedAt?: KillTimes; unseen?: string[]; spoils: Partial<Record<SpoilId, number>>; gear?: Partial<Record<GearId, number>>; potions?: Potions; hp?: number; died: boolean; fled?: boolean; party?: number; run?: string; combat?: Combat };
type Saved = Progress & { credit: number; creditAt: number; batch: number };

const CREDIT_MAX_MINUTES = 10;
export const START_CREDIT_MINUTES = 1;
/**
 * A map's old best EXP a kill, kept as its claim ceiling while rooms on the old numbers finish (Convex deploys before
 * the room). Needed only when a change lowers a map's best: the levelling review lowered none, so #785's `forest1: 30`
 * went. Monsters from Lv. 21 give less EXP since 10 Dec 2026 (`MONSTER_EXP_CUT`), so these are the maps' bests before it;
 * they give less again since 23 Dec 2026 (`killExpShare`), and The Caverns' and The Metro's are their bests before that.
 */
const LEGACY_EXP_PER_KILL: Partial<Record<PlainsMap, number>> = {
  highlands1: 71,
  highlands2: 86,
  highlands3: 960,
  ruins1: 115,
  ruins2: 168,
  ruins3: 2110,
  mountains1: 361,
  mountains2: 528,
  mountains3: 4600,
  desert1: 1369,
  desert2: 2205,
  desert3: 18900,
  caverns1: 503,
  caverns2: 667,
  caverns3: 949,
  caverns4: 8600,
  metro1: 1670,
  metro2: 2064,
  metro3: 2551,
  metro4: 14400,
  terraces1: 201,
  terraces2: 239,
  terraces3: 278,
  terraces4: 1900,
};
const DUNGEON_ABOVE = 12;
const maxExpPerKill = (map: PlainsMap, level: number) => isDungeonPlace(map) ? Math.ceil(dungeonBar(map, level + DUNGEON_ABOVE) * DUNGEON_SPECS[map].exp.boss) : Math.max(LEGACY_EXP_PER_KILL[map] ?? 0, ...mapMonsterKinds(map).map((kind) => MONSTERS[kind].exp));
export const isMonsterKind = (kind: string): kind is MonsterKind => Object.hasOwn(MONSTERS, kind);

const killsByOf = (map: PlainsMap, claim: Pick<Claim, "kills" | "killsBy">, kills: number): Kills => {
  // A mini boss is claimed as its monster (`pendingAfter`), so a map of one kind still is one: an old claim without kinds counts.
  const lives = new Set<string>([...mapMonsterKinds(map).map(plainKind), ...livedHere(map)]);
  if (claim.killsBy === undefined) return lives.size === 1 && kills > 0 ? { [PLAINS[map].monsters[0]]: kills } : {};
  const entries = Object.entries(claim.killsBy).sort(([a], [b]) => Number(isMonsterKind(b) && isBossKind(b)) - Number(isMonsterKind(a) && isBossKind(a)));
  const counted: Kills = {};
  let room = kills;
  for (const [kind, count] of entries) {
    if (!isMonsterKind(kind) || !lives.has(kind)) continue;
    const claimed = Math.floor(count ?? 0);
    const taken = Math.max(0, isBossKind(kind) ? Math.min(claimed, Math.floor(claim.kills), Math.max(room, 1)) : Math.min(claimed, room));
    if (taken > 0) counted[kind] = taken;
    room = Math.max(0, room - taken);
  }
  return counted;
};

const partySizeOf = (party: unknown) => (typeof party === "number" && Number.isFinite(party) ? Math.min(PARTY_MAX, Math.max(1, Math.floor(party))) : 1);

const creditNow = (map: PlainsMap, saved: Pick<Saved, "credit" | "creditAt">, now: number, party: number) => {
  const perMinute = PLAINS[map].maxKillsPerMinute * party;
  return Math.min(perMinute * CREDIT_MAX_MINUTES, saved.credit + (perMinute * Math.max(0, now - saved.creditAt)) / 60_000);
};

const DROP_JOBS: readonly (Job | undefined)[] = [undefined, ...JOB_IDS];
const EVERY_DROP: readonly GearId[] = Array.from({ length: MAX_LEVEL }, (_, n) => n + 1).flatMap((level) => DROP_JOBS.flatMap((job) => gearDropsAt(level, job)));
const dungeonPrize = (map: PlainsMap) => (isDungeonPlace(map) ? DUNGEON_SPECS[map].prize?.item : undefined);
const mapGearDrops = (map: PlainsMap): ReadonlySet<GearId> => isDungeonPlace(map) ? new Set([...EVERY_DROP, dungeonPrize(map) ?? []].flat()) :
  new Set([...kindsOn(map), ...livedHere(map)].flatMap((kind) => DROP_JOBS.flatMap((job) => gearDropsAt(MONSTERS[kind].level, job))).concat(PLAINS[map].boss ? bossDrops(PLAINS[map].boss.kind) : []));

export const dungeonWins = (map: DungeonPlace, killsBy: Kills) => lastBossKinds(map).reduce((wins, kind) => wins + (killsBy[kind] ?? 0), 0);
export const acceptClaim = (map: PlainsMap, saved: Saved, claim: Claim, now: number) => {
  const credit = creditNow(map, saved, now, partySizeOf(claim.party));
  const kills = Math.max(0, Math.min(Math.floor(claim.kills), Math.floor(credit)));
  const exp = Math.max(0, Math.min(Math.floor(claim.exp), kills * maxExpPerKill(map, saved.level)));
  const spoils: Partial<Record<SpoilId, number>> = {};
  let spoilRoom = kills;
  for (const [id, count] of Object.entries(claim.spoils)) {
    if (!isSpoilId(id)) continue;
    const taken = Math.max(0, Math.min(Math.floor(count ?? 0), spoilRoom));
    if (taken > 0) spoils[id] = taken;
    spoilRoom -= taken;
  }
  const gear: Partial<Record<GearId, number>> = {};
  let gearRoom = kills;
  const drops = mapGearDrops(map);
  const killsBy = killsByOf(map, claim, kills);
  // A boss's prize (the Crystal helmet, the Engineer's plate) rolls apart from its ordinary drop, so one kill can bring
  // both: each boss kill makes room for one prize on top of the one gear a kill (CodeRabbit on #985).
  const boss = PLAINS[map].boss;
  const prize = dungeonPrize(map) ?? boss?.prize?.item;
  let prizeRoom = isDungeonPlace(map) ? dungeonWins(map, killsBy) : boss?.prize ? (killsBy[boss.kind] ?? 0) : 0;
  for (const [id, count] of Object.entries(claim.gear ?? {})) {
    if (!isGearId(id) || !drops.has(id)) continue;
    const wanted = Math.max(0, Math.floor(count ?? 0));
    const prized = id === prize ? Math.min(wanted, prizeRoom) : 0;
    prizeRoom -= prized;
    const taken = prized + Math.min(wanted - prized, gearRoom);
    if (taken > 0) gear[id] = taken;
    gearRoom -= taken - prized;
  }
  // Leaving early costs nothing any more, by any way out (Daniel, 4 Dec: "leaving back to the garden shouldn't
  // lose any exp"): `fled` still comes from older apps and rooms, and is only a reason to save at once.
  const gained = gainExp(saved, exp);
  const after = claim.died ? deathPenalty(gained) : { level: gained.level, exp: gained.exp, lost: 0 };
  return { level: after.level, exp: after.exp, lost: after.lost, kills, killsBy, gained: exp, spoils, gear, potions: potionsOf(claim.potions), credit: credit - kills, creditAt: now };
};

export const CHECKPOINT_MS = 60_000;

export type Pending = { exp: number; kills: number; killsBy: Kills; spoils: Partial<Record<SpoilId, number>>; gear: Partial<Record<GearId, number>>; potions: Potions; levelled: boolean; died: boolean; fled: boolean };
export const NOTHING_PENDING: Pending = { exp: 0, kills: 0, killsBy: {}, spoils: {}, gear: {}, potions: {}, levelled: false, died: false, fled: false };

export const potionsDrunk = (pending: Pick<Pending, "potions">) => Object.values(pending.potions).reduce((sum, n) => sum + (n ?? 0), 0);

/** What a player has won since the last save. A mini boss counts as a kill of its monster, so it counts for that monster's quest. */
export const pendingAfter = (pending: Pending, events: readonly FieldEvent[], me: string): Pending => {
  let next = pending;
  for (const event of events) {
    if (event.kind === "kill" && event.exp[me] !== undefined)
      next = { ...next, exp: next.exp + event.exp[me], kills: next.kills + 1, killsBy: { ...next.killsBy, [plainKind(event.monsterKind)]: (next.killsBy[plainKind(event.monsterKind)] ?? 0) + 1 } };
    else if (event.kind === "spoil" && event.to === me) next = { ...next, spoils: { ...next.spoils, [event.item]: (next.spoils[event.item] ?? 0) + 1 } };
    else if (event.kind === "gear" && event.to === me) next = { ...next, gear: { ...next.gear, [event.item]: (next.gear[event.item] ?? 0) + 1 } };
    else if (event.kind === "drink" && event.fighter === me) next = { ...next, potions: { ...next.potions, [event.potion]: (next.potions[event.potion] ?? 0) + 1 } };
    else if (event.kind === "level" && event.fighter === me) next = { ...next, levelled: true };
    else if (event.kind === "died" && event.fighter === me) next = { ...next, died: true };
  }
  return next;
};

/** Adds the time of each of `me`'s kills in these events, by kind: a mini boss's as its monster's, as `pendingAfter` counts it. */
export const killTimesAfter = (times: KillTimes, events: readonly FieldEvent[], me: string, now: number): KillTimes => {
  let next = times;
  for (const event of events) if (event.kind === "kill" && event.exp[me] !== undefined) next = { ...next, [plainKind(event.monsterKind)]: [...(next[plainKind(event.monsterKind)] ?? []), event.when ?? now] };
  return next;
};

export const saveDue = (pending: Pending, lastSaveAt: number, now: number) =>
  pending.died || pending.fled || pending.levelled || Object.entries(pending.killsBy).some(([kind, n]) => isMonsterKind(kind) && isBossKind(kind) && (n ?? 0) > 0) || Object.keys(pending.gear).length > 0 || ((pending.kills > 0 || potionsDrunk(pending) > 0) && now - lastSaveAt >= CHECKPOINT_MS);

/**
 * `coins`: cut by 30% three times. On 10 Dec 2026 to 70% rounded down (Daniel: "all the quests should have 30% less
 * coins than current and round down"), so the first quest on each Plains signpost pays none; on 15 Dec to 70% of that,
 * rounded down again but never below 1 for a quest that pays (Daniel: "lower the amount of coins you get from quests
 * by 30%"), so More snail trouble keeps its 1; on 23 Dec to 70% of what each then paid, by the same rule (Daniel:
 * "reduce all quests coins by 30% again"). `questCoinCut` in shared/plainsCoins.test.ts pins the rule.
 */
type QuestSpec = { title: string; map: PlainsMap; goal: Kills; coins: number; after?: string };

export const QUESTS = {
  "snail-trouble": { title: "Snail trouble", map: "plains1", goal: { "green-snail": 7, sprout: 3, "blue-snail": 2 }, coins: 0 },
  "more-snail-trouble": { title: "More snail trouble", map: "plains1", goal: { "green-snail": 5, sprout: 14, "blue-snail": 5 }, coins: 0, after: "snail-trouble" },
  "feeling-blue": { title: "Feeling blue", map: "plains2", goal: { "blue-snail": 7, ladybug: 3, "red-snail": 2 }, coins: 0 },
  "still-feeling-blue": { title: "Red alert", map: "plains2", goal: { ladybug: 7, "red-snail": 17, hedgehog: 6 }, coins: 0, after: "feeling-blue" },
  stumped: { title: "Hedge your bets", map: "plains3", goal: { hedgehog: 6, stump: 2, "leaf-pile": 2 }, coins: 0 },
  "still-stumped": { title: "Raking it in", map: "plains3", goal: { stump: 7, "leaf-pile": 17, mushroom: 6 }, coins: 0, after: "stumped" },
  "into-the-woods": { title: "Into the woods", map: "forest1", goal: { mushroom: 9, pinecone: 3, slime: 3 }, coins: 0 },
  "deeper-into-the-woods": { title: "Deeper into the woods", map: "forest1", goal: { pinecone: 7, slime: 17, "horned-mushroom": 6 }, coins: 0, after: "into-the-woods" },
  // A third on every signpost (Daniel, 5 Dec: "have 3 quests per sign post"), after the second, about twice its size.
  "snail-season": { title: "Snail season", map: "plains1", goal: { "green-snail": 9, sprout: 9, "blue-snail": 22 }, coins: 0, after: "more-snail-trouble" },
  "deep-blue": { title: "Prickly customers", map: "plains2", goal: { ladybug: 11, "red-snail": 11, hedgehog: 28 }, coins: 0, after: "still-feeling-blue" },
  "stumped-for-good": { title: "Mushrooming", map: "plains3", goal: { stump: 10, "leaf-pile": 10, mushroom: 25 }, coins: 0, after: "still-stumped" },
  "lost-in-the-woods": { title: "Lost in the woods", map: "forest1", goal: { pinecone: 11, slime: 10, "horned-mushroom": 27 }, coins: 0, after: "deeper-into-the-woods" },
  "horns-and-goo": { title: "Horns and goo", map: "forest2", goal: { "horned-mushroom": 6, squirrel: 3, "blue-slime": 2 }, coins: 0 },
  "more-horns-and-goo": { title: "More horns and goo", map: "forest2", goal: { squirrel: 7, "blue-slime": 17, "ribboned-pig": 6 }, coins: 0, after: "horns-and-goo" },
  "the-dark-woods": { title: "The dark woods", map: "forest2", goal: { squirrel: 8, "blue-slime": 16, "ribboned-pig": 24 }, coins: 0, after: "more-horns-and-goo" },
  "monkey-business": { title: "This little piggy", map: "forest3", goal: { "ribboned-pig": 9, monkey: 3, "tree-frog": 3 }, coins: 0 },
  "snakes-in-the-grass": { title: "Snakes in the grass", map: "forest3", goal: { monkey: 7, "tree-frog": 17, snake: 6 }, coins: 0, after: "monkey-business" },
  "king-of-the-jungle": { title: "King of the jungle", map: "forest3", goal: { monkey: 11, "tree-frog": 10, snake: 27 }, coins: 0, after: "snakes-in-the-grass" },
  "pinch-and-oink": { title: "Pinch and oink", map: "beach1", goal: { crab: 10, pig: 5 }, coins: 0 },
  "snip-snap": { title: "Snip snap", map: "beach1", goal: { crab: 15, pig: 15 }, coins: 0, after: "pinch-and-oink" },
  "hog-wash": { title: "Hog wash", map: "beach1", goal: { crab: 18, pig: 30 }, coins: 0, after: "snip-snap" },
  "pretty-in-pink": { title: "Pretty in pink", map: "beach2", goal: { "ribboned-pig": 10, lobster: 5 }, coins: 0 },
  "lobster-pot": { title: "Lobster pot", map: "beach2", goal: { "ribboned-pig": 15, lobster: 15 }, coins: 0, after: "pretty-in-pink" },
  "shore-thing": { title: "Shore thing", map: "beach2", goal: { "ribboned-pig": 18, lobster: 30 }, coins: 0, after: "lobster-pot" },
  "oh-deer": { title: "Snake eyes", map: "highlands1", goal: { snake: 9, deer: 3, bagpipe: 3 }, coins: 0 },
  "tusks-and-antlers": { title: "Tusks and antlers", map: "highlands1", goal: { deer: 7, bagpipe: 17, boar: 6 }, coins: 0, after: "oh-deer" },
  "the-hills-are-alive": { title: "The hills are alive", map: "highlands1", goal: { deer: 8, bagpipe: 16, boar: 24 }, coins: 0, after: "tusks-and-antlers" },
  "boar-hunt": { title: "Boar hunt", map: "highlands2", goal: { boar: 9, thistle: 3, hawk: 3 }, coins: 0 },
  hawkeye: { title: "Hawkeye", map: "highlands2", goal: { thistle: 7, hawk: 17, wildcat: 6 }, coins: 0, after: "boar-hunt" },
  "eyes-on-the-skies": { title: "Wild at heart", map: "highlands2", goal: { thistle: 11, hawk: 10, wildcat: 27 }, coins: 0, after: "hawkeye" },
  "seeing-red": { title: "Seeing red", map: "highlands3", goal: { wildcat: 9, haggis: 3, bull: 3 }, coins: 0 },
  "by-the-horns": { title: "By the horns", map: "highlands3", goal: { haggis: 7, bull: 17, cairn: 6 }, coins: 0, after: "seeing-red" },
  "top-of-the-world": { title: "Top of the world", map: "highlands3", goal: { haggis: 11, bull: 10, cairn: 27 }, coins: 0, after: "by-the-horns" },
  "bats-in-the-belfry": { title: "Bird's-eye view", map: "ruins1", goal: { hawk: 7, bat: 3, haggis: 2 }, coins: 0 },
  "bone-dry": { title: "Bone dry", map: "ruins1", goal: { bat: 13, haggis: 4, skeleton: 4 }, coins: 0, after: "bats-in-the-belfry" },
  "skeleton-crew": { title: "Skeleton crew", map: "ruins1", goal: { bat: 10, haggis: 9, skeleton: 29 }, coins: 0, after: "bone-dry" },
  "under-wraps": { title: "Pebble dash", map: "ruins2", goal: { cairn: 9, "canopic-jar": 3, scarab: 3 }, coins: 0 },
  "bare-bones": { title: "Pot luck", map: "ruins2", goal: { "canopic-jar": 18, scarab: 6, mummy: 6 }, coins: 0, after: "under-wraps" },
  "curse-of-the-tomb": { title: "Curse of the tomb", map: "ruins2", goal: { "canopic-jar": 10, scarab: 9, mummy: 29 }, coins: 0, after: "bare-bones" },
  "set-in-stone": { title: "Set in stone", map: "ruins3", goal: { gargoyle: 7, jackal: 3, asp: 2 }, coins: 0 },
  "rock-bottom": { title: "Rock bottom", map: "ruins3", goal: { jackal: 18, asp: 6, "stone-golem": 6 }, coins: 0, after: "set-in-stone" },
  "heart-of-stone": { title: "Heart of stone", map: "ruins3", goal: { jackal: 10, asp: 9, "stone-golem": 29 }, coins: 0, after: "rock-bottom" },
  "old-goats": { title: "Hare-raising", map: "mountains1", goal: { "blossom-hare": 8, "mountain-goat": 3, ptarmigan: 3 }, coins: 0 },
  "cry-wolf": { title: "Cry wolf", map: "mountains1", goal: { "mountain-goat": 15, ptarmigan: 5, wolf: 5 }, coins: 0, after: "old-goats" },
  "leader-of-the-pack": { title: "Leader of the pack", map: "mountains1", goal: { "mountain-goat": 10, ptarmigan: 9, wolf: 29 }, coins: 0, after: "cry-wolf" },
  "howl-at-the-moon": { title: "Whistle-stop", map: "mountains2", goal: { marmot: 7, "ice-beetle": 2, dango: 2 }, coins: 0 },
  "eagle-eyed": { title: "Eagle-eyed", map: "mountains2", goal: { "ice-beetle": 14, dango: 5, eagle: 5 }, coins: 0, after: "howl-at-the-moon" },
  "birds-of-prey": { title: "Birds of prey", map: "mountains2", goal: { "ice-beetle": 10, dango: 9, eagle: 29 }, coins: 0, after: "eagle-eyed" },
  "snow-blind": { title: "Snow blind", map: "mountains3", goal: { "snow-penguin": 9, "snow-fox": 3, snowman: 3 }, coins: 0 },
  "big-foot": { title: "Fox trot", map: "mountains3", goal: { "snow-fox": 10, snowman: 10, yeti: 10 }, coins: 0, after: "snow-blind" },
  "peak-season": { title: "Peak season", map: "mountains3", goal: { "snow-fox": 10, snowman: 9, yeti: 29 }, coins: 0, after: "big-foot" },
  "sting-operation": { title: "Sting operation", map: "desert1", goal: { scorpion: 6, antlion: 5, "glow-worm": 4 }, coins: 1 },
  "shifting-sands": { title: "Shifting sands", map: "desert1", goal: { antlion: 10, "glow-worm": 10, tumbleweed: 10 }, coins: 1, after: "sting-operation" },
  "a-sting-in-the-tail": { title: "Tumble dry", map: "desert1", goal: { "glow-worm": 12, tumbleweed: 24, mole: 12 }, coins: 1, after: "shifting-sands" },
  "can-of-worms": { title: "Can of worms", map: "desert2", goal: { "sand-worm": 6, "pale-newt": 4, glowcap: 4 }, coins: 1 },
  "circling-overhead": { title: "Bubbling up", map: "desert2", goal: { "pale-newt": 8, glowcap: 8, "prickly-pear": 8 }, coins: 1, after: "can-of-worms" },
  "dust-to-dust": { title: "Dust to dust", map: "desert2", goal: { glowcap: 14, "prickly-pear": 20, "crystal-crab": 14 }, coins: 1, after: "circling-overhead" },
  "picked-clean": { title: "Picked clean", map: "desert3", goal: { vulture: 5, "boulder-bug": 3, "quartz-tortoise": 3 }, coins: 1 },
  "high-noon": { title: "High noon", map: "desert3", goal: { "boulder-bug": 13, "quartz-tortoise": 4, pangolin: 4 }, coins: 1, after: "picked-clean" },
  "lord-of-the-dunes": { title: "Lord of the dunes", map: "desert3", goal: { "quartz-tortoise": 8, pangolin: 32, "cave-wisp": 8 }, coins: 1, after: "high-noon" },
  // The Caverns 1: one kind, so the two-kind goals' totals (15, 30 and 48), and The Desert 1's coins of before it had five.
  "a-light-in-the-dark": { title: "Sand traps", map: "caverns1", goal: { antlion: 9, "glow-worm": 3, firefly: 3 }, coins: 2 },
  "follow-the-glow": { title: "Follow the glow", map: "caverns1", goal: { antlion: 6, "glow-worm": 15, firefly: 6 }, coins: 2, after: "a-light-in-the-dark" },
  "deeper-still": { title: "Deeper still", map: "caverns1", goal: { antlion: 10, "glow-worm": 10, firefly: 24 }, coins: 2, after: "follow-the-glow" },
  // The Metro 1: one kind, as The Caverns 1, with The Caverns 4's coins of before it had five, cut as they were.
  "mind-the-gap": { title: "Mind the gap", map: "metro1", goal: { stalagmite: 9, "tunnel-rat": 3, pigeon: 3 }, coins: 2 },
  "rat-run": { title: "Rat run", map: "metro1", goal: { stalagmite: 7, "tunnel-rat": 17, pigeon: 6 }, coins: 3, after: "mind-the-gap" },
  "end-of-the-line": { title: "End of the line", map: "metro1", goal: { stalagmite: 11, "tunnel-rat": 10, pigeon: 27 }, coins: 3, after: "rat-run" },
  // The Metro 2: its two listed kinds, three rats to two moths (the drain eels aren't listed: docs/plains/plans/metro.md).
  "moths-to-the-lamp": { title: "Pigeon post", map: "metro2", goal: { pigeon: 9, "lamp-moth": 3, "mop-bucket": 3 }, coins: 3 },
  "change-here": { title: "Change here", map: "metro2", goal: { "lamp-moth": 7, "mop-bucket": 17, raccoon: 6 }, coins: 3, after: "moths-to-the-lamp" },
  "all-change": { title: "All change", map: "metro2", goal: { "lamp-moth": 11, "mop-bucket": 10, raccoon: 27 }, coins: 3, after: "change-here" },
  // The Metro 3: its two listed kinds, two crickets to each centipede (the drain eels aren't listed).
  "leap-of-faith": { title: "Bin raiders", map: "metro3", goal: { raccoon: 9, "track-cricket": 3, "rust-centipede": 3 }, coins: 3 },
  "off-the-rails": { title: "Off the rails", map: "metro3", goal: { "track-cricket": 7, "rust-centipede": 17, "spanner-crab": 6 }, coins: 3, after: "leap-of-faith" },
  "shunting-yard": { title: "Spanner in the works", map: "metro3", goal: { "track-cricket": 11, "rust-centipede": 10, "spanner-crab": 27 }, coins: 3, after: "off-the-rails" },
  "lost-luggage": { title: "Lost luggage", map: "metro4", goal: { "suitcase-mimic": 11, "clockwork-porter": 4, "fuse-sprite": 4 }, coins: 4 },
  "blown-fuse": { title: "Blown fuse", map: "metro4", goal: { "suitcase-mimic": 9, "clockwork-porter": 21, "fuse-sprite": 8 }, coins: 4, after: "lost-luggage" },
  "end-of-the-road": { title: "End of the road", map: "metro4", goal: { "suitcase-mimic": 14, "clockwork-porter": 14, "fuse-sprite": 34 }, coins: 4, after: "blown-fuse" },
  "counting-sheep": { title: "Counting sheep", map: "cloudtop2", goal: { "cloud-lamb": 4, "sky-snail": 7, "sky-ray": 5 }, coins: 1 },
  "head-in-the-clouds": { title: "Head in the clouds", map: "cloudtop2", goal: { "cloud-lamb": 7, "sky-snail": 14, "sky-ray": 9 }, coins: 1, after: "counting-sheep" },
  "silver-lining": { title: "Silver lining", map: "cloudtop2", goal: { "cloud-lamb": 10, "sky-snail": 12, "sky-ray": 18 }, coins: 1, after: "head-in-the-clouds" },
  "storm-in-a-teacup": { title: "Storm in a teacup", map: "cloudtop3", goal: { "sky-ray": 15, "sky-koi": 6, thunderhead: 6 }, coins: 1 },
  "steal-their-thunder": { title: "Something fishy", map: "cloudtop3", goal: { "sky-ray": 8, "sky-koi": 18, thunderhead: 7 }, coins: 1, after: "storm-in-a-teacup" },
  "eye-of-the-storm": { title: "Eye of the storm", map: "cloudtop3", goal: { "sky-ray": 11, "sky-koi": 10, thunderhead: 27 }, coins: 1, after: "steal-their-thunder" },
  "jelly-legs": { title: "Jelly legs", map: "cloudtop", goal: { "sky-jelly": 9, "cloud-lamb": 3, "sky-snail": 3 }, coins: 1 },
  "walking-on-air": { title: "Walking on air", map: "cloudtop", goal: { "sky-jelly": 7, "cloud-lamb": 17, "sky-snail": 6 }, coins: 1, after: "jelly-legs" },
  "cloud-nine": { title: "Cloud nine", map: "cloudtop", goal: { "sky-jelly": 11, "cloud-lamb": 10, "sky-snail": 27 }, coins: 1, after: "walking-on-air" },
  // Three kinds: today's totals (15, 30, 48) in the map's own mix, three of the easiest to one of the hardest; the
  // coins are The Desert 2's and 3's beside them (docs/plains/plans/caverns.md, "What you win").
  molehills: { title: "Light show", map: "caverns2", goal: { firefly: 7, mole: 4, "sand-worm": 4 }, coins: 1 },
  "under-your-feet": { title: "Under your feet", map: "caverns2", goal: { mole: 10, "sand-worm": 10, "pale-newt": 10 }, coins: 1, after: "molehills" },
  "the-burrows": { title: "The Burrows", map: "caverns2", goal: { "sand-worm": 14, "pale-newt": 20, glowcap: 14 }, coins: 1, after: "under-your-feet" },
  "pale-and-blind": { title: "Slug it out", map: "caverns3", goal: { "cave-slug": 8, "crystal-crab": 5, vulture: 2 }, coins: 1 },
  "hard-shells": { title: "Hard shells", map: "caverns3", goal: { "crystal-crab": 18, vulture: 6, "boulder-bug": 6 }, coins: 1, after: "pale-and-blind" },
  "the-crystal-ring": { title: "The crystal ring", map: "caverns3", goal: { vulture: 8, "boulder-bug": 32, "quartz-tortoise": 8 }, coins: 1, after: "hard-shells" },
  "rolling-stones": { title: "Rolling stones", map: "caverns4", goal: { pangolin: 7, "cave-wisp": 4, "dust-devil": 4 }, coins: 1 },
  "will-o-the-wisp": { title: "Will o' the wisp", map: "caverns4", goal: { "cave-wisp": 10, "dust-devil": 10, spiderling: 10 }, coins: 1, after: "rolling-stones" },
  "the-spiders-hollow": { title: "The spider's hollow", map: "caverns4", goal: { "dust-devil": 14, spiderling: 20, "cave-toad": 14 }, coins: 1, after: "will-o-the-wisp" },
  // As many quests as levels the area spans, never under three (Daniel, 15 Dec: "for areas that span 4 levels, like
  // ruins, have 4 quests / for areas that span 5 levels, have 5 quests"). Each carries the ladder on: 54 kills, then
  // 66 (36 and 18, then 44 and 22, or 3:2:1 of three kinds), so a kill on one earns at least what it does on the third
  // (48 kills for 1.2^2 of the first quest's EXP, these 1.2^3 and 1.2^4). An area's coins all told stay at or under its three
  // quests' before (Fable on #974: quest coins had just been cut 30%): each quest's place on the map's ladder (the
  // pre-cut ladder carried on by 1 or 2, the first two cuts taken) is scaled to that total, rounded down, at least 1,
  // and 23 Dec's cut taken from that. So every
  // quest on these signposts pays less than before, the area about the same (`questCoinSpread` in
  // shared/plainsCoins.test.ts).
  "things-that-go-bump": { title: "Things that go bump", map: "ruins1", goal: { haggis: 11, skeleton: 11, cairn: 32 }, coins: 0, after: "skeleton-crew" },
  "its-a-wrap": { title: "Stony stare", map: "ruins2", goal: { scarab: 11, mummy: 11, gargoyle: 32 }, coins: 0, after: "curse-of-the-tomb" },
  "stone-cold": { title: "Stone cold", map: "ruins3", goal: { asp: 11, "stone-golem": 11, ushabti: 32 }, coins: 0, after: "heart-of-stone" },
  "lone-wolf": { title: "Marmot mayhem", map: "mountains1", goal: { ptarmigan: 11, wolf: 11, marmot: 32 }, coins: 0, after: "leader-of-the-pack" },
  "talons-out": { title: "Cold feet", map: "mountains2", goal: { dango: 11, eagle: 11, "snow-penguin": 32 }, coins: 0, after: "birds-of-prey" },
  abominable: { title: "Yak attack", map: "mountains3", goal: { snowman: 11, yeti: 11, "snow-yak": 32 }, coins: 0, after: "peak-season" },
  "sand-in-your-boots": { title: "Sand in your boots", map: "desert1", goal: { "glow-worm": 16, tumbleweed: 15, mole: 23 }, coins: 1, after: "a-sting-in-the-tail" },
  "desert-storm": { title: "Desert storm", map: "desert1", goal: { tumbleweed: 16, mole: 25, "sand-worm": 25 }, coins: 1, after: "sand-in-your-boots" },
  "the-worm-turns": { title: "Crystal ball", map: "desert2", goal: { glowcap: 18, "prickly-pear": 18, "crystal-crab": 18 }, coins: 1, after: "dust-to-dust" },
  "bone-yard": { title: "Bone yard", map: "desert2", goal: { "prickly-pear": 19, "crystal-crab": 19, vulture: 28 }, coins: 1, after: "the-worm-turns" },
  "heat-wave": { title: "Heat wave", map: "desert3", goal: { "quartz-tortoise": 11, pangolin: 11, "cave-wisp": 32 }, coins: 1, after: "lord-of-the-dunes" },
  mirage: { title: "Mirage", map: "desert3", goal: { pangolin: 11, "cave-wisp": 22, "dust-devil": 33 }, coins: 1, after: "heat-wave" },
  "tunnel-vision": { title: "Tunnel vision", map: "caverns2", goal: { "sand-worm": 18, "pale-newt": 18, glowcap: 18 }, coins: 1, after: "the-burrows" },
  "down-the-hole": { title: "Down the hole", map: "caverns2", goal: { "pale-newt": 19, glowcap: 19, "cave-slug": 28 }, coins: 1, after: "tunnel-vision" },
  "crystal-clear": { title: "Crystal clear", map: "caverns3", goal: { vulture: 11, "boulder-bug": 11, "quartz-tortoise": 32 }, coins: 1, after: "the-crystal-ring" },
  "shell-shock": { title: "Shell shock", map: "caverns3", goal: { "boulder-bug": 11, "quartz-tortoise": 22, pangolin: 33 }, coins: 1, after: "crystal-clear" },
  "tangled-web": { title: "Toad in the hole", map: "caverns4", goal: { "dust-devil": 18, spiderling: 18, "cave-toad": 18 }, coins: 1, after: "the-spiders-hollow" },
  "into-the-web": { title: "Rock steady", map: "caverns4", goal: { spiderling: 19, "cave-toad": 19, stalagmite: 28 }, coins: 1, after: "tangled-web" },
  // The Blossom Terraces: three a map. The Terraces 2 lists its three kinds evenly, and so do its quests.
  "spring-in-its-step": { title: "Stepping stones", map: "terraces1", goal: { "stone-golem": 7, "blossom-hare": 4, "stray-kite": 4 }, coins: 0 },
  "no-strings-attached": { title: "No strings attached", map: "terraces1", goal: { "stone-golem": 8, "blossom-hare": 13, "stray-kite": 9 }, coins: 0, after: "spring-in-its-step" },
  "hare-today": { title: "Hare today", map: "terraces1", goal: { "stone-golem": 13, "blossom-hare": 14, "stray-kite": 21 }, coins: 0, after: "no-strings-attached" },
  "light-the-way": { title: "Go fly a kite", map: "terraces2", goal: { "stray-kite": 9, "lantern-keeper": 3, "drum-panda": 3 }, coins: 0 },
  "three-of-a-kind": { title: "Three of a kind", map: "terraces2", goal: { "stray-kite": 7, "lantern-keeper": 17, "drum-panda": 6 }, coins: 0, after: "light-the-way" },
  "twin-falls": { title: "The twin falls", map: "terraces2", goal: { "stray-kite": 11, "lantern-keeper": 10, "drum-panda": 27 }, coins: 0, after: "three-of-a-kind" },
  "drum-roll": { title: "Drum roll", map: "terraces3", goal: { "drum-panda": 9, "paper-parasol": 3, "tile-gecko": 3 }, coins: 0 },
  "on-the-tiles": { title: "On the tiles", map: "terraces3", goal: { "drum-panda": 7, "paper-parasol": 17, "tile-gecko": 6 }, coins: 0, after: "drum-roll" },
  "beat-the-drum": { title: "Tile and error", map: "terraces3", goal: { "drum-panda": 11, "paper-parasol": 10, "tile-gecko": 27 }, coins: 0, after: "on-the-tiles" },
  "cut-flowers": { title: "Cut flowers", map: "terraces4", goal: { "tile-gecko": 9, dango: 3, "petal-mantis": 3 }, coins: 0 },
  "praying-for-rain": { title: "Praying for rain", map: "terraces4", goal: { "tile-gecko": 5, dango: 20, "petal-mantis": 5 }, coins: 0, after: "cut-flowers" },
  "festival-night": { title: "Festival night", map: "terraces4", goal: { "tile-gecko": 8, dango: 16, "petal-mantis": 24 }, coins: 0, after: "praying-for-rain" },
} as const satisfies Record<string, QuestSpec>;
export type QuestId = keyof typeof QUESTS;
export const QUEST_IDS = Object.keys(QUESTS) as QuestId[];
export const isQuestId = (id: unknown): id is QuestId => typeof id === "string" && Object.hasOwn(QUESTS, id);
export const QUEST_GOALS_BEFORE: Partial<Record<QuestId, Kills>> = {
  "snail-trouble": { "green-snail": 12 },
  "more-snail-trouble": { "green-snail": 24 },
  "snail-season": { "green-snail": 40 },
  "feeling-blue": { "blue-snail": 12 },
  "still-feeling-blue": { "blue-snail": 20, "red-snail": 10 },
  "deep-blue": { "blue-snail": 30, "red-snail": 20 },
  stumped: { stump: 10 },
  "still-stumped": { stump: 20, "red-snail": 10 },
  "stumped-for-good": { stump: 25, "red-snail": 20 },
  "into-the-woods": { mushroom: 10, slime: 5 },
  "deeper-into-the-woods": { mushroom: 20, slime: 10 },
  "lost-in-the-woods": { mushroom: 32, slime: 16 },
  "horns-and-goo": { "horned-mushroom": 10, "blue-slime": 5 },
  "more-horns-and-goo": { "horned-mushroom": 20, "blue-slime": 10 },
  "the-dark-woods": { "horned-mushroom": 32, "blue-slime": 16 },
  "monkey-business": { monkey: 10, snake: 5 },
  "snakes-in-the-grass": { monkey: 20, snake: 10 },
  "king-of-the-jungle": { monkey: 32, snake: 16 },
  "oh-deer": { deer: 10, boar: 5 },
  "tusks-and-antlers": { deer: 20, boar: 10 },
  "the-hills-are-alive": { deer: 32, boar: 16 },
  "boar-hunt": { boar: 10, hawk: 5 },
  hawkeye: { boar: 20, hawk: 10 },
  "eyes-on-the-skies": { boar: 32, hawk: 16 },
  "seeing-red": { hawk: 10, bull: 5 },
  "by-the-horns": { hawk: 20, bull: 10 },
  "top-of-the-world": { hawk: 32, bull: 16 },
  "bats-in-the-belfry": { bat: 10, skeleton: 5 },
  "bone-dry": { bat: 20, skeleton: 10 },
  "skeleton-crew": { bat: 32, skeleton: 16 },
  "things-that-go-bump": { bat: 36, skeleton: 18 },
  "under-wraps": { skeleton: 10, mummy: 5 },
  "bare-bones": { skeleton: 20, mummy: 10 },
  "curse-of-the-tomb": { skeleton: 32, mummy: 16 },
  "its-a-wrap": { skeleton: 36, mummy: 18 },
  "set-in-stone": { mummy: 10, "stone-golem": 5 },
  "rock-bottom": { mummy: 20, "stone-golem": 10 },
  "heart-of-stone": { mummy: 32, "stone-golem": 16 },
  "stone-cold": { mummy: 36, "stone-golem": 18 },
  "old-goats": { "mountain-goat": 10, wolf: 5 },
  "cry-wolf": { "mountain-goat": 20, wolf: 10 },
  "leader-of-the-pack": { "mountain-goat": 32, wolf: 16 },
  "lone-wolf": { "mountain-goat": 36, wolf: 18 },
  "howl-at-the-moon": { wolf: 10, eagle: 5 },
  "eagle-eyed": { wolf: 20, eagle: 10 },
  "birds-of-prey": { wolf: 32, eagle: 16 },
  "talons-out": { wolf: 36, eagle: 18 },
  "snow-blind": { eagle: 10, yeti: 5 },
  "big-foot": { eagle: 20, yeti: 10 },
  "peak-season": { eagle: 32, yeti: 16 },
  abominable: { eagle: 36, yeti: 18 },
  "sting-operation": { scorpion: 10, "sand-worm": 5 },
  "shifting-sands": { scorpion: 20, "sand-worm": 10 },
  "a-sting-in-the-tail": { scorpion: 32, "sand-worm": 16 },
  "sand-in-your-boots": { scorpion: 36, "sand-worm": 18 },
  "desert-storm": { scorpion: 44, "sand-worm": 22 },
  "can-of-worms": { "sand-worm": 10, vulture: 5 },
  "circling-overhead": { "sand-worm": 20, vulture: 10 },
  "dust-to-dust": { "sand-worm": 32, vulture: 16 },
  "the-worm-turns": { "sand-worm": 36, vulture: 18 },
  "bone-yard": { "sand-worm": 44, vulture: 22 },
  "picked-clean": { vulture: 10, "sand-worm": 5 },
  "high-noon": { vulture: 20, "sand-worm": 10 },
  "lord-of-the-dunes": { vulture: 32, "sand-worm": 16 },
  "heat-wave": { vulture: 36, "sand-worm": 18 },
  mirage: { vulture: 44, "sand-worm": 22 },
  "a-light-in-the-dark": { "glow-worm": 15 },
  "follow-the-glow": { "glow-worm": 30 },
  "deeper-still": { "glow-worm": 48 },
  molehills: { "glow-worm": 8, mole: 5, "pale-newt": 2 },
  "under-your-feet": { "glow-worm": 15, mole: 10, "pale-newt": 5 },
  "the-burrows": { "glow-worm": 24, mole: 16, "pale-newt": 8 },
  "tunnel-vision": { "glow-worm": 27, mole: 18, "pale-newt": 9 },
  "down-the-hole": { "glow-worm": 33, mole: 22, "pale-newt": 11 },
  "pale-and-blind": { "pale-newt": 8, "crystal-crab": 5, "boulder-bug": 2 },
  "hard-shells": { "pale-newt": 15, "crystal-crab": 10, "boulder-bug": 5 },
  "the-crystal-ring": { "pale-newt": 24, "crystal-crab": 16, "boulder-bug": 8 },
  "crystal-clear": { "pale-newt": 27, "crystal-crab": 18, "boulder-bug": 9 },
  "shell-shock": { "pale-newt": 33, "crystal-crab": 22, "boulder-bug": 11 },
  "rolling-stones": { "boulder-bug": 8, "cave-wisp": 5, spiderling: 2 },
  "will-o-the-wisp": { "boulder-bug": 15, "cave-wisp": 10, spiderling: 5 },
  "the-spiders-hollow": { "boulder-bug": 24, "cave-wisp": 16, spiderling: 8 },
  "tangled-web": { "boulder-bug": 27, "cave-wisp": 18, spiderling: 9 },
  "into-the-web": { "boulder-bug": 33, "cave-wisp": 22, spiderling: 11 },
  "mind-the-gap": { "tunnel-rat": 15 },
  "rat-run": { "tunnel-rat": 30 },
  "end-of-the-line": { "tunnel-rat": 48 },
  "moths-to-the-lamp": { "tunnel-rat": 9, "lamp-moth": 6 },
  "change-here": { "tunnel-rat": 18, "lamp-moth": 12 },
  "all-change": { "tunnel-rat": 29, "lamp-moth": 19 },
  "leap-of-faith": { "track-cricket": 10, "rust-centipede": 5 },
  "off-the-rails": { "track-cricket": 20, "rust-centipede": 10 },
  "shunting-yard": { "track-cricket": 32, "rust-centipede": 16 },
  "lost-luggage": { "rust-centipede": 8, "suitcase-mimic": 6, "clockwork-porter": 5 },
  "blown-fuse": { "rust-centipede": 20, "clockwork-porter": 12, "fuse-sprite": 6 },
  "end-of-the-road": { "rust-centipede": 32, "clockwork-porter": 20, "fuse-sprite": 10 },
  "jelly-legs": { "sky-jelly": 5, "cloud-lamb": 10 },
  "walking-on-air": { "sky-jelly": 10, "cloud-lamb": 20 },
  "cloud-nine": { "sky-jelly": 16, "cloud-lamb": 32 },
  "drum-roll": { "drum-panda": 10, "tile-gecko": 5 },
  "on-the-tiles": { "drum-panda": 20, "tile-gecko": 10 },
  "beat-the-drum": { "drum-panda": 32, "tile-gecko": 16 },
  "cut-flowers": { "petal-mantis": 10, "tile-gecko": 5 },
  "praying-for-rain": { "petal-mantis": 20, "tile-gecko": 10 },
  "festival-night": { "petal-mantis": 32, "tile-gecko": 16 },
  "spring-in-its-step": { "blossom-hare": 10, "stray-kite": 5 },
  "no-strings-attached": { "blossom-hare": 20, "stray-kite": 10 },
  "storm-in-a-teacup": { "sky-ray": 18, thunderhead: 9 },
  "snip-snap": { crab: 20, pig: 10 },
  "hog-wash": { crab: 32, pig: 16 },
  "lobster-pot": { "ribboned-pig": 20, lobster: 10 },
  "shore-thing": { "ribboned-pig": 32, lobster: 16 },
  "counting-sheep": { "cloud-lamb": 10, "sky-ray": 6 },
  "head-in-the-clouds": { "cloud-lamb": 18, "sky-ray": 12 },
  "silver-lining": { "cloud-lamb": 24, "sky-ray": 16 },
  "steal-their-thunder": { "sky-ray": 22, thunderhead: 11 },
  "eye-of-the-storm": { "sky-ray": 32, thunderhead: 16 },
  "hare-today": { "blossom-hare": 32, "stray-kite": 16 },
  "light-the-way": { "lantern-keeper": 5, "stray-kite": 5, "drum-panda": 5 },
  "three-of-a-kind": { "lantern-keeper": 10, "stray-kite": 10, "drum-panda": 10 },
  "twin-falls": { "lantern-keeper": 16, "stray-kite": 16, "drum-panda": 16 },
};
type SavedKills = Record<string, number>;
export type QuestState = { kills: number; killsBy?: Kills; acceptedAt: number; doneAt?: number; progress?: SavedKills; goal?: SavedKills; oldGoal?: boolean };
type Quests = Partial<Record<QuestId, QuestState>>;

const specOf = (id: QuestId): QuestSpec => QUESTS[id];
export const questBefore = (id: QuestId): QuestId | null => {
  const after = specOf(id).after;
  return isQuestId(after) ? after : null;
};

export const questTargets = (id: QuestId) => Object.entries(specOf(id).goal).filter((entry): entry is [MonsterKind, number] => isMonsterKind(entry[0]) && (entry[1] ?? 0) > 0);
export const questCount = (id: QuestId) => questTargets(id).reduce((sum, [, count]) => sum + count, 0);

export const questLevel = (map: PlainsMap) => {
  const [low, high] = PLAINS[map].recommended;
  return Math.floor((low + (high ?? low)) / 2);
};
/**
 * A first quest's share of the bar at the map's middle level, tapering from 90% at Lv. 1 toward a 35% floor (Daniel,
 * 15 Dec: "overall let quests give more exp, and taper off at 35% instead of lower before"; it was 72% toward 24%).
 */
const QUEST_SHARE_FLOOR = 0.35;
const QUEST_SHARE_TOP = 0.55;
const QUEST_SHARE_HALVES_AFTER = 6;
export const questBarShare = (level: number) => QUEST_SHARE_FLOOR + QUEST_SHARE_TOP / (1 + (Math.max(1, level) - 1) / QUEST_SHARE_HALVES_AFTER);
const NEXT_QUEST = 1.2;
const questStep = (id: QuestId): number => {
  const before = questBefore(id);
  return before ? 1 + questStep(before) : 0;
};
// The share is capped at this many of the map's kills' worth, which holds every map from The Highlands 2 up; 39 to 52
// (15 Dec) is a third more, as the share gives the maps under it.
const QUEST_MOST_KILLS = 52;
/**
 * What a first quest pays at least, of the bar it is really paid against (`expToNext` at the map's middle level), so
 * the taper ends at 35% on every map even where the kill cap holds (Fable on #974: The Desert 3 paid 21%).
 */
export const QUEST_PAID_FLOOR = 0.35;
/** By the monsters' EXP from before 23 Dec 2026, whose cut (`killExpShare`) leaves the quests as they were. */
const QUEST_KILL_EXP_BEFORE: Partial<Record<PlainsMap, number>> = { forest1: 68 / 3, forest2: 234 / 7, highlands2: 220 / 3, ruins1: 271 / 3, ruins3: 774 / 5, mountains1: 211, mountains2: 769 / 3, mountains3: 1809 / 5, terraces1: 575 / 3, terraces3: 728 / 3, terraces4: 880 / 3 };
export const questKillExp = (map: PlainsMap) => {
  const listed = PLAINS[map].monsters;
  return QUEST_KILL_EXP_BEFORE[map] ?? listed.reduce((sum, kind) => sum + MONSTERS_BEFORE[kind].exp, 0) / listed.length;
};
const firstQuestOf = (map: PlainsMap) => {
  const level = questLevel(map);
  return PLAINS[map].firstQuestExp ?? Math.max(QUEST_PAID_FLOOR * expToNext(level), Math.min(questBar(level) * questBarShare(level), QUEST_MOST_KILLS * questKillExp(map)));
};
const QUEST_EXP_STEP = 5;
/** No quest pays more than one bar at its map's middle level (Fable on #974: Snail trouble paid 105% of a level). */
export const questExp = (id: QuestId) => {
  const map = QUESTS[id].map;
  const exp = Math.round((firstQuestOf(map) * NEXT_QUEST ** questStep(id)) / QUEST_EXP_STEP) * QUEST_EXP_STEP;
  const bar = expToNext(questLevel(map));
  return bar > 0 ? Math.min(bar, exp) : exp;
};

const listed = (parts: string[]) => (parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`);

type Goal = Readonly<Record<string, number | undefined>>;
type Counted = readonly (readonly [string, number])[];
const entriesOf = (goal: Goal): [string, number][] => Object.entries(goal).flatMap(([kind, count]) => ((count ?? 0) > 0 ? [[kind, count ?? 0] as [string, number]] : []));
const knownOf = (goal: Goal) => entriesOf(goal).filter((entry): entry is [MonsterKind, number] => isMonsterKind(entry[0]));
const sameGoal = (a: Goal, b: Goal) => entriesOf(a).length === entriesOf(b).length && entriesOf(a).every(([kind, count]) => b[kind] === count);
const questGoalOf = (id: QuestId, saved?: QuestState): Goal => saved?.goal ?? QUESTS[id].goal;
export const questTargetsOf = (id: QuestId, saved?: QuestState) => {
  const order = Object.keys(QUESTS[id].goal);
  const place = (kind: string) => (order.includes(kind) ? order.indexOf(kind) : order.length);
  return knownOf(questGoalOf(id, saved)).sort(([a], [b]) => place(a) - place(b) || MONSTERS[a].level - MONSTERS[b].level);
};
export const questCountOf = (id: QuestId, saved?: QuestState) => questTargetsOf(id, saved).reduce((sum, [, count]) => sum + count, 0);
export const questOthers = (id: QuestId, saved: QuestState | undefined) => {
  const unknown = entriesOf(questGoalOf(id, saved)).filter(([kind]) => !isMonsterKind(kind));
  if (!saved || unknown.length === 0) return null;
  const had = heldOf(id, saved);
  return { got: unknown.reduce((sum, [kind, count]) => sum + (saved.doneAt !== undefined ? count : Math.min(count, had[kind] ?? 0)), 0), need: unknown.reduce((sum, [, count]) => sum + count, 0) };
};

export const questGoal = (id: QuestId, saved?: QuestState) => {
  const others = questOthers(id, saved);
  const parts = questTargetsOf(id, saved).map(([kind, count]) => `${count} ${MONSTERS[kind].plural}`);
  return `Beat ${listed(others ? [...parts, `${others.need} other monsters`] : parts)} in ${PLAINS[QUESTS[id].map].title}`;
};

export const questsOn = (map: PlainsMap) => QUEST_IDS.filter((id) => QUESTS[id].map === map);

export const questOpen = (id: QuestId, quests: Quests) => {
  const before = questBefore(id);
  return before === null || quests[before]?.doneAt !== undefined;
};

export type QuestMark = "gold" | "ready" | "grey" | null;

export const questReady = (id: QuestId, saved: QuestState | undefined, unsaved: Kills = {}) => {
  if (!saved || saved.doneAt !== undefined) return false;
  const had = heldOf(id, saved);
  const fresh: Goal = unsaved;
  return entriesOf(questGoalOf(id, saved)).every(([kind, count]) => (had[kind] ?? 0) + (fresh[kind] ?? 0) >= count);
};

export const questMark = (quests: Quests, map: PlainsMap, unsaved: Kills = {}): QuestMark => {
  for (const id of questsOn(map)) if (questReady(id, quests[id], unsaved)) return "ready";
  for (const id of questsOn(map)) {
    const quest = quests[id];
    if (!quest) return questOpen(id, quests) ? "gold" : null;
    if (quest.doneAt === undefined) return "grey";
  }
  return null;
};

export const questTargetsBefore = (id: QuestId) => {
  const before = QUEST_GOALS_BEFORE[id];
  return before ? knownOf(before) : null;
};
const killsToward = (targets: Counted, quest: Pick<QuestState, "kills" | "killsBy">): Goal => {
  if (quest.killsBy) return quest.killsBy;
  return targets.length === 0 ? {} : { [targets[0][0]]: Math.min(quest.kills, targets[0][1]) };
};
const shareOf = (targets: Counted, had: Goal) => {
  const need = targets.reduce((sum, [, count]) => sum + count, 0);
  return need === 0 ? 1 : Math.min(1, targets.reduce((sum, [kind, count]) => sum + Math.min(count, had[kind] ?? 0), 0) / need);
};
const asShare = (targets: readonly (readonly [MonsterKind, number])[], share: number): Kills => {
  if (share >= 1) return Object.fromEntries(targets);
  const total = targets.reduce((sum, [, count]) => sum + count, 0);
  const want = Math.min(total - 1, Math.ceil(share * total - 1e-9));
  const shown: Kills = Object.fromEntries(targets.map(([kind, count]) => [kind, Math.floor(share * count)]));
  const byRest = targets.map(([kind, count], i) => ({ kind, rest: share * count - Math.floor(share * count), room: count - Math.floor(share * count), i })).sort((a, b) => b.rest - a.rest || a.i - b.i);
  let left = want - progressTotal(shown);
  for (const { kind, room } of byRest) {
    if (left <= 0) break;
    const add = Math.min(1, left, room);
    shown[kind] = (shown[kind] ?? 0) + add;
    left -= add;
  }
  return shown;
};
const heldOf = (id: QuestId, quest: Pick<QuestState, "kills" | "killsBy" | "progress" | "goal">): Goal => {
  if (quest.goal) return quest.progress ?? {};
  if (quest.progress) return quest.progress;
  const before = QUEST_GOALS_BEFORE[id];
  if (!before) return killsToward(questTargets(id), quest);
  const old = knownOf(before);
  return asShare(questTargets(id), shareOf(old, killsToward(old, quest)));
};
const towardNow = (id: QuestId, quest: Pick<QuestState, "kills" | "killsBy" | "progress" | "goal">): Goal => (quest.goal && !sameGoal(quest.goal, QUESTS[id].goal) ? asShare(questTargets(id), shareOf(entriesOf(quest.goal), quest.progress ?? {})) : heldOf(id, quest));
const forOlderApps = (id: QuestId, progress: Kills): Pick<QuestState, "kills" | "killsBy"> => {
  const before = QUEST_GOALS_BEFORE[id];
  const targets = before ? knownOf(before) : questTargets(id);
  const shown = before ? asShare(targets, shareOf(questTargets(id), progress)) : progress;
  return { kills: progressTotal(shown), ...(targets.length > 1 ? { killsBy: shown } : {}) };
};

export const questProgress = (id: QuestId, saved: QuestState | undefined, unsaved: Kills): Kills | null => {
  if (!saved) return null;
  const had = heldOf(id, saved);
  const progress: Kills = {};
  for (const [kind, count] of questTargetsOf(id, saved)) progress[kind] = saved.doneAt !== undefined ? count : Math.min(count, (had[kind] ?? 0) + (unsaved[kind] ?? 0));
  return progress;
};

export const progressTotal = (progress: Kills) => Object.values(progress).reduce((sum: number, n) => sum + (n ?? 0), 0);

export const questProgressText = (id: QuestId, progress: Kills, saved?: QuestState) => {
  const others = questOthers(id, saved);
  return [...questTargetsOf(id, saved).map(([kind, count]) => `${progress[kind] ?? 0} / ${count} ${MONSTERS[kind].plural}`), ...(others ? [`${others.got} / ${others.need} other monsters`] : [])].join(", ");
};

export const questAccepted = (id: QuestId, now: number, showsSavedGoal = false): QuestState => ({
  kills: 0,
  acceptedAt: now,
  progress: Object.fromEntries(questTargets(id).map(([kind]) => [kind, 0])),
  goal: QUESTS[id].goal,
  ...(!showsSavedGoal && QUEST_GOALS_BEFORE[id] ? { oldGoal: true } : {}),
});

/**
 * Counts a save's kills towards each quest taken. With the kills' times
 * (rooms since #764), only those after the quest was accepted count, so kills
 * waiting in the room's batch when you accept don't finish it (Greptile on #764).
 */
export const questsAfterKills = (quests: Quests, killsBy: Kills, killedAt?: KillTimes, map?: PlainsMap, unseen?: readonly string[]) => {
  const next: Quests = { ...quests };
  const ready: QuestId[] = [];
  for (const id of QUEST_IDS) {
    const quest = next[id];
    const targets = questTargets(id);
    if (!quest || quest.doneAt !== undefined || questReady(id, quest) || (map !== undefined && QUESTS[id].map !== map)) continue;
    const since = quest.acceptedAt;
    const counts = (kind: MonsterKind) => {
      const all = Math.max(0, killsBy[kind] ?? 0);
      const times = killedAt?.[kind];
      return times === undefined ? all : Math.min(all, times.filter((at) => at >= since).length);
    };
    const had = towardNow(id, quest);
    const progress: Kills = {};
    for (const [kind, count] of targets) progress[kind] = Math.min(count, (had[kind] ?? 0) + counts(kind));
    const fill = (kinds: readonly (readonly [MonsterKind, number])[], more: number) => {
      let left = more;
      for (const [kind, count] of kinds) {
        const add = Math.max(0, Math.min(left, count - (progress[kind] ?? 0)));
        progress[kind] = (progress[kind] ?? 0) + add;
        left -= add;
      }
      return left;
    };
    const onMap = new Set<string>([...mapMonsterKinds(QUESTS[id].map).map(plainKind), ...livedHere(QUESTS[id].map)]);
    const spare = Object.keys(killsBy).filter((kind) => isMonsterKind(kind) && onMap.has(kind)).reduce((sum, kind) => sum + counts(kind as MonsterKind), 0) - targets.reduce((sum, [kind]) => sum + Math.max(0, (progress[kind] ?? 0) - (had[kind] ?? 0)), 0);
    const showsOldGoal = QUEST_GOALS_BEFORE[id] !== undefined && (quest.goal === undefined || quest.oldGoal === true);
    if (unseen === undefined) fill(targets, spare);
    else {
      const before = showsOldGoal ? QUEST_GOALS_BEFORE[id] : quest.goal && !sameGoal(quest.goal, QUESTS[id].goal) ? quest.goal : undefined;
      const askedForBefore = before ? knownOf(before) : [];
      const uncounted = askedForBefore.reduce((sum, [kind]) => sum + counts(kind) - Math.max(0, (progress[kind] ?? 0) - (had[kind] ?? 0)), 0);
      const oldTotal = before ? entriesOf(before).reduce((sum, [, count]) => sum + count, 0) : 1;
      fill(targets, Math.ceil((uncounted * questCount(id)) / oldTotal));
      fill(targets.filter(([kind]) => unseen.includes(kind)), spare - uncounted);
    }
    if (targets.every(([kind]) => (progress[kind] ?? 0) === (had[kind] ?? 0))) continue;
    const done = targets.every(([kind, count]) => (progress[kind] ?? 0) >= count);
    next[id] = { ...quest, ...forOlderApps(id, progress), progress, goal: QUESTS[id].goal, ...(showsOldGoal ? { oldGoal: true } : {}) };
    if (done) ready.push(id);
  }
  return { quests: next, ready };
};

import { compareVersions, isAppVersion } from "./appLinks";
import { isMasteryId, MASTERIES, MASTERY_IDS, masteriesOver, masteryCooldown, type Mastered, type MasteryId } from "./plainsMasteries";
import { cooldownOf, isSkillId, longerCooldown, SKILLS, skillLevel, type Learned, type SkillId } from "./plainsSkills";
import { BEAM, GALE, isUltimateId, ULTIMATE_OF, ULTIMATES, type UltimateId } from "./plainsUltimates";

export type WeaponKind = "bow" | "dagger" | "greatsword" | "staff";

type JobSpec = {
  name: string;
  npc: string;
  weapon: WeaponKind;
  hpMultiplier: number;
  critChance: number;
  critMultiplier: number;
  swingSpeed: number;
  walkMultiplier: number;
};

export const JOB_MIN_LEVEL = 10;
export const JOB_RESET_COINS = 200;
/** Switching paths at Wilfred (docs/plains/plans/skills-layer3.md, Q7): 50 coins for each layer reset. */
export const PATH_RESET_COINS = 50;
/** 25, then 17 (70%, rounded down, 10 Dec 2026), then 11 (70% of 17, rounded down, 15 Dec), then 7 (23 Dec), with every quest's coins. */
export const CLASS_QUEST_COINS = 2;
export const CLASS_QUEST_LEDGER_ITEM = "class-quest";
export const CLASS_MIN_APP_VERSION = "2.16.0";

export const canChooseClassVersion = (version: string | undefined): boolean =>
  typeof version === "string" && isAppVersion(version) && compareVersions(version, CLASS_MIN_APP_VERSION) >= 0;

export const JOBS = {
  mage: { name: "Mage", npc: "npc:sijin", weapon: "staff", hpMultiplier: 0.8, critChance: 0.05, critMultiplier: 1.5, swingSpeed: 1, walkMultiplier: 1 },
  archer: { name: "Archer", npc: "npc:josh", weapon: "bow", hpMultiplier: 0.85, critChance: 0.07, critMultiplier: 1.5, swingSpeed: 1, walkMultiplier: 1 },
  rogue: { name: "Rogue", npc: "npc:wilfred", weapon: "dagger", hpMultiplier: 0.85, critChance: 0.15, critMultiplier: 1.5, swingSpeed: 1.2, walkMultiplier: 1.15 },
  warrior: { name: "Warrior", npc: "npc:joshq", weapon: "greatsword", hpMultiplier: 1.25, critChance: 0.05, critMultiplier: 1.5, swingSpeed: 1, walkMultiplier: 1 },
} as const satisfies Record<string, JobSpec>;

export type Job = keyof typeof JOBS;
export const JOB_IDS = Object.keys(JOBS) as Job[];
export const isJob = (id: unknown): id is Job => typeof id === "string" && Object.hasOwn(JOBS, id);
export const jobOf = (raw: unknown): Job | undefined => (isJob(raw) ? raw : undefined);

export const hpMultiplier = (job?: Job) => (job ? JOBS[job].hpMultiplier : 1);
export const critChanceOf = (job?: Job) => (job ? JOBS[job].critChance : 0);
export const critMultiplierOf = (job?: Job) => (job ? JOBS[job].critMultiplier : 1);
export const swingSpeedOf = (job?: Job) => (job ? JOBS[job].swingSpeed : 1);
export const walkMultiplier = (job?: Job) => (job ? JOBS[job].walkMultiplier : 1);

export const jobPoints = (level: number) => {
  const at = Math.floor(level);
  return at >= JOB_MIN_LEVEL ? 3 + (at - JOB_MIN_LEVEL) : 0;
};

/** A class skill's top rank. Until 17 Dec 2026 it was 10: rank r is worth that old rank 2r (`OLD_RANKS_A_RANK`). */
export const JOB_SKILL_MAX = 5;
/** The top rank before ranks went to 5, which saved lists older apps read are still written in (`oldUnits`). */
export const OLD_JOB_SKILL_MAX = 10;
const OLD_RANKS_A_RANK = OLD_JOB_SKILL_MAX / JOB_SKILL_MAX;
/** At the top rank a skill does 10% more (damage, heal, guard, shield) and its cooldown is 10% shorter than the old rank 10's. */
const TOP_RANK_MORE = 1.1;
const TOP_RANK_COOLDOWN = 0.9;
const JOB_SKILL_SLOTS = 4;

type Scale = readonly [number, number];
type BasicShape = "ranged" | "stab" | "arc";
type BasicSpec = { name: string; shape: BasicShape; ms: number; hitAtMs: number; reach: number; share: number; knockback?: number; stunMs?: number };

export const JOB_BASICS = {
  mage: { name: "Arcane Claw", shape: "ranged", ms: 1200, hitAtMs: 450, reach: 4.5, share: 1.16, knockback: 0.15, stunMs: 340 },
  archer: { name: "Arrow", shape: "ranged", ms: 1500, hitAtMs: 650, reach: 5.5, share: 1.15, knockback: 0.15, stunMs: 400 },
  rogue: { name: "Stab", shape: "stab", ms: 720, hitAtMs: 313, reach: 1.5, share: 1 },
  warrior: { name: "Greatsword arc", shape: "arc", ms: 1100, hitAtMs: 500, reach: 2, share: 1.5 },
} as const satisfies Record<Job, BasicSpec>;

type JobSkillRow = {
  job: Job;
  name: string;
  blurb: string;
  /** An upgrade names the class skill it comes from: learned once that skill is at its top rank, in its place (docs/adr/0026). */
  from?: string;
  charge: boolean;
  cooldownMs: Scale;
  lastsMs: number;
  hitsAtMs?: readonly number[];
  damage?: Scale;
  /**
   * Which round of upgrades this one came in, when it isn't the first (Triple Claw and Fireball, 2.17.38). A phone
   * says in its hello the latest round it can draw, and is told the skill a later upgrade comes from instead.
   */
  set?: number;
  /** What monsters around the target take (Fireball): less than the target, and it grows each rank. */
  splash?: Scale;
  /** How many times it lands, for a skill that pulses: Warp's wormhole, Sanctuary's circle, Falling Star's one arrow, and the most volleys of an Arrow Storm. */
  pulses?: number;
  /** How far a pulse drags a monster towards its middle (Warp), in units. */
  pull?: number;
  /** What it soaks up on each fighter it covers (Guardian Light), in HP, and for how long. */
  shield?: Scale;
  shieldMs?: number;
  /** How long its target can't move (Pinning Shot), in ms. */
  pinMs?: Scale;
  /** How many monsters one cast can hit, one arrow each (Scatter Shot). */
  fan?: number;
  /** How long after the cast it lands (Falling Star), in ms. */
  landsMs?: number;
  /** Its own chance of a critical hit (Backstab), in place of the class's. */
  critChance?: Scale;
  /** How long after the cast the next stab is primed (Shadow Step), in ms (to the nearest 0.1 s), and what it adds to a critical hit's multiplier. */
  primeMs?: Scale;
  primed?: Scale;
  /** How long the monsters chasing you lose you (Smoke Bomb), in ms. */
  lostMs?: Scale;
  /** How far either side of straight ahead a forward fan reaches (Dagger Volley), in radians. */
  halfAngle?: number;
  /** How long the monster it hits can't move or attack (Charge, Stunning Charge), in ms. */
  dazeMs?: Scale;
  /** Nothing knocks you back while its guard lasts (Fortress). */
  steady?: boolean;
  /** What a burn does each second, in weapon hits: on the monster a Pyroblast hit (`pulses` times), or on every monster in a Hallowed Ground. */
  burn?: Scale;
  /** What a wormhole's last pulse does as it collapses (Singularity), in weapon hits. */
  collapse?: Scale;
  /** Lifeward: how long it keeps each player it covers from falling, in ms, and the share of their top HP a save heals. */
  wardMs?: Scale;
  wardHeal?: Scale;
  /** Which of its hits is always a critical one (Deadeye's third arrow), counted from 1. */
  sureCrit?: number;
  /** While its pin lasts, how much more the caster's own hits do on the monster (Nailing Shot), as a share. */
  nailed?: Scale;
  /** How long a monster it hits can't start a move (Suppressing Fire), in ms. */
  hushMs?: Scale;
  /** How long a wall of volleys runs across the aim (Storm Wall), in units: `radius` is half its depth. */
  length?: Scale;
  /** The time between one great arrow and the next (Starfall), in ms. */
  gapMs?: number;
  /** How many stabs one cast primes (Twin Shadows), where Shadow Step primes one. */
  primes?: number;
  /** How long the smoke it leaves stays (Smoke Screen), in ms: every player in it is lost to the monsters chasing them. */
  cloudMs?: Scale;
  /** How fast you walk while it lasts (Cyclone), as a share of your pace. */
  pace?: number;
  /** The barb left in each monster it hits (Barbed Volley): what the next hit on it from anyone tears out, in weapon hits of the thrower, and how long it stays, in ms. */
  barb?: Scale;
  barbMs?: number;
  /** The guard it gives every other player in its radius (War Cry). */
  othersCut?: Scale;
  /** How long a boss it hits can't start a move (Stagger Blow), as a share of `hushMs`: a boss's move is broken too. */
  bossHush?: number;
  /** Hits all round you every this many ms while you hold it (Tempest), `pulses` at most, walking at `pace`. */
  spinMs?: number;
  /** How many monsters it carries along to where you stop (Battering Ram), and each one's share of the first's hit. */
  carry?: Scale;
  carried?: number;
  /** What each monster that hurts you while the guard lasts takes back (Thornwall), in weapon hits. */
  thorns?: Scale;
  /** How much harder every other player it covers hits, and how much quicker they walk, while it lasts (Rallying Cry). */
  rally?: Scale;
  /** The next swing on the monster it hits, within this many ms, is a sure critical hit (Juggernaut). */
  sureSwingMs?: number;
  /**
   * A fourth class skill (docs/plains/plans/skills-layer3.md, section 4): it opens at this level, on the F ring, where
   * the first three open from the start.
   */
  opensAt?: number;
  /** How fast it travels, in units a second (Arcane Orb's orb), and how far apart its hits on one monster land. */
  speed?: number;
  /** Each monster it touches bursts (Orb Explosion): this share to every monster within `burstRadius` of it, it too. */
  burst?: Scale;
  burstRadius?: number;
  /** A monster a burst kills bursts again, once, at this share (Chain Reaction). */
  chain?: number;
  heal?: Scale;
  steal?: number;
  stealCap?: number;
  radius?: Scale;
  reach?: Scale;
  distance?: Scale;
  safeMs?: Scale;
  cut?: Scale;
  wallMs?: Scale;
  fullMs?: number;
  minHoldMs?: number;
  smallest?: number;
  weakest?: number;
  moveMs?: number;
  knockback?: number;
  stunMs?: number;
  /**
   * Hawk Companion (and its upgrades): how long the hawk stays once called, pecking the monster its Archer hit last
   * once every `gapMs`. Its `lastsMs` is the call alone: the Archer shoots on meanwhile.
   */
  hawkMs?: number;
  /** Sky Hunter: every `diveEvery`-th peck is a dive at this share instead, stunning `diveStunMs` (a steady boss not). */
  dive?: Scale;
  diveEvery?: number;
  diveStunMs?: number;
  /**
   * Scout Hawk and Eagle Eye: a monster it marks takes this share more from everyone, for `markMs` from the mark. Scout
   * Hawk marks what it pecks; Eagle Eye each of the last `marks` monsters its Archer hit.
   */
  spot?: number;
  markMs?: number;
  marks?: number;
  /**
   * Shadow Clone (and its upgrades): `clones` shadows stay `cloneMs` once called, each copying a share of every hit
   * its Rogue lands (Twin Fang and Shadow Dance: only on their target, `cloneOn: "target"`) on the same monster. The
   * share rises across their stay from `cloneFrom` to the row's `damage` at its end. Shadow Dance copies a critical hit
   * as one (`cloneCrits`); the rest copy what it would have been without.
   */
  cloneMs?: number;
  cloneFrom?: number;
  clones?: number;
  cloneOn?: "target" | "every";
  cloneCrits?: true;
  /**
   * Leap (and its upgrades): held and aimed like a rain, the Warrior leaps to the spot in `airMs`, unhurt, and lands on
   * every monster within the row's `radius`. Aftershock's second ring, `ringMs` after the landing, hits within
   * `ringRadius` for `ring`. Guardian Leap lands by the party member in most trouble within `guardReach` (else where
   * aimed) and turns every monster within `tauntRadius` of them on the Warrior for `tauntMs`; Last Stand's, on landing,
   * also have them take `cut` less for `wallMs` and the Warrior stand steady as long.
   */
  airMs?: number;
  ring?: Scale;
  ringRadius?: number;
  ringMs?: number;
  guardReach?: number;
  tauntRadius?: number;
  tauntMs?: number;
};

const RANGED_STUN_MS = 300;
/** A melee hit's stun: the room's `HIT_STUN_MS`, which a row with no `stunMs` falls back to. Said again here for the multi-hit rows that keep it. */
export const MELEE_STUN_MS = 800;
/** Flurry's stun a stab: its stabs come every 140 ms, so it holds its one monster from the lunge to the last stab and 300 ms on. */
const FLURRY_STUN_MS = 300;
/** Cyclone's stun a spin: its spins come every 250 ms, so a monster in the ring moves 100 ms between them (Fable on #1020). */
const CYCLONE_STUN_MS = 150;
/** Tempest's stun a hit: its hits come every 400 ms, so a monster in the ring moves 200 ms between them. */
const TEMPEST_STUN_MS = 200;
const RAIN_STUN_MS = 200;
/**
 * How far Blink and its upgrades take you, of what they did before 2.17.210 (Daniel, 20 Dec 2026: "decrease the range of
 * the dodge skills for mage by 30% overall, especially the mage tp"). Both numbers of a row are cut, so every rank is.
 */
export const MAGE_BLINK_SHORTER = 0.7;
const shorter = (n: number) => Math.round(n * MAGE_BLINK_SHORTER * 1e6) / 1e6;
const blinkDistance = (first: number, aRank: number): Scale => [shorter(first), shorter(aRank)];

/** Each row's numbers are written in the old ranks 1 to 10 (rank r reads old rank 2r: `atRank`); the comments in it count those. */
export const JOB_SKILL_TABLE = {
  twinclaw: { job: "mage", name: "Twin Claw", blurb: "Two quick claw swipes at your locked or closest monster in reach.", charge: false, cooldownMs: [6000, -200], lastsMs: 600, hitsAtMs: [200, 420], damage: [1, 0.05], reach: [JOB_BASICS.mage.reach, 0], knockback: 0.1, stunMs: RANGED_STUN_MS },
  // Cooldowns are stored before `longerCooldown`'s 1.3: 4615.4 falling 76.92 a rank shows 6 s at rank 1 and 0.1 s less each rank, 5.1 s at rank 10; 4200 shows 5.5 s.
  tripleclaw: { job: "mage", name: "Triple Claw", blurb: "Three quick claw swipes at your locked or closest monster in reach.", from: "twinclaw", charge: false, cooldownMs: [4615.4, -76.92], lastsMs: 800, hitsAtMs: [200, 420, 640], damage: [1.1, 0.05], reach: [JOB_BASICS.mage.reach, 0], knockback: 0.1, stunMs: RANGED_STUN_MS },
  fireball: { job: "mage", name: "Fireball", blurb: "A ball of fire at your locked or closest monster in reach. It bursts on the monster it hits, and the monsters around that one take a smaller hit.", from: "twinclaw", charge: false, cooldownMs: [4200, 0], lastsMs: 800, hitsAtMs: [550], damage: [3.1, 0.1111], splash: [1.2, 0.1556], radius: [1.5, 0.0556], reach: [JOB_BASICS.mage.reach, 0], knockback: 0.3, stunMs: RANGED_STUN_MS },
  // Blink's and Group Heal's upgrades keep their skill's rank-10 cooldown: 5300 shows 6.89 s, 10500 shows 13.65 s.
  warp: { job: "mage", name: "Warp", blurb: "Blink further and leave a wormhole where you stood. It drags the monsters on it towards its middle and hurts them a little each pulse.", from: "blink", set: 2, charge: false, cooldownMs: [5300, 0], lastsMs: 50, damage: [0.1, 0.01111], radius: [1.6, 0.0667], distance: blinkDistance(5, 0.0556), moveMs: 50, pulses: 6, pull: 0.6, stunMs: RANGED_STUN_MS },
  novastep: { job: "mage", name: "Nova Step", blurb: "Blink further and burst where you land, hitting every monster around you. Nothing can touch you for a moment.", from: "blink", set: 2, charge: false, cooldownMs: [5300, 0], lastsMs: 250, hitsAtMs: [100], damage: [1.5, 0.1], radius: [1.5, 0.0556], distance: blinkDistance(5, 0.0556), safeMs: [400, 33.3333], moveMs: 50, knockback: 0.6 },
  sanctuary: { job: "mage", name: "Sanctuary", blurb: "Hold and aim with the stick, let go to lay a healing circle there. It stays 6 seconds and heals you, and everyone else in it twice as much, each second.", from: "groupheal", set: 2, charge: true, cooldownMs: [10500, 0], lastsMs: 300, heal: [12, 1.3333], radius: [3.4, 0.0667], reach: [4.5, 0], fullMs: 300, minHoldMs: 300, pulses: 6 },
  guardianlight: { job: "mage", name: "Guardian Light", blurb: "Heal yourself, and everyone else around you twice as much, at once, and put a shield on everyone it reaches.", from: "groupheal", set: 2, charge: false, cooldownMs: [10500, 0], lastsMs: 300, heal: [56, 4], radius: [3.4, 0], shield: [20, 3.3333], shieldMs: 5000 },
  blink: { job: "mage", name: "Blink", blurb: "Vanish and reappear a short way off, the way the stick points or you face, past a wall if there is ground beyond it. The walls of The Ruins 3, The Mountains 3, The Caverns 4, The Metro 4 and party dungeons stop it.", charge: false, cooldownMs: [8000, -300], lastsMs: 50, distance: blinkDistance(3.5, 0.15), moveMs: 50 },
  groupheal: { job: "mage", name: "Group Heal", blurb: "Hold to grow a healing circle, let go to heal yourself, and everyone else inside it twice as much.", charge: true, cooldownMs: [15000, -500], lastsMs: 300, heal: [25, 3], radius: [2.5, 0.1], fullMs: 1500, minHoldMs: 300, smallest: 1.2, weakest: 0.4 },
  // The Mage's layer 3 (docs/plains/plans/skills-layer3.md, section 3), the sixth round: one under each upgrade, opened at
  // its upgrade's rank 5. Rank 1 to 5 is old rank 2 to 10, so each scale is [rank 1 - step, step] with step = (rank 5 - rank 1) / 8.
  // Claw Barrage's cooldown falls from 5.1 s to 4.9 s (3923.1 to 3769.2 before `longerCooldown`); the rest keep their upgrade's.
  // A burn's tick never stuns (`strike`'s `burn`); Hallowed Ground's `stunMs: 0` says so where its row is read (Fable on #1013).
  clawbarrage: { job: "mage", name: "Claw Barrage", blurb: "Four claw swipes at your locked or closest monster in reach.", from: "tripleclaw", set: 6, charge: false, cooldownMs: [3942.31, -19.2308], lastsMs: 1000, hitsAtMs: [200, 420, 640, 860], damage: [1.21, 0.01], reach: [JOB_BASICS.mage.reach, 0], knockback: 0.1, stunMs: RANGED_STUN_MS },
  pyroblast: { job: "mage", name: "Pyroblast", blurb: "A great ball of fire that bursts on the monster it hits and leaves it burning.", from: "fireball", set: 6, charge: false, cooldownMs: [4200, 0], lastsMs: 800, hitsAtMs: [550], damage: [4.35, 0.05], splash: [2.575, 0.025], radius: [2.175, 0.025], burn: [0.14375, 0.00625], pulses: 3, reach: [JOB_BASICS.mage.reach, 0], knockback: 0.3, stunMs: RANGED_STUN_MS },
  singularity: { job: "mage", name: "Singularity", blurb: "Blink and leave a deeper wormhole: it drags harder and collapses with a bang.", from: "warp", set: 6, charge: false, cooldownMs: [5300, 0], lastsMs: 50, damage: [0.1975, 0.0025], collapse: [0.55, 0.05], radius: [2.4, 0], distance: blinkDistance(5, 0.0556), moveMs: 50, pulses: 7, pull: 0.8, stunMs: RANGED_STUN_MS },
  shockstep: { job: "mage", name: "Shock Step", blurb: "Blink and burst where you land, stunning every monster around you.", from: "novastep", set: 6, charge: false, cooldownMs: [5300, 0], lastsMs: 250, hitsAtMs: [100], damage: [2.55, 0.05], radius: [2.15, 0.05], distance: blinkDistance(5, 0.0556), safeMs: [700, 0], dazeMs: [1100, 100], moveMs: 50, knockback: 0.6 },
  hallowedground: { job: "mage", name: "Hallowed Ground", blurb: "Hold and aim with the stick, let go to lay a wide circle there. It heals everyone in it and burns every monster in it, each second, for 6 seconds.", from: "sanctuary", set: 6, charge: true, cooldownMs: [10500, 0], lastsMs: 300, heal: [27, 1], burn: [0.1375, 0.0125], radius: [4.875, 0.125], reach: [4.5, 0], fullMs: 300, minHoldMs: 300, pulses: 6, stunMs: 0 },
  lifeward: { job: "mage", name: "Lifeward", blurb: "Heal and shield everyone around you. Anyone it covers who would fall is saved instead.", from: "guardianlight", set: 6, charge: false, cooldownMs: [10500, 0], lastsMs: 300, heal: [97.5, 2.5], radius: [3.4, 0], shield: [56.25, 3.75], shieldMs: 6000, wardMs: [7500, 500], wardHeal: [0.18125, 0.01875] },
  // The Archer's upgrades, the third round. Triple Shot's cooldown is Triple Claw's: 6 s at rank 1 and 0.1 s less each rank. The rest keep their skill's rank-10 cooldown: 4200 shows 5.46 s, 5300 6.89 s, 9500 12.35 s.
  tripleshot: { job: "archer", name: "Triple Shot", blurb: "Three arrows in quick succession at your locked or closest monster in reach, or straight ahead when none is.", from: "doubleshot", set: 3, charge: false, cooldownMs: [4615.4, -76.92], lastsMs: 850, hitsAtMs: [250, 450, 650], damage: [1.1, 0.042222], reach: [JOB_BASICS.archer.reach, 0], knockback: 0.1, stunMs: RANGED_STUN_MS },
  piercingarrow: { job: "archer", name: "Piercing Arrow", blurb: "One heavy arrow at your locked or closest monster in reach, or straight ahead when none is. It flies on through every monster in its line, and those behind the first take a smaller hit.", from: "doubleshot", set: 3, charge: false, cooldownMs: [4200, 0], lastsMs: 700, hitsAtMs: [450], damage: [2.8, 0.11111], splash: [1.1, 0.15556], reach: [JOB_BASICS.archer.reach, 0], knockback: 0.3, stunMs: RANGED_STUN_MS },
  pinningshot: { job: "archer", name: "Pinning Shot", blurb: "Roll backwards while loosing an arrow that pins its target to the spot. A pinned monster can't move, but still hurts whoever is beside it. A boss takes the hit and is never pinned.", from: "rollshot", set: 3, charge: false, cooldownMs: [5300, 0], lastsMs: 500, hitsAtMs: [200], damage: [1.4, 0.077778], pinMs: [1500, 166.6667], reach: [JOB_BASICS.archer.reach, 0], distance: [2.5, 0], moveMs: 500, knockback: 0.15, stunMs: RANGED_STUN_MS },
  scattershot: { job: "archer", name: "Scatter Shot", blurb: "Roll backwards while loosing a fan of three arrows, one each at up to three monsters in front of you.", from: "rollshot", set: 3, charge: false, cooldownMs: [5300, 0], lastsMs: 500, hitsAtMs: [200], damage: [1.3, 0.066667], fan: 3, reach: [JOB_BASICS.archer.reach, 0], distance: [2.5, 0], moveMs: 500, knockback: 0.15, stunMs: RANGED_STUN_MS },
  arrowstorm: { job: "archer", name: "Arrow Storm", blurb: "Hold to aim a wider volley, let go to rain arrows on the spot: the longer the hold, the longer the storm.", from: "arrowrain", set: 3, charge: true, cooldownMs: [9500, 0], lastsMs: 300, damage: [0.45, 0.022222], radius: [2.4, 0.066667], reach: [JOB_BASICS.archer.reach, 0], fullMs: 1500, minHoldMs: 300, pulses: 8, knockback: 0.1, stunMs: RAIN_STUN_MS },
  fallingstar: { job: "archer", name: "Falling Star", blurb: "Hold and aim, let go to call one great arrow down on the spot. It lands a moment later, on a mark everyone can see, and hits every monster there.", from: "arrowrain", set: 3, charge: true, cooldownMs: [9500, 0], lastsMs: 300, damage: [4, 0.222222], radius: [1.6, 0.044444], reach: [JOB_BASICS.archer.reach, 0], fullMs: 300, minHoldMs: 300, pulses: 1, landsMs: 800, knockback: 0.6, stunMs: RANGED_STUN_MS },
  // The Archer's layer 3 (docs/plains/plans/skills-layer3.md, section 3), the seventh round, as the Mage's: rank 1 to 5 is
  // old rank 2 to 10, so each scale is [rank 1 - step, step] with step = (rank 5 - rank 1) / 8. Deadeye's 5.8 s is
  // 4461.54 before `longerCooldown`; the rest keep their upgrade's.
  deadeye: { job: "archer", name: "Deadeye", blurb: "Three arrows at your locked or closest monster, from further off than Triple Shot. The last is always a critical hit.", from: "tripleshot", set: 7, charge: false, cooldownMs: [4461.54, 0], lastsMs: 850, hitsAtMs: [250, 450, 650], damage: [1.49375, 0.00625], reach: [7, 0], sureCrit: 3, knockback: 0.1, stunMs: RANGED_STUN_MS },
  ballistabolt: { job: "archer", name: "Ballista Bolt", blurb: "A great bolt through every monster in its line. The first it hits is knocked well back, and those behind take a smaller hit.", from: "piercingarrow", set: 7, charge: false, cooldownMs: [4200, 0], lastsMs: 700, hitsAtMs: [450], damage: [3.95, 0.05], splash: [2.5625, 0.0375], reach: [7, 0], knockback: 1.5, stunMs: RANGED_STUN_MS },
  nailingshot: { job: "archer", name: "Nailing Shot", blurb: "Roll backwards and nail your target to the spot. While it's held, your own hits on it do more. A boss is never nailed down, but takes the extra all the same.", from: "pinningshot", set: 7, charge: false, cooldownMs: [5300, 0], lastsMs: 500, hitsAtMs: [200], damage: [2.275, 0.025], pinMs: [2937.5, 62.5], nailed: [0.055, 0.005], reach: [JOB_BASICS.archer.reach, 0], distance: [2.5, 0], moveMs: 500, knockback: 0.15, stunMs: RANGED_STUN_MS },
  suppressingfire: { job: "archer", name: "Suppressing Fire", blurb: "Roll backwards loosing three arrows, one each at up to three monsters in front of you. A monster they hit can't start a move for a while.", from: "scattershot", set: 7, charge: false, cooldownMs: [5300, 0], lastsMs: 500, hitsAtMs: [200], damage: [2.075, 0.025], fan: 3, hushMs: [1875, 125], reach: [JOB_BASICS.archer.reach, 0], distance: [2.5, 0], moveMs: 500, knockback: 0.15, stunMs: RANGED_STUN_MS },
  stormwall: { job: "archer", name: "Storm Wall", blurb: "Hold and aim, let go to rain eight volleys of arrows along a wall across your aim. A monster walking into it is pushed back and held there.", from: "arrowstorm", set: 7, charge: true, cooldownMs: [9500, 0], lastsMs: 300, damage: [0.7875, 0.0125], length: [5.875, 0.125], radius: [0.8, 0], reach: [JOB_BASICS.archer.reach, 0], fullMs: 300, minHoldMs: 300, pulses: 8, knockback: 0.15, stunMs: RAIN_STUN_MS },
  starfall: { job: "archer", name: "Starfall", blurb: "Hold and aim, let go to call three great arrows down one after another, along your aim. Each lands on a mark everyone can see.", from: "fallingstar", set: 7, charge: true, cooldownMs: [9500, 0], lastsMs: 300, damage: [2.075, 0.025], radius: [1.8, 0], reach: [JOB_BASICS.archer.reach, 0], fullMs: 300, minHoldMs: 300, pulses: 3, landsMs: 800, gapMs: 500, knockback: 0.6, stunMs: RANGED_STUN_MS },
  doubleshot: { job: "archer", name: "Double Shot", blurb: "Two arrows in quick succession at your locked or closest monster in reach, or straight ahead when none is.", charge: false, cooldownMs: [6000, -200], lastsMs: 650, hitsAtMs: [250, 450], damage: [1.3, 0.005], reach: [JOB_BASICS.archer.reach, 0], knockback: 0.1, stunMs: RANGED_STUN_MS },
  rollshot: { job: "archer", name: "Roll Shot", blurb: "Roll backwards out of trouble while loosing an arrow at your locked or closest monster in reach, or straight ahead when none is.", charge: false, cooldownMs: [8000, -300], lastsMs: 500, hitsAtMs: [200], damage: [0.9, 0.03], reach: [JOB_BASICS.archer.reach, 0], distance: [2.5, 0], moveMs: 500, knockback: 0.15, stunMs: RANGED_STUN_MS },
  arrowrain: { job: "archer", name: "Arrow Rain", blurb: "Hold to aim a volley, let go to rain arrows on the spot: the longer the hold, the longer the rain.", charge: true, cooldownMs: [14000, -500], lastsMs: 300, damage: [0.4, 0.015], radius: [1.6, 0.05], reach: [JOB_BASICS.archer.reach, 0], fullMs: 1500, minHoldMs: 300, knockback: 0.1, stunMs: RAIN_STUN_MS },
  // The Warrior's layer 3 (docs/plains/plans/skills-layer3.md, section 3), the ninth round. Each keeps its upgrade's
  // cooldown at rank 5 (9.5 s, 8.2 s and 20.2 s once `longerCooldown` has it). Tempest's 105% a hit grows to 115%: the
  // plan gives no rank 5 (decided without Daniel).
  staggerblow: { job: "warrior", name: "Stagger Blow", blurb: "Hold to gather your strength, let go for one great blow on a monster in front of you that breaks the move it is making, a boss's too: it can't start another for a while.", from: "crushingblow", set: 9, charge: true, cooldownMs: [7307.7, 0], lastsMs: 550, hitsAtMs: [250], damage: [6.55, 0.05], reach: [2.8, 0], fullMs: 1200, minHoldMs: 300, weakest: 0.6, knockback: 1, hushMs: [1875, 125], bossHush: 0.5 },
  tempest: { job: "warrior", name: "Tempest", blurb: "Hold to keep spinning with your sword out, hitting every monster all around you as you walk. Let go to stop.", from: "whirlwind", set: 9, charge: true, cooldownMs: [7307.7, 0], lastsMs: 100, damage: [1.0375, 0.0125], radius: [3.8, 0], fullMs: 2000, minHoldMs: 400, pulses: 6, spinMs: 400, pace: 0.5, knockback: 0.1, stunMs: TEMPEST_STUN_MS },
  juggernaut: { job: "warrior", name: "Juggernaut", blurb: "Rush ahead into the first monster in your way and stun it. Your next swing on it within 2 s is a sure critical hit. A boss takes the hit and is never stunned.", from: "stunningcharge", set: 9, charge: false, cooldownMs: [6300, 0], lastsMs: 400, damage: [4.325, 0.075], distance: [1.2, 0], moveMs: 400, dazeMs: [2937.5, 62.5], knockback: 0.4, sureSwingMs: 2000 },
  batteringram: { job: "warrior", name: "Battering Ram", blurb: "Rush right through the monsters in your way and carry them along with you to where you stop.", from: "trample", set: 9, charge: false, cooldownMs: [6300, 0], lastsMs: 550, damage: [3.675, 0.025], distance: [4.9375, 0.0625], radius: [1, 0], moveMs: 500, knockback: 1.2, carry: [3.75, 0.25], carried: 0.75 },
  thornwall: { job: "warrior", name: "Thornwall", blurb: "Brace yourself harder than ever: take far less damage for a while, nothing knocks you back, and every monster that hurts you is hurt back.", from: "fortress", set: 9, charge: false, cooldownMs: [15500, 0], lastsMs: 300, cut: [0.615, 0.005], wallMs: [13750, 250], steady: true, thorns: [0.1125, 0.0075] },
  rallyingcry: { job: "warrior", name: "Rallying Cry", blurb: "A great shout: you, and every player near you, take less damage for a while, the others hit harder and walk quicker, and the monsters near you, a boss too, turn on you.", from: "warcry", set: 9, charge: false, cooldownMs: [15500, 0], lastsMs: 300, cut: [0.55, 0], othersCut: [0.44375, 0.00625], radius: [4.4375, 0.0625], wallMs: [12000, 0], rally: [0.09375, 0.00625] },
  // The Archer's fourth skill (PR 8, docs/plains/plans/skills-layer3.md, section 4): Hawk Companion from Lv. 20, then
  // Raptor and Scout Hawk, and a layer 3 under each. Its pecks don't push or stun (but Sky Hunter's dives).
  hawkcompanion: { job: "archer", name: "Hawk Companion", blurb: "Call your hawk. For 10 seconds it pecks the monster you hit last once a second, following you from target to target.", set: 11, opensAt: 20, charge: false, cooldownMs: [15385, 0], lastsMs: 300, damage: [0.2375, 0.0125], hawkMs: 10000, gapMs: 1000, knockback: 0, stunMs: 0 },
  raptor: { job: "archer", name: "Raptor", blurb: "A bigger hawk that stays longer and pecks harder, always at the monster you hit last.", from: "hawkcompanion", set: 11, charge: false, cooldownMs: [15385, 0], lastsMs: 300, damage: [0.3925, 0.0025], hawkMs: 12000, gapMs: 1000, knockback: 0, stunMs: 0 },
  scouthawk: { job: "archer", name: "Scout Hawk", blurb: "Your hawk pecks the monster you hit last, and marks it: while marked it takes more damage from everyone.", from: "hawkcompanion", set: 11, charge: false, cooldownMs: [15385, 0], lastsMs: 300, damage: [0.215, 0.005], hawkMs: 12000, gapMs: 1000, knockback: 0, stunMs: 0, spot: 0.1, markMs: 1500 },
  skyhunter: { job: "archer", name: "Sky Hunter", blurb: "Raptor's hawk, and every fourth peck is a dive: a heavy hit that stuns its monster for a moment. A steady boss isn't stunned.", from: "raptor", set: 11, charge: false, cooldownMs: [16923, 0], lastsMs: 300, damage: [0.4, 0.005], hawkMs: 12000, gapMs: 1000, knockback: 0, stunMs: 0, dive: [0.7, 0.005], diveEvery: 4, diveStunMs: 500 },
  eagleeye: { job: "archer", name: "Eagle Eye", blurb: "Scout Hawk's hawk, staying longer, and every monster you hit is marked for 4 seconds, the last three at once: they take more damage from everyone.", from: "scouthawk", set: 11, charge: false, cooldownMs: [15385, 0], lastsMs: 300, damage: [0.195, 0.005], hawkMs: 14000, gapMs: 1000, knockback: 0, stunMs: 0, spot: 0.1, markMs: 4000, marks: 3 },
  // The Mage's fourth skill (PR 7, docs/plains/plans/skills-layer3.md, section 4): Arcane Orb from Lv. 20, then Meteor
  // Orb and Orb Explosion, and a layer 3 under each.
  arcaneorb: { job: "mage", name: "Arcane Orb", blurb: "A slow orb of arcane light rolls out ahead of you. Each monster it passes is hit three times.", set: 10, opensAt: 20, charge: false, cooldownMs: [8460, 0], lastsMs: 300, damage: [0.375, 0.025], radius: [0.9, 0], distance: [5, 0], speed: 4, pulses: 3, gapMs: 200, knockback: 0.1, stunMs: RANGED_STUN_MS },
  meteororb: { job: "mage", name: "Meteor Orb", blurb: "Hold and aim, let go to call a burning star down on the spot. It lands a moment later, on a mark everyone can see, and hits every monster there.", from: "arcaneorb", set: 10, charge: true, cooldownMs: [7690, 0], lastsMs: 300, damage: [1.95, 0.05], radius: [2, 0], reach: [6, 0], fullMs: 300, minHoldMs: 300, pulses: 1, landsMs: 600, knockback: 0.6, stunMs: RANGED_STUN_MS },
  orbexplosion: { job: "mage", name: "Orb Explosion", blurb: "Arcane Orb's orb, and each monster it touches bursts, hurting every monster around it.", from: "arcaneorb", set: 10, charge: false, cooldownMs: [7690, 0], lastsMs: 300, damage: [0.6, 0], radius: [0.9, 0], distance: [5, 0], speed: 4, pulses: 3, gapMs: 200, burst: [0.3875, 0.0125], burstRadius: 1.5, knockback: 0.1, stunMs: RANGED_STUN_MS },
  meteorshower: { job: "mage", name: "Meteor Shower", blurb: "Hold and aim, let go to call three burning stars down one after another, along your aim. Each lands on a mark everyone can see.", from: "meteororb", set: 10, charge: true, cooldownMs: [7690, 0], lastsMs: 300, damage: [0.8375, 0.0125], radius: [1.5, 0], reach: [6, 0], fullMs: 300, minHoldMs: 300, pulses: 3, landsMs: 600, gapMs: 300, knockback: 0.3, stunMs: RANGED_STUN_MS },
  chainreaction: { job: "mage", name: "Chain Reaction", blurb: "Orb Explosion's orb and bursts, bigger, and a monster a burst kills bursts again.", from: "orbexplosion", set: 10, charge: false, cooldownMs: [7690, 0], lastsMs: 300, damage: [0.6, 0], radius: [0.9, 0], distance: [5, 0], speed: 4, pulses: 3, gapMs: 200, burst: [0.54375, 0.00625], burstRadius: 1.5, chain: 1, knockback: 0.1, stunMs: RANGED_STUN_MS },
  // The Rogue's layer 3 (docs/plains/plans/skills-layer3.md, section 3), the eighth round, as the Mage's and the
  // Archer's. Flurry's 6.1 s to 5.9 s and Smoke Screen's 8 s to 6 s are 4692.31 to 4538.46 and 6153.85 to 4615.38
  // before `longerCooldown`; the rest keep their upgrade's at rank 5. Twin Shadows' "+130% to +160%" is what each primed
  // stab adds to a critical hit's multiplier, as Shadow Step's `primed`.
  flurry: { job: "rogue", name: "Flurry", blurb: "Hold briefly, let go to lunge into the first monster in your way and stab it five times. The stabs heal you for a share of the damage they deal.", from: "triplestab", steal: 0.12, stealCap: 0.04, set: 8, charge: true, cooldownMs: [4711.54, -19.231], lastsMs: 800, hitsAtMs: [140, 280, 420, 560], damage: [0.99125, 0.00875], distance: [3, 0], fullMs: 350, minHoldMs: 350, moveMs: 200, knockback: 0.15, stunMs: FLURRY_STUN_MS },
  assassinate: { job: "rogue", name: "Assassinate", blurb: "Vanish and reappear behind your locked or closest monster in reach for one deadly stab, most likely a critical hit. If it kills, Assassinate is ready again at once.", from: "backstab", set: 8, charge: false, cooldownMs: [5300, 0], lastsMs: 450, hitsAtMs: [200], damage: [3.25625, 0.04375], critChance: [0.7375, 0.0125], reach: [4, 0], moveMs: 50, safeMs: [450, 0], knockback: 0.6 },
  twinshadows: { job: "rogue", name: "Twin Shadows", blurb: "A quick sidestep that nothing can touch for a moment. Your next two stabs within a few seconds are sure critical hits, and hit harder still.", from: "shadowstep", set: 8, charge: false, cooldownMs: [1550, 0], lastsMs: 150, distance: [1.8, 0], safeMs: [687.5, 12.5], moveMs: 150, primeMs: [2150, 50], primed: [0.3875, 0.0125], primes: 2 },
  smokescreen: { job: "rogue", name: "Smoke Screen", blurb: "A quick sidestep into a big cloud of smoke that stays. Every player inside it is lost to the monsters chasing them. A boss is never fooled.", from: "smokebomb", set: 8, charge: false, cooldownMs: [6346.15, -192.31], lastsMs: 150, distance: [1.8, 0], safeMs: [700, 0], moveMs: 150, radius: [2.875, 0.125], cloudMs: [3750, 250] },
  cyclone: { job: "rogue", name: "Cyclone", blurb: "Spin with your knives out and keep moving, hitting every monster all around you five times.", from: "bladestorm", set: 8, charge: false, cooldownMs: [6300, 0], lastsMs: 1200, hitsAtMs: [150, 400, 650, 900, 1150], damage: [0.6225, 0.0175], radius: [3.8, 0], knockback: 0.1, pace: 0.6, stunMs: CYCLONE_STUN_MS },
  barbedvolley: { job: "rogue", name: "Barbed Volley", blurb: "Throw a fan of barbed daggers far ahead of you. The next hit on each monster it struck, from anyone, tears the barb out for more damage.", from: "daggervolley", set: 8, charge: false, cooldownMs: [6300, 0], lastsMs: 450, hitsAtMs: [200], damage: [2.2625, 0.0375], reach: [5.5, 0], halfAngle: 0.6, knockback: 0.4, barb: [0.2, 0.05], barbMs: 5000 },
  // The Rogue's upgrades, the fourth round. Triple Stab's cooldown falls 0.1 s a rank from 7.4 s (5692.3 shows 7.4 s, 5000 6.5 s). The rest keep their skill's rank-10 cooldown: 5300 shows 6.89 s, 1550 2.015 s, 6300 8.19 s.
  // Shadow Step (Daniel, 9 Dec 2026) is the exception: its cooldown starts at Dodge's rank 5 (2.6 s) and falls to Dodge's rank 10 (2 s), and its primed window grows from 1.2 s to 2 s.
  triplestab: { job: "rogue", name: "Triple Stab", blurb: "Hold briefly, let go to lunge into the first monster in your way and stab it three times. The stabs heal you for a share of the damage they deal.", from: "twinstab", steal: 0.1, stealCap: 0.035, set: 4, charge: true, cooldownMs: [5692.3, -76.92], lastsMs: 550, hitsAtMs: [150, 300], damage: [1.1, 0.064444], distance: [3, 0], fullMs: 350, minHoldMs: 350, moveMs: 200, knockback: 0.6, stunMs: MELEE_STUN_MS },
  backstab: { job: "rogue", name: "Backstab", blurb: "Vanish and reappear behind your locked or closest monster in reach for one giant stab, far more likely than a normal stab to land as a critical hit.", from: "twinstab", set: 4, charge: false, cooldownMs: [5300, 0], lastsMs: 450, hitsAtMs: [200], damage: [2.8, 0.038889], critChance: [0.4, 0.033333], reach: [4, 0], moveMs: 50, safeMs: [450, 0], knockback: 0.6 },
  shadowstep: { job: "rogue", name: "Shadow Step", blurb: "A quick sidestep that nothing can touch for a moment. Your next stab within a second or two is a sure critical hit, and hits harder still.", from: "dodge", set: 4, charge: false, cooldownMs: [2000, -50], lastsMs: 150, distance: [1.8, 0], safeMs: [550, 16.6667], moveMs: 150, primeMs: [1200, 88.8889], primed: [0.5, 0.077778] },
  smokebomb: { job: "rogue", name: "Smoke Bomb", blurb: "A quick sidestep in a burst of smoke that nothing can touch for a moment. The monsters chasing you lose you until the smoke clears or you hit them. A boss is never fooled.", from: "dodge", set: 4, charge: false, cooldownMs: [1550, 0], lastsMs: 150, distance: [1.8, 0], safeMs: [550, 16.6667], moveMs: 150, lostMs: [1500, 166.6667] },
  bladestorm: { job: "rogue", name: "Blade Storm", blurb: "Spin with your knives out, hitting every monster all around you three times.", from: "fanofknives", set: 4, charge: false, cooldownMs: [6300, 0], lastsMs: 700, hitsAtMs: [150, 330, 510], damage: [0.6, 0.038889], radius: [3.1, 0.055556], knockback: 0.3, stunMs: MELEE_STUN_MS },
  daggervolley: { job: "rogue", name: "Dagger Volley", blurb: "Throw a fan of daggers far ahead of you, hitting every monster in it.", from: "fanofknives", set: 4, charge: false, cooldownMs: [6300, 0], lastsMs: 450, hitsAtMs: [200], damage: [1.4, 0.088889], reach: [4.5, 0.11111], halfAngle: 0.6, knockback: 0.4 },
  twinstab: { job: "rogue", name: "Twin Stab", blurb: "Hold briefly, let go to lunge into the first monster in your way and stab it twice. The stabs heal you for a share of the damage they deal.", charge: true, steal: 0.08, stealCap: 0.03, cooldownMs: [8000, -300], lastsMs: 400, hitsAtMs: [150], damage: [0.9, 0.05], distance: [3, 0], fullMs: 350, minHoldMs: 350, moveMs: 200, knockback: 0.6, stunMs: MELEE_STUN_MS },
  // Dodge (Daniel, 9 Dec 2026: "dodge should start with more cooldown") stores 2307.6923 falling 85.4701 a rank: 3 s at rank 1, 0.11 s less a rank, 2 s at rank 10.
  dodge: { job: "rogue", name: "Dodge", blurb: "A quick sidestep that nothing can touch for a moment.", charge: false, cooldownMs: [2307.6923, -85.4701], lastsMs: 150, distance: [1.8, 0], safeMs: [400, 10], moveMs: 150 },
  fanofknives: { job: "rogue", name: "Fan of Knives", blurb: "Throw knives all around you, hitting every monster close by.", charge: false, cooldownMs: [9000, -300], lastsMs: 400, hitsAtMs: [150], damage: [0.8, 0.05], radius: [2.2, 0.1], knockback: 0.6 },
  // The Rogue's fourth skill (PR 9, docs/plains/plans/skills-layer3.md, section 4): Shadow Clone from Lv. 20, then
  // Twin Fang and Split Shade, and a layer 3 under each. `damage` is the share a clone copies at the end of its stay,
  // rising from `cloneFrom`; its copies don't push or stun.
  shadowclone: { job: "rogue", name: "Shadow Clone", blurb: "Call a shadow of yourself. For 6 seconds it copies every hit you land, on the same monster, harder as it goes.", set: 12, opensAt: 20, charge: false, cooldownMs: [15385, 0], lastsMs: 300, damage: [0.14, 0.01], cloneFrom: 0.1, cloneMs: 6000, clones: 1, cloneOn: "every", knockback: 0, stunMs: 0 },
  twinfang: { job: "rogue", name: "Twin Fang", blurb: "A stronger shadow that stays longer and copies only your hits on your target, at a bigger share.", from: "shadowclone", set: 12, charge: false, cooldownMs: [15385, 0], lastsMs: 300, damage: [0.2975, 0.0025], cloneFrom: 0.14, cloneMs: 7000, clones: 1, cloneOn: "target", knockback: 0, stunMs: 0 },
  splitshade: { job: "rogue", name: "Split Shade", blurb: "Two shadows that each copy every hit you land, your hits on a whole pack too, at a smaller share.", from: "shadowclone", set: 12, charge: false, cooldownMs: [15385, 0], lastsMs: 300, damage: [0.1025, 0.0025], cloneFrom: 0.04, cloneMs: 7000, clones: 2, cloneOn: "every", knockback: 0, stunMs: 0 },
  shadowdance: { job: "rogue", name: "Shadow Dance", blurb: "Twin Fang's shadow, staying longer at a bigger share, and it copies your critical hits as critical hits.", from: "twinfang", set: 12, charge: false, cooldownMs: [15385, 0], lastsMs: 300, damage: [0.3375, 0.0025], cloneFrom: 0.16, cloneMs: 8000, clones: 1, cloneOn: "target", cloneCrits: true, knockback: 0, stunMs: 0 },
  shadowarmy: { job: "rogue", name: "Shadow Army", blurb: "Three shadows that each copy every hit you land, your hits on a whole pack too, staying longer.", from: "splitshade", set: 12, charge: false, cooldownMs: [15385, 0], lastsMs: 300, damage: [0.0775, 0.0025], cloneFrom: 0.03, cloneMs: 8000, clones: 3, cloneOn: "every", knockback: 0, stunMs: 0 },
  // The Warrior's upgrades, the fifth round. Crushing Blow's and Whirlwind's cooldowns fall 0.1 s a rank from 10.4 s (8000 shows 10.4 s, 7307.7 9.5 s). The rest keep their skill's rank-10 cooldown: 6300 shows 8.19 s, 15500 20.15 s.
  crushingblow: { job: "warrior", name: "Crushing Blow", blurb: "Hold to gather your strength, let go to bring your sword down on one monster in front of you: the longer the hold, the harder the blow.", from: "cleave", set: 5, charge: true, cooldownMs: [8000, -76.92], lastsMs: 550, hitsAtMs: [250], damage: [4.4, 0.211111], reach: [2.8, 0], fullMs: 1200, minHoldMs: 300, weakest: 0.6, knockback: 1 },
  whirlwind: { job: "warrior", name: "Whirlwind", blurb: "Hold to wind up, let go to swing your sword all the way round you, hitting every monster in reach: the longer the hold, the wider and harder the swing.", from: "cleave", set: 5, charge: true, cooldownMs: [8000, -76.92], lastsMs: 550, hitsAtMs: [200], damage: [3.5, 0.144444], radius: [3, 0.066667], fullMs: 1200, minHoldMs: 300, smallest: 1.8, weakest: 0.6, knockback: 0.75 },
  stunningcharge: { job: "warrior", name: "Stunning Charge", blurb: "Rush ahead into the first monster in your way and stun it: it can't move or attack for a while. A boss takes the hit and is never stunned.", from: "rush", set: 5, charge: false, cooldownMs: [6300, 0], lastsMs: 400, damage: [2.8, 0.133333], distance: [1.2, 0], moveMs: 400, dazeMs: [1500, 166.6667], knockback: 0.4 },
  trample: { job: "warrior", name: "Trample", blurb: "Rush further ahead, right through every monster in your way, hitting each one you pass.", from: "rush", set: 5, charge: false, cooldownMs: [6300, 0], lastsMs: 500, damage: [2.6, 0.111111], distance: [4, 0.111111], radius: [1, 0], moveMs: 450, knockback: 1.2 },
  fortress: { job: "warrior", name: "Fortress", blurb: "Brace yourself harder than ever: take far less damage for a while, and nothing knocks you back.", from: "ironwall", set: 5, charge: false, cooldownMs: [15500, 0], lastsMs: 300, cut: [0.45, 0.016667], wallMs: [9000, 555.5556], steady: true },
  warcry: { job: "warrior", name: "War Cry", blurb: "A great shout: you, and every player near you, take less damage for a while, and the monsters near you, a boss too, turn on you.", from: "ironwall", set: 5, charge: false, cooldownMs: [15500, 0], lastsMs: 300, cut: [0.42, 0.014444], othersCut: [0.25, 0.016667], radius: [3, 0.111111], wallMs: [9000, 333.3333] },
  cleave: { job: "warrior", name: "Cleave", blurb: "Hold to widen a great swing in front of you, let go to hit everything in it.", charge: true, cooldownMs: [10000, -300], lastsMs: 500, hitsAtMs: [150], damage: [2.2, 0.1], reach: [2.8, 0.08], fullMs: 1200, minHoldMs: 300, smallest: 1.8, weakest: 0.6, knockback: 0.75 },
  // Daniel, 11 Dec 2026: "make it so the warrior becomes invincible and the enemies are stunned and the charge itself is longer, so bad i always get recoil". About twice as far (was 1.2 units in 400 ms) in 500 ms: 750 ms, at the old speed, kept the Warrior busy long enough to drop them below 15% ahead of the Archer at rank 10 (plainsJobSkills.test.ts). It stuns 1.5 s, to 2 s at rank 10, a boss half that.
  rush: { job: "warrior", name: "Charge", blurb: "Rush ahead, unhurt, into the monsters in your way, knocking them back and stunning them: they can't move or attack for a moment. A boss is stunned for half as long.", charge: false, cooldownMs: [9000, -300], lastsMs: 500, damage: [1.5, 0.1], distance: [2.5, 0], radius: [1.2, 0], moveMs: 500, dazeMs: [1500, 55.5556], knockback: 1.6 },
  ironwall: { job: "warrior", name: "Iron Wall", blurb: "Brace yourself: take less damage for a while.", charge: false, cooldownMs: [20000, -500], lastsMs: 300, cut: [0.3, 0.01], wallMs: [6000, 300] },
  // The Warrior's fourth skill, Leap (docs/plains/plans/skills-layer3.md, section 4; PR 10), the thirteenth round, from
  // Lv. 20. Aftershock hits twice (the landing, its ring 0.6 s later): a melee hit's 800 ms holds what the landing hits
  // where its ring will find it (Fable on #1032). Held and aimed up to 4 units like a rain, a 0.6 s leap, unhurt, onto the spot. The plan's 13 s (11 s for
  // Earthquake and Aftershock) is 10000 (8461.5) here, the rank-5 10% showing 11.7 s (and on the upgrades at every rank).
  leap: { job: "warrior", name: "Leap", blurb: "Hold and aim, let go to leap onto the spot, unhurt in the air, and land on every monster there, knocking them back.", set: 13, opensAt: 20, charge: true, cooldownMs: [10000, 0], lastsMs: 600, hitsAtMs: [600], damage: [1.4625, 0.0375], radius: [1.8, 0], reach: [4, 0], fullMs: 300, minHoldMs: 300, airMs: 600, safeMs: [600, 0], knockback: 1 },
  earthquake: { job: "warrior", name: "Earthquake", blurb: "A heavier leap: you land harder, on every monster in a wider ring, and stun them. A boss isn't stunned.", from: "leap", set: 13, charge: true, cooldownMs: [8461.5, 0], lastsMs: 600, hitsAtMs: [600], damage: [2.2625, 0.0375], radius: [2.4, 0], reach: [4, 0], fullMs: 300, minHoldMs: 300, airMs: 600, safeMs: [600, 0], dazeMs: [800, 0], knockback: 1 },
  aftershock: { job: "warrior", name: "Aftershock", blurb: "Earthquake's landing, and a moment later a second, wider ring shakes every monster round you again.", from: "earthquake", set: 13, charge: true, cooldownMs: [8461.5, 0], lastsMs: 600, hitsAtMs: [600], damage: [2.2625, 0.0375], radius: [2.4, 0], reach: [4, 0], fullMs: 300, minHoldMs: 300, airMs: 600, safeMs: [600, 0], dazeMs: [800, 0], ring: [1.175, 0.025], ringRadius: 3.2, ringMs: 600, stunMs: MELEE_STUN_MS, knockback: 1 },
  guardianleap: { job: "warrior", name: "Guardian Leap", blurb: "Leap to the party member in most trouble near you (or where you aim) and land on the monsters there. Every monster round them turns on you.", from: "leap", set: 13, charge: true, cooldownMs: [10000, 0], lastsMs: 600, hitsAtMs: [600], damage: [1.975, 0.025], radius: [1.8, 0], reach: [4, 0], fullMs: 300, minHoldMs: 300, airMs: 600, safeMs: [600, 0], guardReach: 6, tauntRadius: 3, tauntMs: 4000, knockback: 1 },
  laststand: { job: "warrior", name: "Last Stand", blurb: "Guardian Leap, and on landing the one you leapt to takes far less damage for a while, and you can't be knocked back.", from: "guardianleap", set: 13, charge: true, cooldownMs: [10000, 0], lastsMs: 600, hitsAtMs: [600], damage: [1.975, 0.025], radius: [1.8, 0], reach: [4, 0], fullMs: 300, minHoldMs: 300, airMs: 600, safeMs: [600, 0], guardReach: 6, tauntRadius: 3, tauntMs: 4000, cut: [0.3875, 0.0125], wallMs: [5000, 0], knockback: 1 },
} as const satisfies Record<string, JobSkillRow>;

export type JobSkillId = keyof typeof JOB_SKILL_TABLE;
export const JOB_SKILL_IDS = Object.keys(JOB_SKILL_TABLE) as JobSkillId[];
export const isJobSkillId = (id: unknown): id is JobSkillId => typeof id === "string" && Object.hasOwn(JOB_SKILL_TABLE, id);
export const jobSkillRow = (id: JobSkillId): JobSkillRow => JOB_SKILL_TABLE[id];
export const stealOf = (skill: CastSkill | undefined) => (skill !== undefined && isJobSkillId(skill) ? (jobSkillRow(skill).steal ?? 0) : 0);
export const stealCapOf = (skill: CastSkill | undefined) => (skill !== undefined && isJobSkillId(skill) ? (jobSkillRow(skill).stealCap ?? 0) : 0);
export const capPercent = (share: number) => `${Math.round(share * 1000) / 10}%`;

/** The class skill an upgrade comes from, or undefined for a class skill itself. */
export const upgradeFrom = (id: JobSkillId): JobSkillId | undefined => {
  const from = jobSkillRow(id).from;
  return from !== undefined && isJobSkillId(from) ? from : undefined;
};
const isUpgrade = (id: JobSkillId) => upgradeFrom(id) !== undefined;
/**
 * A layer 3 (docs/plains/plans/skills-layer3.md): it grows from an upgrade, not a class skill, opens at that upgrade's
 * top rank, and takes its place on the ring. Saved with the upgrades (`jobUpgrades`, `classRanks`).
 */
export const isLayer3 = (id: JobSkillId) => {
  const from = upgradeFrom(id);
  return from !== undefined && isUpgrade(from);
};
/** The class skill an upgrade or layer 3 grows from, at the top of its path; a class skill is its own. */
export const rootOf = (id: JobSkillId): JobSkillId => {
  const from = upgradeFrom(id);
  return from === undefined ? id : rootOf(from);
};
/**
 * The latest round of upgrades this build knows: what a phone says in its hello (`upgradeSet`). Rounds 6 to 9 are the
 * Mage's, the Archer's, the Rogue's and the Warrior's layer 3; round 10 the Mage's fourth skill, Arcane Orb, with its
 * upgrades and layer 3s; round 11 the Archer's, Hawk Companion; round 12 the Rogue's, Shadow Clone.
 */
export const UPGRADE_SET = 15;
const upgradeSetOf = (id: JobSkillId) => jobSkillRow(id).set ?? 1;
/** Blink and its upgrades: you vanish and are at once where it lands. */
const BLINKS: readonly CastSkill[] = ["blink", "warp", "novastep", "singularity", "shockstep"];
export const isBlinkSkill = (skill: CastSkill) => BLINKS.includes(skill);
/** Roll Shot and its upgrades: you roll backwards as the arrow leaves. */
const ROLLS: readonly CastSkill[] = ["rollshot", "pinningshot", "scattershot", "nailingshot", "suppressingfire"];
export const isRollSkill = (skill: CastSkill) => ROLLS.includes(skill);
/** Arrow Rain and Arrow Storm: volleys on a spot, more of them the longer the hold. */
type RainSkill = "arrowrain" | "arrowstorm";
export const isRainSkill = (skill: CastSkill): skill is RainSkill => skill === "arrowrain" || skill === "arrowstorm";
/** One loose that can land on several monsters at once (Piercing Arrow, Scatter Shot): every hit of it is the same moment's. */
export const loosesOnce = (skill: CastSkill) => isPierceSkill(skill) || isFanShot(skill);
/** Piercing Arrow and Ballista Bolt: one arrow through every monster in its line. */
type PierceSkill = "piercingarrow" | "ballistabolt";
export const isPierceSkill = (skill: CastSkill | undefined): skill is PierceSkill => skill === "piercingarrow" || skill === "ballistabolt";
/** Scatter Shot and Suppressing Fire: a roll and three arrows, one each at up to three monsters in front. */
type FanShot = "scattershot" | "suppressingfire";
export const isFanShot = (skill: CastSkill | undefined): skill is FanShot => skill === "scattershot" || skill === "suppressingfire";
/** Pinning Shot and Nailing Shot: a roll and an arrow that holds its target where it is. */
type PinShot = "pinningshot" | "nailingshot";
export const isPinShot = (skill: CastSkill | undefined): skill is PinShot => skill === "pinningshot" || skill === "nailingshot";
/** Triple Shot and Deadeye: three arrows at one monster. */
export const isTripleArrow = (skill: CastSkill | undefined): skill is "tripleshot" | "deadeye" => skill === "tripleshot" || skill === "deadeye";
/** Falling Star and Starfall: great arrows called down on marks, landing a moment after the release. */
type StarSkill = "fallingstar" | "starfall" | "meteororb" | "meteorshower";
export const isStarSkill = (skill: CastSkill | undefined): skill is StarSkill => skill === "fallingstar" || skill === "starfall" || skill === "meteororb" || skill === "meteorshower";
/** One star on the spot aimed at: Falling Star, and the Mage's Meteor Orb. */
export const isOneStar = (skill: CastSkill | undefined): skill is "fallingstar" | "meteororb" => skill === "fallingstar" || skill === "meteororb";
/** Several stars on marks along the aim, one after another: Starfall, and the Mage's Meteor Shower. */
export const isStarLine = (skill: CastSkill | undefined): skill is "starfall" | "meteorshower" => skill === "starfall" || skill === "meteorshower";
/** Arcane Orb and the upgrades that keep its orb: an orb rolling out ahead, hitting each monster it passes. */
type OrbSkill = "arcaneorb" | "orbexplosion" | "chainreaction";
export const isOrbSkill = (skill: CastSkill | undefined): skill is OrbSkill => skill === "arcaneorb" || skill === "orbexplosion" || skill === "chainreaction";
/** Twin Stab, Triple Stab and Flurry: hold briefly, lunge into the first monster in the way and stab it. */
type LungeStab = "twinstab" | "triplestab" | "flurry";
export const isLungeStab = (skill: CastSkill | undefined): skill is LungeStab => skill === "twinstab" || skill === "triplestab" || skill === "flurry";
/** Dodge and its upgrades: a sidestep that nothing can touch for a moment. */
const DODGES: readonly CastSkill[] = ["dodge", "shadowstep", "smokebomb", "twinshadows", "smokescreen"];
export const isDodgeSkill = (skill: CastSkill) => DODGES.includes(skill);
/** How fast you walk while a cast of `skill` lasts, as a share of your pace: Cyclone's 60%, everything else that lets you walk 1. */
/**
 * Until when a Flurry cast at `at`, its lunge taking `moveMs`, stands firm: to its last stab, which a touch would
 * otherwise carry the Rogue out of reach of (the room: `flurrying`, while its stabs are still to land).
 */
export const flurryFirmUntil = (at: number, moveMs: number) => at + moveMs + Math.max(0, ...(JOB_SKILL_TABLE.flurry.hitsAtMs ?? []));
export const castPace = (skill: CastSkill) => (isJobSkillId(skill) ? (jobSkillRow(skill).pace ?? 1) : 1);
/** Backstab and Assassinate: reappear behind your target for one stab. */
export const isBackstab = (skill: CastSkill | undefined): skill is "backstab" | "assassinate" => skill === "backstab" || skill === "assassinate";
/** Shadow Step and Twin Shadows: a sidestep that primes the stabs after it. */
export const isPrimeSkill = (skill: CastSkill | undefined): skill is "shadowstep" | "twinshadows" => skill === "shadowstep" || skill === "twinshadows";
/** Blade Storm and Cyclone: a spin hitting every monster all round you, wherever you are as each hit lands. */
export const isBladeRing = (skill: CastSkill | undefined): skill is "bladestorm" | "cyclone" => skill === "bladestorm" || skill === "cyclone";
/** Dagger Volley and Barbed Volley: a fan of daggers thrown ahead. */
export const isDaggerFan = (skill: CastSkill | undefined): skill is "daggervolley" | "barbedvolley" => skill === "daggervolley" || skill === "barbedvolley";
/** Skills that put you somewhere else at once: Blink and its upgrades, Backstab and Assassinate. */
export const isTeleportSkill = (skill: CastSkill) => isBlinkSkill(skill) || isBackstab(skill);
/** Charge and its upgrades and layer 3s: a rush ahead, hitting what it meets. */
type RushSkill = "rush" | "stunningcharge" | "trample" | "juggernaut" | "batteringram";
export const isRushSkill = (skill: CastSkill | undefined): skill is RushSkill => skill === "rush" || skill === "stunningcharge" || skill === "trample" || skill === "juggernaut" || skill === "batteringram";
/** Stunning Charge and Juggernaut: a rush into the first monster in the way, stunning it. */
export const isStunRush = (skill: CastSkill | undefined): skill is "stunningcharge" | "juggernaut" => skill === "stunningcharge" || skill === "juggernaut";
/** Trample and Battering Ram: a rush right through every monster in the way, hitting each as it is reached. */
export const isTrampleRun = (skill: CastSkill | undefined): skill is "trample" | "batteringram" => skill === "trample" || skill === "batteringram";
/** Cleave and its upgrades, and Stagger Blow: hold to gather a great swing, let go to land it. */
type HeldSwing = "cleave" | "crushingblow" | "whirlwind" | "staggerblow";
export const isHeldSwing = (skill: CastSkill | undefined): skill is HeldSwing => skill === "cleave" || skill === "crushingblow" || skill === "whirlwind" || skill === "staggerblow";
/** Crushing Blow and Stagger Blow: one great held blow on a monster in front. */
export const isGreatBlow = (skill: CastSkill | undefined): skill is "crushingblow" | "staggerblow" => skill === "crushingblow" || skill === "staggerblow";
/** Iron Wall and its upgrades and layer 3s: a guard that cuts the damage you take for a while. */
type GuardSkill = "ironwall" | "fortress" | "warcry" | "thornwall" | "rallyingcry";
export const isGuardSkill = (skill: CastSkill | undefined): skill is GuardSkill => skill === "ironwall" || skill === "fortress" || skill === "warcry" || skill === "thornwall" || skill === "rallyingcry";
/** War Cry and Rallying Cry: a guard on every player near you, and the monsters near you turn on you. */
export const isWarCry = (skill: CastSkill | undefined): skill is "warcry" | "rallyingcry" => skill === "warcry" || skill === "rallyingcry";
/** A skill that hits all round you while you hold it, walking (Tempest), where every other held skill roots you until you let go. */
export const spinsWhileHeld = (skill: CastSkill | null | undefined) => skill === "tempest";
/** How fast you walk while you hold a skill that lets you (Tempest), as a share of your pace. */
export const heldPace = (skill: CastSkill | null | undefined) => (spinsWhileHeld(skill) && skill && isJobSkillId(skill) ? (jobSkillRow(skill).pace ?? 1) : 1);
/** A job's three class skills, without their upgrades. */
export const skillsOfJob = (job: Job) => JOB_SKILL_IDS.filter((id) => JOB_SKILL_TABLE[id].job === job && !isUpgrade(id));
/** The two upgrades a class skill opens at its top rank (none for a skill that has no pair yet), or the one layer 3 an upgrade opens. */
export const upgradesOf = (id: JobSkillId) => JOB_SKILL_IDS.filter((upgrade) => upgradeFrom(upgrade) === id);

const rankOf = (rank: number) => Math.min(JOB_SKILL_MAX, Math.max(1, Math.floor(rank)));
const isTopRank = (rank: number) => rankOf(rank) === JOB_SKILL_MAX;
const round4 = (n: number) => Math.round(n * 10000) / 10000;
/** A skill's number at `rank`: the tables are written in the old ranks 1 to 10, and rank r reads old rank 2r. */
export const atRank = (scale: Scale | undefined, rank: number) => (scale ? round4(scale[0] + scale[1] * (rankOf(rank) * OLD_RANKS_A_RANK - 1)) : 0);
/**
 * Whether `id` at `rank` has the top rank's bonus: a class skill at rank 5, and an upgrade at every rank, carrying the
 * bonus of the skill it grows from, so its rank 1 still beats that skill at its top.
 */
const topBonus = (id: JobSkillId, rank: number) => isTopRank(rank) || isUpgrade(id);
/**
 * As `atRank`, with the top rank's 10% more (`topBonus`): for damage, heals, guards (how much they cut and how long,
 * as round 1 Q1's "Iron Wall 43% for 9.6 s" in docs/plains/plans/skills-layer3.md) and shields.
 */
const strongerAtRank = (id: JobSkillId, scale: Scale | undefined, rank: number) => round4(atRank(scale, rank) * (topBonus(id, rank) ? TOP_RANK_MORE : 1));

export const jobCooldownOf = (id: JobSkillId, rank: number) => longerCooldown(atRank(jobSkillRow(id).cooldownMs, rank) * (topBonus(id, rank) ? TOP_RANK_COOLDOWN : 1));
export const jobDamageShare = (id: JobSkillId, rank: number) => strongerAtRank(id, jobSkillRow(id).damage, rank);
export const jobDistance = (id: JobSkillId, rank: number) => atRank(jobSkillRow(id).distance, rank);
export const jobReach = (id: JobSkillId, rank: number) => atRank(jobSkillRow(id).reach, rank);
export const jobRadius = (id: JobSkillId, rank: number) => atRank(jobSkillRow(id).radius, rank);
export const jobSplashShare = (id: JobSkillId, rank: number) => strongerAtRank(id, jobSkillRow(id).splash, rank);
export const dodgeSafeMs = (rank: number) => atRank(JOB_SKILL_TABLE.dodge.safeMs, rank);
/** How long nothing can touch you after casting `id`: Dodge and its upgrades, Nova Step, and Backstab for its stab; 0 for the rest. */
export const jobSafeMs = (id: JobSkillId, rank: number) => atRank(jobSkillRow(id).safeMs, rank);
/** That time as the app shows it, in seconds to the hundredth: Nova Step's grows a third of a tenth a rank. */
export const safeSeconds = (id: JobSkillId, rank: number) => Math.round(jobSafeMs(id, rank) / 10) / 100;
export const ironWallOf = (rank: number) => {
  const { cut, ms } = guardOf("ironwall", rank);
  return { cut, ms };
};
/**
 * The guard Iron Wall or an upgrade of it gives you: how much less damage you take and for how long, whether
 * nothing knocks you back meanwhile (Fortress), and War Cry's guard on every other player within its radius.
 */
export const guardOf = (id: GuardSkill, rank: number) => {
  const row = jobSkillRow(id);
  return { cut: strongerAtRank(id, row.cut, rank), ms: Math.round(strongerAtRank(id, row.wallMs, rank)), steady: row.steady === true, others: strongerAtRank(id, row.othersCut, rank), radius: atRank(row.radius, rank) };
};
/** How long a Stunning Charge (or Juggernaut) stuns the monster it hits, in ms. */
export const dazeMsOf = (rank: number, id: "stunningcharge" | "juggernaut" = "stunningcharge") => Math.round(atRank(jobSkillRow(id).dazeMs, rank));
/** Stagger Blow: how long the monster it hits can't start a move, in ms, and a boss. */
export const staggerOf = (rank: number) => {
  const ms = Math.round(atRank(JOB_SKILL_TABLE.staggerblow.hushMs, rank));
  return { ms, boss: Math.round(ms * (JOB_SKILL_TABLE.staggerblow.bossHush ?? 0)) };
};
/** Tempest: a hit all round every `everyMs` while held, `hits` at most, each `share`, in `radius`, walking at `pace`. */
export const tempestOf = (rank: number) => {
  const row = JOB_SKILL_TABLE.tempest;
  return { everyMs: row.spinMs ?? 0, hits: row.pulses ?? 0, share: strongerAtRank("tempest", row.damage, rank), radius: atRank(row.radius, rank), pace: row.pace ?? 1 };
};
/** Battering Ram: how many monsters it carries after the first, and each one's share of the first's hit. */
export const carryOf = (rank: number) => ({ most: Math.round(atRank(JOB_SKILL_TABLE.batteringram.carry, rank)), share: JOB_SKILL_TABLE.batteringram.carried ?? 0 });
/** Thornwall: what each monster that hurts you takes back, in weapon hits. */
export const thornsOf = (rank: number) => strongerAtRank("thornwall", JOB_SKILL_TABLE.thornwall.thorns, rank);
/** Rallying Cry: how much harder every other player it covers hits, and how much quicker they walk. */
export const rallyOf = (rank: number) => strongerAtRank("rallyingcry", JOB_SKILL_TABLE.rallyingcry.rally, rank);
/** Juggernaut: how long after it the next swing on its monster is a sure critical hit, in ms. */
export const SURE_SWING_MS = JOB_SKILL_TABLE.juggernaut.sureSwingMs ?? 0;
/** How long Charge stuns the monsters it hits, in ms; a boss for half as long (`CHARGE_BOSS_DAZE`). */
export const chargeDazeMsOf = (rank: number) => Math.round(atRank(JOB_SKILL_TABLE.rush.dazeMs, rank));
export const CHARGE_BOSS_DAZE = 0.5;
/** After a Charge (or its upgrades) stops, nothing touches the Warrior for this long, so landing in a pack doesn't hurt at once. */
export const RUSH_GRACE_MS = 250;

export const chargeGrowth = (id: JobSkillId, heldMs: number) => {
  const row = jobSkillRow(id);
  const full = row.fullMs ?? 0;
  const least = row.minHoldMs ?? 0;
  return full <= least ? 1 : Math.min(1, Math.max(0, (heldMs - least) / (full - least)));
};

export const legacyGrowthHold = (id: JobSkillId, heldMs: number) => {
  const row = jobSkillRow(id);
  const full = row.fullMs ?? 0;
  const least = row.minHoldMs ?? 0;
  return full > least ? least + Math.min(1, Math.max(0, heldMs / full)) * (full - least) : heldMs;
};

const between = (low: number, high: number, share: number) => Math.round((low + (high - low) * share) * 10000) / 10000;

const HEAL_OTHERS_TIMES = 2;

export const healCircle = (rank: number, heldMs: number) => {
  const row = JOB_SKILL_TABLE.groupheal;
  const grown = chargeGrowth("groupheal", heldMs);
  const most = strongerAtRank("groupheal", row.heal, rank);
  const amount = Math.round(between(most * row.weakest, most, grown));
  return { radius: between(row.smallest, atRank(row.radius, rank), grown), amount, others: amount * HEAL_OTHERS_TIMES };
};

const RAIN_FIRST_MS = 300;
const RAIN_EVERY_MS = 400;
const RAIN_LEAST_TICKS = 2;
const RAIN_MORE_TICKS = 4;

/** The volleys of an Arrow Rain, or of the Arrow Storm that comes from it (`id`): two at the shortest hold, up to six, or a storm's eight, at the longest. */
export const rainVolley = (rank: number, heldMs: number, id: RainSkill = "arrowrain") => {
  const more = id === "arrowstorm" ? JOB_SKILL_TABLE.arrowstorm.pulses - RAIN_LEAST_TICKS : RAIN_MORE_TICKS;
  const ticks = RAIN_LEAST_TICKS + Math.round(chargeGrowth(id, heldMs) * more);
  return { ticks, radius: jobRadius(id, rank), share: jobDamageShare(id, rank), firstMs: RAIN_FIRST_MS, everyMs: RAIN_EVERY_MS, lastsMs: RAIN_FIRST_MS + (ticks - 1) * RAIN_EVERY_MS };
};

/** Falling Star: one great arrow on the spot, `landsMs` after the Archer lets go. */
export const fallingStar = (rank: number, id: "fallingstar" | "meteororb" = "fallingstar") => ({ radius: jobRadius(id, rank), share: jobDamageShare(id, rank), landsMs: JOB_SKILL_TABLE[id].landsMs });

/**
 * Arcane Orb (or Orb Explosion, Chain Reaction): the orb rolls `length` units ahead at `speed`, and each monster it
 * comes within `radius` of takes `hits` hits `gapMs` apart from that moment. Orb Explosion's bursts too: each monster it
 * touches bursts, `burst` to every monster within `burstRadius` of it; Chain Reaction's kill-bursts at `chain`.
 */
export const orbOf = (rank: number, id: OrbSkill = "arcaneorb") => {
  const row: JobSkillRow = jobSkillRow(id);
  const length = jobDistance(id, rank);
  return { share: jobDamageShare(id, rank), hits: row.pulses ?? 1, gapMs: row.gapMs ?? 0, radius: jobRadius(id, rank), length, speed: row.speed ?? 1, rollMs: Math.round((length / (row.speed ?? 1)) * 1000), burst: row.burst ? strongerAtRank(id, row.burst, rank) : 0, burstRadius: row.burstRadius ?? 0, chain: row.chain ?? 0 };
};

/** Hawk Companion and its upgrades: a hawk that stays a while, pecking the monster its Archer hit last. */
export type HawkSkill = "hawkcompanion" | "raptor" | "scouthawk" | "skyhunter" | "eagleeye";
export const isHawkSkill = (skill: CastSkill | undefined): skill is HawkSkill => skill === "hawkcompanion" || skill === "raptor" || skill === "scouthawk" || skill === "skyhunter" || skill === "eagleeye";
/**
 * Hawk Companion (or an upgrade) at `rank`: the hawk stays `ms`, pecking every `gapMs` at `share` within `reach` of its
 * Archer; Sky Hunter's every `diveEvery`-th peck a dive at `dive`; Scout Hawk's and Eagle Eye's marks.
 */
/**
 * How far from its Archer the hawk goes for the monster they hit last: a monster their arrow pushed past their own reach
 * is still pecked, one they left behind isn't.
 */
export const HAWK_LEASH = 8;
export const hawkOf = (rank: number, id: HawkSkill = "hawkcompanion") => {
  const row: JobSkillRow = jobSkillRow(id);
  const gapMs = row.gapMs ?? 1000;
  const ms = row.hawkMs ?? 0;
  return { ms, gapMs, pecks: Math.floor(ms / gapMs), share: jobDamageShare(id, rank), reach: HAWK_LEASH, dive: row.dive ? strongerAtRank(id, row.dive, rank) : 0, diveEvery: row.diveEvery ?? 0, diveStunMs: row.diveStunMs ?? 0, spot: row.spot ?? 0, markMs: row.markMs ?? 0, marks: row.marks ?? 0 };
};

/** Shadow Clone and its upgrades: shadows that stay a while, copying their Rogue's hits. */
export type CloneSkill = "shadowclone" | "twinfang" | "splitshade" | "shadowdance" | "shadowarmy";
export const isCloneSkill = (skill: CastSkill | undefined): skill is CloneSkill => skill === "shadowclone" || skill === "twinfang" || skill === "splitshade" || skill === "shadowdance" || skill === "shadowarmy";
/**
 * Shadow Clone (or an upgrade) at `rank`: `clones` shadows stay `ms`, each copying a share of their Rogue's hits that
 * rises from `from` to `to` across the stay (`cloneShare`); on every hit, or on their target's alone (`onTarget`).
 */
export const cloneOf = (rank: number, id: CloneSkill = "shadowclone") => {
  const row: JobSkillRow = jobSkillRow(id);
  return { ms: row.cloneMs ?? 0, clones: row.clones ?? 1, from: row.cloneFrom ?? 0, to: jobDamageShare(id, rank), onTarget: row.cloneOn === "target", crits: row.cloneCrits === true };
};
/** The share each shadow copies `ms` into its stay: from its start's to its end's, in a straight line. */
export const cloneShare = (clone: ReturnType<typeof cloneOf>, ms: number) => clone.from + (clone.to - clone.from) * Math.min(1, Math.max(0, ms / clone.ms));

/** Leap and its upgrades: a held, aimed leap onto a spot, landing on the monsters there. */
export type LeapSkill = "leap" | "earthquake" | "aftershock" | "guardianleap" | "laststand";
export const isLeapSkill = (skill: CastSkill | undefined): skill is LeapSkill => skill === "leap" || skill === "earthquake" || skill === "aftershock" || skill === "guardianleap" || skill === "laststand";
/**
 * Leap (or an upgrade) at `rank`: how far it reaches, how long the Warrior is in the air, the landing's share and
 * ring, its stun (Earthquake's, Aftershock's), Aftershock's second ring, and Guardian Leap's (and Last Stand's) guard.
 */
export const leapOf = (rank: number, id: LeapSkill = "leap") => {
  const row: JobSkillRow = jobSkillRow(id);
  return {
    reach: jobReach(id, rank),
    airMs: row.airMs ?? 0,
    share: jobDamageShare(id, rank),
    radius: jobRadius(id, rank),
    dazeMs: Math.round(atRank(row.dazeMs, rank)),
    ring: row.ring ? { share: strongerAtRank(id, row.ring, rank), radius: row.ringRadius ?? 0, afterMs: row.ringMs ?? 0 } : null,
    guard: row.guardReach ? { reach: row.guardReach, tauntRadius: row.tauntRadius ?? 0, tauntMs: row.tauntMs ?? 0, cut: strongerAtRank(id, row.cut, rank), wallMs: Math.round(strongerAtRank(id, row.wallMs, rank)) } : null,
  };
};

/** A fourth class skill, or an upgrade or layer 3 under one: the level its skill opens at (Lv. 20), or 0 for the rest. */
export const opensAtOf = (id: JobSkillId) => jobSkillRow(rootOf(id)).opensAt ?? 0;
/**
 * A fourth class skill (or one under it) that a phone drawing upgrades only up to round `set` doesn't know. It has no
 * skill above it to be told as, so that phone is told nothing of it: its casts go unsaid and its hits are plain hits,
 * as Ultimates are to a phone without them (docs/plains/plans/skills-layer3.md, section 6).
 */
export const unknownTo = (skill: CastSkill | undefined, set: number) => skill !== undefined && isJobSkillId(skill) && opensAtOf(skill) > 0 && upgradeSetOf(rootOf(skill)) > set;

/** Backstab's chance of a critical hit. */
/** Backstab's (or Assassinate's) own chance of a critical hit. */
export const stabCritOf = (id: "backstab" | "assassinate", rank: number) => atRank(jobSkillRow(id).critChance, rank);
export const backstabCritOf = (rank: number) => stabCritOf("backstab", rank);
/**
 * Shadow Step (or Twin Shadows, `id`): how long the stabs after it are primed, what each adds to a critical hit's
 * multiplier, and how many it primes. Twin Shadows' bonus carries its upgrade's top-rank 10%, as a layer 3's damage does.
 */
export const shadowStepOf = (rank: number, id: "shadowstep" | "twinshadows" = "shadowstep") => ({
  ms: Math.round(atRank(jobSkillRow(id).primeMs, rank) / 100) * 100,
  bonus: id === "twinshadows" ? strongerAtRank(id, jobSkillRow(id).primed, rank) : atRank(jobSkillRow(id).primed, rank),
  stabs: jobSkillRow(id).primes ?? 1,
});
/** How long Smoke Bomb's smoke hides you from the monsters that were chasing you, in ms. */
export const smokeMsOf = (rank: number) => Math.round(atRank(JOB_SKILL_TABLE.smokebomb.lostMs, rank));
/** Smoke Screen's cloud: how wide it is, in units, and how long it stays, in ms. */
export const smokeScreenOf = (rank: number) => ({ radius: atRank(JOB_SKILL_TABLE.smokescreen.radius, rank), ms: Math.round(atRank(JOB_SKILL_TABLE.smokescreen.cloudMs, rank)) });
/** Barbed Volley's barb: what tearing it out does, in weapon hits of the Rogue who threw it, and how long it stays, in ms. */
export const barbOf = (rank: number) => ({ more: strongerAtRank("barbedvolley", JOB_SKILL_TABLE.barbedvolley.barb, rank), ms: JOB_SKILL_TABLE.barbedvolley.barbMs ?? 0 });

/** How long a Pinning Shot (or a Nailing Shot, `id`) holds its target, in ms. */
export const pinMsOf = (rank: number, id: PinShot = "pinningshot") => Math.round(atRank(jobSkillRow(id).pinMs, rank));
/** Nailing Shot: how much more the Archer's own hits do on the monster it holds, for as long as the pin (a boss is never held, but takes it as long). */
export const nailOf = (rank: number) => ({ more: strongerAtRank("nailingshot", JOB_SKILL_TABLE.nailingshot.nailed, rank), ms: pinMsOf(rank, "nailingshot") });
/** How long a monster a Suppressing Fire arrow hits can't start a move, in ms. */
export const hushMsOf = (rank: number) => Math.round(atRank(JOB_SKILL_TABLE.suppressingfire.hushMs, rank));
/** Which of a skill's hits is always a critical one, counted from 1 (Deadeye's third), if any. */
export const sureCritOf = (skill: CastSkill) => (isJobSkillId(skill) ? jobSkillRow(skill).sureCrit : undefined);

/**
 * Storm Wall: `ticks` volleys a wall `length` long and `depth` deep, across the aim (square to the line from the Archer
 * to the spot), each nudging what it hits away from the Archer, so a monster walking at them through it is held in it.
 * A wall's volleys land as a storm's.
 */
export const stormWall = (rank: number) => {
  const row = JOB_SKILL_TABLE.stormwall;
  return { ticks: row.pulses, length: atRank(row.length, rank), depth: 2 * jobRadius("stormwall", rank), share: jobDamageShare("stormwall", rank), firstMs: RAIN_FIRST_MS, everyMs: RAIN_EVERY_MS, lastsMs: RAIN_FIRST_MS + (row.pulses - 1) * RAIN_EVERY_MS };
};

/**
 * How many of Storm Wall's 8 volleys a monster in the wall takes, as the room plays it (`shared/plainsArcherLayer3.test.ts`
 * counts them): each nudges it 0.15 away from the Archer, so a slime walking at them takes 5 to 7 and a bull or a boar 7
 * or 8. At 0.8, the plan's first knock, it was thrown clear in one or two (Fable on #1017).
 */
export const STORM_WALL_HITS = 7;

/** How far apart Starfall's marks are along the aim: close enough that a monster on the middle one takes all three. */
const STARFALL_STEP = 1.5;
/**
 * Meteor Shower's marks are closer: its stars are 1.5 units wide to Starfall's 1.8, and a step of 1.5 left a monster
 * just past the middle mark out of the third (Fable on #1025). At 1 one anywhere within half a unit of the spot takes
 * all three, pushed along by the first two as a free monster is.
 */
const METEOR_STEP = 1;
/**
 * Starfall: three great arrows on three marks along the aim, the middle one on the spot aimed at, the first nearest the
 * Archer. The first lands `landsMs` after the release, as a Falling Star, the next ones `gapMs` apart.
 */
export const starfall = (rank: number, id: "starfall" | "meteorshower" = "starfall") => {
  const row = JOB_SKILL_TABLE[id];
  return { stars: row.pulses, radius: jobRadius(id, rank), share: jobDamageShare(id, rank), landsMs: row.landsMs, gapMs: row.gapMs, step: id === "meteorshower" ? METEOR_STEP : STARFALL_STEP, lastsMs: row.landsMs + (row.pulses - 1) * row.gapMs };
};
/** The way from `from` to `spot` as a heading (0 is +z); aimed at the Archer's own feet, `fallback`. */
export const headingFromTo = (from: { x: number; z: number }, spot: { x: number; z: number }, fallback: number) => (Math.hypot(spot.x - from.x, spot.z - from.z) > 1e-6 ? Math.atan2(spot.x - from.x, spot.z - from.z) : fallback);
/** The marks of a Starfall on `spot`, aimed along `heading`: one step apart, the middle on the spot, the first nearest the Archer. */
export const starfallMarks = (spot: { x: number; z: number }, heading: number, stars: number, step = STARFALL_STEP) => {
  const middle = (stars - 1) / 2;
  // `+ 0` turns a -0 (a mark square across from the spot) into 0.
  return Array.from({ length: stars }, (_, n) => ({ x: round4(spot.x + Math.sin(heading) * step * (n - middle)) + 0, z: round4(spot.z + Math.cos(heading) * step * (n - middle)) + 0 }));
};

/** Warp and Singularity: the wormhole a blink leaves. */
type WormholeSkill = "warp" | "singularity";
export const isWormholeSkill = (skill: CastSkill | undefined): skill is WormholeSkill => skill === "warp" || skill === "singularity";
/**
 * A wormhole: Arrow Rain's pulses on the spot you left, each one dragging what it hits toward the middle. Singularity's
 * collapses after its pulses: one more pulse (`ticks` counts it) that does `collapse` and drags nothing.
 */
export const wormhole = (rank: number, id: WormholeSkill = "warp") => {
  const row = jobSkillRow(id);
  const pulses = row.pulses ?? 0;
  const collapse = row.collapse ? { collapse: strongerAtRank(id, row.collapse, rank) } : {};
  const ticks = pulses + (row.collapse ? 1 : 0);
  return { ticks, radius: jobRadius(id, rank), share: jobDamageShare(id, rank), pull: row.pull ?? 0, ...collapse, firstMs: RAIN_FIRST_MS, everyMs: RAIN_EVERY_MS, lastsMs: RAIN_FIRST_MS + (ticks - 1) * RAIN_EVERY_MS };
};

/** Pyroblast's burn on the monster it hit: `ticks` hits of `share` a second, the first a second after the ball lands. */
const BURN_EVERY_MS = 1000;
export const pyroblastBurn = (rank: number) => ({ share: strongerAtRank("pyroblast", JOB_SKILL_TABLE.pyroblast.burn, rank), ticks: JOB_SKILL_TABLE.pyroblast.pulses, everyMs: BURN_EVERY_MS });
/** How long a Shock Step stuns each monster its burst hits, in ms (bosses are never stunned). */
export const shockDazeMsOf = (rank: number) => Math.round(atRank(JOB_SKILL_TABLE.shockstep.dazeMs, rank));

const SANCTUARY_FIRST_MS = 500;
const SANCTUARY_EVERY_MS = 1000;
export const SANCTUARY_MS = 6000;

/** Sanctuary and Hallowed Ground: a circle laid on the ground that heals. */
type HavenSkill = "sanctuary" | "hallowedground";
export const isHavenSkill = (skill: CastSkill | undefined): skill is HavenSkill => skill === "sanctuary" || skill === "hallowedground";
/**
 * Sanctuary's circle: it stays 6 s and heals six times, a second apart, the first half a second after it is laid.
 * Hallowed Ground's is wider, and each time it also burns every monster in it for `burn` of a weapon hit.
 */
export const sanctuaryCircle = (rank: number, id: HavenSkill = "sanctuary") => {
  const row = jobSkillRow(id);
  const amount = Math.round(strongerAtRank(id, row.heal, rank));
  const burn = row.burn ? { burn: strongerAtRank(id, row.burn, rank) } : {};
  return { radius: jobRadius(id, rank), amount, others: amount * HEAL_OTHERS_TIMES, ...burn, ticks: row.pulses ?? 0, firstMs: SANCTUARY_FIRST_MS, everyMs: SANCTUARY_EVERY_MS, lastsMs: SANCTUARY_MS };
};

/** Guardian Light and Lifeward: one heal around you, and a shield on everyone it reaches. */
type LightSkill = "guardianlight" | "lifeward";
export const isLightSkill = (skill: CastSkill | undefined): skill is LightSkill => skill === "guardianlight" || skill === "lifeward";
/**
 * Guardian Light: one heal around you, and a shield on everyone it reaches. Lifeward's also wards them for `wardMs`:
 * a hit that would fell one leaves them at 1 HP and heals `wardHeal` of their top HP instead, once.
 */
export const guardianLight = (rank: number, id: LightSkill = "guardianlight") => {
  const row = jobSkillRow(id);
  const amount = Math.round(strongerAtRank(id, row.heal, rank));
  const ward = row.wardMs ? { wardMs: Math.round(atRank(row.wardMs, rank)), wardHeal: strongerAtRank(id, row.wardHeal, rank) } : {};
  return { radius: jobRadius(id, rank), amount, others: amount * HEAL_OTHERS_TIMES, shield: Math.round(strongerAtRank(id, row.shield, rank)), shieldMs: row.shieldMs ?? 0, ...ward };
};

/**
 * A held swing as it lands after `heldMs` of holding: how far it reaches and what it does. Cleave's arc and
 * Whirlwind's circle grow from their smallest to their full reach; Crushing Blow's one blow reaches as far at any
 * hold. All three hit harder the longer the hold.
 */
export const heldSwing = (id: HeldSwing, rank: number, heldMs: number) => {
  const row = jobSkillRow(id);
  const grown = chargeGrowth(id, heldMs);
  const most = strongerAtRank(id, row.damage, rank);
  const full = id === "whirlwind" ? atRank(row.radius, rank) : atRank(row.reach, rank);
  return { reach: row.smallest === undefined ? full : between(row.smallest, full, grown), share: between(most * (row.weakest ?? 1), most, grown) };
};
export const cleaveArea = (rank: number, heldMs: number) => heldSwing("cleave", rank, heldMs);

export type CastSkill = SkillId | JobSkillId | UltimateId;
export const isCastSkill = (id: unknown): id is CastSkill => isSkillId(id) || isJobSkillId(id) || isUltimateId(id);
export const castCooldownOf = (skill: CastSkill, level: number) => (isUltimateId(skill) ? 0 : isJobSkillId(skill) ? jobCooldownOf(skill, level) : cooldownOf(skill, level));
export const basicShareOf = (job?: Job) => (job ? JOB_BASICS[job].share : 1);
const basicOf = (job: Job): BasicSpec => JOB_BASICS[job];
export const basicKnockbackOf = (job: Job) => basicOf(job).knockback;
export const hitStunOf = (job: Job | undefined, skill: CastSkill | undefined) => {
  if (skill !== undefined) return isJobSkillId(skill) ? jobSkillRow(skill).stunMs : skill === "galearrow" ? GALE.stunMs : skill === "arcanebeam" ? BEAM.stunMs : undefined;
  return job ? basicOf(job).stunMs : undefined;
};

/**
 * What a skill does on one monster beyond its hits of `damage`, in weapon hits: Pyroblast's burn, Singularity's
 * collapse and Barbed Volley's barb (Hallowed Ground's burn is all it does, read the same way).
 */
const moreOnOne = (id: JobSkillId, rank: number) => {
  const row = jobSkillRow(id);
  const burn = row.burn ? strongerAtRank(id, row.burn, rank) * (row.pulses ?? 0) : 0;
  // Barbed Volley's barb, torn out by the Rogue's own next hit when no one else's comes first.
  const barb = row.barb ? strongerAtRank(id, row.barb, rank) : 0;
  // Orb Explosion's burst on the monster the orb touched (one monster: Chain Reaction's kill-burst has nothing to reach).
  const burst = row.burst ? strongerAtRank(id, row.burst, rank) : 0;
  // Aftershock's second ring, on the monster its landing held there.
  const ring = row.ring ? strongerAtRank(id, row.ring, rank) : 0;
  return burn + (row.collapse ? strongerAtRank(id, row.collapse, rank) : 0) + barb + burst + ring;
};

const hitsOnOne = (id: JobSkillId, rank: number) => {
  if (isRainSkill(id)) return rainVolley(rank, Infinity, id).ticks;
  // One on Starfall's middle mark takes all three stars. Pyroblast's pulses are its burn's, not its ball's.
  if (id === "pyroblast") return 1;
  if (id === "stormwall") return STORM_WALL_HITS;
  // The hawk's pecks over its stay, all on the one monster.
  if (isHawkSkill(id)) return hawkOf(rank, id).pecks;
  const pulses = jobSkillRow(id).pulses;
  if (pulses !== undefined) return pulses;
  const lunge = isLungeStab(id) || isRushSkill(id) ? 1 : 0;
  return (jobSkillRow(id).hitsAtMs?.length ?? 0) + lunge;
};

/** How a skill's numbers are read at a rank: today's ranks 1 to 5 (`RANKS_NOW`), or a model's other ranks. */
export type RankReader = { share: (id: JobSkillId, rank: number) => number; cooldownMs: (id: JobSkillId, rank: number) => number; critChance: (id: JobSkillId, rank: number) => number | undefined };
const RANKS_NOW: RankReader = {
  // A held swing at its full hold does its whole share (`heldSwing`).
  share: jobDamageShare,
  cooldownMs: jobCooldownOf,
  critChance: (id, rank) => (jobSkillRow(id).critChance ? atRank(jobSkillRow(id).critChance, rank) : undefined),
};

/** A class's basic attacks a second on one monster, in weapon hits, crits averaged, when it never casts. */
export const basicDpsOf = (job: Job) => {
  const spec = JOBS[job];
  const basic = JOB_BASICS[job];
  return ((basic.share * 1000 * spec.swingSpeed) / basic.ms) * (1 + spec.critChance * (spec.critMultiplier - 1));
};

/**
 * One class skill (or the upgrade in its place) at `rank`, on one monster: its damage a second in weapon hits, and the
 * share of the time it keeps the fighter from swinging. A skill with no damage gives neither.
 */
export const skillLineDps = (job: Job, id: JobSkillId, rank: number, read: RankReader = RANKS_NOW): { dps: number; busy: number } => {
  const spec = JOBS[job];
  const row = jobSkillRow(id);
  const hold = row.charge ? (row.fullMs ?? 0) : 0;
  const everyMs = read.cooldownMs(id, rank) + hold;
  // A skill with its own critical chance (Backstab) crits that often instead of the class's.
  const crits = 1 + (read.critChance(id, rank) ?? spec.critChance) * (spec.critMultiplier - 1);
  if (id === "twinshadows") {
    // Twin Shadows deals nothing itself: each of the two basic stabs it primes is a sure critical hit with the priming's
    // bonus on its multiplier, where a stab otherwise averages the class's crits. The plan's model leaves Shadow Step's
    // one primed stab out (section 5), so Twin Shadows counts what it adds over a rank-5 Shadow Step: every primed stab
    // landing, every cast, of either (Fable on #1020).
    const primedDps = (skill: "shadowstep" | "twinshadows", at: number) => {
      const step = shadowStepOf(at, skill);
      return (step.stabs * JOB_BASICS[job].share * (spec.critMultiplier + step.bonus - crits) * 1000) / read.cooldownMs(skill, at);
    };
    return { dps: primedDps(id, rank) - primedDps("shadowstep", JOB_SKILL_MAX), busy: 0 };
  }
  if (isCloneSkill(id)) {
    // The shadows copy a share of everything the Rogue lands on the one monster (it is their target) while they stay,
    // the skills cast into their window (`landedInWindow`), at a share rising across it: on average halfway between its
    // start's and its end's. A critical hit is copied as the hit it would have been, but by Shadow Dance. Their copies
    // aren't copied again, and other players' hits aren't counted.
    const clone = cloneOf(rank, id);
    const landed = landedInWindow(job, clone.ms, everyMs, !clone.crits);
    return { dps: clone.clones * ((clone.from + clone.to) / 2) * landed, busy: row.lastsMs / everyMs };
  }
  if (!row.damage && !row.burn) return { dps: 0, busy: 0 };
  const share = row.damage ? read.share(id, rank) : 0;
  const hits = share * hitsOnOne(id, rank);
  // A sure critical hit (Deadeye's third arrow) does the whole multiplier, where the rest average it.
  const sure = row.sureCrit === undefined ? 0 : share * (spec.critMultiplier - crits);
  // Nailing Shot's extra on the Archer's own hits while it holds: counted on the basic arrows of the pin's time alone.
  const nailed = id === "nailingshot" ? nailOf(rank).more * basicDpsOf(job) * (nailOf(rank).ms / 1000) : 0;
  // Juggernaut's sure critical swing on the monster it stunned: a basic swing doing the whole multiplier, where the rest
  // average it (counted, as Twin Shadows' primed stabs are: Fable on #1020).
  const swing = row.sureSwingMs === undefined ? 0 : JOB_BASICS[job].share * (spec.critMultiplier - crits);
  // Sky Hunter's dives in place of every fourth peck.
  const hawk = isHawkSkill(id) ? hawkOf(rank, id) : null;
  const dives = hawk && hawk.diveEvery > 0 ? Math.floor(hawk.pecks / hawk.diveEvery) * (hawk.dive - hawk.share) * crits : 0;
  // Scout Hawk's and Eagle Eye's mark: every hit on the monster does its share more, the Archer's whole damage on it and
  // the pecks too, for as long as the mark holds there (Fable on #1026: counted on the basic arrows alone, it came to
  // 0.36 where the room gives 0.62). Eagle Eye's holds the whole stay on a monster the Archer keeps shooting; Scout
  // Hawk's from the first peck, a second in. Both end with the hawk. Other players' hits on it aren't counted.
  const markedMs = hawk && hawk.spot > 0 ? hawk.ms - (hawk.marks > 0 ? 0 : hawk.gapMs) : 0;
  const pecked = hits * crits + dives;
  const marked = hawk && markedMs > 0 ? hawk.spot * (topThreeDps(job) * (markedMs / 1000) + pecked) : 0;
  return { dps: (((hits + moreOnOne(id, rank)) * crits + sure + nailed + swing + dives + marked) * 1000) / everyMs, busy: (hold + row.lastsMs) / everyMs };
};

/**
 * The class's damage a second on one monster at its strongest before the fourth skill: basic attacks, and on each of
 * the three first skills the line that adds most at rank 5 (the skill, an upgrade or a layer 3), as a Lv. 75 has the
 * points for. What a fourth skill that rides on the rest (a hawk's mark, a Rogue's shadows) is counted against.
 */
export const topThreeDps = (job: Job): number => {
  const { basic, lines } = topThreeLines(job);
  return basic + lines.reduce((sum, line) => sum + line.adds, 0);
};

/**
 * `topThreeDps` in its parts: the basic attacks' damage a second, and each first skill's best line, what it adds, its
 * cooldown, how much its crits average (its own chance where it has one: Assassinate's), and what of it is Barbed
 * Volley's barb torn out, which no shadow copies.
 */
const topThreeLines = (job: Job): { basic: number; crits: number; lines: { id: JobSkillId; adds: number; cooldownMs: number; crits: number; torn: number }[] } => {
  const spec = JOBS[job];
  const critsOf = (chance: number) => 1 + chance * (spec.critMultiplier - 1);
  const basic = basicDpsOf(job);
  const lines = skillsOfJob(job)
    .filter((id) => opensAtOf(id) === 0)
    .map((skill) => {
      const ids = [skill, ...upgradesOf(skill).flatMap((up) => [up, ...upgradesOf(up)])];
      const added = ids.map((id) => {
        const line = skillLineDps(job, id, JOB_SKILL_MAX);
        const row = jobSkillRow(id);
        const cooldownMs = jobCooldownOf(id, JOB_SKILL_MAX);
        const crits = critsOf(row.critChance ? atRank(row.critChance, JOB_SKILL_MAX) : spec.critChance);
        const torn = row.barb ? (strongerAtRank(id, row.barb, JOB_SKILL_MAX) * crits * 1000) / (cooldownMs + (row.charge ? (row.fullMs ?? 0) : 0)) : 0;
        return { id, adds: line.dps - basic * line.busy, cooldownMs, crits, torn };
      });
      return added.reduce((best, line) => (line.adds > best.adds ? line : best));
    });
  return { basic, crits: critsOf(spec.critChance), lines };
};

/**
 * Of the class's damage on one monster (`topThreeDps`, in its parts), what lands in a window of `windowMs` once every
 * `everyMs`, in weapon hits a second over the whole of `everyMs`: the basic attacks evenly, each skill line as many casts
 * as fit when the first is pressed as the window opens (Fable on #1028: Flurry and Assassinate fit two of their three
 * casts in Shadow Dance's 8 s), never more than it lands in all. Not a torn barb, which no shadow copies (CodeRabbit on
 * #1028); with `plain`, as the hits would have been without their crits.
 */
const landedInWindow = (job: Job, windowMs: number, everyMs: number, plain: boolean): number => {
  const { basic, crits, lines } = topThreeLines(job);
  // With `plain`, each without its crits, each by its own (CodeRabbit on #1028: Assassinate's are far above the class's).
  const skills = lines.reduce((sum, line) => sum + ((line.adds - line.torn) / (plain ? line.crits : 1)) * Math.min(everyMs, Math.ceil(windowMs / line.cooldownMs) * line.cooldownMs), 0);
  return ((basic / (plain ? crits : 1)) * windowMs + skills) / everyMs;
};

/**
 * Damage a second on one monster, in weapon hits, with each of the three first class skills at
 * `rank` (a fourth, from Lv. 20, isn't counted). `taken` puts one upgrade or layer 3, at its own rank, in place of the
 * skill it grows from.
 */
export const sustainedDps = (job: Job, rank: number, taken?: { id: JobSkillId; rank: number }) => {
  let fromSkills = 0;
  let busyShare = 0;
  // The three class skills every class has from the start: the 15% rule and the order between classes are held
  // before the fourth skill (docs/plains/plans/skills-layer3.md, section 5), which goes past them on purpose.
  for (const skill of skillsOfJob(job).filter((id) => opensAtOf(id) === 0)) {
    const swapped = taken !== undefined && taken.id !== skill && rootOf(taken.id) === skill;
    const line = skillLineDps(job, swapped ? taken.id : skill, swapped ? taken.rank : rank);
    fromSkills += line.dps;
    busyShare += line.busy;
  }
  return basicDpsOf(job) * (1 - busyShare) + fromSkills;
};

export const castName = (skill: CastSkill) => (isUltimateId(skill) ? ULTIMATES[skill].name : isJobSkillId(skill) ? JOB_SKILL_TABLE[skill].name : SKILLS[skill].name);
export const isChargeSkill = (id: CastSkill) => id === "pierce" || (isJobSkillId(id) && jobSkillRow(id).charge) || (isUltimateId(id) && ULTIMATES[id].charge);

export const castLevelOf = (f: { job?: Job; skills: Learned; jobSkills?: LearnedJobSkills }, skill: CastSkill) => {
  if (isUltimateId(skill)) return f.job && ULTIMATE_OF[f.job] === skill ? 1 : 0;
  if (isJobSkillId(skill)) return f.job && JOB_SKILL_TABLE[skill].job === f.job ? jobSkillLevel(f.jobSkills ?? [], skill) : 0;
  return f.job ? 0 : skillLevel(f.skills, skill);
};

/**
 * The skill a press of `skill` casts: the upgrade you took from it, when you
 * took one. An app from before upgrades still presses the skill it knows.
 */
export const castAs = (f: { jobSkills?: LearnedJobSkills }, skill: CastSkill): CastSkill => (isJobSkillId(skill) ? deepestTaken(f.jobSkills ?? [], skill) : skill);
/**
 * The name a phone knows a skill by, when the latest round of upgrades it can draw is `set` (0: none, an app from
 * before upgrades): an upgrade from a later round goes by the skill it comes from.
 */
export const knownBefore = (skill: CastSkill, set = 0): CastSkill => {
  if (!isJobSkillId(skill) || upgradeSetOf(skill) <= set) return skill;
  const from = upgradeFrom(skill);
  // A layer 3 goes by its upgrade, and that by its skill when the phone can't draw the upgrade either.
  return from === undefined ? skill : knownBefore(from, set);
};

export type JobSkillSpec = { job: Job; maxLevel: number };
const catalogueOf = (ids: readonly JobSkillId[], maxLevel: number): Readonly<Record<string, JobSkillSpec>> => Object.fromEntries(ids.map((id) => [id, { job: JOB_SKILL_TABLE[id].job, maxLevel }]));
const JOB_SKILLS = catalogueOf(JOB_SKILL_IDS.filter((id) => !isUpgrade(id)), JOB_SKILL_MAX);
const JOB_UPGRADES = catalogueOf(JOB_SKILL_IDS.filter(isUpgrade), JOB_SKILL_MAX);
const JOB_MASTERIES: Readonly<Record<string, JobSkillSpec>> = Object.fromEntries(Object.entries(MASTERIES).map(([id, { job }]) => [id, { job, maxLevel: JOB_SKILL_MAX }]));
const OLD_JOB_SKILLS = catalogueOf(JOB_SKILL_IDS.filter((id) => !isUpgrade(id)), OLD_JOB_SKILL_MAX);
const OLD_JOB_UPGRADES = catalogueOf(JOB_SKILL_IDS.filter(isUpgrade), OLD_JOB_SKILL_MAX);
export type LearnedJobSkills = { id: string; level: number }[];

export const learnedJobSkillsOf = (
  raw: unknown,
  job: Job | undefined,
  catalogue: Readonly<Record<string, JobSkillSpec>> = JOB_SKILLS,
): LearnedJobSkills => {
  if (!job || !Array.isArray(raw)) return [];
  const out: LearnedJobSkills = [];
  for (const entry of raw as unknown[]) {
    if (typeof entry !== "object" || entry === null) continue;
    const { id, level } = entry as { id?: unknown; level?: unknown };
    if (typeof id !== "string" || !Object.hasOwn(catalogue, id) || catalogue[id].job !== job) continue;
    if (typeof level !== "number" || !Number.isFinite(level) || out.some((s) => s.id === id)) continue;
    const kept = Math.min(catalogue[id].maxLevel, Math.floor(level));
    if (kept >= 1) out.push({ id, level: kept });
  }
  return out;
};

/** Class skills, then the upgrades that count: one for each skill (the first saved wins), only while that skill is at `top`. */
const withUpgrades = (skills: LearnedJobSkills, upgrades: LearnedJobSkills, top: number): LearnedJobSkills => {
  const kept: LearnedJobSkills = [];
  // Upgrades first, then the layer 3s under the upgrades kept: each needs what it grows from at `top`.
  const layered = (entry: { id: string }) => isJobSkillId(entry.id) && isLayer3(entry.id);
  for (const entry of [...upgrades.filter((e) => !layered(e)), ...upgrades.filter(layered)]) {
    const from = isJobSkillId(entry.id) ? upgradeFrom(entry.id) : undefined;
    if (from === undefined || jobSkillLevel([...skills, ...kept], from) < top) continue;
    if (kept.some((other) => isJobSkillId(other.id) && upgradeFrom(other.id) === from)) continue;
    kept.push(entry);
  }
  return [...skills, ...kept];
};

const isUpgradeEntry = (entry: { id: string }) => isJobSkillId(entry.id) && isUpgrade(entry.id);

/**
 * What a class learned before ranks went to 5, from the two lists in old ranks (`jobSkills`, `jobUpgrades`:
 * docs/adr/0026): every rank above 5 drops to 5, and comes back as a class point (`ranksBackOf`).
 */
const fromOldRanks = (rawSkills: unknown, rawUpgrades: unknown, job: Job): LearnedJobSkills =>
  withUpgrades(learnedJobSkillsOf(rawSkills, job, OLD_JOB_SKILLS), learnedJobSkillsOf(rawUpgrades, job, OLD_JOB_UPGRADES), OLD_JOB_SKILL_MAX);

/**
 * Everything a class has learned, as one list in ranks 1 to 5: its class skills and then the upgrades taken from
 * them. Saved in `classRanks` (one list, both kinds); a profile from before ranks went to 5 has only its two lists
 * in old ranks, read as `fromOldRanks` does. An upgrade counts only while the skill it comes from is at its top rank.
 */
export const classLearnedOf = (rawSkills: unknown, rawUpgrades: unknown, job: Job | undefined, rawRanks: unknown): LearnedJobSkills => {
  if (!job) return [];
  if (Array.isArray(rawRanks)) {
    const all = learnedJobSkillsOf(rawRanks, job, { ...JOB_SKILLS, ...JOB_UPGRADES, ...JOB_MASTERIES });
    const kept = withUpgrades(all.filter((entry) => isJobSkillId(entry.id) && !isUpgradeEntry(entry)), all.filter(isUpgradeEntry), JOB_SKILL_MAX);
    const chosen = new Set<JobSkillId>();
    const masteries = all.filter(({ id }) => {
      if (!isMasteryId(id) || chosen.has(MASTERIES[id].from) || jobSkillLevel(kept, MASTERIES[id].from) < JOB_SKILL_MAX) return false;
      chosen.add(MASTERIES[id].from);
      return true;
    });
    return [...kept, ...masteries];
  }
  return fromOldRanks(rawSkills, rawUpgrades, job).map(({ id, level }) => ({ id, level: Math.min(JOB_SKILL_MAX, level) }));
};

/** The class points a profile from before ranks went to 5 gets back: every rank it had above 5. None once `classRanks` is saved. */
export const ranksBackOf = (rawSkills: unknown, rawUpgrades: unknown, job: Job | undefined, rawRanks?: unknown) =>
  !job || Array.isArray(rawRanks) ? 0 : fromOldRanks(rawSkills, rawUpgrades, job).reduce((sum, { level }) => sum + Math.max(0, level - JOB_SKILL_MAX), 0);

/** A learned list back into the two fields it is saved in. */
export const savedLearned = (learned: LearnedJobSkills) => ({ jobSkills: learned.filter((entry) => isJobSkillId(entry.id) && !isUpgradeEntry(entry)), jobUpgrades: learned.filter(isUpgradeEntry) });

/**
 * A learned list as older apps read it: `jobSkills` and `jobUpgrades` in the old ranks (rank r as 2r), so an app from
 * before ranks went to 5 shows a skill at 5 at its top, and its upgrades open.
 */
export const oldUnits = (learned: LearnedJobSkills) => savedLearned(learned.map(({ id, level }) => ({ id, level: oldRankOf(level) })));
/** A rank as older apps count it (1 to 10), for what the room sends every phone (`chargedRank`). */
export const oldRankOf = (rank: number) => rank * OLD_RANKS_A_RANK;
/** A rank older apps count (1 to 10) in ranks 1 to 5. */
export const rankFromOld = (old: number) => Math.ceil(old / OLD_RANKS_A_RANK);

export const jobPointsSpent = (learned: LearnedJobSkills) => learned.reduce((sum, s) => sum + s.level, 0);
export const jobPointsLeft = (level: number, learned: LearnedJobSkills) => Math.max(0, jobPoints(level) - jobPointsSpent(learned));

export const JOB_INITIALS: Record<Job, string> = {
  mage: "M",
  archer: "A",
  rogue: "R",
  warrior: "W",
};

const basicPercent = (job: Job) => `${Math.round(JOB_BASICS[job].share * 100)}%`;

export const JOB_DESCRIPTIONS: Record<Job, string> = {
  mage: `A spellcaster wielding a staff. Arcane Claw strikes from ${JOB_BASICS.mage.reach} units away for ${basicPercent("mage")} damage. Lower max HP (80%), with magic skills.`,
  archer: `A sharpshooter wielding a bow. Arrows reach ${JOB_BASICS.archer.reach} units for ${basicPercent("archer")} damage. Lower max HP (85%), with ranged skills.`,
  rogue: "A swift fighter wielding a dagger, and the hardest hitter. Stabs 33% faster than a sword swings, moves 15% faster, and lands 15% critical hits (85% max HP).",
  warrior: `A stalwart fighter wielding a greatsword. Each swing hits everything in its arc for ${basicPercent("warrior")} damage. Higher max HP (125%), built to stand firm in battle.`,
};

type ClassQuestState = {
  accepted?: Partial<Record<string, number>>;
  killedAt?: number;
  doneAt?: number;
};

type ClassNpcStatus = "too-low" | "offer" | "accepted" | "ready" | "has-class";
type ClassNpcMark = "gold" | "ready" | "grey" | null;

const classQuestReadyFor = (quest: ClassQuestState | undefined, job: Job): boolean => {
  if (!quest) return false;
  if (quest.doneAt !== undefined) return true;
  const acceptedAt = quest.accepted?.[job];
  return acceptedAt !== undefined && quest.killedAt !== undefined && quest.killedAt >= acceptedAt;
};

export const classNpcStatus = (
  profile: { level?: number; job?: unknown; classQuest?: ClassQuestState } | null | undefined,
  job: Job,
): ClassNpcStatus => {
  if (jobOf(profile?.job) !== undefined) return "has-class";
  const level = profile?.level ?? 1;
  if (level < JOB_MIN_LEVEL) return "too-low";
  const quest = profile?.classQuest;
  if (classQuestReadyFor(quest, job)) return "ready";
  if (quest?.accepted?.[job] !== undefined) return "accepted";
  return "offer";
};

export const classNpcMark = (
  profile: { level?: number; job?: unknown; classQuest?: ClassQuestState } | null | undefined,
  job: Job,
): ClassNpcMark => {
  const status = classNpcStatus(profile, job);
  if (status === "offer") return "gold";
  if (status === "accepted") return "grey";
  if (status === "ready") return "ready";
  return null;
};

export const jobArticle = (job: Job) => (job === "archer" ? `an ${JOBS[job].name}` : `a ${JOBS[job].name}`);

export type TreeId = JobSkillId | MasteryId;
export const treeName = (id: TreeId) => (isMasteryId(id) ? MASTERIES[id].name : JOB_SKILL_TABLE[id].name);
export const jobSkillLevel = (learned: LearnedJobSkills, id: TreeId) => learned.find((s) => s.id === id)?.level ?? 0;
/** The upgrade taken from a class skill (or the layer 3 from an upgrade), if one was. */
function upgradeTaken(learned: LearnedJobSkills, from: JobSkillId): JobSkillId | undefined {
  return upgradesOf(from).find((upgrade) => jobSkillLevel(learned, upgrade) > 0);
}
/** What fills a skill's place on the ring: the skill, or the upgrade taken from it, or that upgrade's layer 3 once taken. */
function deepestTaken(learned: LearnedJobSkills, id: JobSkillId): JobSkillId {
  const next = upgradeTaken(learned, id);
  return next === undefined ? id : deepestTaken(learned, next);
}

/**
 * Where an upgrade stands: `locked` until the skill it comes from is at its
 * top rank, then `open` to choose, `taken` once chosen, and `closed` for good
 * when the other of the pair was chosen instead.
 */
export type UpgradeState = "locked" | "open" | "taken" | "closed";
export const upgradeState = (learned: LearnedJobSkills, id: JobSkillId): UpgradeState | null => {
  const from = upgradeFrom(id);
  if (from === undefined) return null;
  // A layer 3 under the upgrade not chosen is closed with it.
  if (isLayer3(id) && upgradeState(learned, from) === "closed") return "closed";
  const taken = upgradeTaken(learned, from);
  if (taken !== undefined) return taken === id ? "taken" : "closed";
  return jobSkillLevel(learned, from) >= JOB_SKILL_MAX ? "open" : "locked";
};

export const masteryTaken = (learned: LearnedJobSkills, from: JobSkillId): MasteryId | undefined => masteriesOver(from).find((id) => jobSkillLevel(learned, id) > 0);
export const masteryState = (learned: LearnedJobSkills, id: MasteryId): UpgradeState => {
  const { from } = MASTERIES[id];
  if (upgradeState(learned, from) === "closed") return "closed";
  const taken = masteryTaken(learned, from);
  if (taken !== undefined) return taken === id ? "taken" : "closed";
  return jobSkillLevel(learned, from) >= JOB_SKILL_MAX ? "open" : "locked";
};
export const canRaiseMastery = (level: number, job: Job | undefined, learned: LearnedJobSkills, id: MasteryId) => {
  const state = masteryState(learned, id);
  return MASTERIES[id].job === job && (state === "open" || state === "taken") && jobSkillLevel(learned, id) < JOB_SKILL_MAX && jobPointsLeft(level, learned) > 0;
};
export const masteredOf = (learned: LearnedJobSkills | undefined, skill: CastSkill | undefined): Mastered | null => {
  if (!learned || !skill || !isJobSkillId(skill)) return null;
  const root = rootOf(skill);
  const entry = learned.find(({ id }) => isMasteryId(id) && rootOf(MASTERIES[id].from) === root);
  return entry && isMasteryId(entry.id) ? { id: entry.id, rank: entry.level } : null;
};
export const learnedCooldownOf = (learned: LearnedJobSkills | undefined, skill: CastSkill, level: number) => {
  const mastered = masteredOf(learned, skill);
  const plain = castCooldownOf(skill, level);
  return mastered ? Math.round(plain * masteryCooldown(mastered)) : plain;
};

export const canRaiseJobSkill = (level: number, job: Job | undefined, learned: LearnedJobSkills, id: JobSkillId) => {
  if (job === undefined || JOB_SKILL_TABLE[id].job !== job || jobSkillLevel(learned, id) >= JOB_SKILL_MAX || jobPointsLeft(level, learned) < 1 || level < opensAtOf(id)) return false;
  const state = upgradeState(learned, id);
  return state === null || state === "open" || state === "taken";
};
/**
 * Ranks a class can still buy: each class skill to the top, and one of its upgrades (the one taken, or either) to the
 * top. Past Lv. 37 a class has more points than this (30 fill one), so the badge and the Skills card count only what can be spent.
 */
const jobRanksLeft = (job: Job, learned: LearnedJobSkills, level = Infinity) => skillsOfJob(job).filter((id) => level >= opensAtOf(id)).reduce((sum, id) => sum + ranksLeftBelow(learned, id), 0);
/** Ranks still to buy in `id` and down one path under it: the one taken, or either. */
const ranksLeftBelow = (learned: LearnedJobSkills, id: JobSkillId): number => {
  const next = upgradeTaken(learned, id) ?? upgradesOf(id)[0];
  const mastery = masteryTaken(learned, id) ?? masteriesOver(id)[0];
  const above = mastery === undefined ? 0 : JOB_SKILL_MAX - jobSkillLevel(learned, mastery);
  return JOB_SKILL_MAX - jobSkillLevel(learned, id) + above + (next === undefined ? 0 : ranksLeftBelow(learned, next));
};
/** Class points you can spend now: those left, but no more than the ranks still to buy. The Skills card's pill shows this. */
export const jobPointsToSpend = (level: number, job: Job, learned: LearnedJobSkills) => Math.min(jobPointsLeft(level, learned), jobRanksLeft(job, learned, level));
/** The badge on the menu and the HUD: the points to spend, while some rank can be raised. */
export const jobSkillsWaiting = (level: number, job: Job, learned: LearnedJobSkills) => (JOB_SKILL_IDS.some((id) => canRaiseJobSkill(level, job, learned, id)) || MASTERY_IDS.some((id) => canRaiseMastery(level, job, learned, id)) ? jobPointsToSpend(level, job, learned) : 0);
/**
 * Switching a path at Wilfred: an upgrade goes with the layer 3 under it, a layer 3 alone; their ranks come back as
 * points. 50 coins a layer that has ranks, so 100 for an upgrade with its layer 3. A class skill isn't a path: no reset
 * (the class reset is for that). Null when there is nothing to reset.
 */
export const pathReset = (learned: LearnedJobSkills, id: TreeId): { learned: LearnedJobSkills; coins: number; points: number; gone: TreeId[] } | null => {
  if ((!isMasteryId(id) && upgradeFrom(id) === undefined) || jobSkillLevel(learned, id) === 0) return null;
  const under = isMasteryId(id) ? [] : [id, ...upgradesOf(id)].flatMap(masteriesOver);
  const gone = [id, ...(isMasteryId(id) ? [] : upgradesOf(id)), ...under].filter((one) => jobSkillLevel(learned, one) > 0);
  const points = gone.reduce((sum, one) => sum + jobSkillLevel(learned, one), 0);
  return { learned: learned.filter((entry) => !gone.some((one) => one === entry.id)), coins: PATH_RESET_COINS * gone.length, points, gone };
};
export const raisedJobSkill = (learned: LearnedJobSkills, id: TreeId): LearnedJobSkills =>
  learned.some((s) => s.id === id) ? learned.map((s) => (s.id === id ? { id, level: Math.min(JOB_SKILL_MAX, s.level + 1) } : s)) : [...learned, { id, level: 1 }];
/** The class skills in the order learned, each with the upgrade taken from it in its place. */
export const jobSlotsOf = (learned: LearnedJobSkills): JobSkillId[] =>
  learned
    .map((s) => s.id)
    .filter(isJobSkillId)
    .filter((id) => !isUpgrade(id))
    .map((id) => deepestTaken(learned, id))
    .slice(0, JOB_SKILL_SLOTS);

export const JOB_BASIC_BLURBS: Record<Job, string> = {
  mage: "A claw of arcane light at your locked or closest monster in reach.",
  archer: "An arrow at your locked or closest monster in reach, or straight ahead when none is.",
  rogue: "A quick stab at the monster in front of you; some land as critical hits.",
  warrior: "A wide greatsword swing that hits every monster in the arc in front of you.",
};

export const basicNumbers = (job: Job) => {
  const basic = JOB_BASICS[job];
  const spec = JOBS[job];
  const percent = (share: number) => `${Math.round(share * 100)}%`;
  const every = `every ${Math.round(basic.ms / spec.swingSpeed) / 1000} s`;
  const crits = `${percent(spec.critChance)} critical hits for ${percent(spec.critMultiplier)}`;
  if (basic.shape === "ranged") return `${percent(basic.share)} damage, ${basic.reach} units away, ${crits}, ${every}`;
  if (basic.shape === "stab") return `${percent(basic.share)} damage, ${crits}, ${every}`;
  return `${percent(basic.share)} damage, ${basic.reach} units, ${crits}, ${every}`;
};

export const jobSkillNumbers = (id: JobSkillId, rank: number) => {
  const percent = (share: number) => `${Math.round(share * 100)}%`;
  const steals = stealOf(id) > 0 ? `heals you ${percent(stealOf(id))} of it, up to ${capPercent(stealCapOf(id))} of your max HP a use, ` : "";
  const cooldown = `${steals}${jobCooldownOf(id, rank) / 1000} s cooldown`;
  if (id === "groupheal") {
    const full = healCircle(rank, Infinity);
    return `Heals you ${full.amount} HP and others ${full.others} HP in ${full.radius.toFixed(1)} units, ${cooldown}`;
  }
  if (id === "blink") return `${jobDistance(id, rank).toFixed(1)} units, ${cooldown}`;
  if (id === "warp") {
    const hole = wormhole(rank);
    return `${jobDistance(id, rank).toFixed(1)} units, a wormhole of ${hole.ticks} pulses of ${percent(hole.share)} damage in ${hole.radius.toFixed(1)} units, ${cooldown}`;
  }
  if (id === "singularity") {
    const hole = wormhole(rank, id);
    return `${jobDistance(id, rank).toFixed(1)} units, a wormhole of ${hole.ticks - 1} pulses of ${percent(hole.share)} damage in ${hole.radius.toFixed(1)} units, then a collapse of ${percent(hole.collapse ?? 0)}, ${cooldown}`;
  }
  if (id === "novastep") return `${jobDistance(id, rank).toFixed(1)} units, ${percent(jobDamageShare(id, rank))} damage in ${jobRadius(id, rank).toFixed(1)} units where you land, ${safeSeconds(id, rank)} s untouchable, ${cooldown}`;
  if (id === "shockstep") return `${jobDistance(id, rank).toFixed(1)} units, ${percent(jobDamageShare(id, rank))} damage in ${jobRadius(id, rank).toFixed(1)} units where you land, stunned ${shockDazeMsOf(rank) / 1000} s, ${safeSeconds(id, rank)} s untouchable, ${cooldown}`;
  if (isHavenSkill(id)) {
    const circle = sanctuaryCircle(rank, id);
    const burn = circle.burn === undefined ? "" : `, and burns monsters for ${percent(circle.burn)} damage a second`;
    return `Heals you ${circle.amount} HP and others ${circle.others} HP a second for ${circle.lastsMs / 1000} s in ${circle.radius.toFixed(1)} units${burn}, up to ${jobReach(id, rank)} units away, ${cooldown}`;
  }
  if (isLightSkill(id)) {
    const light = guardianLight(rank, id);
    const ward = light.wardMs === undefined ? "" : `; for ${light.wardMs / 1000} s a hit that would fell them leaves 1 HP and heals ${percent(light.wardHeal ?? 0)}`;
    return `Heals you ${light.amount} HP and others ${light.others} HP in ${light.radius.toFixed(1)} units, with a ${light.shield} HP shield for ${light.shieldMs / 1000} s${ward}, ${cooldown}`;
  }
  if (id === "dodge") return `${dodgeSafeMs(rank) / 1000} s untouchable, ${cooldown}`;
  if (id === "shadowstep") {
    const step = shadowStepOf(rank);
    return `${safeSeconds(id, rank)} s untouchable, your next stab within ${step.ms / 1000} s a sure critical hit for ${percent(JOBS.rogue.critMultiplier + step.bonus)}, ${cooldown}`;
  }
  if (id === "smokebomb") return `${safeSeconds(id, rank)} s untouchable, monsters chasing you lose you for ${smokeMsOf(rank) / 1000} s, ${cooldown}`;
  if (id === "backstab") return `${percent(jobDamageShare(id, rank))} damage, ${percent(backstabCritOf(rank))} critical hits, ${jobReach(id, rank)} units away, ${cooldown}`;
  if (id === "bladestorm") return `3 x ${percent(jobDamageShare(id, rank))} damage in ${jobRadius(id, rank).toFixed(1)} units, ${cooldown}`;
  if (id === "flurry") return `5 x ${percent(jobDamageShare(id, rank))} damage, ${cooldown}`;
  if (id === "assassinate") return `${percent(jobDamageShare(id, rank))} damage, ${percent(stabCritOf(id, rank))} critical hits, ${jobReach(id, rank)} units away, ready again if it kills, ${cooldown}`;
  if (id === "twinshadows") {
    const step = shadowStepOf(rank, id);
    return `${safeSeconds(id, rank)} s untouchable, your next ${step.stabs} stabs within ${step.ms / 1000} s sure critical hits for ${percent(JOBS.rogue.critMultiplier + step.bonus)}, ${cooldown}`;
  }
  if (id === "smokescreen") {
    const cloud = smokeScreenOf(rank);
    return `${safeSeconds(id, rank)} s untouchable, a cloud in ${cloud.radius.toFixed(1)} units for ${cloud.ms / 1000} s that hides every player in it from the monsters chasing them, ${cooldown}`;
  }
  if (id === "cyclone") return `${jobSkillRow(id).hitsAtMs?.length ?? 0} x ${percent(jobDamageShare(id, rank))} damage in ${jobRadius(id, rank).toFixed(1)} units as you walk at ${percent(castPace(id))}, ${cooldown}`;
  if (id === "barbedvolley") {
    const barb = barbOf(rank);
    return `${percent(jobDamageShare(id, rank))} damage in a fan ${jobReach(id, rank).toFixed(1)} units long, the next hit on each from anyone within ${barb.ms / 1000} s tears its barb out for ${percent(barb.more)}, ${cooldown}`;
  }
  if (id === "daggervolley") return `${percent(jobDamageShare(id, rank))} damage in a fan ${jobReach(id, rank).toFixed(1)} units long, ${cooldown}`;
  if (id === "ironwall") return `${percent(ironWallOf(rank).cut)} less damage for ${ironWallOf(rank).ms / 1000} s, ${cooldown}`;
  if (id === "fortress") return `${percent(guardOf(id, rank).cut)} less damage for ${guardOf(id, rank).ms / 1000} s, nothing knocks you back, ${cooldown}`;
  if (id === "warcry") {
    const cry = guardOf(id, rank);
    return `${percent(cry.cut)} less damage for you and ${percent(cry.others)} for every player within ${cry.radius.toFixed(1)} units for ${cry.ms / 1000} s, and the monsters there turn on you, ${cooldown}`;
  }
  if (id === "crushingblow") return `Up to ${percent(heldSwing(id, rank, Infinity).share)} damage on one monster, ${cooldown}`;
  if (id === "whirlwind") return `Up to ${percent(heldSwing(id, rank, Infinity).share)} damage all round you in ${heldSwing(id, rank, Infinity).reach.toFixed(1)} units, ${cooldown}`;
  if (id === "rush") return `${percent(jobDamageShare(id, rank))} damage, stunned ${Math.round(chargeDazeMsOf(rank) / 10) / 100} s, ${cooldown}`;
  if (id === "stunningcharge") return `${percent(jobDamageShare(id, rank))} damage, stunned ${Math.round(dazeMsOf(rank) / 10) / 100} s, ${cooldown}`;
  if (id === "trample") return `${percent(jobDamageShare(id, rank))} damage to every monster along ${jobDistance(id, rank).toFixed(1)} units, ${cooldown}`;
  if (id === "staggerblow") {
    const stagger = staggerOf(rank);
    return `Up to ${percent(heldSwing(id, rank, Infinity).share)} damage on one monster, its move broken and no other for ${stagger.ms / 1000} s (a boss ${stagger.boss / 1000} s), ${cooldown}`;
  }
  if (id === "tempest") {
    const spin = tempestOf(rank);
    return `A hit all round you every ${spin.everyMs / 1000} s while you hold it, up to ${spin.hits}, ${percent(spin.share)} each in ${spin.radius.toFixed(1)} units, walking at ${percent(spin.pace)}, ${cooldown}`;
  }
  if (id === "juggernaut") return `${percent(jobDamageShare(id, rank))} damage, stunned ${Math.round(dazeMsOf(rank, id) / 10) / 100} s, your next swing on it within ${SURE_SWING_MS / 1000} s a sure critical hit, ${cooldown}`;
  if (id === "batteringram") {
    const carry = carryOf(rank);
    return `${percent(jobDamageShare(id, rank))} damage to the first monster, ${percent(carry.share)} of that to each after it, up to ${carry.most} carried along ${jobDistance(id, rank).toFixed(1)} units, ${cooldown}`;
  }
  if (id === "thornwall") return `${percent(guardOf(id, rank).cut)} less damage for ${guardOf(id, rank).ms / 1000} s, nothing knocks you back, each monster that hurts you takes ${percent(thornsOf(rank))}, ${cooldown}`;
  if (id === "rallyingcry") {
    const cry = guardOf(id, rank);
    return `${percent(cry.cut)} less damage for you and ${percent(cry.others)} for every player within ${cry.radius.toFixed(1)} units for ${cry.ms / 1000} s, who also hit ${percent(rallyOf(rank))} harder and walk ${percent(rallyOf(rank))} quicker, and the monsters there turn on you, ${cooldown}`;
  }
  const reach = id === "cleave" || !jobSkillRow(id).reach ? "" : `, ${jobReach(id, rank)} units away`;
  if (id === "twinclaw" || id === "doubleshot" || id === "twinstab") return `2 x ${percent(jobDamageShare(id, rank))} damage${reach}, ${cooldown}`;
  if (isPierceSkill(id)) return `${percent(jobDamageShare(id, rank))} damage, ${percent(jobSplashShare(id, rank))} to those behind it in a line ${jobReach(id, rank)} units long${id === "ballistabolt" ? `, the first knocked back ${JOB_SKILL_TABLE.ballistabolt.knockback} units` : ""}, ${cooldown}`;
  if (id === "deadeye") return `3 x ${percent(jobDamageShare(id, rank))} damage${reach}, the last always critical, ${cooldown}`;
  if (id === "nailingshot") {
    const nail = nailOf(rank);
    return `${percent(jobDamageShare(id, rank))} damage${reach}, pinned ${Math.round(nail.ms / 10) / 100} s, your hits on it ${percent(nail.more)} more meanwhile, ${cooldown}`;
  }
  if (id === "suppressingfire") return `${percent(jobDamageShare(id, rank))} damage each to up to ${JOB_SKILL_TABLE.suppressingfire.fan} monsters${reach}, no moves for ${hushMsOf(rank) / 1000} s, ${cooldown}`;
  if (id === "stormwall") {
    const wall = stormWall(rank);
    return `${percent(wall.share)} damage a volley, up to ${wall.ticks} volleys, on a wall ${wall.length.toFixed(1)} by ${wall.depth.toFixed(1)} units${reach}, pushed ${JOB_SKILL_TABLE.stormwall.knockback} units away from you, ${cooldown}`;
  }
  if (isCloneSkill(id)) {
    const clone = cloneOf(rank, id);
    const who = clone.clones === 1 ? "a shadow" : `${clone.clones} shadows`;
    const on = clone.onTarget ? "your hits on your target" : "every hit you land";
    const crits = clone.crits ? ", critical hits as critical hits" : "";
    return `For ${clone.ms / 1000} s, ${who} copying ${on}${clone.clones === 1 ? "" : " each"}, ${percent(clone.from)} rising to ${percent(clone.to)}${crits}, ${cooldown}`;
  }
  if (isHawkSkill(id)) {
    const hawk = hawkOf(rank, id);
    const dive = hawk.diveEvery > 0 ? `; every ${hawk.diveEvery}th peck a dive for ${percent(hawk.dive)}, stunning ${hawk.diveStunMs / 1000} s` : "";
    const mark = hawk.spot === 0 ? "" : hawk.marks > 0 ? `; the last ${hawk.marks} monsters you hit take ${percent(hawk.spot)} more from everyone, ${hawk.markMs / 1000} s each` : `; what it pecks takes ${percent(hawk.spot)} more from everyone`;
    return `For ${hawk.ms / 1000} s, ${percent(hawk.share)} damage a peck once a second on the monster you hit last${dive}${mark}, ${cooldown}`;
  }
  if (isOrbSkill(id)) {
    const orb = orbOf(rank, id);
    const burst = orb.burst > 0 ? `, and each bursts for ${percent(orb.burst)} within ${orb.burstRadius} units` : "";
    const chain = orb.chain > 0 ? `; a monster a burst kills bursts again for ${percent(orb.chain)}` : "";
    return `${orb.hits} x ${percent(orb.share)} damage to each monster it passes, rolling ${orb.length} units${burst}${chain}, ${cooldown}`;
  }
  if (isStarLine(id)) {
    const fall = starfall(rank, id);
    return `${fall.stars} x ${percent(fall.share)} damage in ${fall.radius.toFixed(1)} units, ${fall.gapMs / 1000} s apart${reach}, the first after ${fall.landsMs / 1000} s, ${cooldown}`;
  }
  if (id === "pinningshot") return `${percent(jobDamageShare(id, rank))} damage${reach}, pinned ${Math.round(pinMsOf(rank) / 10) / 100} s, ${cooldown}`;
  if (id === "scattershot") return `${percent(jobDamageShare(id, rank))} damage each to up to ${JOB_SKILL_TABLE.scattershot.fan} monsters${reach}, ${cooldown}`;
  if (id === "arrowstorm") return `${percent(jobDamageShare(id, rank))} damage a volley, up to ${rainVolley(rank, Infinity, id).ticks}, in ${jobRadius(id, rank).toFixed(1)} units${reach}, ${cooldown}`;
  if (isOneStar(id)) {
    const star = fallingStar(rank, id);
    return `${percent(star.share)} damage in ${star.radius.toFixed(1)} units${reach}, lands after ${star.landsMs / 1000} s, ${cooldown}`;
  }
  if (id === "tripleclaw" || id === "tripleshot" || id === "triplestab") return `3 x ${percent(jobDamageShare(id, rank))} damage${reach}, ${cooldown}`;
  if (id === "clawbarrage") return `4 x ${percent(jobDamageShare(id, rank))} damage${reach}, ${cooldown}`;
  if (id === "pyroblast") {
    const burn = pyroblastBurn(rank);
    return `${percent(jobDamageShare(id, rank))} damage and ${burn.ticks} x ${percent(burn.share)} burning, ${percent(jobSplashShare(id, rank))} to others within ${jobRadius(id, rank).toFixed(1)} units${reach}, ${cooldown}`;
  }
  if (id === "fireball") return `${percent(jobDamageShare(id, rank))} damage, ${percent(jobSplashShare(id, rank))} to others within ${jobRadius(id, rank).toFixed(1)} units${reach}, ${cooldown}`;
  if (id === "arrowrain") return `${percent(jobDamageShare(id, rank))} damage a volley, up to ${rainVolley(rank, Infinity).ticks}${reach}, ${cooldown}`;
  if (id === "cleave") return `Up to ${percent(cleaveArea(rank, Infinity).share)} damage, ${cooldown}`;
  if (id === "fanofknives") return `${percent(jobDamageShare(id, rank))} damage in ${jobRadius(id, rank).toFixed(1)} units, ${cooldown}`;
  return `${percent(jobDamageShare(id, rank))} damage${reach}, ${cooldown}`;
};

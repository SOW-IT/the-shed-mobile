import { BALLISTA_RING, castKnockback, HIT_KNOCKBACK, hitAtMs, KNOCK_MS, SMOKE_RADIUS, swingMs, walkSpeed } from "../../../shared/plains";
import { classWeaponOf, type Equipped } from "../../../shared/plainsGear";
import {
  SURE_SWING_MS,
  isWarCry,
  staggerOf,
  tempestOf,
  basicKnockbackOf,
  chargeDazeMsOf,
  dazeMsOf,
  fallingStar,
  guardianLight,
  guardOf,
  healCircle,
  heldSwing,
  jobDistance,
  jobRadius,
  jobReach,
  jobSkillRow,
  hushMsOf,
  isPinShot,
  nailOf,
  pinMsOf,
  rainVolley,
  starfall,
  starfallMarks,
  stormWall,
  sureCritOf,
  pyroblastBurn,
  sanctuaryCircle,
  shockDazeMsOf,
  shadowStepOf,
  smokeScreenOf,
  skillsOfJob,
  smokeMsOf,
  upgradesOf,
  wormhole,
  type Job,
  type JobSkillId,
  isOneStar,
  isOrbSkill,
  isHawkSkill,
  hawkOf,
  cloneOf,
  isCloneSkill,
  isLeapSkill,
  leapOf,
  type LeapSkill,
  type HawkSkill,
  isStarLine,
  orbOf,
} from "../../../shared/plainsJobs";
import type { SeenFighter } from "../../../shared/plainsRoom";
import type { Look } from "../../../shared/world";
import { ARROW_FLIGHT_MS, FIREBALL_BURST_MS, FIREBALL_FLIGHT_MS, LEAP_SHOCK_MS, NOVA_MS, WAR_CRY_MS, ZONE_MS, zoneLasts } from "./fieldEffects";
import { isCalled } from "./grandSkills";
import type { Effect } from "./usePlainsRoom";

export type MoveId = "basic" | JobSkillId;
type Spot = { x: number; z: number };
type Pose = Pick<SeenFighter, "swingAt" | "cast" | "charging" | "charged" | "chargedRank" | "wallUntil" | "steady" | "shieldUntil" | "wardUntil" | "primedUntil" | "heading" | "thorny" | "sureUntil" | "shadows">;
/** `on`: which snail it lands on (0, the first, when not said); `dir`: the way it pushes the snail, +x when not said. */
type Hit = { at: number; knock: number; on?: number; dir?: Spot; slideMs?: number; crit?: true };
type Span = { at: number; until: number };
/** What happens to one snail besides its hits: pinned, stunned, or turned the other way for a while. */
/** `nailed`: Nailing Shot's red ring; `hushed`: Suppressing Fire's struck-out "!"; `barbed`: Barbed Volley's barb. */
/** `hawk`: an Archer's hawk circling over it while it pecks; `spotted`: Scout Hawk's and Eagle Eye's gold eye. */
type Mark = { on: number; facesRight?: true; turned?: Span; pinned?: Span; dazed?: Span; nailed?: Span; hushed?: Span; barbed?: Span; hawk?: Span & { skill: HawkSkill }; spotted?: Span };
type Script = {
  home: Spot;
  snail: Spot;
  /** More snails, for the moves that hit several. */
  others?: Spot[];
  marks?: Mark[];
  /** Where a held ground skill aims while it is held: its circle is drawn there. */
  aim?: Spot;
  endMs: number;
  still: number;
  hits: Hit[];
  effects: Effect[];
  pose: (t: number) => Partial<Pose>;
  moved: (t: number) => Spot;
};

type SnailFrame = Spot & { hitAt: number; right: boolean; pin: { left: number; age: number } | null; daze: number | null; nail: number | null; hush: number | null; barb: number | null; hawk: { skill: HawkSkill; left: number } | null; spotted: number | null };

type PreviewFrame = {
  fighter: SeenFighter;
  snails: SnailFrame[];
  aim: Spot | null;
  effects: Effect[];
  crits: (Spot & { at: number })[];
};

export const PREVIEW_WIDTH = 112;
export const PREVIEW_HEIGHT = 72;
export const PREVIEW_K = 22;
export const PREVIEW_FOCUS: Spot = { x: 0.2, z: -1.3 };
export const PREVIEW_REST_MS = 500;
const PREVIEW_DISTANCE_SCALE = 0.7;
export const LEAD_MS = 300;
export const RAIN_HOLD_MS = 750;
/** How long a guard, a shield or a primed blade is shown on the stand-in: the field's last far longer than a loop. */
export const SHOWN_MS = 1500;
const SETTLE_MS = 300;
/** The Moves card's hawk: it comes this long after the call, pecks `CARD_PECKS` times this far apart, and stays on after. */
const HAWK_ARRIVES_MS = 500;
const CARD_PECKS = 4;
const CARD_PECK_MS = 450;
const HAWK_STAYS_MS = 500;
/** The Moves card's shadows: the Rogue stabs `CARD_STABS` times while they are out, each stab copied this long after. */
const CARD_STABS = 3;
const COPY_AFTER_MS = 90;
const LEAST_RETURN_MS = 400;
const SHOT_SHOWN_MS = 340;
/** How long Nailing Shot's ring or Suppressing Fire's "!" is shown after the hit, before the loop ends: the field's last 2 s and more. */
const NAIL_SHOWN_MS = 900;
/** How long the Moves card shows Barbed Volley's barbs stuck in the snails. */
const BARB_SHOWN_MS = 900;
/** How long after a pin lands its still frame waits, past the pin's fade-in (`PinMark`, 140 ms). */
const PIN_SHOWN_MS = 250;
const FACING = Math.PI / 2;
const GROUND_Z = 0.3;
const HOME_X = -1.6;
const RANGED_SNAIL_X = 2;
/** War Cry's snail, this far from the Warrior: inside the rank-1 shout (3) as drawn, and as the room measures it (scaled). */
const WAR_CRY_SNAIL_AWAY = 1.9;
const LUNGE_GAP = 0.6;
const BEHIND_GAP = 0.6;
const DODGE_SIDE = -1;
const NEVER = -1_000_000;
const BY = "preview";
const AHEAD: Spot = { x: 1, z: 0 };

export const STAND_IN_LOOK: Look = { skin: 1, hair: 0, hairColour: 1, shirt: 2 };

const GEAR_OF: Record<Job, Equipped> = {
  mage: { sword: classWeaponOf("mage"), helmet: null, body: null },
  archer: { sword: classWeaponOf("archer"), helmet: null, body: null },
  rogue: { sword: classWeaponOf("rogue"), helmet: null, body: null },
  warrior: { sword: classWeaponOf("warrior"), helmet: null, body: null },
};

/** The Moves card's rows: the basic attack, the three skills, each skill's two upgrades, then each upgrade's layer 3, in the Skills card's order. */
export const movesOf = (job: Job): MoveId[] => {
  const upgrades = skillsOfJob(job).flatMap((id) => upgradesOf(id));
  return ["basic", ...skillsOfJob(job), ...upgrades, ...upgrades.flatMap((id) => upgradesOf(id))];
};

const clamp01 = (k: number) => Math.min(1, Math.max(0, k));
const easeOut = (k: number) => 1 - (1 - clamp01(k)) * (1 - clamp01(k));
/** How far through (0 to 1) an `easeOut` move is when it has covered `share` of its way. */
const easeOutAt = (share: number) => 1 - Math.sqrt(1 - clamp01(share));
const ease = (k: number) => clamp01(k) * clamp01(k) * (3 - 2 * clamp01(k));
const spot = (x: number, z = GROUND_Z): Spot => ({ x, z });
const STILL: Spot = { x: 0, z: 0 };
const stays = () => STILL;
const scaled = (units: number) => units * PREVIEW_DISTANCE_SCALE;
/**
 * Storm Wall's length on the Moves card: scaled with the card's other distances, as its full 5.9 units doesn't fit the
 * box. The held aim draws the same, so the lane doesn't shrink as the wall starts to rain (CodeRabbit on #1017).
 */
export const PREVIEW_WALL_LENGTH = scaled(stormWall(1).length);
const hitsAt = (id: JobSkillId) => jobSkillRow(id).hitsAtMs ?? [];
const knockOf = (id: JobSkillId) => scaled(castKnockback(id));
const basicKnockOf = (job: Job) => scaled(basicKnockbackOf(job) ?? HIT_KNOCKBACK);
const lastOf = (times: readonly number[]) => times.reduce((most, at) => Math.max(most, at), 0);
/** The way from `from` to `to`, one unit long. */
const away = (from: Spot, to: Spot): Spot => {
  const long = Math.hypot(to.x - from.x, to.z - from.z);
  return long > 0 ? { x: (to.x - from.x) / long, z: (to.z - from.z) / long } : AHEAD;
};

const claw = (id: number, home: Spot, snail: Spot, at: number, nth: number): Effect => ({ id, kind: "shot", shot: "claw", from: home, to: snail, at, by: BY, ...(nth > 0 ? { nth } : {}) });
const arrow = (id: number, from: Spot, snail: Spot, at: number, extra: { rolled?: true; heavy?: true; gold?: true; nth?: number } = {}): Effect => ({ id, kind: "shot", shot: "arrow", from, to: snail, at, by: BY, ...extra });
const zone = (id: number, skill: Extract<Effect, { kind: "zone" }>["skill"], at: Spot, size: number, lasts: number, when: number): Effect => ({ id, kind: "zone", skill, ...at, heading: FACING, size, lasts, at: when });
const trail = (id: number, skill: Extract<Effect, { kind: "trail" }>["skill"], from: Spot, to: Spot, at: number): Effect => ({ id, kind: "trail", skill, from, to, at });

const basicScript = (job: Job): Script => {
  const ms = swingMs(job);
  const hitMs = hitAtMs(job);
  const home = spot(HOME_X);
  if (job === "mage") {
    const snail = spot(RANGED_SNAIL_X);
    const hit = LEAD_MS + hitMs;
    return { home, snail, endMs: Math.max(LEAD_MS + ms, hit + SHOT_SHOWN_MS) + SETTLE_MS, still: hit + 90, hits: [{ at: hit, knock: basicKnockOf(job) }], effects: [claw(1, home, snail, hit, 0)], pose: () => ({ swingAt: LEAD_MS }), moved: stays };
  }
  if (job === "archer") {
    const snail = spot(RANGED_SNAIL_X);
    const release = LEAD_MS + hitMs;
    const hit = release + ARROW_FLIGHT_MS;
    return { home, snail, endMs: Math.max(LEAD_MS + ms, release + SHOT_SHOWN_MS) + SETTLE_MS, still: release + ARROW_FLIGHT_MS / 2, hits: [{ at: hit, knock: basicKnockOf(job) }], effects: [arrow(1, home, snail, release)], pose: () => ({ swingAt: LEAD_MS }), moved: stays };
  }
  if (job === "rogue") {
    const second = LEAD_MS + ms;
    return {
      home,
      snail: spot(HOME_X + 1.3),
      endMs: second + ms + SETTLE_MS,
      still: LEAD_MS + hitMs,
      hits: [
        { at: LEAD_MS + hitMs, knock: basicKnockOf(job) },
        { at: second + hitMs, knock: basicKnockOf(job), crit: true },
      ],
      effects: [],
      pose: (t) => ({ swingAt: t >= second ? second : LEAD_MS }),
      moved: stays,
    };
  }
  return { home, snail: spot(HOME_X + 1.6), endMs: LEAD_MS + ms + SETTLE_MS, still: LEAD_MS + hitMs, hits: [{ at: LEAD_MS + hitMs, knock: basicKnockOf(job) }], effects: [], pose: () => ({ swingAt: LEAD_MS }), moved: stays };
};

const cast = (skill: JobSkillId, at: number, moveMs?: number, heading = FACING): Partial<Pose> => ({ cast: { skill, at, heading, ...(moveMs !== undefined ? { moveMs } : {}) } });
const charge = (skill: JobSkillId, from: number, until: number, t: number, then: Partial<Pose>): Partial<Pose> =>
  t >= from && t < until ? { charging: from, charged: skill, chargedRank: 1 } : t >= until ? then : {};
const castFrom = (skill: JobSkillId, at: number, moveMs?: number) => (t: number) => (t >= at ? cast(skill, at, moveMs) : {});

/** Twin Claw, Triple Claw, Double Shot and Triple Shot: a claw or an arrow at the snail at each of the table's hit times. */
const volleyScript = (id: JobSkillId, shot: "claw" | "arrow"): Script => {
  const row = jobSkillRow(id);
  const home = spot(HOME_X);
  const snail = spot(RANGED_SNAIL_X);
  const looses = hitsAt(id).map((ms) => LEAD_MS + ms);
  const flight = shot === "arrow" ? ARROW_FLIGHT_MS : 0;
  return {
    home,
    snail,
    endMs: Math.max(LEAD_MS + row.lastsMs, lastOf(looses) + SHOT_SHOWN_MS) + SETTLE_MS,
    still: looses[0] + (shot === "arrow" ? ARROW_FLIGHT_MS / 2 : 90),
    // Deadeye's sure critical hit: a gold arrow, and a crit's spark.
    hits: looses.map((at, n) => ({ at: at + flight, knock: knockOf(id), ...(sureCritOf(id) === n + 1 ? { crit: true as const } : {}) })),
    effects: looses.map((at, n) => (shot === "claw" ? claw(n + 1, home, snail, at, n) : arrow(n + 1, home, snail, at, { ...(n > 0 ? { nth: n } : {}), ...(sureCritOf(id) === n + 1 ? { gold: true as const } : {}) }))),
    pose: castFrom(id, LEAD_MS),
    moved: stays,
  };
};

/** Roll Shot, Pinning Shot and Scatter Shot: a roll backwards as the arrows leave, one at each snail. */
const rollScript = (id: JobSkillId, snails: Spot[], marks: (hit: number) => Mark[] = () => [], lingers = 0): Script => {
  const row = jobSkillRow(id);
  const start = spot(-0.1);
  const back = scaled(jobDistance(id, 1));
  const moveMs = row.moveMs ?? 0;
  const moved = (t: number): Spot => ({ x: -back * easeOut((t - LEAD_MS) / moveMs), z: 0 });
  const release = LEAD_MS + hitsAt(id)[0];
  const hit = release + ARROW_FLIGHT_MS;
  const from = { x: start.x + moved(release).x, z: start.z };
  // A pin goes on before the arrow strikes and holds the snail where it stands, so it takes no push, and the still
  // frame waits for the pin to show: it's what tells Pinning Shot from Roll Shot.
  const pins = isPinShot(id);
  return {
    home: start,
    snail: snails[0],
    others: snails.slice(1),
    marks: marks(hit),
    endMs: Math.max(LEAD_MS + row.lastsMs, release + SHOT_SHOWN_MS, hit + lingers) + SETTLE_MS,
    still: pins ? hit + PIN_SHOWN_MS : release + ARROW_FLIGHT_MS / 2,
    hits: snails.map((at, on) => ({ at: hit, knock: pins ? 0 : knockOf(id), on, dir: away(from, at) })),
    effects: [trail(1, "rollshot", start, { x: start.x - back, z: start.z }, LEAD_MS), ...snails.map((at, n) => arrow(n + 2, from, at, release, { rolled: true }))],
    pose: castFrom(id, LEAD_MS, moveMs),
    moved,
  };
};

/** Arrow Rain and Arrow Storm: hold half the charge, let go, and the volleys fall on the snail. */
const rainScript = (id: "arrowrain" | "arrowstorm"): Script => {
  const home = spot(HOME_X);
  const ranged = spot(RANGED_SNAIL_X);
  const release = LEAD_MS + RAIN_HOLD_MS;
  const volley = rainVolley(1, RAIN_HOLD_MS, id);
  const ticks = Array.from({ length: volley.ticks }, (_, n) => release + volley.firstMs + n * volley.everyMs);
  return {
    home,
    snail: ranged,
    aim: ranged,
    endMs: release + zoneLasts(id, volley.lastsMs) + SETTLE_MS,
    still: release + volley.firstMs + 100,
    hits: ticks.map((at) => ({ at, knock: knockOf(id) })),
    effects: [zone(1, id, ranged, volley.radius, volley.lastsMs, release)],
    pose: (t) => charge(id, LEAD_MS, release, t, cast(id, release)),
    moved: stays,
  };
};

/** Twin Stab and Triple Stab: hold briefly, lunge into the snail, stab it at the table's hit times. */
const lungeScript = (id: JobSkillId): Script => {
  const row = jobSkillRow(id);
  const home = spot(HOME_X);
  const snail = spot(HOME_X + scaled(jobDistance(id, 1)) + LUNGE_GAP);
  const release = LEAD_MS + (row.minHoldMs ?? 0);
  const moveMs = row.moveMs ?? 0;
  const lunge = Math.min(scaled(jobDistance(id, 1)), snail.x - home.x - LUNGE_GAP);
  const stabs = [release + moveMs, ...hitsAt(id).map((ms) => release + moveMs + ms)];
  return {
    home,
    snail,
    endMs: Math.max(release + row.lastsMs, lastOf(stabs)) + SETTLE_MS,
    still: stabs[0],
    hits: stabs.map((at) => ({ at, knock: knockOf(id) })),
    effects: [trail(1, "twinstab", home, { x: home.x + lunge, z: home.z }, release)],
    pose: (t) => charge(id, LEAD_MS, release, t, cast(id, release, moveMs)),
    moved: (t) => ({ x: lunge * easeOut((t - release) / moveMs), z: 0 }),
  };
};

/** Dodge and its upgrades: a sidestep, away from the camera. */
const sidestep = (id: JobSkillId) => {
  const side = scaled(jobDistance(id, 1)) * DODGE_SIDE;
  const moveMs = jobSkillRow(id).moveMs ?? 0;
  return { side, moveMs, moved: (t: number): Spot => ({ x: 0, z: side * easeOut((t - LEAD_MS) / moveMs) }) };
};

/** Cleave and its upgrades: hold the whole charge, let go, the swing lands at the table's hit time. */
const heldSwingScript = (id: "cleave" | "crushingblow" | "whirlwind" | "staggerblow", home: Spot, snails: Spot[]): Script => {
  const row = jobSkillRow(id);
  const release = LEAD_MS + (row.fullMs ?? 0);
  const hit = release + hitsAt(id)[0];
  const reach = heldSwing(id, 1, row.fullMs ?? 0).reach;
  return {
    home,
    snail: snails[0],
    others: snails.slice(1),
    marks: snails.flatMap((at, on) => (at.x < home.x ? [{ on, facesRight: true as const }] : [])),
    endMs: release + Math.max(row.lastsMs, ZONE_MS) + SETTLE_MS,
    still: hit,
    hits: snails.map((at, on) => ({ at: hit, knock: knockOf(id), on, dir: away(home, at) })),
    // Stagger Blow: the snail starts no move for a while after it (the struck-out "!" over it).
    ...(id === "staggerblow" ? { marks: [{ on: 0, hushed: { at: hit, until: hit + staggerOf(1).ms } }] } : {}),
    effects: [zone(1, id, home, reach, ZONE_MS, release)],
    pose: (t) => charge(id, LEAD_MS, release, t, cast(id, release)),
    moved: stays,
  };
};

/** Charge and its upgrades: the rush ahead, and its trail. */
const rushScript = (id: "rush" | "stunningcharge" | "juggernaut"): Script => {
  const row = jobSkillRow(id);
  const home = spot(HOME_X);
  const ahead = scaled(jobDistance(id, 1));
  const moveMs = row.moveMs ?? 0;
  // Both stun what they hit; Charge runs further, so its snail stands just past where it stops.
  const daze = id === "rush" ? chargeDazeMsOf(1) : dazeMsOf(1, id);
  return {
    home,
    snail: spot(HOME_X + Math.max(1.2, ahead + 0.3)),
    marks: daze > 0 ? [{ on: 0, dazed: { at: LEAD_MS, until: LEAD_MS + daze } }] : [],
    endMs: LEAD_MS + Math.max(row.lastsMs + 100, daze) + SETTLE_MS,
    still: LEAD_MS + 200,
    hits: [{ at: LEAD_MS, knock: knockOf(id), slideMs: moveMs }],
    effects: [trail(1, "rush", home, { x: home.x + ahead, z: home.z }, LEAD_MS)],
    // Juggernaut: the greatsword glows gold from the hit until the sure swing.
    pose: (t) => ({ ...castFrom(id, LEAD_MS, moveMs)(t), ...(id === "juggernaut" && t >= LEAD_MS ? { sureUntil: LEAD_MS + moveMs + SURE_SWING_MS } : {}) }),
    moved: (t) => ({ x: ahead * easeOut((t - LEAD_MS) / moveMs), z: 0 }),
  };
};

/** Iron Wall and its upgrades: a guard shown for SHOWN_MS; War Cry's shout as well, and a snail turning to face it. */
const guardScript = (id: "ironwall" | "fortress" | "warcry" | "thornwall" | "rallyingcry"): Script => {
  const home = spot(HOME_X);
  const wall = (t: number): Partial<Pose> => (t >= LEAD_MS ? { ...cast(id, LEAD_MS), wallUntil: LEAD_MS + SHOWN_MS, ...(guardOf(id, 1).steady ? { steady: true as const } : {}), ...(id === "thornwall" ? { thorny: true as const } : {}) } : {});
  if (!isWarCry(id)) return { home, snail: spot(RANGED_SNAIL_X), endMs: LEAD_MS + SHOWN_MS + SETTLE_MS, still: LEAD_MS + 400, hits: [], effects: [], pose: wall, moved: stays };
  return {
    home,
    // Inside the shout: the room turns only the monsters within its rank-1 radius.
    snail: spot(HOME_X + WAR_CRY_SNAIL_AWAY),
    marks: [{ on: 0, turned: { at: 0, until: LEAD_MS } }],
    endMs: LEAD_MS + Math.max(SHOWN_MS, WAR_CRY_MS) + SETTLE_MS,
    still: LEAD_MS + 300,
    hits: [],
    effects: [zone(1, id === "rallyingcry" ? "rallyingcry" : "warcry", home, guardOf(id, 1).radius, WAR_CRY_MS, LEAD_MS)],
    pose: wall,
    moved: stays,
  };
};

/**
 * Blink and its upgrades: vanish and land ahead; Warp and Singularity leave a wormhole behind (Singularity's collapses
 * at the end, knocking out), Nova Step and Shock Step burst where they land (Shock Step's stuns).
 */
const blinkScript = (id: "blink" | "warp" | "novastep" | "singularity" | "shockstep"): Script => {
  const row = jobSkillRow(id);
  const far = scaled(jobDistance(id, 1));
  const pose = castFrom(id, LEAD_MS, row.moveMs);
  if (id === "warp" || id === "singularity") {
    const home = spot(-1);
    const hole = wormhole(1, id);
    const snail = spot(home.x + 1);
    const pull = scaled(hole.pull);
    const pulses = Array.from({ length: hole.ticks }, (_, n) => LEAD_MS + hole.firstMs + n * hole.everyMs);
    const dragged = (n: number) => Math.max(0, Math.min(pull, snail.x - home.x - n * pull));
    // Each pulse drags the snail toward the middle, no further than the middle; a collapse knocks it back out.
    const hits = pulses.map((at, n) => (hole.collapse !== undefined && n === hole.ticks - 1 ? { at, knock: knockOf(id) } : { at, knock: dragged(n), dir: away(snail, home) }));
    return {
      home,
      snail,
      endMs: LEAD_MS + zoneLasts(id, hole.lastsMs) + SETTLE_MS,
      still: pulses[0] + 100,
      hits,
      effects: [trail(1, "blink", home, { x: home.x + far, z: home.z }, LEAD_MS), zone(2, id, home, hole.radius, hole.lastsMs, LEAD_MS)],
      pose,
      moved: (t) => ({ x: t >= LEAD_MS ? far : 0, z: 0 }),
    };
  }
  const home = spot(HOME_X);
  const landed = { x: home.x + far, z: home.z };
  if (id === "novastep" || id === "shockstep") {
    const snail = spot(landed.x - 0.7);
    const hit = LEAD_MS + hitsAt(id)[0];
    const marks: Mark[] = id === "shockstep" ? [{ on: 0, dazed: { at: hit, until: hit + shockDazeMsOf(1) } }] : [];
    return {
      home,
      snail,
      marks,
      endMs: LEAD_MS + Math.max(row.lastsMs, NOVA_MS, id === "shockstep" ? hitsAt(id)[0] + shockDazeMsOf(1) : 0) + SETTLE_MS,
      still: hit + 60,
      hits: [{ at: hit, knock: knockOf(id), dir: away(landed, snail) }],
      effects: [trail(1, "blink", home, landed, LEAD_MS), zone(2, id, landed, jobRadius(id, 1), NOVA_MS, LEAD_MS)],
      pose,
      moved: (t) => ({ x: t >= LEAD_MS ? far : 0, z: 0 }),
    };
  }
  return { home, snail: spot(RANGED_SNAIL_X), endMs: LEAD_MS + 600, still: LEAD_MS + 120, hits: [], effects: [trail(1, "blink", home, landed, LEAD_MS)], pose, moved: (t) => ({ x: t >= LEAD_MS ? far : 0, z: 0 }) };
};

const mageScript = (id: JobSkillId): Script | null => {
  const row = jobSkillRow(id);
  const home = spot(HOME_X);
  if (id === "twinclaw" || id === "tripleclaw" || id === "clawbarrage") return volleyScript(id, "claw");
  if (id === "blink" || id === "warp" || id === "novastep" || id === "singularity" || id === "shockstep") return blinkScript(id);
  // Meteor Orb and Meteor Shower fall as the Archer's Falling Star and Starfall do.
  if (id === "meteororb" || id === "meteorshower") return archerScript(id);
  if (isOrbSkill(id)) {
    // The orb rolls through two snails, three hits on each as it reaches it; Orb Explosion's (and Chain Reaction's)
    // touch bursts on each, a ring that also catches the other.
    const orb = orbOf(1, id);
    const snails = [spot(0.2), spot(1.3, -0.2)];
    // The card draws the orb rolling at its own speed (`OrbFx`) over the card's shorter ground: each snail is hit as the
    // drawn orb reaches it (CodeRabbit on #1025).
    const reach = (at: Spot) => LEAD_MS + Math.round(((at.x - home.x) / orb.speed) * 1000);
    const hits = snails.flatMap((at, on) => [
      ...Array.from({ length: orb.hits }, (_, n) => ({ at: reach(at) + n * orb.gapMs, knock: knockOf(id), on })),
      ...(orb.burst > 0 ? [{ at: reach(at), knock: knockOf(id), on: 1 - on }] : []),
    ]);
    const rollMs = Math.round((scaled(orb.length) / orb.speed) * 1000);
    return {
      home,
      snail: snails[0],
      others: snails.slice(1),
      endMs: Math.max(LEAD_MS + rollMs + ZONE_MS, ...hits.map((hit) => hit.at)) + SETTLE_MS,
      still: reach(snails[0]) + 60,
      hits: hits.sort((a, b) => a.at - b.at),
      effects: [zone(1, id, home, orb.radius, rollMs, LEAD_MS), ...(orb.burst > 0 ? snails.map((at, n): Effect => ({ id: 2 + n, kind: "stomp", ...at, radius: orb.burstRadius, at: reach(at), ...(id === "arcaneorb" ? {} : { cast: id }) })) : [])],
      pose: castFrom(id, LEAD_MS),
      moved: stays,
    };
  }
  if (id === "fireball" || id === "pyroblast") {
    const snail = spot(1.3);
    const near = spot(2.1, -0.3);
    const release = LEAD_MS + hitsAt(id)[0];
    const hit = release + FIREBALL_FLIGHT_MS;
    const burst = jobRadius(id, 1);
    // Pyroblast's burn: a hit a second on the first snail, which doesn't push it.
    const burns = id === "pyroblast" ? Array.from({ length: pyroblastBurn(1).ticks }, (_, n) => ({ at: hit + (n + 1) * pyroblastBurn(1).everyMs, knock: 0 })) : [];
    return {
      home,
      snail,
      others: [near],
      endMs: Math.max(LEAD_MS + row.lastsMs, hit + FIREBALL_BURST_MS, ...burns.map((burn) => burn.at)) + SETTLE_MS,
      still: hit + 60,
      hits: [
        { at: hit, knock: knockOf(id) },
        { at: hit, knock: knockOf(id), on: 1, dir: away(snail, near) },
        ...burns,
      ],
      effects: [{ id: 1, kind: "shot", shot: "fireball", from: home, to: snail, at: release, by: BY, burst, ...(id === "pyroblast" ? { heavy: true as const } : {}) }, ...burns.map((burn, n): Effect => ({ id: 2 + n, kind: "flare", ...snail, at: burn.at }))],
      pose: castFrom(id, LEAD_MS),
      moved: stays,
    };
  }
  if (id === "groupheal") {
    const release = LEAD_MS + (row.fullMs ?? 0);
    const size = healCircle(1, row.fullMs ?? 0).radius;
    return { home, snail: spot(RANGED_SNAIL_X), endMs: release + ZONE_MS + SETTLE_MS, still: release + 150, hits: [], effects: [zone(1, id, home, size, ZONE_MS, release)], pose: (t) => charge(id, LEAD_MS, release, t, cast(id, release)), moved: stays };
  }
  if (id === "sanctuary" || id === "hallowedground") {
    const release = LEAD_MS + (row.fullMs ?? 0);
    const circle = sanctuaryCircle(1, id);
    const laid = spot(0.2);
    // Hallowed Ground's burn: each heal also hits the snail standing in the circle, without a push.
    const burns = circle.burn === undefined ? [] : Array.from({ length: circle.ticks }, (_, n) => ({ at: release + circle.firstMs + n * circle.everyMs, knock: 0 }));
    return { home, snail: spot(RANGED_SNAIL_X), aim: laid, endMs: release + zoneLasts(id, circle.lastsMs) + SETTLE_MS, still: release + 400, hits: burns, effects: [zone(1, id, laid, circle.radius, circle.lastsMs, release), ...burns.map((burn, n): Effect => ({ id: 2 + n, kind: "flare", ...spot(RANGED_SNAIL_X), at: burn.at }))], pose: (t) => charge(id, LEAD_MS, release, t, cast(id, release)), moved: stays };
  }
  if (id === "guardianlight" || id === "lifeward") {
    const light = guardianLight(1, id);
    const ward = light.wardMs === undefined ? {} : { wardUntil: LEAD_MS + SHOWN_MS };
    const shine = (t: number): Partial<Pose> => (t >= LEAD_MS ? { ...cast(id, LEAD_MS), shieldUntil: LEAD_MS + SHOWN_MS, ...ward } : {});
    return { home, snail: spot(RANGED_SNAIL_X), endMs: LEAD_MS + SHOWN_MS + SETTLE_MS, still: LEAD_MS + 200, hits: [], effects: [zone(1, id, home, light.radius, ZONE_MS, LEAD_MS)], pose: shine, moved: stays };
  }
  return null;
};

const archerScript = (id: JobSkillId): Script | null => {
  const row = jobSkillRow(id);
  const home = spot(HOME_X);
  if (id === "doubleshot" || id === "tripleshot" || id === "deadeye") return volleyScript(id, "arrow");
  if (id === "rollshot") return rollScript(id, [spot(RANGED_SNAIL_X)]);
  if (id === "pinningshot") {
    const pin = pinMsOf(1);
    return rollScript(id, [spot(RANGED_SNAIL_X)], (hit) => [{ on: 0, pinned: { at: hit, until: hit + pin } }], pin);
  }
  if (id === "scattershot") return rollScript(id, [spot(RANGED_SNAIL_X), spot(1.8, -0.4), spot(1.8, 0.95)]);
  if (id === "nailingshot") {
    const nail = nailOf(1);
    return rollScript(id, [spot(RANGED_SNAIL_X)], (hit) => [{ on: 0, pinned: { at: hit, until: hit + nail.ms }, nailed: { at: hit, until: hit + nail.ms } }], NAIL_SHOWN_MS);
  }
  if (isHawkSkill(id)) {
    // The hawk comes on the call and pecks the snail, a peck at a time (quicker than the room's one a second, so the
    // card isn't ten seconds long); Sky Hunter's fourth a dive that stuns, Scout Hawk's and Eagle Eye's marking it.
    const hawk = hawkOf(1, id);
    const snail = spot(RANGED_SNAIL_X);
    const pecks = Array.from({ length: CARD_PECKS }, (_, n) => LEAD_MS + HAWK_ARRIVES_MS + n * CARD_PECK_MS);
    const last = pecks[pecks.length - 1];
    const dive = hawk.diveEvery > 0 ? last : null;
    const gone = last + HAWK_STAYS_MS;
    return {
      home,
      snail,
      endMs: gone + SETTLE_MS,
      still: pecks[0] + 60,
      hits: pecks.map((at) => ({ at, knock: 0 })),
      effects: [],
      marks: [{ on: 0, hawk: { at: LEAD_MS, until: gone, skill: id }, ...(dive !== null ? { dazed: { at: dive, until: dive + hawk.diveStunMs } } : {}), ...(hawk.spot > 0 ? { spotted: { at: pecks[0], until: gone } } : {}) }],
      pose: castFrom(id, LEAD_MS),
      moved: stays,
    };
  }
  if (id === "suppressingfire") {
    const hush = hushMsOf(1);
    return rollScript(id, [spot(RANGED_SNAIL_X), spot(1.8, -0.4), spot(1.8, 0.95)], (hit) => [0, 1, 2].map((on) => ({ on, hushed: { at: hit, until: hit + hush } })), NAIL_SHOWN_MS);
  }
  if (id === "stormwall") {
    // Aimed at the snail: the wall runs across the aim through it, and each volley nudges it a little further away.
    const release = LEAD_MS + (row.minHoldMs ?? 0);
    const wall = stormWall(1);
    // Nearer than the other ranged snails: its eight nudges carry it 0.8 further, still inside the box.
    const mark = spot(1);
    const ticks = Array.from({ length: wall.ticks }, (_, n) => release + wall.firstMs + n * wall.everyMs);
    return {
      home,
      snail: mark,
      aim: mark,
      endMs: release + zoneLasts(id, wall.lastsMs) + SETTLE_MS,
      still: ticks[0] + 100,
      hits: ticks.map((at) => ({ at, knock: knockOf(id) })),
      effects: [zone(1, id, mark, PREVIEW_WALL_LENGTH, wall.lastsMs, release)],
      pose: (t) => charge(id, LEAD_MS, release, t, cast(id, release)),
      moved: stays,
    };
  }
  if (isStarLine(id)) {
    // Aimed at the snail: it stands on the middle mark, so all three land on it; the first and last push it from theirs.
    // (Meteor Shower's three, the Mage's, too.)
    const release = LEAD_MS + (row.minHoldMs ?? 0);
    const fall = starfall(1, id);
    const mark = spot(0.9);
    const marks = starfallMarks(mark, FACING, fall.stars, fall.step);
    const lands = marks.map((_, n) => release + fall.landsMs + n * fall.gapMs);
    return {
      home,
      snail: mark,
      aim: mark,
      endMs: release + zoneLasts(id, fall.lastsMs) + SETTLE_MS,
      still: lands[0] + 80,
      hits: lands.map((at, n) => ({ at, knock: knockOf(id), dir: away(marks[n], mark) })),
      effects: [zone(1, id, mark, fall.radius, fall.lastsMs, release)],
      pose: (t) => charge(id, LEAD_MS, release, t, cast(id, release)),
      moved: stays,
    };
  }
  if (id === "arrowrain" || id === "arrowstorm") return rainScript(id);
  if (id === "piercingarrow" || id === "ballistabolt") {
    const release = LEAD_MS + hitsAt(id)[0];
    const hit = release + ARROW_FLIGHT_MS;
    const end = { x: home.x + scaled(jobReach(id, 1)), z: home.z };
    const snails = [spot(0.3), spot(1.4)];
    return {
      home,
      snail: snails[0],
      others: snails.slice(1),
      endMs: Math.max(LEAD_MS + row.lastsMs, release + SHOT_SHOWN_MS) + SETTLE_MS,
      still: release + ARROW_FLIGHT_MS / 2,
      // A Ballista Bolt throws the first well back; the one behind goes a Piercing Arrow's way.
      hits: snails.map((_, on) => ({ at: hit, knock: on === 0 ? knockOf(id) : knockOf("piercingarrow"), on })),
      // And leaves a shock ring where it hit the first, as on the field (CodeRabbit on #1017).
      effects: [arrow(1, home, end, release, { heavy: true }), ...(id === "ballistabolt" ? [{ id: 2, kind: "stomp" as const, ...snails[0], radius: BALLISTA_RING, at: hit, cast: id }] : [])],
      pose: castFrom(id, LEAD_MS),
      moved: stays,
    };
  }
  if (isOneStar(id)) {
    const release = LEAD_MS + (row.minHoldMs ?? 0);
    const star = fallingStar(1, id);
    const mark = spot(1.5);
    const near = spot(2.2, -0.3);
    const lands = release + star.landsMs;
    return {
      home,
      snail: mark,
      others: [near],
      aim: mark,
      endMs: release + zoneLasts(id, star.landsMs) + SETTLE_MS,
      still: lands + 80,
      hits: [
        { at: lands, knock: knockOf(id) },
        { at: lands, knock: knockOf(id), on: 1, dir: away(mark, near) },
      ],
      effects: [zone(1, id, mark, star.radius, star.landsMs, release)],
      pose: (t) => charge(id, LEAD_MS, release, t, cast(id, release)),
      moved: stays,
    };
  }
  return null;
};

const rogueScript = (id: JobSkillId): Script | null => {
  const row = jobSkillRow(id);
  const home = spot(HOME_X);
  if (isCloneSkill(id)) {
    // The shadows come on the call and stand by the Rogue, who stabs the snail a few times: each stab copied by each
    // shadow a moment after (the room strikes copies once the hit they copy is done). Copies push nothing.
    const clone = cloneOf(1, id);
    const swings = Array.from({ length: CARD_STABS }, (_, n) => LEAD_MS + row.lastsMs + n * swingMs("rogue"));
    const stabs = swings.map((at) => at + hitAtMs("rogue"));
    const gone = lastOf(swings) + swingMs("rogue") + HAWK_STAYS_MS;
    return {
      home,
      snail: spot(HOME_X + 1.2),
      endMs: gone + SETTLE_MS,
      still: stabs[0] + 60,
      hits: stabs.flatMap((at) => [{ at, knock: basicKnockOf("rogue") }, ...Array.from({ length: clone.clones }, (_, n) => ({ at: at + COPY_AFTER_MS + n * 40, knock: 0 }))]),
      effects: [],
      pose: (t) => {
        if (t < LEAD_MS) return {};
        const swingAt = swings.filter((at) => at <= t).pop();
        return { ...cast(id, LEAD_MS), ...(t < gone ? { shadows: { skill: id, at: LEAD_MS, until: gone } } : {}), ...(swingAt !== undefined ? { swingAt } : {}) };
      },
      moved: stays,
    };
  }
  if (id === "twinstab" || id === "triplestab" || id === "flurry") return lungeScript(id);
  if (id === "backstab" || id === "assassinate") {
    const snail = spot(0.4);
    const behind = { x: snail.x + BEHIND_GAP, z: snail.z };
    const hit = LEAD_MS + hitsAt(id)[0];
    const facing = -FACING;
    return {
      home,
      snail,
      endMs: LEAD_MS + row.lastsMs + SETTLE_MS,
      still: hit,
      hits: [{ at: hit, knock: knockOf(id), dir: away(behind, snail), crit: true }],
      effects: [trail(1, "blink", home, behind, LEAD_MS)],
      pose: (t) => (t >= LEAD_MS ? { ...cast(id, LEAD_MS, row.moveMs, facing), ...(t <= LEAD_MS + row.lastsMs + SETTLE_MS ? { heading: facing } : {}) } : {}),
      moved: (t) => ({ x: t >= LEAD_MS ? behind.x - home.x : 0, z: 0 }),
    };
  }
  if (id === "dodge") {
    const step = sidestep(id);
    return { home, snail: spot(HOME_X + 1.2), endMs: LEAD_MS + step.moveMs + 500, still: LEAD_MS + 100, hits: [], effects: [trail(1, "dodge", home, { x: home.x, z: home.z + step.side }, LEAD_MS)], pose: castFrom(id, LEAD_MS, step.moveMs), moved: step.moved };
  }
  if (id === "shadowstep" || id === "twinshadows") {
    // Twin Shadows primes two stabs: the preview swings twice, each a sure critical hit, the glow lasting to the last.
    const step = sidestep(id);
    const primed = shadowStepOf(1, id);
    const swings = Array.from({ length: primed.stabs }, (_, n) => LEAD_MS + step.moveMs + 150 + n * swingMs("rogue"));
    const stabs = swings.map((at) => at + hitAtMs("rogue"));
    const primedUntil = Math.min(LEAD_MS + primed.ms, lastOf(stabs));
    return {
      home,
      snail: spot(HOME_X + 1.2, home.z + step.side),
      endMs: lastOf(swings) + swingMs("rogue") + SETTLE_MS,
      still: LEAD_MS + step.moveMs + 100,
      hits: stabs.map((at) => ({ at, knock: basicKnockOf("rogue"), crit: true })),
      effects: [trail(1, "dodge", home, { x: home.x, z: home.z + step.side }, LEAD_MS)],
      pose: (t) => {
        if (t < LEAD_MS) return {};
        const swingAt = swings.filter((at) => at <= t).pop();
        return { ...cast(id, LEAD_MS, step.moveMs), primedUntil, primedStabs: Math.max(0, primed.stabs - stabs.filter((at) => at <= t).length), ...(swingAt !== undefined ? { swingAt } : {}) };
      },
      moved: step.moved,
    };
  }
  if (id === "smokebomb" || id === "smokescreen") {
    // Smoke Screen's cloud stays where it was thrown, as wide as its rank-1 radius: the snail loses the Rogue for as long.
    const step = sidestep(id);
    const lost = id === "smokescreen" ? smokeScreenOf(1).ms : smokeMsOf(1);
    const radius = id === "smokescreen" ? smokeScreenOf(1).radius : SMOKE_RADIUS;
    return {
      home,
      snail: spot(HOME_X + 1.2),
      marks: [{ on: 0, turned: { at: LEAD_MS, until: LEAD_MS + lost } }],
      endMs: LEAD_MS + zoneLasts(id, lost) + SETTLE_MS,
      still: LEAD_MS + 250,
      hits: [],
      effects: [trail(1, "dodge", home, { x: home.x, z: home.z + step.side }, LEAD_MS), zone(2, id, home, radius, lost, LEAD_MS)],
      pose: castFrom(id, LEAD_MS, step.moveMs),
      moved: step.moved,
    };
  }
  if (id === "fanofknives") {
    const hit = LEAD_MS + hitsAt(id)[0];
    return { home, snail: spot(HOME_X + 1.4), endMs: LEAD_MS + ZONE_MS + SETTLE_MS, still: hit, hits: [{ at: hit, knock: knockOf(id) }], effects: [zone(1, id, home, jobRadius(id, 1), ZONE_MS, LEAD_MS)], pose: castFrom(id, LEAD_MS), moved: stays };
  }
  if (id === "bladestorm" || id === "cyclone") {
    const middle = spot(-0.3);
    const snails = [spot(0.9), spot(-1.4)];
    const spins = hitsAt(id).map((ms) => LEAD_MS + ms);
    return {
      home: middle,
      snail: snails[0],
      others: snails.slice(1),
      marks: [{ on: 1, facesRight: true }],
      endMs: LEAD_MS + row.lastsMs + SETTLE_MS,
      still: spins[0] + 60,
      hits: spins.flatMap((at) => snails.map((s, on) => ({ at, knock: knockOf(id), on, dir: away(middle, s) }))),
      effects: [zone(1, id, middle, jobRadius(id, 1), row.lastsMs, LEAD_MS)],
      pose: castFrom(id, LEAD_MS),
      moved: stays,
    };
  }
  if (id === "daggervolley" || id === "barbedvolley") {
    const hit = LEAD_MS + hitsAt(id)[0];
    const snails = [spot(1.5), spot(2.1, -0.4)];
    // Barbed Volley leaves a barb in each: shown a while (the room keeps it for `barbOf(1).ms`), torn out by the next hit.
    const barbed = id === "barbedvolley" ? { at: hit, until: hit + BARB_SHOWN_MS } : null;
    return {
      home,
      snail: snails[0],
      others: snails.slice(1),
      ...(barbed ? { marks: snails.map((_, on) => ({ on, barbed })) } : {}),
      endMs: LEAD_MS + Math.max(row.lastsMs, SHOT_SHOWN_MS, barbed ? BARB_SHOWN_MS : 0) + SETTLE_MS,
      still: barbed ? hit + 150 : hit,
      hits: snails.map((s, on) => ({ at: hit, knock: knockOf(id), on, dir: away(home, s) })),
      effects: [zone(1, id, home, jobReach(id, 1), row.lastsMs, LEAD_MS)],
      pose: castFrom(id, LEAD_MS),
      moved: stays,
    };
  }
  return null;
};

/** How far the Moves card's Warrior leaps, and how far past where they land its snail stands (inside the ring). */
const CARD_LEAP = 2.2;
const LEAP_SNAIL_PAST = 0.5;

/**
 * Leap and its upgrades: hold and aim at the snail, let go, leap and land beside it, its mark on the ground while they
 * fly. Earthquake's landing stuns it; Aftershock's holds it there, and its second ring 0.6 s later knocks it back.
 */
const leapScript = (id: LeapSkill): Script => {
  const leap = leapOf(1, id);
  const home = spot(HOME_X);
  const lands = spot(HOME_X + CARD_LEAP);
  const release = LEAD_MS + RAIN_HOLD_MS;
  const landed = release + leap.airMs;
  const ring = leap.ring ? landed + leap.ring.afterMs : null;
  const daze = leap.dazeMs > 0 ? { at: landed, until: landed + leap.dazeMs } : null;
  return {
    home,
    snail: spot(lands.x + LEAP_SNAIL_PAST),
    ...(daze ? { marks: [{ on: 0, dazed: daze }] } : {}),
    aim: lands,
    endMs: Math.max((ring ?? landed) + LEAP_SHOCK_MS, daze?.until ?? 0) + SETTLE_MS,
    still: landed + 120,
    hits: [{ at: landed, knock: ring === null ? knockOf(id) : 0 }, ...(ring === null ? [] : [{ at: ring, knock: knockOf(id) }])],
    effects: [zone(1, id, lands, leap.radius, leap.airMs, release)],
    // Last Stand: steady from the landing, nothing knocking them back.
    pose: (t) => ({ ...charge(id, LEAD_MS, release, t, cast(id, release)), ...(id === "laststand" && t >= landed ? { steady: true as const, wallUntil: landed + SHOWN_MS } : {}) }),
    moved: (t) => ({ x: (lands.x - home.x) * ease((t - release) / leap.airMs), z: 0 }),
  };
};

const warriorScript = (id: JobSkillId): Script | null => {
  const row = jobSkillRow(id);
  const home = spot(HOME_X);
  if (isLeapSkill(id)) return leapScript(id);
  if (id === "cleave" || id === "crushingblow" || id === "staggerblow") return heldSwingScript(id, home, [spot(HOME_X + 1.6)]);
  if (id === "whirlwind") return heldSwingScript(id, spot(-0.3), [spot(0.9), spot(-1.4)]);
  if (id === "rush" || id === "stunningcharge" || id === "juggernaut") return rushScript(id);
  if (id === "ironwall" || id === "fortress" || id === "warcry" || id === "thornwall" || id === "rallyingcry") return guardScript(id);
  if (id === "tempest") {
    // Held its whole time: a hit on both snails as it starts and every 0.4 s, the rings drawn round the Warrior.
    const spin = tempestOf(1);
    const holdMs = (spin.hits - 1) * spin.everyMs + 200;
    const snails = [spot(0.9), spot(-1.4)];
    const centre = spot(-0.3);
    return {
      home: centre,
      snail: snails[0],
      others: snails.slice(1),
      marks: [{ on: 1, facesRight: true }],
      endMs: LEAD_MS + holdMs + SETTLE_MS,
      still: LEAD_MS + spin.everyMs * 2 + 60,
      hits: Array.from({ length: spin.hits }, (_, nth) => snails.map((at, on) => ({ at: LEAD_MS + nth * spin.everyMs, knock: knockOf(id), on, dir: away(centre, at) }))).flat(),
      effects: [],
      pose: (t) => charge(id, LEAD_MS, LEAD_MS + holdMs, t, cast(id, LEAD_MS + holdMs)),
      moved: stays,
    };
  }
  if (id === "batteringram") {
    // Two snails in the way, carried along to where the Warrior stops and left there just ahead of them.
    const ahead = scaled(jobDistance(id, 1));
    const moveMs = row.moveMs ?? 0;
    const snails = [spot(-0.6, 0.1), spot(0.2, -0.1)];
    const reached = (at: Spot) => LEAD_MS + Math.round(easeOutAt((at.x - home.x) / ahead) * moveMs);
    const end = home.x + ahead;
    return {
      home,
      snail: snails[0],
      others: snails.slice(1),
      endMs: LEAD_MS + row.lastsMs + SETTLE_MS + 100,
      still: reached(snails[1]) + 60,
      hits: snails.map((at, on) => ({ at: reached(at), knock: Math.max(0, end + 0.5 - on * 0.4 - at.x), on, dir: { x: 1, z: 0 }, slideMs: Math.max(1, LEAD_MS + moveMs - reached(at)) })),
      effects: [trail(1, "rush", home, { x: end, z: home.z }, LEAD_MS)],
      pose: castFrom(id, LEAD_MS, moveMs),
      moved: (t) => ({ x: ahead * easeOut((t - LEAD_MS) / moveMs), z: 0 }),
    };
  }
  if (id === "trample") {
    const ahead = scaled(jobDistance(id, 1));
    const moveMs = row.moveMs ?? 0;
    // Two snails in the way, just off the Warrior's line: each is hit as the Warrior reaches it and thrown off the line
    // on its own side (the far side for both, so neither is thrown out of the box).
    const snails = [spot(-0.6, 0.25), spot(0.3, 0.15)];
    const reached = (at: Spot) => LEAD_MS + Math.round(easeOutAt((at.x - home.x) / ahead) * moveMs);
    return {
      home,
      snail: snails[0],
      others: snails.slice(1),
      endMs: LEAD_MS + row.lastsMs + SETTLE_MS + 100,
      still: reached(snails[0]) + 60,
      hits: snails.map((at, on) => ({ at: reached(at), knock: knockOf(id), on, dir: away(spot(at.x), at) })),
      effects: [trail(1, "rush", home, { x: home.x + ahead, z: home.z }, LEAD_MS)],
      pose: castFrom(id, LEAD_MS, moveMs),
      moved: (t) => ({ x: ahead * easeOut((t - LEAD_MS) / moveMs), z: 0 }),
    };
  }
  return null;
};

const skillScript = (id: JobSkillId): Script => {
  const made = mageScript(id) ?? archerScript(id) ?? rogueScript(id) ?? warriorScript(id);
  if (!made) throw new Error(`No preview for ${id}`);
  return made;
};

const scripts = new Map<string, Script>();

const scriptOf = (job: Job, move: MoveId): Script => {
  const key = `${job}:${move}`;
  const kept = scripts.get(key);
  if (kept) return kept;
  const made = move === "basic" ? basicScript(job) : skillScript(move);
  scripts.set(key, made);
  return made;
};

const returnMsOf = (job: Job, script: Script) => {
  const away = script.moved(script.endMs);
  return Math.max(LEAST_RETURN_MS, Math.round((Math.hypot(away.x, away.z) / walkSpeed(job)) * 1000));
};

export const previewLoopMs = (job: Job, move: MoveId): number => {
  const script = scriptOf(job, move);
  return script.endMs + returnMsOf(job, script);
};

export const stillAt = (job: Job, move: MoveId): number => scriptOf(job, move).still;

const knockAt = (hits: readonly Hit[], on: number, t: number): Spot =>
  hits.reduce((sum, hit) => {
    if ((hit.on ?? 0) !== on || t < hit.at) return sum;
    const pushed = hit.knock * easeOut((t - hit.at) / (hit.slideMs ?? KNOCK_MS));
    const dir = hit.dir ?? AHEAD;
    return { x: sum.x + dir.x * pushed, z: sum.z + dir.z * pushed };
  }, STILL);

const within = (span: Span | undefined, t: number) => span !== undefined && t >= span.at && t < span.until;

/** What the room's cast of a guard or a hawk is shown as (fieldEffects.ts). */
const calledBy = (move: MoveId): Effect[] => (move !== "basic" && isCalled(move) ? [{ id: 90, kind: "call", skill: move, x: 0, z: 0, at: LEAD_MS, by: BY }] : []);
/** A trail or a shot says which skill it is of, as the room's do. */
const ofSkill = (effect: Effect, move: MoveId): Effect => (move !== "basic" && (effect.kind === "trail" || effect.kind === "shot") ? { ...effect, cast: move } : effect);

export const previewFrame = (job: Job, move: MoveId, t: number): PreviewFrame => {
  const script = scriptOf(job, move);
  const loopMs = script.endMs + returnMsOf(job, script);
  const at = Math.min(loopMs, Math.max(0, t));
  const back = at > script.endMs ? ease((at - script.endMs) / (loopMs - script.endMs)) : 0;
  const away = script.moved(Math.min(at, script.endMs));
  const offset = { x: away.x * (1 - back), z: away.z * (1 - back) };
  const walking = back > 0 && back < 1 && Math.hypot(away.x, away.z) > 0.01;
  const fighter: SeenFighter = {
    id: BY,
    x: script.home.x + offset.x,
    z: script.home.z + offset.z,
    heading: walking ? Math.atan2(-away.x, -away.z) : FACING,
    walking,
    level: 10,
    exp: 0,
    hp: 1,
    swingAt: null,
    guardUntil: 0,
    lockedOn: null,
    portalSince: null,
    dead: false,
    name: "",
    look: STAND_IN_LOOK,
    gear: GEAR_OF[job],
    job,
    ...script.pose(at),
  };
  const snailAt = (on: number) => {
    const pushed = knockAt(script.hits, on, at);
    const home = on === 0 ? script.snail : (script.others ?? [])[on - 1];
    return { x: home.x + pushed.x * (1 - back), z: home.z + pushed.z * (1 - back) };
  };
  const snails = [script.snail, ...(script.others ?? [])].map((_, on): SnailFrame => {
    const landed = script.hits.filter((hit) => (hit.on ?? 0) === on && hit.at <= at);
    const mark = script.marks?.find((m) => m.on === on);
    const pinned = mark?.pinned && within(mark.pinned, at) ? { left: mark.pinned.until - at, age: at - mark.pinned.at } : null;
    const daze = mark?.dazed && within(mark.dazed, at) ? mark.dazed.until - at : null;
    const nail = mark?.nailed && within(mark.nailed, at) ? mark.nailed.until - at : null;
    const hush = mark?.hushed && within(mark.hushed, at) ? mark.hushed.until - at : null;
    const barb = mark?.barbed && within(mark.barbed, at) ? mark.barbed.until - at : null;
    const hawk = mark?.hawk && within(mark.hawk, at) ? { skill: mark.hawk.skill, left: mark.hawk.until - at } : null;
    const spotted = mark?.spotted && within(mark.spotted, at) ? mark.spotted.until - at : null;
    const facesRight = mark?.facesRight === true;
    return { ...snailAt(on), hitAt: landed.length > 0 ? landed[landed.length - 1].at : NEVER, right: within(mark?.turned, at) ? !facesRight : facesRight, pin: pinned, daze, nail, hush, barb, hawk, spotted };
  });
  const crits = script.hits.filter((hit) => hit.crit && hit.at <= at).map((hit) => {
    const on = hit.on ?? 0;
    const home = on === 0 ? script.snail : (script.others ?? [])[on - 1];
    const pushed = knockAt(script.hits, on, hit.at);
    return { x: home.x + pushed.x, z: home.z + pushed.z, at: hit.at };
  });
  return { fighter, snails, aim: script.aim ?? null, effects: [...script.effects, ...calledBy(move)].filter((effect) => effect.at <= at).map((effect) => ofSkill(effect, move)), crits };
};

export type Playing = { playing: number; startedAt: number };

export const nextPlaying = (job: Job, shown: Playing, now: number): Playing => {
  const moves = movesOf(job);
  const spans = moves.map((move) => previewLoopMs(job, move) + PREVIEW_REST_MS);
  const cycle = spans.reduce((sum, span) => sum + span, 0);
  let left = now - shown.startedAt;
  if (left < spans[shown.playing]) return shown;
  let startedAt = shown.startedAt + Math.floor(left / cycle) * cycle;
  left -= startedAt - shown.startedAt;
  let playing = shown.playing;
  while (left >= spans[playing]) {
    left -= spans[playing];
    startedAt += spans[playing];
    playing = (playing + 1) % moves.length;
  }
  return { playing, startedAt };
};

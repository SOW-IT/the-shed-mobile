import { castKnockback, HIT_KNOCKBACK, hitAtMs, KNOCK_MS, swingMs, walkSpeed } from "../../../shared/plains";
import { classWeaponOf, type Equipped } from "../../../shared/plainsGear";
import { basicKnockbackOf, cleaveArea, healCircle, jobDistance, jobRadius, jobSkillRow, rainVolley, skillsOfJob, type Job, type JobSkillId } from "../../../shared/plainsJobs";
import type { SeenFighter } from "../../../shared/plainsRoom";
import type { Look } from "../../../shared/world";
import { ARROW_FLIGHT_MS, ZONE_MS, zoneLasts } from "./fieldEffects";
import type { Effect } from "./usePlainsRoom";

export type MoveId = "basic" | JobSkillId;
type Spot = { x: number; z: number };
type Pose = Pick<SeenFighter, "swingAt" | "cast" | "charging" | "charged" | "chargedRank" | "wallUntil">;
type Hit = { at: number; knock: number; slideMs?: number; crit?: true };
type Script = {
  home: Spot;
  snail: Spot;
  endMs: number;
  still: number;
  hits: Hit[];
  effects: Effect[];
  pose: (t: number) => Partial<Pose>;
  moved: (t: number) => Spot;
};

type PreviewFrame = {
  fighter: SeenFighter;
  snail: Spot & { hitAt: number };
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
const WALL_SHOWN_MS = 1500;
const SETTLE_MS = 300;
const LEAST_RETURN_MS = 400;
const SHOT_SHOWN_MS = 340;
const FACING = Math.PI / 2;
const GROUND_Z = 0.3;
const HOME_X = -1.6;
const RANGED_SNAIL_X = 2;
const LUNGE_GAP = 0.6;
const DODGE_SIDE = -1;
const NEVER = -1_000_000;
const BY = "preview";

export const STAND_IN_LOOK: Look = { skin: 1, hair: 0, hairColour: 1, shirt: 2 };

const GEAR_OF: Record<Job, Equipped> = {
  mage: { sword: classWeaponOf("mage"), helmet: null, body: null },
  archer: { sword: classWeaponOf("archer"), helmet: null, body: null },
  rogue: { sword: classWeaponOf("rogue"), helmet: null, body: null },
  warrior: { sword: classWeaponOf("warrior"), helmet: null, body: null },
};

export const movesOf = (job: Job): MoveId[] => ["basic", ...skillsOfJob(job)];

const clamp01 = (k: number) => Math.min(1, Math.max(0, k));
const easeOut = (k: number) => 1 - (1 - clamp01(k)) * (1 - clamp01(k));
const ease = (k: number) => clamp01(k) * clamp01(k) * (3 - 2 * clamp01(k));
const spot = (x: number): Spot => ({ x, z: GROUND_Z });
const STILL: Spot = { x: 0, z: 0 };
const stays = () => STILL;
const scaled = (units: number) => units * PREVIEW_DISTANCE_SCALE;
const hitsAt = (id: JobSkillId) => jobSkillRow(id).hitsAtMs ?? [];
const knockOf = (id: JobSkillId) => scaled(castKnockback(id));
const basicKnockOf = (job: Job) => scaled(basicKnockbackOf(job) ?? HIT_KNOCKBACK);
const lastOf = (times: readonly number[]) => times.reduce((most, at) => Math.max(most, at), 0);

const claw = (id: number, home: Spot, snail: Spot, at: number, nth: number): Effect => ({ id, kind: "shot", shot: "claw", from: home, to: snail, at, by: BY, ...(nth > 0 ? { nth } : {}) });
const arrow = (id: number, from: Spot, snail: Spot, at: number, rolled = false): Effect => ({ id, kind: "shot", shot: "arrow", from, to: snail, at, by: BY, ...(rolled ? { rolled: true as const } : {}) });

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

const cast = (skill: JobSkillId, at: number, moveMs?: number): Partial<Pose> => ({ cast: { skill, at, heading: FACING, ...(moveMs !== undefined ? { moveMs } : {}) } });
const charge = (skill: JobSkillId, from: number, until: number, t: number, then: Partial<Pose>): Partial<Pose> =>
  t >= from && t < until ? { charging: from, charged: skill, chargedRank: 1 } : t >= until ? then : {};

const skillScript = (id: JobSkillId): Script => {
  const row = jobSkillRow(id);
  const home = spot(HOME_X);
  const ranged = spot(RANGED_SNAIL_X);
  if (id === "twinclaw") {
    const hits = hitsAt(id).map((ms) => LEAD_MS + ms);
    return { home, snail: ranged, endMs: Math.max(LEAD_MS + row.lastsMs, lastOf(hits) + SHOT_SHOWN_MS) + SETTLE_MS, still: hits[0] + 90, hits: hits.map((at) => ({ at, knock: knockOf(id) })), effects: hits.map((at, n) => claw(n + 1, home, ranged, at, n)), pose: (t) => (t >= LEAD_MS ? cast(id, LEAD_MS) : {}), moved: stays };
  }
  if (id === "blink") {
    const far = scaled(jobDistance(id, 1));
    return { home, snail: ranged, endMs: LEAD_MS + 600, still: LEAD_MS + 120, hits: [], effects: [{ id: 1, kind: "trail", skill: id, from: home, to: { x: home.x + far, z: home.z }, at: LEAD_MS }], pose: (t) => (t >= LEAD_MS ? cast(id, LEAD_MS, row.moveMs) : {}), moved: (t) => ({ x: t >= LEAD_MS ? far : 0, z: 0 }) };
  }
  if (id === "groupheal") {
    const release = LEAD_MS + (row.fullMs ?? 0);
    const size = healCircle(1, row.fullMs ?? 0).radius;
    return { home, snail: ranged, endMs: release + ZONE_MS + SETTLE_MS, still: release + 150, hits: [], effects: [{ id: 1, kind: "zone", skill: id, ...home, heading: FACING, size, lasts: ZONE_MS, at: release }], pose: (t) => charge(id, LEAD_MS, release, t, cast(id, release)), moved: stays };
  }
  if (id === "doubleshot") {
    const releases = hitsAt(id).map((ms) => LEAD_MS + ms);
    return { home, snail: ranged, endMs: Math.max(LEAD_MS + row.lastsMs, lastOf(releases) + SHOT_SHOWN_MS) + SETTLE_MS, still: releases[0] + ARROW_FLIGHT_MS / 2, hits: releases.map((at) => ({ at: at + ARROW_FLIGHT_MS, knock: knockOf(id) })), effects: releases.map((at, n) => arrow(n + 1, home, ranged, at)), pose: (t) => (t >= LEAD_MS ? cast(id, LEAD_MS) : {}), moved: stays };
  }
  if (id === "rollshot") {
    const start = spot(-0.1);
    const back = scaled(jobDistance(id, 1));
    const moveMs = row.moveMs ?? 0;
    const moved = (t: number): Spot => ({ x: -back * easeOut((t - LEAD_MS) / moveMs), z: 0 });
    const release = LEAD_MS + hitsAt(id)[0];
    const from = { x: start.x + moved(release).x, z: start.z };
    return {
      home: start,
      snail: ranged,
      endMs: Math.max(LEAD_MS + row.lastsMs, release + SHOT_SHOWN_MS) + SETTLE_MS,
      still: release + ARROW_FLIGHT_MS / 2,
      hits: [{ at: release + ARROW_FLIGHT_MS, knock: knockOf(id) }],
      effects: [
        { id: 1, kind: "trail", skill: id, from: start, to: { x: start.x - back, z: start.z }, at: LEAD_MS },
        arrow(2, from, ranged, release, true),
      ],
      pose: (t) => (t >= LEAD_MS ? cast(id, LEAD_MS, moveMs) : {}),
      moved,
    };
  }
  if (id === "arrowrain") {
    const release = LEAD_MS + RAIN_HOLD_MS;
    const volley = rainVolley(1, RAIN_HOLD_MS);
    const ticks = Array.from({ length: volley.ticks }, (_, n) => release + volley.firstMs + n * volley.everyMs);
    return {
      home,
      snail: ranged,
      endMs: release + zoneLasts(id, volley.lastsMs) + SETTLE_MS,
      still: release + volley.firstMs + 100,
      hits: ticks.map((at) => ({ at, knock: knockOf(id) })),
      effects: [{ id: 1, kind: "zone", skill: id, ...ranged, heading: FACING, size: volley.radius, lasts: volley.lastsMs, at: release }],
      pose: (t) => charge(id, LEAD_MS, release, t, cast(id, release)),
      moved: stays,
    };
  }
  if (id === "twinstab") {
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
      effects: [{ id: 1, kind: "trail", skill: id, from: home, to: { x: home.x + lunge, z: home.z }, at: release }],
      pose: (t) => charge(id, LEAD_MS, release, t, cast(id, release, moveMs)),
      moved: (t) => ({ x: lunge * easeOut((t - release) / moveMs), z: 0 }),
    };
  }
  if (id === "dodge") {
    const side = scaled(jobDistance(id, 1)) * DODGE_SIDE;
    const moveMs = row.moveMs ?? 0;
    return { home, snail: spot(HOME_X + 1.2), endMs: LEAD_MS + moveMs + 500, still: LEAD_MS + 100, hits: [], effects: [{ id: 1, kind: "trail", skill: id, from: home, to: { x: home.x, z: home.z + side }, at: LEAD_MS }], pose: (t) => (t >= LEAD_MS ? cast(id, LEAD_MS, moveMs) : {}), moved: (t) => ({ x: 0, z: side * easeOut((t - LEAD_MS) / moveMs) }) };
  }
  if (id === "fanofknives") {
    const hit = LEAD_MS + hitsAt(id)[0];
    return { home, snail: spot(HOME_X + 1.4), endMs: LEAD_MS + ZONE_MS + SETTLE_MS, still: hit, hits: [{ at: hit, knock: knockOf(id) }], effects: [{ id: 1, kind: "zone", skill: id, ...home, heading: FACING, size: jobRadius(id, 1), lasts: ZONE_MS, at: LEAD_MS }], pose: (t) => (t >= LEAD_MS ? cast(id, LEAD_MS) : {}), moved: stays };
  }
  if (id === "cleave") {
    const release = LEAD_MS + (row.fullMs ?? 0);
    const hit = release + hitsAt(id)[0];
    return {
      home,
      snail: spot(HOME_X + 1.6),
      endMs: release + Math.max(row.lastsMs, ZONE_MS) + SETTLE_MS,
      still: hit,
      hits: [{ at: hit, knock: knockOf(id) }],
      effects: [{ id: 1, kind: "zone", skill: id, ...home, heading: FACING, size: cleaveArea(1, row.fullMs ?? 0).reach, lasts: ZONE_MS, at: release }],
      pose: (t) => charge(id, LEAD_MS, release, t, cast(id, release)),
      moved: stays,
    };
  }
  if (id === "rush") {
    const ahead = scaled(jobDistance(id, 1));
    const moveMs = row.moveMs ?? 0;
    return {
      home,
      snail: spot(HOME_X + 1.2),
      endMs: LEAD_MS + row.lastsMs + SETTLE_MS + 100,
      still: LEAD_MS + 200,
      hits: [{ at: LEAD_MS, knock: knockOf(id), slideMs: moveMs }],
      effects: [{ id: 1, kind: "trail", skill: id, from: home, to: { x: home.x + ahead, z: home.z }, at: LEAD_MS }],
      pose: (t) => (t >= LEAD_MS ? cast(id, LEAD_MS, moveMs) : {}),
      moved: (t) => ({ x: ahead * easeOut((t - LEAD_MS) / moveMs), z: 0 }),
    };
  }
  return { home, snail: ranged, endMs: LEAD_MS + WALL_SHOWN_MS + SETTLE_MS, still: LEAD_MS + 400, hits: [], effects: [], pose: (t) => (t >= LEAD_MS ? { ...cast(id, LEAD_MS), wallUntil: LEAD_MS + WALL_SHOWN_MS } : {}), moved: stays };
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

const knockAt = (hits: readonly Hit[], t: number) => hits.reduce((sum, hit) => (t >= hit.at ? sum + hit.knock * easeOut((t - hit.at) / (hit.slideMs ?? KNOCK_MS)) : sum), 0);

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
  const landed = script.hits.filter((hit) => hit.at <= at);
  const knock = knockAt(script.hits, at) * (1 - back);
  const snail = { x: script.snail.x + knock, z: script.snail.z, hitAt: landed.length > 0 ? landed[landed.length - 1].at : NEVER };
  const crits = landed.filter((hit) => hit.crit).map((hit) => ({ x: script.snail.x + knockAt(script.hits, hit.at), z: script.snail.z, at: hit.at }));
  return { fighter, snail, effects: script.effects.filter((effect) => effect.at <= at), crits };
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

import { aroundTrees, AWAY_MS, maxHp, PIERCE_MS, pierceSafeMs, PLAINS, PRESS_KEEP_MS, pushedMoveTo, reachPastTrees, slideStep, streamStep, SWING_MS, trampling, walkSpeed, walkStep, walkToward, type Cast, type PlainsMap, type Push } from "../../../shared/plains";
import { clearWay } from "../../../shared/plainsGround";
import { isJobSkillId, isLungeStab, isRushSkill, jobSafeMs, RUSH_GRACE_MS, type CastSkill, type Job } from "../../../shared/plainsJobs";
import { POTIONS, type PotionId } from "../../../shared/plainsPotions";
import type { SeenFighter, Stick } from "../../../shared/plainsRoom";

export const LEAD_MS = 150;
// A correction moves you at most this fast, plus a share of the error past CORRECT_FREE: small errors melt away
// under your feet instead of dragging you back (Daniel, 5 Dec: the player "rubber bands").
const CORRECT_SPEED = 0.5;
const CORRECT_FREE = 0.5;
const CORRECT_PER_S = 3;
const ROUND_TRUNK_PER_S = 8;
const SNAP = 1.5;
const STILL = 0.03;
const MAX_DT = 0.1;
const HISTORY_MS = 1500;
const CHAIN_MS = 100;

type Spot = { x: number; z: number };
type Moving = { map: PlainsMap; stick: Stick | null; walkTo: Spot | null; swinging: boolean; job?: Job; pace?: number; /** Dead, or cut off: the room holds you where you are, stream or not. */ held?: boolean };

export type Own = { x: number; z: number; heading: number; walking: boolean; at: number; walkTo: Spot | null; push: Push | null; fix: Spot; /** Your last teleport (`blinkOwn`), until the room has answered it and the two have settled. */ blink?: { at: number; answered: boolean }; history: { at: number; x: number; z: number }[] };

const toward = (from: Spot, to: Spot, far: number): Spot => {
  const away = Math.hypot(to.x - from.x, to.z - from.z);
  return away < 1e-9 ? from : { x: from.x + ((to.x - from.x) / away) * far, z: from.z + ((to.z - from.z) / away) * far };
};
const settle = (perSecond: number, dt: number) => 1 - Math.exp(-perSecond * dt);

/** Whether the room holds you where you are, stream or not: you're dead, it has heard nothing from this phone for a while (`away`: it may still be heard), or the phone has heard nothing from it for as long. */
export const heldByRoom = (server: Pick<SeenFighter, "dead" | "away">, quietFor: number) => server.dead || server.away === true || quietFor >= AWAY_MS;

export const startOwn = (server: SeenFighter, now: number): Own => ({ x: server.x, z: server.z, heading: server.heading, walking: false, at: now, walkTo: null, push: null, fix: { x: 0, z: 0 }, history: [{ at: now, x: server.x, z: server.z }] });

export const pushOwn = (own: Own, push: Push): Own => ({ ...own, push, walkTo: null });

/** Puts you where a teleport lands, at once. */
export const blinkOwn = (own: Own, landed: Spot, now: number): Own => ({ ...own, x: landed.x, z: landed.z, push: null, walkTo: null, blink: { at: now, answered: false } });

export const moveOwn = (own: Own, moving: Moving, now: number): Own => {
  const dt = Math.min(MAX_DT, Math.max(0, (now - own.at) / 1000));
  let { x, z, heading } = own;
  let walkTo = moving.stick ? null : (moving.walkTo ?? own.walkTo);
  let walking = false;
  let push = own.push;
  const walked = moving.stick && !moving.swinging && !push ? walkStep(own, moving.stick, dt, moving.map, moving.job, moving.pace ?? 1) : null;
  if (moving.stick && Math.hypot(moving.stick.x, moving.stick.z) > 0) heading = Math.atan2(moving.stick.x, moving.stick.z);
  if (push) {
    const slid = slideStep(own, push, dt, moving.map);
    x = slid.at.x;
    z = slid.at.z;
    push = slid.push;
    walkTo = null;
  } else if (walked) {
    x = walked.x;
    z = walked.z;
    walking = true;
  } else if (walkTo && !moving.swinging) {
    const at = { x, z, heading };
    const arrived = walkToward(at, walkTo, walkSpeed(moving.job) * (moving.pace ?? 1) * dt, moving.map);
    ({ x, z, heading } = at);
    walking = !arrived;
    if (arrived) walkTo = null;
  }
  // As the room does: a stream carries you, standing or walking, unless a knock already is.
  if (!own.push && !moving.held) ({ x, z } = streamStep(moving.map, { x, z }, dt));
  const size = Math.hypot(own.fix.x, own.fix.z);
  const target = { x: x + own.fix.x, z: z + own.fix.z };
  const behindTrunk = size > 0 && push?.over !== true && reachPastTrees({ x, z }, own.fix.x / size, own.fix.z / size, size, moving.map) < size;
  const via = behindTrunk ? aroundTrees({ x, z }, target, moving.map) : target;
  const most = behindTrunk ? size * settle(ROUND_TRUNK_PER_S, dt) : CORRECT_SPEED * dt + Math.max(0, size - CORRECT_FREE) * settle(CORRECT_PER_S, dt);
  const k = size > 0 ? Math.min(1, most / size) : 0;
  // Still in a Leap's air, the correction passes over the trees as the room's flight does; landed, they stop it again (CodeRabbit on #1032).
  const corrected = pushedMoveTo({ x, z }, toward({ x, z }, via, size * k), moving.map, push);
  const shift = { x: corrected.x - x, z: corrected.z - z };
  const from = own.history.findIndex((h) => h.at >= now - HISTORY_MS);
  const kept = from === -1 ? [] : own.history.slice(from);
  const history = shift.x === 0 && shift.z === 0 ? kept : kept.map((h) => ({ at: h.at, x: h.x + shift.x, z: h.z + shift.z }));
  history.push({ at: now, x: x + shift.x, z: z + shift.z });
  return { x: x + shift.x, z: z + shift.z, heading, walking, at: now, walkTo, push, fix: { x: own.fix.x * (1 - k), z: own.fix.z * (1 - k) }, ...(own.blink ? { blink: own.blink } : {}), history };
};

const ownAt = (own: Own, at: number): Spot => {
  const after = own.history.findIndex((h) => h.at >= at);
  if (after === -1) return own.history.at(-1) ?? own;
  if (after === 0) return own.history[0];
  const a = own.history[after - 1];
  const b = own.history[after];
  const share = b.at === a.at ? 1 : (at - a.at) / (b.at - a.at);
  return { x: a.x + (b.x - a.x) * share, z: a.z + (b.z - a.z) * share };
};

/**
 * Checks your fighter against the room's. `sampledAt` is the moment of your
 * own history the room's position matches: the room echoes the phone's clock
 * from your last movement message, moved on by the room's time since
 * (`ack`), so a stop lines up with the stop and nothing is pulled back.
 *
 * Just after a blink the room may have you on the other side of a wall: it blinked you from a step further back, and
 * that fell short of crossing. Easing there would hold you against the wall, so you jump to its spot on its first word
 * after the blink (Fable on #1054), however late that comes on a link that dropped (CodeRabbit on #1054).
 */
export const heardOwn = (own: Own, server: SeenFighter, sampledAt: number, now: number, map: PlainsMap): Own => {
  if (server.dead) return { ...startOwn(server, now), heading: server.heading };
  if (own.history.length === 0 || sampledAt < own.history[0].at) return own;
  const was = ownAt(own, sampledAt);
  const err = { x: server.x - was.x, z: server.z - was.z };
  const size = Math.hypot(err.x, err.z);
  const { blink, ...rest } = own;
  const answers = blink !== undefined && sampledAt >= blink.at;
  // Answered already, and long enough ago that the two have settled: from here an error eases as any other does (CodeRabbit on #1054).
  const settled = blink !== undefined && blink.answered && now - blink.at > HISTORY_MS;
  const walledOff = answers && !settled && size >= STILL && !clearWay(PLAINS[map].layout, own, { x: own.x + err.x, z: own.z + err.z });
  if (size > SNAP || walledOff) return { ...startOwn(server, now), heading: own.heading };
  return { ...rest, ...(blink && !settled ? { blink: { at: blink.at, answered: blink.answered || answers } } : {}), fix: size < STILL ? { x: 0, z: 0 } : err };
};

export const shownOwn = (own: Own, server: SeenFighter): SeenFighter => ({ ...server, x: own.x, z: own.z, heading: server.dead ? server.heading : own.heading, walking: own.walking });

/**
 * `letGo`: attack was released during this swing, so a press after it starts on the press, not on the old beat (CodeRabbit on #765).
 * `press`: the press this swing (or an earlier one) was started for, so one press is one swing.
 */
export type LocalSwing = { at: number | null; lastEnd: number; letGo?: boolean; press?: number | null };

/** The last press of attack: `id` tells presses apart, `ago` is how long since it. */
export type Press = { id: number; ago: number };

/**
 * `press` is kept for PRESS_KEEP_MS, as the room keeps it (`steer`): a tap too short for a frame to see still
 * swings, and one in the last moments of a swing starts the next on its beat. Before, the phone and the room
 * each dropped such taps at different times, and a swing only the phone made hit nothing (Daniel, 5 Dec).
 */
export const nextLocalSwing = (swing: LocalSwing, attack: boolean, dead: boolean, now: number, press: Press | null = null, duration = SWING_MS): LocalSwing => {
  const used = swing.press ?? null;
  const kept = used === null ? {} : { press: used };
  if (dead) return { at: null, lastEnd: swing.lastEnd, ...kept };
  const active = swing.at !== null && now < swing.at + duration;
  if (active) return attack || swing.letGo ? swing : { ...swing, letGo: true };
  const ended = swing.at === null ? swing.lastEnd : swing.at + duration;
  const pressed = press !== null && press.id !== used && press.ago <= PRESS_KEEP_MS;
  if (!attack && !pressed) return { at: null, lastEnd: ended, ...kept };
  // Pressed before the last swing ended: the next one starts on its beat, as a held button's does.
  const early = pressed && press.ago >= now - ended;
  const chained = swing.at !== null && (!swing.letGo || early) && now - ended <= CHAIN_MS;
  return { at: chained ? ended : now, lastEnd: ended, ...(press === null ? kept : { press: press.id }) };
};

export const shownSwingAt = (swing: LocalSwing, server: number | null, now: number, duration = SWING_MS) => {
  if (swing.at !== null && now < swing.at + duration) return swing.at;
  if (server !== null && server >= swing.lastEnd - LEAD_MS) return server;
  return null;
};

export const hpWhileDrinking = (shown: Pick<SeenFighter, "hp" | "level" | "dead" | "job">, sipping: PotionId | null) =>
  sipping === null || shown.dead ? shown.hp : Math.min(maxHp(shown.level, shown.job), shown.hp + POTIONS[sipping].amount);

export type AttackFacing = { key: string; heading: number } | null;

export const nextAttackFacing = (
  held: AttackFacing,
  attack: { key: string; heading?: number } | null,
  lockHeading: number | null,
  fallback: number,
): { held: AttackFacing; heading: number } => {
  if (!attack) return { held: null, heading: lockHeading ?? fallback };
  if (attack.heading !== undefined) return { held: { key: attack.key, heading: attack.heading }, heading: attack.heading };
  if (lockHeading !== null) return { held: { key: attack.key, heading: lockHeading }, heading: lockHeading };
  if (held && held.key === attack.key) return { held, heading: held.heading };
  return { held: null, heading: fallback };
};

/** Dodge and its upgrades, Nova Step and Backstab: nothing touches you for a moment after the press. */
export const safeAfterCast = (skill: CastSkill, level: number, now: number, safeUntil: number) => (isJobSkillId(skill) && jobSafeMs(skill, level) > 0 ? now + jobSafeMs(skill, level) : safeUntil);

export const safeAfterRelease = (skill: CastSkill, heldMs: number, now: number, safeUntil: number) => (skill === "pierce" ? Math.max(safeUntil, now + pierceSafeMs(heldMs)) : safeUntil);

/**
 * Charge and its upgrades: nothing touches you from the press until a moment after the rush stops, as in the room. Kept
 * in `safeUntil`, not read off the cast, which the phone lets go of before the grace is over (CodeRabbit on #895).
 */
export const safeAfterRush = (skill: CastSkill, moveMs: number, now: number, safeUntil: number) => (isRushSkill(skill) ? Math.max(safeUntil, now + moveMs + RUSH_GRACE_MS) : safeUntil);

export const bumpProof = (cast: Pick<Cast, "skill" | "at" | "moveMs"> | null, safeUntil: number, now: number) =>
  now < safeUntil || (cast !== null && (cast.skill === "pierce" || isLungeStab(cast.skill)) && now < cast.at + PIERCE_MS) || trampling(cast, now);

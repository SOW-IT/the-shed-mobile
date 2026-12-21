import { castLasts, HEAVY_HIT_MS, HEAVY_MS, hitAtMs, swingMs, ultimateHaste } from "../../../shared/plains";
import { GALE, RAGE, type UltimateId } from "../../../shared/plainsUltimates";
import { chargeGrowth, isBackstab, isDaggerFan, isHeldSwing, isJobSkillId, isLungeStab, isOrbSkill, isPierceSkill, isRollSkill, isRushSkill, isTripleArrow, jobSkillRow, type CastSkill, type Job } from "../../../shared/plainsJobs";
import { shotOf } from "./fieldEffects";

export type Pose = { hand: [number, number]; angle: number; lean: number; lunge: number };
export type BowDraw = { raise: number; draw: number; nocked: boolean; sky: boolean };
type Roll = { spin: number; tuck: number };
type Key = readonly [number, Pose];

export const AT_REST: Pose = { hand: [0.42, 0.42], angle: 18, lean: 0, lunge: 0 };

const STAFF_DIP: Pose = { hand: [0.2, 0.34], angle: -34, lean: -0.1, lunge: -0.05 };
const STAFF_PEAK: Pose = { hand: [0.64, 0.98], angle: 30, lean: 0.15, lunge: 0.1 };
const STAB_COIL: Pose = { hand: [0.18, 0.52], angle: 82, lean: -0.1, lunge: -0.08 };
const STAB_OUT: Pose = { hand: [0.84, 0.56], angle: 92, lean: 0.24, lunge: 0.22 };
const RUSH: Pose = { hand: [-0.24, 0.5], angle: -52, lean: 0.26, lunge: 0.08 };
const BOW_UP: Pose = { hand: [0.62, 0.8], angle: 0, lean: -0.05, lunge: -0.03 };
const BOW_SKY: Pose = { hand: [0.54, 0.92], angle: 0, lean: -0.1, lunge: -0.04 };

const STAB_HOLD_MS = 45;
const BOW_RAISE_MS = 140;
const RENOCK_MS = 60;
const SNAP_MS = 120;
const SNAP = 0.18;
const RECOIL = 0.06;
const STOMP_DROP = 0.14;
const STOMP_IN_MS = 60;
const STOMP_HOLD_MS = 80;
const SQUASH_IN_MS = 50;
const SQUASH_OUT_MS = 170;
const STAB_LEAST_MS = 70;
const ROLL_TUCK_MS = 60;
const ROLL_SPIN_MS = 190;
const ROLL_OPEN_MS = 140;
export const ROLL_KNEEL = 0.55;
const ROLL_KNEEL_MS = 120;

const clamp01 = (k: number) => Math.min(1, Math.max(0, k));
const ease = (k: number) => k * k * (3 - 2 * k);

export const mixPose = (a: Pose, b: Pose, k: number): Pose => ({
  hand: [a.hand[0] + (b.hand[0] - a.hand[0]) * k, a.hand[1] + (b.hand[1] - a.hand[1]) * k],
  angle: a.angle + (b.angle - a.angle) * k,
  lean: a.lean + (b.lean - a.lean) * k,
  lunge: a.lunge + (b.lunge - a.lunge) * k,
});

export const keyed = (t: number, keys: readonly Key[]): Pose => {
  if (t <= keys[0][0]) return keys[0][1];
  for (let n = 1; n < keys.length; n++) {
    const [at, pose] = keys[n];
    const [was, from] = keys[n - 1];
    if (t < at) return mixPose(from, pose, ease((t - was) / (at - was)));
    if (t === at) return pose;
  }
  return keys[keys.length - 1][1];
};

const settle = (keys: Key[], ms: number, last: number, holdMs: number, back: number) => {
  keys.push([last + holdMs, keys[keys.length - 1][1]], [last + holdMs + (ms - last - holdMs) * back, AT_REST], [ms, AT_REST]);
  return keys;
};

export const staffKeys = (ms: number, peaks: readonly number[]): Key[] => {
  const keys: Key[] = [[0, AT_REST]];
  peaks.forEach((peak, n) => {
    const before = n === 0 ? 0 : peaks[n - 1];
    keys.push([before + (peak - before) * 0.5, n === 0 ? STAFF_DIP : mixPose(STAFF_PEAK, STAFF_DIP, 0.7)], [peak, STAFF_PEAK]);
  });
  const last = peaks[peaks.length - 1];
  return settle(keys, ms, last, (ms - last) * 0.25, 1);
};

export const stabKeys = (ms: number, peaks: readonly number[]): Key[] => {
  const keys: Key[] = [[0, AT_REST]];
  peaks.forEach((peak, n) => {
    const before = n === 0 ? 0 : peaks[n - 1] + STAB_HOLD_MS;
    keys.push([before + (peak - before) * 0.55, n === 0 ? STAB_COIL : mixPose(STAB_OUT, STAB_COIL, 0.6)], [peak, STAB_OUT]);
  });
  const last = peaks[peaks.length - 1];
  return settle(keys, ms, last, Math.min(STAB_HOLD_MS, (ms - last) / 3), 0.8);
};

const liftKeys = (ms: number, top: number, lowerMs: number): Key[] => settle([[0, AT_REST], [top, STAFF_PEAK]], ms, top, ms - lowerMs - top, 1);

const rushKeys = (ms: number, moveMs: number): Key[] => [
  [0, AT_REST],
  [Math.min(60, moveMs * 0.2), RUSH],
  [moveMs * 0.85, RUSH],
  [ms, AT_REST],
];

export const bowDraw = (t: number, ms: number, releases: readonly number[]): BowDraw => {
  const raiseMs = Math.min(BOW_RAISE_MS, releases[0] * 0.28);
  const last = releases[releases.length - 1];
  const lowerFrom = last + Math.max(RENOCK_MS, (ms - last) * 0.3);
  const raise = t < raiseMs ? ease(clamp01(t / raiseMs)) : t > lowerFrom ? 1 - ease(clamp01((t - lowerFrom) / (ms - lowerFrom))) : 1;
  for (let n = 0; n < releases.length; n++) {
    const release = releases[n];
    const start = n === 0 ? raiseMs * 0.5 : releases[n - 1] + RENOCK_MS;
    if (t >= start && t < release) {
      const u = clamp01((t - start) / (release - start));
      return { raise, draw: 1 - (1 - u) * (1 - u), nocked: true, sky: false };
    }
    if (t >= release && t < release + (n === releases.length - 1 ? SNAP_MS : Math.min(SNAP_MS, RENOCK_MS))) {
      const u = (t - release) / SNAP_MS;
      return { raise, draw: -SNAP * Math.sin(u * Math.PI * 2) * (1 - u), nocked: false, sky: false };
    }
  }
  return { raise, draw: 0, nocked: false, sky: false };
};

export const bowPose = (bow: BowDraw): Pose => {
  const up = mixPose(AT_REST, bow.sky ? BOW_SKY : BOW_UP, bow.raise);
  return bow.draw < 0 ? { ...up, lunge: up.lunge - RECOIL * (-bow.draw / SNAP), lean: up.lean - RECOIL * (-bow.draw / SNAP) } : up;
};

export const stompDrop = (age: number, hitMs: number, ms: number) => {
  if (age < hitMs - STOMP_IN_MS || age >= ms) return 0;
  if (age < hitMs) return -STOMP_DROP * 0.4 * Math.sin(((age - hitMs + STOMP_IN_MS) / STOMP_IN_MS) * Math.PI);
  if (age < hitMs + STOMP_HOLD_MS) return STOMP_DROP;
  return STOMP_DROP * (1 - ease(clamp01((age - hitMs - STOMP_HOLD_MS) / (ms * 0.8 - hitMs - STOMP_HOLD_MS))));
};

export const stompSquash = (age: number, hitMs: number) => {
  if (age < hitMs) return 0;
  if (age < hitMs + SQUASH_IN_MS) return ease((age - hitMs) / SQUASH_IN_MS);
  return 1 - ease(clamp01((age - hitMs - SQUASH_IN_MS) / SQUASH_OUT_MS));
};

export const rollOf = (age: number, ms: number, release: number): Roll => {
  const spin = ease(clamp01(age / ROLL_SPIN_MS));
  if (age < ROLL_TUCK_MS) return { spin, tuck: ease(clamp01(age / ROLL_TUCK_MS)) };
  if (age < ROLL_OPEN_MS) return { spin, tuck: 1 };
  if (age < release) return { spin, tuck: 1 - (1 - ROLL_KNEEL) * ease((age - ROLL_OPEN_MS) / (release - ROLL_OPEN_MS)) };
  if (age < release + ROLL_KNEEL_MS) return { spin, tuck: ROLL_KNEEL };
  return { spin, tuck: ROLL_KNEEL * (1 - ease(clamp01((age - release - ROLL_KNEEL_MS) / (ms - release - ROLL_KNEEL_MS)))) };
};

const KEPT_KEYS = 32;
const keptKeys = new Map<string, Key[]>();

const keysOf = (name: string, ms: number, peaks: readonly number[], make: () => Key[]) => {
  const id = `${name}:${ms}:${peaks.join(",")}`;
  const kept = keptKeys.get(id);
  if (kept) return kept;
  if (keptKeys.size >= KEPT_KEYS) keptKeys.clear();
  const keys = make();
  keptKeys.set(id, keys);
  return keys;
};

type Motion =
  | { kind: "swing"; at: number; ms: number; hitShare: number; big: boolean; stomp: boolean }
  | { kind: "pose"; pose: Pose }
  | { kind: "bow"; bow: BowDraw; roll?: Roll }
  | null;

type Moving = { job?: Job; swingAt: number | null; cast?: { skill: CastSkill; at: number; moveMs?: number } | null; charging?: number | null; charged?: CastSkill | null; ultimate?: { skill: UltimateId; at: number; until: number } | null };

const BEAM_STAFF_MS = 600;
/** When Arcane Orb's staff is at its highest, as the orb leaves it (Daniel, 20 Dec 2026: "have mage lift up staff as it is cast"). */
export const ORB_RAISE_MS = 60;
const ORB_LOWER_MS = 90;
const STAFF_RAISE_MS = 140;
const BEAM_THRUST_MS = 250;

const castMotion = (skill: CastSkill, at: number, now: number, lunged: number | undefined): Motion => {
  const age = now - at;
  if (age < 0) return null;
  if (skill === "heavy") return age < HEAVY_MS ? { kind: "swing", at, ms: HEAVY_MS, hitShare: HEAVY_HIT_MS / HEAVY_MS, big: true, stomp: false } : null;
  if (skill === "arcanebeam") return age < castLasts(skill) ? { kind: "pose", pose: keyed(Math.min(age, BEAM_THRUST_MS), keysOf("beam", BEAM_STAFF_MS, [BEAM_THRUST_MS], () => staffKeys(BEAM_STAFF_MS, [BEAM_THRUST_MS]))) } : null;
  if (skill === "galearrow") return age < castLasts(skill) ? { kind: "bow", bow: age < GALE.gatherMs ? { raise: 1, draw: 1, nocked: true, sky: false } : bowDraw(age, castLasts(skill), [GALE.gatherMs]) } : null;
  if (skill === "rage") return age < RAGE.castMs ? { kind: "swing", at, ms: RAGE.castMs, hitShare: 0.55, big: true, stomp: true } : null;
  if (!isJobSkillId(skill) || age >= castLasts(skill)) return null;
  const row = jobSkillRow(skill);
  const hits = row.hitsAtMs ?? [];
  if (isHeldSwing(skill)) return { kind: "swing", at, ms: row.lastsMs, hitShare: hits[0] / row.lastsMs, big: true, stomp: true };
  if (skill === "doubleshot" || isTripleArrow(skill) || isPierceSkill(skill)) return { kind: "bow", bow: bowDraw(age, row.lastsMs, hits) };
  if (isRollSkill(skill)) return { kind: "bow", bow: bowDraw(age, row.lastsMs, hits), roll: rollOf(age, row.lastsMs, hits[0]) };
  const shot = shotOf(skill, row.job);
  if (shot === "claw" || shot === "fireball") return { kind: "pose", pose: keyed(age, keysOf("staff", row.lastsMs, hits, () => staffKeys(row.lastsMs, hits))) };
  // Arcane Orb (and Orb Explosion, Chain Reaction): the Mage's staff swing, raised and let go as the orb sets off.
  if (isOrbSkill(skill)) return { kind: "pose", pose: keyed(age, keysOf("orb", row.lastsMs, [ORB_RAISE_MS], () => liftKeys(row.lastsMs, ORB_RAISE_MS, ORB_LOWER_MS))) };
  const moveMs = lunged ?? row.moveMs ?? 0;
  if (isLungeStab(skill)) {
    const lunged = Math.round(moveMs);
    return { kind: "pose", pose: keyed(age, keysOf(skill, row.lastsMs, [lunged], () => stabKeys(row.lastsMs, [Math.max(STAB_LEAST_MS, lunged), ...hits.map((ms) => lunged + ms)]))) };
  }
  // Backstab's one stab from behind, and Dagger Volley's throw: a thrust at the hit.
  if (isBackstab(skill) || isDaggerFan(skill)) return { kind: "pose", pose: keyed(age, keysOf(skill, row.lastsMs, hits, () => stabKeys(row.lastsMs, hits))) };
  if (isRushSkill(skill)) return { kind: "pose", pose: keyed(age, keysOf(skill, row.lastsMs, [Math.round(moveMs)], () => rushKeys(row.lastsMs, Math.round(moveMs)))) };
  return null;
};

export const motionOf = (fighter: Moving, now: number): Motion => {
  if (fighter.cast) {
    const cast = castMotion(fighter.cast.skill, fighter.cast.at, now, fighter.cast.moveMs);
    if (cast) return cast;
  }
  if (fighter.ultimate && now < fighter.ultimate.until) {
    const held = castMotion(fighter.ultimate.skill, fighter.ultimate.at, now, undefined);
    if (held) return held;
  }
  // Tempest, held: a big swing all round for each of its hits, one after another, until its last.
  if (fighter.charging !== null && fighter.charging !== undefined && fighter.charged === "tempest") {
    const spin = jobSkillRow("tempest");
    const every = spin.spinMs ?? 400;
    const nth = Math.floor((now - fighter.charging) / every);
    if (nth >= 0 && nth < (spin.pulses ?? 0)) return { kind: "swing", at: fighter.charging + nth * every, ms: every, hitShare: 0.05, big: true, stomp: false };
  }
  if (fighter.charging !== null && fighter.charging !== undefined && fighter.charged === "galearrow") {
    const raised = ease(clamp01((now - fighter.charging) / BOW_RAISE_MS));
    return { kind: "bow", bow: { raise: raised, draw: raised, nocked: true, sky: false } };
  }
  if (fighter.charging !== null && fighter.charging !== undefined && (fighter.charged === "meteororb" || fighter.charged === "meteorshower")) return { kind: "pose", pose: mixPose(AT_REST, STAFF_PEAK, ease(clamp01((now - fighter.charging) / STAFF_RAISE_MS))) };
  if (fighter.charging !== null && fighter.charging !== undefined && (fighter.charged === "arrowrain" || fighter.charged === "arrowstorm" || fighter.charged === "stormwall" || fighter.charged === "fallingstar" || fighter.charged === "starfall")) {
    const share = chargeGrowth(fighter.charged, now - fighter.charging);
    return { kind: "bow", bow: { raise: ease(clamp01((now - fighter.charging) / BOW_RAISE_MS)), draw: share, nocked: true, sky: true } };
  }
  const at = fighter.swingAt;
  if (at === null) return null;
  const haste = ultimateHaste(fighter, now);
  const ms = swingMs(fighter.job, haste);
  const age = now - at;
  if (age < 0 || age >= ms) return null;
  const hitMs = hitAtMs(fighter.job, haste);
  if (fighter.job === "archer") return { kind: "bow", bow: bowDraw(age, ms, [hitMs]) };
  if (fighter.job === "mage") return { kind: "pose", pose: keyed(age, keysOf("staff", ms, [hitMs], () => staffKeys(ms, [hitMs]))) };
  if (fighter.job === "rogue") return { kind: "pose", pose: keyed(age, keysOf("stab", ms, [hitMs], () => stabKeys(ms, [hitMs]))) };
  return { kind: "swing", at, ms, hitShare: hitMs / ms, big: false, stomp: false };
};

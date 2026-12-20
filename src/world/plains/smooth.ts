import { castKnockback, dragFor, HIT_KNOCKBACK, HIT_STOP_MS, KNOCK_MS, knockFor, MONSTERS, moveLasts, moveSpecFor, slideStep, STEP_MS, type MonsterKind, type Move, type PlainsMap, type Push } from "../../../shared/plains";
import { isCloneSkill, isHawkSkill, isJobSkillId, JOB_SKILL_TABLE, jobSkillRow, type CastSkill } from "../../../shared/plainsJobs";
import type { SeenFighter, SeenMonster } from "../../../shared/plainsRoom";

export const BEHIND_MS = 100;
const BEHIND_MAX_MS = 400;
const BEHIND_MARGIN_MS = 20;
const LATE_SAMPLES = 50;
const SLEW = 0.08;
const CLOCK_SNAP_MS = 500;
export const AHEAD_MAX_MS = 100;
export const BLEND_MS = 150;
const KEEP_MS = 1000;
const JUMP = 1.5;
const CLOCK_SLIP_MS = 1;
const STARVED_MS = 30;
const STARVE_SLEW = 0.5;

export type Snapshot = { at: number; fighters: SeenFighter[]; monsters: SeenMonster[] };

/** A monster's HP as the newest hit on it left it (the hit event's `left`), and the room time of that hit. */
export type KnownHp = { hp: number; at: number };

/**
 * The HP a monster's bar shows. The field is drawn about 130 ms behind the room, but a hit's damage number shows the
 * moment its event arrives, so until the drawn time reaches that hit the bar takes its HP from the hit (`known`), and
 * drops with the number (plains-latency report, proposal A). Never above the snapshot drawn, and once the drawn
 * time reaches the hit the snapshot (which has the hit in it) takes over, so the bar can't step back up to an older
 * value.
 */
export const barHp = (drawn: number, known: KnownHp | undefined, shownAt: number) => (known && shownAt < known.at ? Math.min(drawn, known.hp) : drawn);

type Placed = { id: string | number; x: number; z: number; kind?: string; move?: unknown; aloftSince?: number | null };

const moveOverBy = (item: Placed, move: unknown, at: number) => {
  const made = move as Partial<Move> | undefined;
  const spec = item.kind !== undefined && item.kind in MONSTERS && made?.kind !== undefined ? moveSpecFor(item.kind as MonsterKind, { kind: made.kind, flyers: made.flyers }) : undefined;
  return spec !== undefined && made?.at !== undefined && at >= made.at + moveLasts(spec, made);
};

export const keepSnapshot = (buffer: readonly Snapshot[], snapshot: Snapshot): Snapshot[] =>
  [...buffer.filter((s) => s.at < snapshot.at), snapshot].filter((s) => s.at >= snapshot.at - KEEP_MS);

export const serverAhead = (was: number | null, sample: number) => (was === null ? sample : Math.max(sample, was - CLOCK_SLIP_MS));

export const glide = (shown: number | null, target: number, elapsed: number) => {
  if (shown === null || Math.abs(target - shown) > CLOCK_SNAP_MS) return target;
  const most = SLEW * Math.max(0, elapsed);
  return shown + Math.max(-most, Math.min(most, target - shown));
};

/**
 * Moves how far behind the room the field is drawn. Starved (the newest snapshot is already in the past, or about
 * to be), it backs off at up to half speed, so snails slow down for a moment instead of freezing and then jumping
 * when the late snapshot lands (Daniel, 5 Dec: "they sort of jitter and rubber band"). Otherwise it eases toward
 * `target` as `glide` does.
 */
export const playout = (shown: number | null, target: number, elapsed: number, headroom: number) => {
  if (shown === null) return target;
  const step = Math.max(0, elapsed);
  if (headroom < STARVED_MS) return Math.min(BEHIND_MAX_MS, shown + Math.min(STARVE_SLEW * step, STARVED_MS - headroom));
  return glide(shown, target, elapsed);
};

export const keepLate = (late: readonly number[], sample: number) => [...late, Math.max(0, sample)].slice(-LATE_SAMPLES);

export const behindFor = (late: readonly number[]) => {
  if (late.length === 0) return BEHIND_MS;
  const sorted = [...late].sort((a, b) => a - b);
  const worst = sorted[Math.floor((sorted.length - 1) * 0.95)];
  return Math.min(BEHIND_MAX_MS, BEHIND_MS + worst + BEHIND_MARGIN_MS);
};

export const cachedBehind = (measure: (late: readonly number[]) => number = behindFor) => {
  let measured: readonly number[] | null = null;
  let ms = BEHIND_MS;
  return (late: readonly number[]) => {
    if (late !== measured) {
      measured = late;
      ms = measure(late);
    }
    return ms;
  };
};

const blend = <T extends Placed>(from: T | undefined, to: T, share: number, at: number, until: number): T => {
  // The room clears a special move when it lands, so the later snapshot may have none while the shown time is still
  // before the landing: keep the earlier snapshot's move, and let the mark and the coconut end it on their own clock
  // (CodeRabbit on #787).
  const kept = from?.move && !to.move && at < until ? { ...to, move: from.move, ...(from.aloftSince === undefined || moveOverBy(to, from.move, at) ? {} : { aloftSince: from.aloftSince }) } : to;
  if (!from) return kept;
  if (Math.hypot(to.x - from.x, to.z - from.z) > JUMP) {
    // A fast dive can cover more than JUMP between room updates. Blend only the same
    // dive or its landing at the marked spot. Never extrapolate a burst past impact.
    const dive = from.move as Move | undefined;
    const next = to.move as Move | undefined;
    if (share > 1 || dive?.kind !== "dive" || from.kind !== to.kind) return kept;
    const continues = next?.kind === "dive" && next.at === dive.at;
    const lands = !next && moveOverBy(to, dive, until) && Math.hypot(dive.to.x - to.x, dive.to.z - to.z) < 0.02;
    if (!continues && !lands) return kept;
  }
  return { ...kept, x: from.x + (to.x - from.x) * share, z: from.z + (to.z - from.z) * share };
};

const DRAWN_STEP_MS = 10;

export const drawnBehind = (behind: number) => Math.round(behind / DRAWN_STEP_MS) * DRAWN_STEP_MS;

export const drawnLater = (fighter: SeenFighter, by: number): SeenFighter => ({
  ...fighter,
  swingAt: fighter.swingAt === null ? null : fighter.swingAt + by,
  guardUntil: fighter.guardUntil + by,
  portalSince: fighter.portalSince === null ? null : fighter.portalSince + by,
  ...(fighter.cast ? { cast: { ...fighter.cast, at: fighter.cast.at + by } } : {}),
  ...(fighter.charging === null || fighter.charging === undefined ? {} : { charging: fighter.charging + by }),
  ...(fighter.wallUntil === undefined ? {} : { wallUntil: fighter.wallUntil + by }),
  ...(fighter.shieldUntil === undefined ? {} : { shieldUntil: fighter.shieldUntil + by }),
  ...(fighter.primedUntil === undefined ? {} : { primedUntil: fighter.primedUntil + by }),
  ...(fighter.chilledUntil === undefined ? {} : { chilledUntil: fighter.chilledUntil + by }),
  ...(fighter.dimmedUntil === undefined ? {} : { dimmedUntil: fighter.dimmedUntil + by }),
  ...(fighter.hawk === undefined ? {} : { hawk: { ...fighter.hawk, until: fighter.hawk.until + by } }),
  ...(fighter.shadows === undefined ? {} : { shadows: { ...fighter.shadows, at: fighter.shadows.at + by, until: fighter.shadows.until + by } }),
  ...(fighter.ultimate ? { ultimate: { ...fighter.ultimate, at: fighter.ultimate.at + by, until: fighter.ultimate.until + by } } : {}),
});

export const sampleAt = <T extends Placed>(buffer: readonly Snapshot[], pick: (s: Snapshot) => T[], at: number): T[] => {
  const last = buffer.at(-1);
  if (!last) return [];
  const first = buffer[0];
  if (buffer.length === 1 || at <= first.at) return pick(at <= first.at ? first : last);
  const next = buffer.findIndex((s) => s.at >= at);
  const before = next === -1 ? buffer[buffer.length - 2] : buffer[next - 1];
  const after = next === -1 ? last : buffer[next];
  const span = after.at - before.at;
  const share = next === -1 ? 1 + Math.min(at - last.at, AHEAD_MAX_MS) / span : (at - before.at) / span;
  const was = new Map(pick(before).map((item) => [item.id, item]));
  return pick(after).map((item) => blend(was.get(item.id), item, share, at, after.at));
};

export type Strike = {
  monster: number;
  x: number;
  z: number;
  push: Push | null;
  at: number;
  ackAt: number | null;
  expires: number;
  release: { at: number; dx: number; dz: number } | null;
  settle: number;
};

export const startStrike = (
  me: { x: number; z: number; heading: number },
  target: { id: number; x: number; z: number },
  now: number,
  waitFor: number,
  push: Push = knockFor(me, target, me.heading, HIT_KNOCKBACK, HIT_STOP_MS),
): Strike => ({
  monster: target.id,
  x: target.x,
  z: target.z,
  push,
  at: now,
  ackAt: null,
  expires: now + waitFor,
  release: null,
  settle: push.wait + KNOCK_MS + STEP_MS,
});

export const stepStrike = (strike: Strike, seen: { x: number; z: number; pinnedUntil?: number } | undefined, shownAt: number, now: number, dt: number, map: PlainsMap): Strike | null => {
  if (!seen) return null;
  // Pinned since this knockback began (anyone's Pinning Shot): it slides no further and blends back to where the
  // room holds it (CodeRabbit on #864).
  if (!strike.release && seen.pinnedUntil !== undefined && shownAt < seen.pinnedUntil) return { ...strike, push: null, release: { at: now, dx: strike.x - seen.x, dz: strike.z - seen.z } };
  let next = strike;
  if (next.push) {
    const slid = slideStep(next, next.push, dt, map);
    next = { ...next, x: slid.at.x, z: slid.at.z, push: slid.push };
  }
  if (next.release) return now - next.release.at >= BLEND_MS ? null : next;
  const caughtUp = next.ackAt !== null && shownAt >= next.ackAt + next.settle;
  if (!caughtUp && now < next.expires) return next;
  return { ...next, push: null, release: { at: now, dx: next.x - seen.x, dz: next.z - seen.z } };
};

/**
 * Hits the phone plays no knockback of its own for: their monster is drawn where the room holds it. The Arcane Beam
 * ticks every 250 ms, so a knockback played for each tick held its monster where it was drawn until the beam ended,
 * then slid it to where the room had it, often towards the Mage (Daniel, 15 Dec 2026: "teleporting towards the player").
 * The room pushes it up the beam smoothly enough to show as it comes.
 */
/** Hits the phone plays no knockback for: the Arcane Beam's, and a hawk's pecks and a shadow's copies, which push nothing. */
const drawnAsRoom = (skill: CastSkill) => skill === "arcanebeam" || isHawkSkill(skill) || isCloneSkill(skill);

type Spot = { x: number; z: number };
/** How far a wormhole's pulse drags: its own row's (Singularity's 0.8), Warp's for any other. */
const pullOf = (skill: CastSkill) => (isJobSkillId(skill) ? jobSkillRow(skill).pull : undefined) ?? JOB_SKILL_TABLE.warp.pull;
/** `burst`: on a Ballista Bolt, set on its first hit alone, the one it throws well back. */
/** `held`: Aftershock's landing, which holds its monster where it stands for the second ring. */
type SkillHit = { skill: CastSkill; pull?: Spot; pushedFrom?: Spot; burn?: true; burst?: number; carried?: true; held?: true };

/**
 * The knockback the phone plays for a hit of one of your own skills, from where the monster is drawn (`target`) and
 * where you are (`from`): `null` for none at all (`drawnAsRoom`, or a burn's tick, which the room doesn't push either:
 * Fable on #1013), an empty object for the default push, `dragged` for a
 * wormhole's drag, which doesn't grow with the damage. `wait` is how long it holds before it slides.
 */
export const skillKnock = (hit: SkillHit, target: Spot | undefined, from: (Spot & { heading: number }) | null, heading: number, wait: number): { push?: Push; dragged?: true } | null => {
  // Battering Ram's carried monsters are moved by the room itself, so they take no knock either (Fable on #1023).
  if (drawnAsRoom(hit.skill) || hit.burn === true || hit.carried === true || hit.held === true) return null;
  if (!target || !from) return {};
  if (hit.pull) return { push: dragFor(hit.pull, target, pullOf(hit.skill)), dragged: true };
  // Those behind a Ballista Bolt's first go only as far as a Piercing Arrow's, as in the room.
  const knock = hit.skill === "ballistabolt" && hit.burst === undefined ? castKnockback("piercingarrow") : castKnockback(hit.skill);
  return { push: knockFor(hit.pushedFrom ?? from, target, heading, knock, wait) };
};

/** Where a struck monster shows: knocked back by your strike, except mid-move, when the room doesn't push it either (CodeRabbit on #787). */
/** Whether a hit leaves it where it is: mid-move, stomping, in the air, or a steady boss that no hit pushes. */
export const holdsGround = (monster: SeenMonster) => Boolean(monster.move) || (monster.stompAt ?? null) !== null || (monster.aloftSince ?? null) !== null || MONSTERS[monster.kind].steady === true;

export const placedFor = (monster: SeenMonster, strike: Strike | undefined, now: number): SeenMonster => (strike && !holdsGround(monster) ? struck(monster, strike, now) : monster);

export const struck = (monster: SeenMonster, strike: Strike, now: number): SeenMonster => {
  if (!strike.release) return { ...monster, x: strike.x, z: strike.z, moving: false };
  const left = Math.max(0, 1 - (now - strike.release.at) / BLEND_MS);
  return { ...monster, x: monster.x + strike.release.dx * left, z: monster.z + strike.release.dz * left };
};

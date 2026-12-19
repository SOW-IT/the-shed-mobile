import { HEAVY_HIT_MS, STEP_MS, type FieldEvent } from "../../../shared/plains";
import { isJobSkillId, isTrampleRun, jobSkillRow, type CastSkill } from "../../../shared/plainsJobs";
import type { SeenMonster } from "../../../shared/plainsRoom";
import { shotOf } from "./fieldEffects";

export const LEAD_MARGIN_MS = 2 * STEP_MS;
const HOLD_MAX_MS = 150;

export type Unlanded = { sword: boolean; cast: CastSkill | null };

const LUNGES: readonly CastSkill[] = ["pierce", "twinstab", "triplestab", "flurry", "rush", "stunningcharge", "trample", "juggernaut", "batteringram"];

/**
 * Whether your hit with `skill` lands where your lunge ends, so it waits to show until you get there. Trample's don't:
 * the room hits each monster as you reach it along the run, so each shows as it comes (CodeRabbit on #867).
 */
export const landsAtLungeEnd = (skill: CastSkill | undefined) => skill !== undefined && !isTrampleRun(skill) && LUNGES.includes(skill);

export const firstHitMs = (skill: CastSkill): number | null => {
  if (skill === "heavy") return HEAVY_HIT_MS;
  if (!isJobSkillId(skill) || LUNGES.includes(skill) || shotOf(skill, jobSkillRow(skill).job) !== null) return null;
  return jobSkillRow(skill).hitsAtMs?.[0] ?? null;
};

type Split = { shown: FieldEvent[]; held: FieldEvent[]; waits: Unlanded };

export const leadFor = (roundTrip: number) => Math.round(roundTrip + LEAD_MARGIN_MS);

export const leadTrip = (roundTrips: readonly number[], fallback: number) => (roundTrips.length === 0 ? fallback : [...roundTrips].sort((a, b) => a - b)[Math.floor(((roundTrips.length - 1) * 3) / 4)]);

export const leadOf = (roundTrips: readonly number[], fallback: number, rewind: number) => Math.min(leadFor(leadTrip(roundTrips, fallback)), rewind);

const holdWith = (events: readonly FieldEvent[], me: string, picked: (event: FieldEvent) => boolean) => {
  const shown: FieldEvent[] = [];
  const held: FieldEvent[] = [];
  const struck = new Set<number>();
  let rewardsHeld = false;
  for (const event of events) {
    const reward = event.kind === "spoil" || event.kind === "gear" || event.kind === "level";
    if (picked(event)) {
      if (event.kind === "hit") struck.add(event.monster);
      held.push(event);
    } else if (event.kind === "kill" && struck.has(event.monster)) held.push(event);
    else if (rewardsHeld && (((event.kind === "spoil" || event.kind === "gear") && event.to === me) || (event.kind === "level" && event.fighter === me))) held.push(event);
    else shown.push(event);
    if (event.kind === "kill") rewardsHeld = held.at(-1) === event;
    else if (!reward) rewardsHeld = false;
  }
  return { shown, held };
};

export const splitEarly = (events: readonly FieldEvent[], me: string, unlanded: Unlanded): Split => {
  const waits: Unlanded = { sword: false, cast: null };
  const { shown, held } = holdWith(events, me, (event) => {
    const sword = unlanded.sword && ((event.kind === "hit" && event.by === me && !event.skill) || (event.kind === "miss" && event.fighter === me));
    const cast = unlanded.cast !== null && event.kind === "hit" && event.by === me && event.skill === unlanded.cast;
    waits.sword ||= sword;
    if (cast) waits.cast = unlanded.cast;
    return sword || cast;
  });
  return { shown, held, waits };
};

export const splitLandings = (events: readonly FieldEvent[], me: string, landsIn: (event: Extract<FieldEvent, { kind: "hit" }>) => number) => {
  const waits = [...new Set(events.flatMap((event) => (event.kind === "hit" ? [landsIn(event)] : [])))].filter((wait) => wait > 0).sort((a, b) => b - a);
  let shown: readonly FieldEvent[] = events;
  const landing: { wait: number; events: FieldEvent[] }[] = [];
  for (const wait of waits) {
    const split = holdWith(shown, me, (event) => event.kind === "hit" && landsIn(event) === wait);
    landing.push({ wait, events: split.held });
    shown = split.shown;
  }
  return { shown: [...shown], landing };
};

export const holdOver = (waits: Unlanded, unlanded: Unlanded, heldFor: number) => heldFor >= HOLD_MAX_MS || !((waits.sword && unlanded.sword) || (waits.cast !== null && waits.cast === unlanded.cast));

type HeldCopies = { stamp: number; kept: readonly SeenMonster[] };

const keptBefore = (held: readonly HeldCopies[], shownHits: ReadonlyMap<number, number>) => {
  const picked = new Map<number, { stamp: number; was: SeenMonster }>();
  for (const batch of held)
    for (const was of batch.kept) {
      const after = shownHits.get(was.id);
      const older = picked.get(was.id);
      if ((after === undefined || batch.stamp >= after) && (!older || batch.stamp < older.stamp)) picked.set(was.id, { stamp: batch.stamp, was });
    }
  return new Map([...picked].map(([id, { was }]) => [id, was]));
};

/**
 * The snails as drawn while some hits are held back: each struck one keeps at
 * least the HP it had before them, and one they killed stays where it was,
 * until they're released.
 */
export const keptWhileHeld = (sampled: readonly SeenMonster[], held: readonly HeldCopies[], shownHits: ReadonlyMap<number, number>): SeenMonster[] => {
  const kept = keptBefore(held, shownHits);
  if (kept.size === 0) return [...sampled];
  const here = new Set(sampled.map((m) => m.id));
  const shown = sampled.map((m) => {
    const was = kept.get(m.id);
    if (!was) return m;
    const hp = Math.max(m.hp, was.hp);
    return m.hitAt === was.hitAt ? { ...m, hp } : { ...m, x: was.x, z: was.z, heading: was.heading, moving: was.moving, hitAt: was.hitAt, hp };
  });
  return [...shown, ...[...kept.values()].filter((m) => !here.has(m.id))];
};

export const keptAfterShown = (kept: readonly SeenMonster[], shown: readonly FieldEvent[], stamp: number): SeenMonster[] =>
  kept.map((m) => {
    // A Metro train's hit (`run-over`) shown at once counts as a hit does (CodeRabbit on #967).
    const left = shown.flatMap((event) => ((event.kind === "hit" || event.kind === "run-over") && event.monster === m.id && event.left !== undefined ? [event.left] : [])).at(-1);
    return left === undefined ? m : { ...m, hp: left, hitAt: stamp };
  });

export const flashedBy = (events: readonly FieldEvent[], me: string, flown: boolean) => events.flatMap((event) => (event.kind === "hit" && (event.by === me || flown) ? [event.monster] : []));

/**
 * The monsters as drawn in a frame that let held hits go: their numbers show in this frame, so each monster they
 * struck shows the HP the newest of them left it (`left`, never higher than drawn) and one they killed is gone,
 * in this frame and not the next.
 */
export const afterRelease = <T extends { id: number; hp: number }>(monsters: readonly T[], left: ReadonlyMap<number, number>, gone: { has: (id: number) => boolean }): T[] =>
  monsters.flatMap((m) => {
    if (gone.has(m.id)) return [];
    const hp = left.get(m.id);
    return [hp === undefined || hp >= m.hp ? m : { ...m, hp }];
  });

import { WALK_SPEED, walkLength, type Walk } from "./world";

/**
 * Napping: someone who has done nothing for NAP_AFTER_MS is drawn asleep, on
 * every phone. Each phone works it out from what it already has of them (the
 * times on their walk, emote, line, typing and asks), plus `activeAt`, a time
 * their own phone stamps only while they're busy with something nobody else
 * can see (a menu, decorating, watching a game). Nothing is written while
 * someone is still.
 */
export const NAP_AFTER_MS = 20_000;

/**
 * How stale the last time others can see may get before a busy phone stamps
 * `activeAt` again. Under NAP_AFTER_MS, so someone busy never looks asleep,
 * and long enough that a busy minute costs at most four small writes.
 */
export const ACTIVE_STAMP_MS = 15_000;

/** What a phone knows of one person, all in server time. */
export type NapSigns = {
  walk?: Walk | null;
  act?: { at: number };
  say?: { at: number };
  ask?: { at: number };
  reply?: { at: number };
  typing?: number;
  activeAt?: number;
  /** At the arcade, reading a devotional, or playing a game: never napping. */
  busy?: boolean;
};

/** When the walk ends: walking is doing something until you get there. */
const arrivesAt = (walk: Walk) => walk.startedAt + (walkLength(walk) / WALK_SPEED) * 1000;

/** The last time anyone could see this person do something, or null if nothing says. */
export const lastActiveAt = (signs: NapSigns): number | null => {
  const times = [
    signs.walk ? arrivesAt(signs.walk) : undefined,
    signs.act?.at,
    signs.say?.at,
    signs.ask?.at,
    signs.reply?.at,
    signs.typing,
    signs.activeAt,
  ].filter((at): at is number => at !== undefined && Number.isFinite(at) && at > 0);
  return times.length === 0 ? null : Math.max(...times);
};

/** When this person falls asleep, or null if they won't (busy, or nothing to go on). */
export const napsAt = (signs: NapSigns): number | null => {
  if (signs.busy) return null;
  const last = lastActiveAt(signs);
  return last === null ? null : last + NAP_AFTER_MS;
};

export const isNapping = (signs: NapSigns, now: number) => {
  const at = napsAt(signs);
  return at !== null && now > at;
};

/**
 * Who's napping at `now`, and when the next of the rest falls asleep (null
 * when nobody will), so a phone can wait for that moment instead of ticking.
 */
export const napState = <Id extends string>(people: readonly (NapSigns & { id: Id })[], now: number) => {
  const napping = new Set<Id>();
  let nextAt: number | null = null;
  for (const person of people) {
    const at = napsAt(person);
    if (at === null) continue;
    if (now > at) napping.add(person.id);
    else nextAt = nextAt === null ? at : Math.min(nextAt, at);
  }
  return { napping, nextAt };
};

/**
 * Whether this phone should stamp `activeAt` now: its person did something
 * nobody else can see (`inputAt`) after the last time others can see
 * (`shownAt`), and that time is getting old. Returns the time to stamp, or
 * null to send nothing. Someone waking from a nap is stamped at once.
 */
export const stampDue = ({ inputAt, shownAt, now }: { inputAt: number | null; shownAt: number | null; now: number }) => {
  if (inputAt === null || (shownAt !== null && inputAt <= shownAt)) return null;
  if (shownAt !== null && now - shownAt < ACTIVE_STAMP_MS) return null;
  return Math.min(inputAt, now);
};

/**
 * When to look again for a stamp that isn't due yet (null: nothing waiting).
 * Someone `busy` (a menu open) is busy from now on, so they're looked at
 * again even while what others see is still ahead (a walk not yet over).
 */
export const stampCheckAt = ({ inputAt, shownAt, busy = false }: { inputAt: number | null; shownAt: number | null; busy?: boolean }) =>
  shownAt === null ? null : busy || (inputAt !== null && inputAt > shownAt) ? shownAt + ACTIVE_STAMP_MS : null;

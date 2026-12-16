// A game in progress, kept on the phone so nothing the app does to itself
// loses it: an update that restarts the app, iOS closing it in the
// background, a crash. Opening the game again carries on from it, paused, and
// a cold start lands back in it. Pure: the storage is keptGameStore.ts.
import type { GameId } from "../../../shared/games";

/** What can be kept: an arcade game's run, a Café Games table, or a party game's sitting. */
export type KeptKind = GameId | "cafe" | "guess" | "spot-on";

export const KEPT_KINDS: readonly KeptKind[] = [
  "shooter",
  "runner",
  "flappy",
  "glider",
  "hop",
  "chase",
  "crossing",
  "slicer",
  "snakes",
  "stack",
  "cafe",
  "guess",
  "spot-on",
];

export const isKeptKind = (value: string): value is KeptKind => (KEPT_KINDS as readonly string[]).includes(value);

/**
 * A game kept this recently is opened again when the app starts. An older one
 * still carries on when its game is opened, but the app starts where it
 * always does.
 */
export const REOPEN_WITHIN_MS = 24 * 60 * 60_000;

const FORMAT = 1;

export type Kept<T> = {
  format: typeof FORMAT;
  kind: KeptKind;
  /** The account that played it (an arcade run's score is theirs), or null signed out. */
  owner: string | null;
  savedAt: number;
  state: T;
};

// JSON turns Infinity and NaN into null, and the games use Infinity for
// "never" (Snakes' food that stays, Hop's next platform row).
const NUMBER_TAG = "$number";

const replacer = (_key: string, value: unknown) =>
  typeof value === "number" && !Number.isFinite(value) ? { [NUMBER_TAG]: String(value) } : value;

const reviver = (_key: string, value: unknown) => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return value;
  const keys = Object.keys(value);
  if (keys.length !== 1 || keys[0] !== NUMBER_TAG) return value;
  const tagged = (value as Record<string, unknown>)[NUMBER_TAG];
  return tagged === "Infinity" ? Infinity : tagged === "-Infinity" ? -Infinity : NaN;
};

export const encodeKept = <T>(kept: Kept<T>): string => JSON.stringify(kept, replacer);

/** The kept game in `saved`, or null when it isn't one this app can read. */
export const decodeKept = (saved: string | null, kind: KeptKind): Kept<unknown> | null => {
  if (saved === null) return null;
  try {
    const parsed: unknown = JSON.parse(saved, reviver);
    if (typeof parsed !== "object" || parsed === null) return null;
    const { format, kind: savedKind, owner, savedAt, state } = parsed as Record<string, unknown>;
    if (format !== FORMAT || savedKind !== kind) return null;
    if (owner !== null && typeof owner !== "string") return null;
    if (typeof savedAt !== "number" || !Number.isFinite(savedAt)) return null;
    if (state === undefined || state === null) return null;
    return { format: FORMAT, kind, owner, savedAt, state };
  } catch {
    return null;
  }
};

/**
 * Whether a kept state still fits the game as this version of the app plays
 * it, checked against a fresh state of the same game. An update can add to a
 * game's state between the save and the restore; a run kept by the old
 * version without the new part would break the game, so it isn't carried on.
 *
 * Every key the fresh state has must be in the kept one, holding the same
 * kind of value (an object for an object, a list for a list, a number for a
 * number), all the way down. Extra keys are fine: a part the new version
 * dropped. null on either side matches anything, for a part that's sometimes
 * empty. Lists are checked as lists only: their items can be of several
 * kinds, and an empty list in the fresh state says nothing about them.
 */
export const fitsShape = (kept: unknown, fresh: unknown): boolean => {
  if (fresh === null || fresh === undefined || kept === null) return true;
  if (Array.isArray(fresh)) return Array.isArray(kept);
  if (typeof fresh !== "object") return typeof kept === typeof fresh;
  if (typeof kept !== "object" || Array.isArray(kept)) return false;
  const freshFields = fresh as Record<string, unknown>;
  const keptFields = kept as Record<string, unknown>;
  return Object.keys(freshFields).every(
    (key) => freshFields[key] === undefined || (key in keptFields && fitsShape(keptFields[key], freshFields[key]))
  );
};

/** Where a kept game is played, to open it again on a cold start. */
export const keptRoute = (kind: KeptKind): string =>
  kind === "cafe" ? "/games/cafe" : kind === "guess" ? "/games/guess" : kind === "spot-on" ? "/games/spot-on" : `/games/${kind}`;

/** Which save of which game: what a cold start notes it has opened once. */
export const saveId = (kept: Pick<Kept<unknown>, "kind" | "savedAt">): string => `${kept.kind} ${kept.savedAt}`;

/**
 * The game to open again on a cold start: the one kept last, if it was kept
 * lately, and not the very save the last cold start opened (`reopened`): a
 * game that closed the app again before saving once more could be what
 * closes it, and opening it every time would never let the app start.
 */
export const gameToReopen = (
  kept: readonly Pick<Kept<unknown>, "kind" | "savedAt">[],
  now: number,
  reopened: string | null = null
): Pick<Kept<unknown>, "kind" | "savedAt"> | null => {
  let newest: Pick<Kept<unknown>, "kind" | "savedAt"> | null = null;
  for (const one of kept) {
    if (now - one.savedAt > REOPEN_WITHIN_MS || one.savedAt > now + 60_000) continue;
    if (!newest || one.savedAt > newest.savedAt) newest = one;
  }
  return newest && saveId(newest) !== reopened ? newest : null;
};

/**
 * Whether an arcade run kept by `owner` is for the player now on the phone:
 * their own, or one played signed out (as a Doubles board, the first person
 * to sign in and open the game carries it on). Signed in with no connection
 * to say who, it's whoever's.
 */
export const runIsFor = (owner: string | null, player: string | null | "unknown"): boolean =>
  owner === null || player === "unknown" || owner === player;

// A game in progress, kept on the phone so nothing the app does to itself
// loses it: an update that restarts the app, iOS closing it in the
// background, a crash. Opening the game again carries on from it, paused, and
// a cold start lands back in it. Pure: the storage is keptGameStore.ts.
import { CAFE_AWAY_GRACE_MS } from "../../../shared/cafeGames";
import { CURRENT_GAME_VERSION, isScoreGameId, type GameId } from "../../../shared/games";
import { PRESENCE_TTL_MS } from "../../../shared/world";

/**
 * What can be kept: an arcade game's run, a Café Games table, a party game's
 * sitting, or that there's a game on at a café table in the World
 * ("world-cafe": the game itself is the server's).
 */
export type KeptKind = GameId | "cafe" | "guess" | "spot-on" | "world-cafe";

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
  "harvest",
  "cafe",
  "guess",
  "spot-on",
  "world-cafe",
];

export const isKeptKind = (value: string): value is KeptKind => (KEPT_KINDS as readonly string[]).includes(value);

/**
 * A game kept this recently is opened again when the app starts. An older one
 * still carries on when its game is opened, but the app starts where it
 * always does.
 */
export const REOPEN_WITHIN_MS = 24 * 60 * 60_000;

/**
 * A World café game is only there to come back to while the server still
 * keeps the player at the table: a phone that stops answering is taken out
 * of the World once its presence runs out (PRESENCE_TTL_MS), and the game
 * goes to the other player CAFE_AWAY_GRACE_MS after that.
 */
export const WORLD_CAFE_WITHIN_MS = PRESENCE_TTL_MS + CAFE_AWAY_GRACE_MS;

const reopenWithin = (kind: KeptKind) => (kind === "world-cafe" ? WORLD_CAFE_WITHIN_MS : REOPEN_WITHIN_MS);

/**
 * How each kind of game is written, 1 unless it's here. A higher number goes
 * out when an older app would crash on what's now kept (after a rollback, the
 * phone's old bundle reads the new one's save): it lets the save go instead.
 * This app still reads the lower ones. Shooter's 2 can hold a mini boss.
 */
const FORMATS: Partial<Record<KeptKind, number>> = { shooter: 2 };
export const keptFormat = (kind: KeptKind): number => FORMATS[kind] ?? 1;

export type Kept<T> = {
  format: number;
  kind: KeptKind;
  /** An arcade run's leaderboard version (keptVersion); null for the others. */
  version: number | null;
  /** The account that played it (an arcade run's score is theirs), or null signed out. */
  owner: string | null;
  savedAt: number;
  state: T;
  /**
   * Kept through a screen that threw (useKeepGame): carried on, but if it
   * closes the same way again before the game is kept anew, it's let go.
   */
  rescued?: true;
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

/**
 * The leaderboard version a run of `kind` is played under now, or null for a
 * game with no leaderboard. A run kept under another version isn't carried
 * on: it would finish on this version's board with points scored under the
 * old rules (an update that makes Swoop harder starts a fresh board). It's
 * lost, as the best scores are when a version moves on.
 */
export const keptVersion = (kind: KeptKind): number | null => (isScoreGameId(kind) ? CURRENT_GAME_VERSION[kind] : null);

export const encodeKept = <T>(kept: Kept<T>): string => JSON.stringify(kept, replacer);

/** The kept game in `saved`, or null when it isn't one this app can read, or was kept under another version of its game. */
export const decodeKept = (saved: string | null, kind: KeptKind): Kept<unknown> | null => {
  if (saved === null) return null;
  try {
    const parsed: unknown = JSON.parse(saved, reviver);
    if (typeof parsed !== "object" || parsed === null) return null;
    const { format, kind: savedKind, version = null, owner, savedAt, state, rescued } = parsed as Record<string, unknown>;
    if (typeof format !== "number" || format < 1 || format > keptFormat(kind) || savedKind !== kind) return null;
    if (version !== keptVersion(kind)) return null;
    if (owner !== null && typeof owner !== "string") return null;
    if (typeof savedAt !== "number" || !Number.isFinite(savedAt)) return null;
    if (state === undefined || state === null) return null;
    return { format, kind, version: keptVersion(kind), owner, savedAt, state, ...(rescued === true ? { rescued } : {}) };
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
 *
 * `strict`: null in the kept state fits only where the fresh one has null,
 * for a shape written out with every part that can be empty as null (the
 * party games' and Café Games' sittings), so a part that can't be is there.
 */
export const fitsShape = (kept: unknown, fresh: unknown, { strict = false }: { strict?: boolean } = {}): boolean => {
  if (fresh === null || fresh === undefined) return true;
  if (kept === null) return !strict;
  if (Array.isArray(fresh)) return Array.isArray(kept);
  if (typeof fresh !== "object") return typeof kept === typeof fresh;
  if (typeof kept !== "object" || Array.isArray(kept)) return false;
  const freshFields = fresh as Record<string, unknown>;
  const keptFields = kept as Record<string, unknown>;
  return Object.keys(freshFields).every(
    (key) => freshFields[key] === undefined || (key in keptFields && fitsShape(keptFields[key], freshFields[key], { strict }))
  );
};

/** Where a kept game is played, to open it again on a cold start. */
export const keptRoute = (kind: KeptKind): string =>
  kind === "world-cafe"
    ? "/world"
    : kind === "cafe"
      ? "/games/cafe"
      : kind === "guess"
        ? "/games/guess"
        : kind === "spot-on"
          ? "/games/spot-on"
          : `/games/${kind}`;

/** Where the app starts when it isn't opened by a link. */
const START_PATHS = new Set(["/", "/home"]);

/**
 * Whether the app opened where it always starts (ReopenKeptGame opens the
 * kept game then), and not by a link to the home screen (`/?tab=review&focus=…`,
 * from a notification): that link's screen is what the player asked for.
 */
export const plainStart = (pathname: string, params: Readonly<Record<string, unknown>>): boolean =>
  START_PATHS.has(pathname) && Object.keys(params).length === 0;

/** Which save of which game: what a cold start notes it has opened once. */
export const saveId = (kept: Pick<Kept<unknown>, "kind" | "savedAt">): string => `${kept.kind} ${kept.savedAt}`;

/**
 * The game to open again on a cold start: the one kept last, if it was kept
 * lately (a World café game: while the server still has it), and not the very save the last cold start opened (`reopened`): a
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
    if (now - one.savedAt > reopenWithin(one.kind) || one.savedAt > now + 60_000) continue;
    if (!newest || one.savedAt > newest.savedAt) newest = one;
  }
  return newest && saveId(newest) !== reopened ? newest : null;
};

/**
 * Whether a game closed by a screen that threw is kept, as it last drew (the
 * state of the last render that went through: one that threw never got
 * there). Not when it was itself carried on from a game kept that way and
 * hasn't been kept anew since: then it could be what throws, and keeping it
 * would open the error screen every time the game is.
 */
export const keptAfterFailure = (hasState: boolean, keptWasRescued: boolean): boolean => hasState && !keptWasRescued;

/**
 * Whether an arcade run kept by `owner` is for the player now on the phone:
 * their own, or one played signed out (as a Doubles board, the first person
 * to sign in and open the game carries it on). Signed in with no connection
 * to say who, it's whoever's.
 */
export const runIsFor = (owner: string | null, player: string | null | "unknown"): boolean =>
  owner === null || player === "unknown" || owner === player;

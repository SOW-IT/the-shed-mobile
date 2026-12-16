// What holds back the restart that installs a downloaded update. A form being
// filled in or a sign-in holds it for as long as it's open. A game holds it
// too, but a game is kept on the phone (keptGame.ts), so after the app has
// sat in the background a long while (AWAY_LONG_MS) the update goes ahead and
// the game carries on after it.

/** Away from the app this long, an open game no longer holds back an update. */
export const AWAY_LONG_MS = 30 * 60_000;

let holds = 0;
let gameHolds = 0;
const freeListeners = new Set<() => void>();
/** Each open game's save: false when it couldn't be written. */
const savers = new Set<() => boolean>();

/**
 * Whether something holds back a restart now. `awayLong`: the app is coming
 * back from a long time in the background, so a game's hold gives way.
 */
export const restartHeld = ({ awayLong = false }: { awayLong?: boolean } = {}): boolean =>
  holds > 0 || (gameHolds > 0 && !awayLong);

/** Whether a game is open: an update waiting for it says so in the game (UpdateWaitingNote). */
export const gameHoldsRestart = (): boolean => gameHolds > 0;

/**
 * Tells the listeners nothing holds the restart now, once the code that let
 * go has finished. A game screen closing lets go of its hold in one cleanup
 * and lets go of its save in another, after it: told at once, the restart
 * would save the game it's leaving (saveBeforeRestart) and open it again.
 */
const tellFree = () => {
  if (holds === 0 && gameHolds === 0) [...freeListeners].forEach((listener) => listener());
};

export function holdRestart({ game = false }: { game?: boolean } = {}): () => void {
  if (game) gameHolds += 1;
  else holds += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (game) gameHolds -= 1;
    else holds -= 1;
    if (holds === 0 && gameHolds === 0) queueMicrotask(tellFree);
  };
}

export async function withRestartHeld<T>(task: () => Promise<T>): Promise<T> {
  const release = holdRestart();
  try {
    return await task();
  } finally {
    release();
  }
}

export function onRestartFree(listener: () => void): () => void {
  freeListeners.add(listener);
  return () => {
    freeListeners.delete(listener);
  };
}

/** Called, synchronously, just before the app restarts: an open game saves itself, and says whether it could. */
export function onBeforeRestart(save: () => boolean): () => void {
  savers.add(save);
  return () => {
    savers.delete(save);
  };
}

let restarting = false;

/**
 * Whether the app is restarting now. Tearing the app down can close every
 * screen on its way out, and a game closing then hasn't been left: it keeps
 * what it saved, to carry on after the restart.
 */
export const restartStarted = (): boolean => restarting;

/**
 * Saves every open game, just before a restart. False when one couldn't be
 * saved: a restart the player didn't ask for then waits (otaUpdateButton).
 */
export const saveBeforeRestart = (): boolean => {
  restarting = true;
  let saved = true;
  [...savers].forEach((save) => {
    try {
      if (!save()) saved = false;
    } catch {
      // One game failing to save doesn't stop another saving.
      saved = false;
    }
  });
  return saved;
};

/** How soon after a screen throws its closing counts as the error screen's doing, not the player's. */
const FAILED_CLOSE_MS = 1000;
let failedAt = Number.NEGATIVE_INFINITY;

/** A screen threw while drawing, and the error screen takes the app's place (ErrorBoundary). */
export const screenFailed = (now = Date.now()): void => {
  failedAt = now;
};

/** Whether a screen closing now was closed by one that threw, not left by the player. */
export const closedByFailure = (now = Date.now()): boolean => now >= failedAt && now - failedAt < FAILED_CLOSE_MS;

/** The restart didn't happen after all (the reload failed): closing a game is leaving it again. */
export const restartFailed = (): void => {
  restarting = false;
};

/**
 * Back from a long time away, the update is usually found and downloaded
 * only after the app is in front again: one that's ready this soon after
 * coming back goes ahead as if it had been waiting.
 */
export const BACK_FROM_AWAY_MS = 2 * 60_000;

/** Whether an update ready now comes soon enough after a long time away (`backAt`: when the app came back from it). */
export const justBackFromAway = (backAt: number | null, now: number): boolean =>
  backAt !== null && now >= backAt && now - backAt <= BACK_FROM_AWAY_MS;

/** Whether the app was away long enough for a game's hold to give way. */
export const wasAwayLong = (backgroundAt: number | null, now: number): boolean =>
  backgroundAt !== null && now - backgroundAt >= AWAY_LONG_MS;

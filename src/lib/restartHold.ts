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
const savers = new Set<() => void>();

/**
 * Whether something holds back a restart now. `awayLong`: the app is coming
 * back from a long time in the background, so a game's hold gives way.
 */
export const restartHeld = ({ awayLong = false }: { awayLong?: boolean } = {}): boolean =>
  holds > 0 || (gameHolds > 0 && !awayLong);

/** Whether a game is open: an update waiting for it says so in the game (UpdateWaitingNote). */
export const gameHoldsRestart = (): boolean => gameHolds > 0;

export function holdRestart({ game = false }: { game?: boolean } = {}): () => void {
  if (game) gameHolds += 1;
  else holds += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (game) gameHolds -= 1;
    else holds -= 1;
    if (holds === 0 && gameHolds === 0) [...freeListeners].forEach((listener) => listener());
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

/** Called, synchronously, just before the app restarts: an open game saves itself. */
export function onBeforeRestart(save: () => void): () => void {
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

export const saveBeforeRestart = (): void => {
  restarting = true;
  [...savers].forEach((save) => {
    try {
      save();
    } catch {
      // One game failing to save doesn't stop another, or the update.
    }
  });
};

/** The restart didn't happen after all (the reload failed): closing a game is leaving it again. */
export const restartFailed = (): void => {
  restarting = false;
};

/** Whether the app was away long enough for a game's hold to give way. */
export const wasAwayLong = (backgroundAt: number | null, now: number): boolean =>
  backgroundAt !== null && now - backgroundAt >= AWAY_LONG_MS;

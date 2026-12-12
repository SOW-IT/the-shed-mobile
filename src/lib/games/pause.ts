// When a run is paused, and why.

/** `away`: the app stopped being in front. Otherwise the player tried to leave. Kept while the dialog closes, so its words don't change. */
type Pause = { on: boolean; away: boolean };

export const NOT_PAUSED: Pause = { on: false, away: false };

/**
 * The pause after a look at where the app is. A run in progress pauses as
 * soon as the app isn't in front (iOS keeps a game's frames coming under
 * Control Center and the app switcher, so it played on unseen) and stays
 * paused on coming back, until the player carries on. A run already paused
 * keeps the reason it has.
 */
export const pauseWhenAway = (pause: Pause, { inFront, playing }: { inFront: boolean; playing: boolean }): Pause =>
  inFront || !playing || pause.on ? pause : { on: true, away: true };

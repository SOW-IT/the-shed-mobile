// Stands a check's fighter on a Plains gate until it is taken through, for the Metro checks (plains-metro, plains-metro-2).
//
// The room takes a fighter after 1.5 s on the pad, and starts that wait only for one that walked on itself: a rat's
// bump off the pad ends it, and a bump back on doesn't start it again (standOnPortal in shared/plains.ts). Walking on
// once and waiting for the next map's name failed plains-metro-2 on five branches on 22 and 23 Dec 2026.

/** Nearer than this is on the pad, well inside its reach (0.8, PORTAL_REACH in shared/plains.ts). */
const ON_PAD = 0.45;
/** On the pad this many looks running with no wait begun: a bump put the fighter there. */
const LOOKS_BEFORE_STEP_OFF = 4;

/**
 * True once `arrived()`; false when the fighter falls or `withinMs` runs out.
 *
 * - `look()`: `{ me: { x, z, dead }, gate, waiting }`. `gate` is undefined once the map has no such gate (the next map
 *   is up), and `waiting` is whether the room is counting the fighter's wait.
 * - `walkOn(gate)`, `stepOff(gate)`, `pause()`: walk to the pad, step off it, and let the room run on a moment.
 * - `onWait()`: called while the wait runs, until it returns true (the doors closing, pictured).
 */
export const standThroughGate = async ({ look, arrived, walkOn, stepOff, pause, onWait = async () => true, withinMs, clock = Date.now }) => {
  const until = clock() + withinMs;
  let shown = false;
  let still = 0;
  while (clock() < until) {
    if (await arrived()) return true;
    const { me, gate, waiting } = await look();
    if (me?.dead) return false;
    if (!me || !gate) {
      await pause();
    } else if (waiting) {
      still = 0;
      if (!shown) shown = await onWait();
      else await pause();
    } else if (Math.hypot(gate.x - me.x, gate.z - me.z) > ON_PAD) {
      still = 0;
      await walkOn(gate);
    } else if (++still < LOOKS_BEFORE_STEP_OFF) {
      await pause();
    } else {
      still = 0;
      await stepOff(gate);
    }
  }
  return arrived();
};

/**
 * Whether a fighter waiting for a train should walk back to the middle of its line. The page draws its own fighter a
 * little off where the room has it, so one drawn just on the lane's edge can be off it in the room, and the train
 * misses: plains-metro's two failures on 22 and 23 Dec 2026 both stood at the edge (z 1.5), with no hit.
 */
export const strayedFromLine = (track, at) => {
  const [low, high, across] = track.along === "x" ? [track.minZ, track.maxZ, at.z] : [track.minX, track.maxX, at.x];
  return Math.abs(across - (low + high) / 2) > (high - low) / 4;
};

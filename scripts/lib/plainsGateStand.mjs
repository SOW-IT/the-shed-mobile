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
 * - `onWait()`: called while the wait runs, until it returns true (the doors closing, pictured). "again" asks for a
 *   fresh wait: the fighter steps off and walks back on.
 * - `name`, `log`: each try after the first is printed with why it was needed, and the end says how many it took, so a
 *   gate that has started to need more shows in the check's log though the check passes.
 */
export const standThroughGate = async ({ name, look, arrived, walkOn, stepOff, pause, onWait = async () => true, withinMs, clock = Date.now, log = console.log }) => {
  const from = clock();
  const until = from + withinMs;
  let shown = false;
  let still = 0;
  let tries = 0;
  let waited = false;
  let why = "";
  const say = (what) => log(`gate to ${name}: ${what}, ${((clock() - from) / 1000).toFixed(1)} s in`);
  const end = (taken, how) => {
    say(`${how} on try ${tries}`);
    return taken;
  };
  while (clock() < until) {
    if (await arrived()) return end(true, "taken");
    const { me, gate, waiting } = await look();
    if (me?.dead) return end(false, "felled");
    // Standing on the pad already is a first try too.
    if (me && gate && Math.hypot(gate.x - me.x, gate.z - me.z) <= ON_PAD) tries ||= 1;
    if (!me || !gate) {
      await pause();
    } else if (waiting) {
      still = 0;
      waited = true;
      const saw = shown || (await onWait());
      if (saw === "again") {
        why = "its wait started over";
        await stepOff(gate);
      } else if (shown) await pause();
      else shown = saw;
    } else if (Math.hypot(gate.x - me.x, gate.z - me.z) > ON_PAD) {
      still = 0;
      tries++;
      if (tries > 1) say(`try ${tries}, ${why || (waited ? "off the pad with its wait begun" : "not on the pad after walking to it")}`);
      why = "";
      waited = false;
      await walkOn(gate);
    } else if (++still < LOOKS_BEFORE_STEP_OFF) {
      await pause();
    } else {
      still = 0;
      why = "on the pad but the room began no wait";
      await stepOff(gate);
    }
  }
  return (await arrived()) ? end(true, "taken") : end(false, "out of time");
};

/**
 * How far open a train's doors are drawn, 1 open to 0 shut, from the boxes of the two (`TrainDoors`): the gap between
 * them over the doorway's width. The element itself is there from the first moment they move, so it proves little.
 */
export const doorsOpen = (doorway, [left, right]) => Math.max(0, right.left - left.right) / doorway.width;

/**
 * Whether a fighter waiting for a train should walk back to the middle of its line. The page draws its own fighter a
 * little off where the room has it, so one drawn just on the lane's edge can be off it in the room, and the train
 * misses: plains-metro's two failures on 22 and 23 Dec 2026 both stood at the edge (z 1.5), with no hit.
 */
export const strayedFromLine = (track, at) => {
  const [low, high, across] = track.along === "x" ? [track.minZ, track.maxZ, at.z] : [track.minX, track.maxX, at.x];
  return Math.abs(across - (low + high) / 2) > (high - low) / 4;
};

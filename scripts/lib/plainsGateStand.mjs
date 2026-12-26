// Stands a check's fighter on a Plains gate until it is taken through, for the Metro checks (plains-metro, plains-metro-2).
//
// The room takes a fighter after 1.5 s on the pad, and starts that wait only for one that walked on itself: a rat's
// bump off the pad ends it, and a bump back on doesn't start it again (standOnPortal in shared/plains.ts). Walking on
// once and waiting for the next map's name failed plains-metro-2 on five branches on 22 and 23 Dec 2026.

/** Nearer than this is on the pad, well inside its reach. */
const ON_PAD = 0.45;
/** The pad's reach (PORTAL_REACH in shared/plains.ts): further than this is off it. */
const PAD_REACH = 0.8;
/** On the pad this long by the room's clock, the room should have begun the wait. */
const NO_WAIT_MS = 1_000;
/** A wait that starts this long after the last, with no hit between, means the last ran out (PORTAL_STAND_MS, 1500). */
const RAN_OUT_MS = 1_350;
/** The page leaves the map on the message that ends the wait. Still there this long after, the gate didn't take it. */
const LEAVES_WITHIN_MS = 1_000;
/**
 * A wait that ended after running its length is the room taking the fighter: it clears the wait in the same message. The
 * page saves and fades before the next map is up, still drawing the old one, so it gets this long before that counts as
 * a knock. A knock ends a wait sooner: its hit starts the wait over, and the push has the fighter off the pad well within
 * a second.
 */
const NEXT_MAP_MS = 5_000;

/** Which map `seen` (a check's trace) was drawn on, by where its gates lead: for a walk to stop once the map changes. */
export const mapOf = ({ ground }) => ground?.gates.map((g) => g.to).join();

/**
 * True once `arrived()` within `withinMs`. False when the fighter falls, the time runs out, or the gate itself fails: a
 * fighter that walked on and wasn't hit gets no wait, or stands a whole wait out and isn't taken.
 *
 * Only something that happened to the fighter allows another try: a hit (every push comes with one), being off the pad,
 * or a walk that never reached it. Each try after the first and each step off the pad is printed with its reason.
 *
 * - `look()`: `{ me: { x, z, dead }, gate, map, since, now, hits }`. `gate` is undefined once the map has no such gate (the
 *   next map is up), `since` is when the room began the fighter's wait (null for none), `now` is the room's clock, and
 *   `hits` counts the hits it has taken.
 * - `walkOn(gate, map)`: walks to the pad, false if it never got there or the map is no longer `map` (`mapOf`), the one
 *   `gate` was seen on. `stepOff(gate)`: one step away from it, repeated until
 *   the fighter is off. `pause()`: lets the room run on a moment.
 * - `onWait()`, if given: called while a wait runs, until it returns true (the doors closing, pictured). It has to be true
 *   of the wait that takes the fighter. A hit starts the wait over, and the page may leave the doors open for that one, so
 *   the fighter steps off for a fresh wait and `onWait` runs again. With no `onWait`, it stands the new wait out.
 */
export const standThroughGate = async ({ name, look, arrived, walkOn, stepOff, pause, onWait, withinMs, clock = Date.now, log = console.log }) => {
  const from = clock();
  const until = from + withinMs;
  /** Whether `onWait` has been true of the wait running now. */
  let shown = !onWait;
  let tries = 0;
  let stepsOff = 0;
  let why = "";
  let reached = false;
  /** The hits taken when it last set off for the pad; null when this didn't walk it there. */
  let hitsAtWalk = null;
  /** When it was first seen on the pad with no wait. */
  let idleFrom = null;
  /**
   * The wait running: when it began (or was started over), and the hits taken by then. `since`: the room's own start as
   * last seen, and `ranFrom` when the wait now running truly began by it, however late a hit was seen. `hit`: whether
   * one landed in it.
   */
  let wait = null;
  /** When a wait began that followed one which ran out. */
  let ranOut = null;
  /** When a wait that ran its length was first seen over. */
  let overFrom = null;

  const say = (what) => log(`gate to ${name}: ${what}, ${((clock() - from) / 1000).toFixed(1)} s in`);
  const end = (taken, how) => {
    say(`${how} on try ${tries}${stepsOff > 0 ? ` (stepped off ${stepsOff})` : ""}`);
    return taken;
  };
  const offBy = ({ me, gate }) => Math.hypot(gate.x - me.x, gate.z - me.z);
  const stepClear = async (reason) => {
    stepsOff++;
    why = reason;
    say(`stepping off the pad, ${reason}`);
    for (let at = await look(); clock() < until && at.me && !at.me.dead && at.gate && (at.since !== null || offBy(at) <= PAD_REACH); at = await look()) await stepOff(at.gate);
  };

  while (clock() < until) {
    if (await arrived()) {
      if (clock() >= until) break;
      return shown ? end(true, "taken") : end(false, "taken on a wait `onWait` wasn't true of,");
    }
    const seen = await look();
    const { me, gate, since, now, hits } = seen;
    if (me?.dead) return end(false, "felled");
    if (!me || !gate) {
      await pause();
      continue;
    }
    if (since !== null) {
      tries ||= 1;
      idleFrom = null;
      overFrom = null;
      wait ??= { began: since, hits, since, ranFrom: since, hit: false };
      const restarted = since !== wait.since;
      if (restarted) Object.assign(wait, { since, ranFrom: since });
      if (hits !== wait.hits) {
        // Counted from now: the frame with the hit can come just before the one with the wait's new start.
        wait = { began: now, hits, since, ranFrom: restarted ? since : now, hit: true };
        ranOut = null;
        if (onWait) {
          shown = false;
          await stepClear("hit during its wait");
          // Ended by that step, not by the room.
          wait = null;
          continue;
        }
      }
      if (since - wait.began >= RAN_OUT_MS) ranOut ??= since;
      if (ranOut !== null && now - ranOut >= LEAVES_WITHIN_MS) return end(false, "stood a whole wait out and wasn't taken");
      if (shown) await pause();
      else shown = await onWait();
      continue;
    }
    if (wait !== null && hits === wait.hits) {
      if (now - wait.ranFrom >= RAN_OUT_MS) overFrom ??= now;
      if (overFrom !== null && now - overFrom < NEXT_MAP_MS) {
        await pause();
        continue;
      }
    }
    const off = offBy(seen);
    const hit = hits !== hitsAtWalk;
    if (off > PAD_REACH || (off > ON_PAD && (hit || !reached))) {
      const knocked = wait !== null && !wait.hit && hits === wait.hits ? "off the pad with no hit" : "knocked off the pad";
      if (++tries > 1) say(`try ${tries}, ${why || (reached ? knocked : "it never reached the pad")}, ${off.toFixed(2)} from the gate`);
      why = "";
      idleFrom = null;
      wait = null;
      ranOut = null;
      overFrom = null;
      shown = !onWait;
      hitsAtWalk = hits;
      reached = await walkOn(gate, seen.map);
      continue;
    }
    // Standing on the pad already is a first try too.
    tries ||= 1;
    idleFrom ??= now;
    if (now - idleFrom < NO_WAIT_MS) await pause();
    else if (hit) {
      idleFrom = null;
      await stepClear(hitsAtWalk === null ? "on it from the start with no wait begun" : "hit, and on it with no wait begun");
    } else return end(false, "walked onto the pad, wasn't hit, and the room began no wait");
  }
  return end(false, "out of time");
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

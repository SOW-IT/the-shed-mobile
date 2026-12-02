// Steering by tilting the phone: from the accelerometer's reading of gravity
// to how hard you're steering, -1 (all the way left) to 1 (all the way right).
// The games that use it (Hop, Garden Dash) are held upright while tilt
// steers, on an iPad too (useUpright), so the screen's left and right are
// always the phone's own x axis.

/** One accelerometer reading, in g, in the phone's own axes (x to its right). */
type Gravity = { x: number; y: number; z: number };

/**
 * A reading turned the way iOS gives it, pointing toward the ground (upright,
 * y is -1). Android gives the opposite (upright, y is +1), and expo-sensors
 * passes it on as it is, so its signs are flipped.
 */
export const towardGround = (reading: Gravity, os: string): Gravity =>
  os === "android" ? { x: -reading.x, y: -reading.y, z: -reading.z } : reading;

/**
 * Which way round the screen is, by where the phone's top points as the
 * player looks at it. Hop and Dash are held upright (useUpright), so they
 * read "portrait"; the sideways ones are here so a landscape game can steer
 * by tilt with the same zero.
 */
export type ScreenTurn = "portrait" | "top-left" | "top-right";

/** The screen's right, as the player sees it, in the phone's own axes. */
const SCREEN_RIGHT: Record<ScreenTurn, (g: Gravity) => number> = {
  portrait: (g) => g.x,
  "top-left": (g) => -g.y,
  "top-right": (g) => g.y,
};

/**
 * How far the phone leans to the side, in degrees from true level, right
 * side down positive (the right as the player sees the screen). Zero is
 * always level with the ground: upright and facing you with no lean is 0°,
 * however the phone was held when the run began. It reads gravity's share
 * along the screen's left-to-right line, so tipping the phone back toward
 * you, or holding it low, changes nothing: only the sideways lean counts.
 * Lying flat on a table, or held overhead, there's no lean to read and it
 * comes out level, the middle, with no jumping from side to side.
 *
 * Null when there's no gravity to read (free fall, a bad sample): the
 * caller keeps the last good lean.
 */
export const rollOf = (gravity: Gravity, turn: ScreenTurn = "portrait"): number | null => {
  const size = Math.hypot(gravity.x, gravity.y, gravity.z);
  if (!(size >= 0.2)) return null;
  const across = SCREEN_RIGHT[turn](gravity) / size;
  return (Math.asin(Math.max(-1, Math.min(1, across))) * 180) / Math.PI;
};

type TiltFeel = {
  /** Degrees either side of level that steer nothing, so holding still holds still. */
  dead: number;
  /** Degrees past level that steer at full strength; more is capped there. */
  full: number;
};

// The sensitivity: change these two numbers to tune tilt. Daniel, 2 Dec 2026:
// "a lot more sensitive so i don't have to tilt much to have full speed".
// They were 20° and 22° to full speed, with 3° and 4° dead zones.
// Then, trying 7° in Hop on build 44 (2 Dec, 6:20am): "now hop is too
// sensitive", so Hop went to 12°, and then (6:24am) "make the dead zone 3deg"
// and (6:40am) "make full speed on hop 10 deg instead".

/** Hop: a slight lean steers, and 10° is as fast as holding a side. */
export const HOP_TILT: TiltFeel = { dead: 3, full: 10 };
/**
 * Dash: tilt is where you are across the path, not a speed. True level is
 * the middle, this many degrees either way is the path's far
 * edge, and in between is a straight line, with no dead zone. Daniel, 2 Dec
 * 2026: "like a spectrum (like temple run)", "make dash tilt more
 * sensitive": 5°; then, 1:26pm, "make the tilt less sensitive than
 * current": 8°, the orchestrator's pick, as he named no number.
 */
export const CHASE_TILT_EDGE = 8;

/**
 * Where the tilt holds you across the path, -1 (the far left edge) to 1 (the
 * far right), in proportion to the lean from true level, capped at the
 * edges. No reading yet (null) holds the middle.
 */
export const positionOf = (roll: number | null, edge = CHASE_TILT_EDGE): number =>
  roll === null || !Number.isFinite(roll) ? 0 : Math.max(-1, Math.min(1, roll / edge));

/**
 * How hard the tilt steers, -1 to 1: nothing inside the dead zone, then in
 * proportion to the lean past it, capped at full. The lean is from true
 * level (Daniel, 2 Dec 2026: "don't start the tilt where you start with but
 * where it is global 0deg for the phone"); until then each run took the
 * phone's angle as it started as its level. No reading yet (null) steers
 * nothing.
 */
export const steerOf = (roll: number | null, { dead, full }: TiltFeel): number => {
  if (roll === null || !Number.isFinite(roll)) return 0;
  const past = Math.abs(roll) - dead;
  if (past <= 0) return 0;
  return Math.sign(roll) * Math.min(1, past / (full - dead));
};

/**
 * Eases a noisy reading toward the latest one: a hand's shake and a swipe's
 * bump are smoothed out, a deliberate tilt comes through within a few tenths
 * of a second. `seconds` is how long the reading takes to move most of the way.
 */
export const smooth = (previous: number, next: number, dt: number, seconds = 0.08): number => {
  if (!(dt > 0)) return previous;
  const keep = Math.exp(-dt / seconds);
  return previous * keep + next * (1 - keep);
};

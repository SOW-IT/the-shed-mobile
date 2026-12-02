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
 * How far the phone is rolled to the side, in degrees, right edge down
 * positive. It reads gravity's share along the phone's x axis, so it's the
 * same whether the phone is held up in front of you, tipped back, or lying
 * nearly flat: only the sideways roll counts.
 */
export const rollOf = ({ x, y, z }: Gravity): number => {
  const size = Math.hypot(x, y, z);
  if (size < 0.2) return 0;
  return (Math.asin(Math.max(-1, Math.min(1, x / size))) * 180) / Math.PI;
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
 * Dash: tilt is where you are across the path, not a speed. Level (as the
 * run started) is the middle, this many degrees either way is the path's far
 * edge, and in between is a straight line, with no dead zone. Daniel, 2 Dec
 * 2026: "like a spectrum (like temple run)", "make dash tilt more
 * sensitive": 5°; then, 1:26pm, "make the tilt less sensitive than
 * current": 8°, the orchestrator's pick, as he named no number.
 */
export const CHASE_TILT_EDGE = 8;

/**
 * Where the tilt holds you across the path, -1 (the far left edge) to 1 (the
 * far right), in proportion to the tilt from level, capped at the edges.
 */
export const positionOf = (roll: number, level: number, edge = CHASE_TILT_EDGE): number =>
  Math.max(-1, Math.min(1, (roll - level) / edge));

/**
 * How hard the tilt steers, -1 to 1: nothing inside the dead zone, then in
 * proportion to the tilt past it, capped at full. `level` is the roll when
 * the run started, so the phone can be held at any angle.
 */
export const steerOf = (roll: number, level: number, { dead, full }: TiltFeel): number => {
  const tilt = roll - level;
  const past = Math.abs(tilt) - dead;
  if (past <= 0) return 0;
  return Math.sign(tilt) * Math.min(1, past / (full - dead));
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

/**
 * This frame's steering, and the level to keep. Nothing steers until the
 * sensor's first reading comes in, and a run with no level yet (started
 * before that reading) takes that first reading as its level.
 */
export const tiltNow = (roll: number | null, level: number | null, feel: TiltFeel) =>
  roll === null ? { steer: 0, level } : level === null ? { steer: 0, level: roll } : { steer: steerOf(roll, level, feel), level };

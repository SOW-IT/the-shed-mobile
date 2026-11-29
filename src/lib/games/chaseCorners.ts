// Garden Dash's corner rule, in one place: what a sideways swipe means near
// a corner, and what a turn made in good time earns. The run (chase.ts) asks
// here and does what it's told, so a different rule is a change to this file.
//
// The rule: the path before each corner is marked as a turn zone. In the
// zone, the first swipe a way the path goes is the turn, made when you reach
// the corner; every other swipe changes lanes, there and everywhere else.
// Nothing stands in a zone, so there is never a lane to change to in a hurry
// there. Swiped in the last stretch of the zone, the turn is clean: points
// and a burst of speed. Where the path also goes straight on, no swipe goes
// straight on. Where it doesn't, you run across the corner's paving, where a
// swipe still turns you, late, with a stumble, and then into the hedge.

type SidewaysSwipe =
  /** Take the corner when you reach it. */
  | "turn"
  /** Take it now, late, with a stumble. */
  | "late"
  /** Move a lane. */
  | "lane"
  /** Nothing: you're past the corner and it doesn't go that way. */
  | "none";

export const readSideways = (at: {
  /** In the corner's marked zone, or past it. */
  inZone: boolean;
  /** Past the corner's middle, on its paving. */
  past: boolean;
  /** The corner goes the way swiped. */
  open: boolean;
  /** A turn has already been swiped for this corner. */
  queued: boolean;
}): SidewaysSwipe => {
  if (at.past) return at.open && !at.queued ? "late" : "none";
  if (at.inZone && at.open && !at.queued) return "turn";
  return "lane";
};

/**
 * A clean turn: swiped in the last stretch of the zone, close to the corner.
 * It earns points and a short burst of speed. Earlier in the zone the swipe
 * just turns. The stretch is this many seconds' run at the speed there (plus
 * a little), so it's as long to hit at top speed as at the start.
 */
export const CLEAN_TURN = { points: 10, seconds: 0.5, extra: 1, boost: 0.06, boostSeconds: 1.2 } as const;

/** How long the clean stretch before a corner is, reached at a speed. */
export const cleanWindow = (speed: number) => speed * CLEAN_TURN.seconds + CLEAN_TURN.extra;

/** How a turn swiped `toCorner` units before the corner counts. */
export const turnQuality = (toCorner: number, clean: number): "clean" | "plain" => (toCorner <= clean ? "clean" : "plain");

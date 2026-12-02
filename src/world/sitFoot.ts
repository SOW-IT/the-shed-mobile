import { bodyScale, type Look } from "../../shared/world";

const ON_BENCH_ABOVE_SEAT = 0.1;
const ON_GROUND_SINK = 0.08;
/** Where a seated body's lap is, as a share of its height: trousers end there. */
export const LAP_HEIGHT = 0.24;

/** How far a seated body is raised (or sunk, on the ground) from where it would stand. */
export const sitRise = (seatHeight: number | undefined, look: Look) =>
  seatHeight === undefined
    ? 0
    : (seatHeight > 0 ? seatHeight - ON_BENCH_ABOVE_SEAT : -ON_GROUND_SINK) + LAP_HEIGHT * (1 - bodyScale(look).height);

/**
 * Where one seated foot sits on screen relative to the character's ground point.
 * Facing straight ahead (`side = 0`), bench feet hang forward below the seat;
 * turned sideways (e.g. a library armchair or side log), they shift out to the
 * side at seat height and stagger in depth instead of dangling down over the
 * armrest.
 */
export const seatedFoot = ({
  foot,
  s,
  up,
  sit,
  facing,
  side,
  e,
}: {
  foot: { x: number; y: number };
  s: number;
  up: number;
  sit: number;
  facing: number;
  side: number;
  e: -1 | 1;
}) => {
  if (sit <= 0) {
    return { x: foot.x + (0.18 * e + side * 0.34) * s, y: foot.y - 0.06 * up + facing * 0.2 * s };
  }
  const sideSq = side * side;
  return {
    x: foot.x + (0.13 * e * Math.abs(facing) + side * (0.3 + 0.24 * sideSq)) * s,
    y: foot.y - Math.max(0.08, sit - 0.12 + 0.18 * sideSq) * up + (facing * (1 - sideSq) * 0.17 - 0.055 * e * side) * s,
  };
};

/** How thick a seated thigh is, in world units: its underside rests on the seat. */
export const THIGH = 0.2;
/** The seat's top above its height: a chair's seat is a board 0.05 thick, centred there. */
const SEAT_TOP = 0.025;
/** How far forward of the hips the knee is. */
const KNEE_REACH = 0.36;
/** How much of the thigh's reach towards the camera drops it down the screen. */
const FORESHORTEN = 0.5;

/**
 * One leg of someone seated side on at a table (the garden table's side
 * chairs, turned partly towards the camera): a thigh from the hip, lying on
 * the seat, forward to the knee, then a shin to the foot `seatedFoot` places,
 * under the table top. At the hip the thigh's underside is on the seat's top,
 * so the sitter rests on the seat rather than over it. `facing` and `side`
 * are the heading's cosine and sine; `e` staggers the two legs in depth as
 * the feet are. In pixels, like `seatedFoot`.
 */
export const seatedLeg = ({ foot, s, up, sit, facing, side, e }: { foot: { x: number; y: number }; s: number; up: number; sit: number; facing: number; side: number; e: -1 | 1 }) => {
  const stagger = -0.055 * e * side * s;
  const hip = { x: foot.x, y: foot.y - (sit + SEAT_TOP + THIGH / 2) * up + stagger };
  return {
    hip,
    knee: { x: hip.x + side * KNEE_REACH * s, y: hip.y + facing * KNEE_REACH * FORESHORTEN * s },
    foot: seatedFoot({ foot, s, up, sit, facing, side, e }),
    width: THIGH * up,
  };
};

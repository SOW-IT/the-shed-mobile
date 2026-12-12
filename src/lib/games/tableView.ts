// How a finger moves the 3D café table (table3d.ts): one drags it round and
// tilts it, two zoom in and slide it about, and only a touch that did
// neither is a tap. Plain arithmetic, run on the UI thread as the finger
// moves, so nothing waits for React.

import { QUARTER_TURN, REST_TILT, REST_YAW, squareAt, tableFor, turned, type Table } from "./table3d";

/** Where the table is seen from. `panX` and `panY` slide it, in points; `zoom` is 1 when it just fits. */
export type Eye = { yaw: number; tilt: number; zoom: number; panX: number; panY: number };
/** The board's own measurements: see `tableFor`. */
export type Frame = { n: number; width: number; tallest: number };
type Point = { x: number; y: number };

export const REST_EYE: Eye = { yaw: REST_YAW, tilt: REST_TILT, zoom: 1, panX: 0, panY: 0 };

/** Lower, a tall piece hides the one behind it; higher, a tall and a short one look alike. */
export const TILTS = { min: (45 * Math.PI) / 180, max: (68 * Math.PI) / 180 };
export const MAX_ZOOM = 2.5;
/** How far a finger may wander, in points, and still be a tap. */
export const TAP_SLOP = 8;
/** How far up or down a drag goes before it tilts the board, so a drag across only turns it. */
const TILT_SLOP = 16;
const TILT_PER_POINT = 0.0035;
/** A drag across this much of the width turns the board one radian: about what keeps its near edge under the finger. */
const RADIAN_OF_WIDTH = 0.42;

const clamp = (value: number, min: number, max: number) => {
  "worklet";
  return Math.min(max, Math.max(min, value));
};

const tableOf = (frame: Frame, eye: Eye): Table => {
  "worklet";
  return tableFor(frame.n, frame.width, eye.yaw, frame.tallest, eye.tilt);
};

/** Slid no further than the board's own edges. */
const kept = (frame: Frame, eye: Eye): Eye => {
  "worklet";
  const { width, height } = tableOf(frame, eye);
  const [x, y] = [((eye.zoom - 1) * width) / 2, ((eye.zoom - 1) * height) / 2];
  return { ...eye, panX: clamp(eye.panX, -x, x), panY: clamp(eye.panY, -y, y) };
};

/** The square under a point of the view, looking through the pieces (`squareAt`), or null off the board. */
export const squareUnder = (frame: Frame, eye: Eye, x: number, y: number): number | null => {
  "worklet";
  const table = tableOf(frame, eye);
  return squareAt(table, table.cx + (x - table.cx - eye.panX) / eye.zoom, table.cy + (y - table.cy - eye.panY) / eye.zoom);
};

/** Turned and tilted to these angles, keeping what was in the middle of the view there. */
export const aimedAt = (frame: Frame, eye: Eye, yaw: number, tilt: number): Eye => {
  "worklet";
  const [was, now] = [tableOf(frame, eye), tableFor(frame.n, frame.width, yaw, frame.tallest, tilt)];
  const middle = turned(yaw - eye.yaw, -eye.panX / (eye.zoom * was.cell), -eye.panY / (eye.zoom * was.cell * was.squash));
  return kept(frame, { yaw, tilt, zoom: eye.zoom, panX: -middle.x * eye.zoom * now.cell, panY: -middle.y * eye.zoom * now.cell * now.squash });
};

/** Zoomed by `times`, with what was under `from` now under `to`. */
export const zoomedAt = (frame: Frame, eye: Eye, times: number, from: Point, to: Point): Eye => {
  "worklet";
  const { cx, cy } = tableOf(frame, eye);
  const zoom = clamp(eye.zoom * times, 1, MAX_ZOOM);
  const by = zoom / eye.zoom;
  return kept(frame, { ...eye, zoom, panX: to.x - cx - (from.x - cx - eye.panX) * by, panY: to.y - cy - (from.y - cy - eye.panY) * by });
};

/** The next straight-on view to the left (-1) or right (1). One the board is all but at is skipped. */
export const nextQuarter = (yaw: number, way: -1 | 1) => {
  "worklet";
  const at = (yaw - REST_YAW) / QUARTER_TURN;
  return REST_YAW + (way === 1 ? Math.floor(at + 0.12) + 1 : Math.ceil(at - 0.12) - 1) * QUARTER_TURN;
};

/** Whether the board is just as a game opens it, or a whole number of quarters round from there. */
export const isStraight = ({ yaw, tilt, zoom }: Eye) => {
  const at = (yaw - REST_YAW) / QUARTER_TURN;
  return zoom < 1.01 && Math.abs(tilt - REST_TILT) < 0.01 && Math.abs(at - Math.round(at)) < 0.01;
};

/** The nearest way round to a straight view. */
export const straightened = (eye: Eye): Eye => {
  "worklet";
  return { ...REST_EYE, yaw: REST_YAW + Math.round((eye.yaw - REST_YAW) / QUARTER_TURN) * QUARTER_TURN };
};

export type Touch = { id: number; x: number; y: number };
/**
 * What the fingers on the board are doing. A `tap` so far hasn't moved. One
 * finger that moves is a `turn`, and two a `pinch`; after a pinch the last
 * finger left does nothing (`spent`), so lifting them one by one moves
 * nothing and places nothing. `eye` is the view when the finger came down.
 */
export type Grip = { doing: "tap" | "turn" | "pinch" | "spent"; touches: Touch[]; start: Point; eye: Eye; near: 1 | -1 };

export const gripped = (frame: Frame, eye: Eye, grip: Grip | null, touches: Touch[]): Grip => {
  "worklet";
  const [first] = touches;
  if (grip !== null || touches.length > 1) return { doing: touches.length > 1 ? "pinch" : "spent", touches: touches.slice(0, 2), start: first, eye, near: 1 };
  // Held by its far half, the board goes the other way round for the same drag, so it follows the finger there too.
  const { cy, cell } = tableOf(frame, eye);
  return { doing: "tap", touches: [first], start: first, eye, near: first.y - cy - eye.panY < -cell * eye.zoom * 0.5 ? -1 : 1 };
};

/** The grip and the view after the fingers move. */
export const dragged = (frame: Frame, eye: Eye, grip: Grip, touches: Touch[]): { grip: Grip; eye: Eye } => {
  "worklet";
  const now = grip.touches.map((was) => touches.find((touch) => touch.id === was.id) ?? was);
  if (grip.doing === "pinch") {
    const [[a, b], [c, d]] = [grip.touches, now];
    const apart = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
    const middle = (p: Point, q: Point) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
    return { grip: { ...grip, touches: now }, eye: zoomedAt(frame, eye, Math.hypot(c.x - d.x, c.y - d.y) / apart, middle(a, b), middle(c, d)) };
  }
  if (grip.doing === "spent") return { grip, eye };
  const [dx, dy] = [now[0].x - grip.start.x, now[0].y - grip.start.y];
  if (grip.doing === "tap") {
    // The turn starts from where the finger is by now, so the board doesn't jump to it.
    const still = Math.hypot(dx, dy) <= TAP_SLOP;
    return { grip: still ? grip : { ...grip, doing: "turn", start: now[0], touches: now, eye }, eye };
  }
  const down = Math.sign(dy) * Math.max(0, Math.abs(dy) - TILT_SLOP);
  const yaw = grip.eye.yaw - (grip.near * dx) / (RADIAN_OF_WIDTH * frame.width * grip.eye.zoom);
  const tilt = clamp(grip.eye.tilt + grip.near * down * TILT_PER_POINT, TILTS.min, TILTS.max);
  return { grip: { ...grip, touches: now }, eye: aimedAt(frame, grip.eye, yaw, tilt) };
};

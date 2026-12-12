// The 3D café table's geometry: a square board seen from above and in front,
// turned by `yaw`, with solid pieces standing on it. No game's rules are in
// here. The projection is parallel (nothing shrinks with distance), so the
// same square is as easy to tap at the back as at the front, and a tap maps
// back to a square with plain arithmetic. Most of it runs on the UI thread,
// frame by frame under a finger (tableView.ts has the finger's side of it).
//
// Lengths are in squares: x runs right and y toward the viewer from the
// middle of the board, z up from its surface. Screen positions are in points
// from the view's top left corner.

/** How high the camera looks down from at rest, in radians: 0 is level with the table, a quarter turn straight above. */
export const REST_TILT = (56 * Math.PI) / 180;
/** At rest, how much a length lying on the table, away from the viewer, shortens. */
export const SQUASH = Math.sin(REST_TILT);
/** At rest, how much of an upright length shows. */
export const RISE = Math.cos(REST_TILT);

/** The wooden edge around the squares, and the board's thickness. */
export const RIM = 0.16;
export const SLAB = 0.24;

/** A little turned, so a square piece shows two of its sides. */
export const REST_YAW = (-12 * Math.PI) / 180;
export const QUARTER_TURN = Math.PI / 2;

/** Where a shadow's tip falls for each unit of height: to the right, and toward the viewer. */
export const SHADOW = { x: 0.42, y: 0.2 };
/** Which way the light comes from, along the table: the left, and a little behind. */
const LIGHT = { x: -0.94, y: -0.34 };

type Point = { x: number; y: number };

export type Table = {
  /** Squares along each side. */
  n: number;
  yaw: number;
  /** `SQUASH` and `RISE` as the board is tilted now. */
  squash: number;
  rise: number;
  /** Points to a square, now and when the board is at rest (part way through a turn it's smaller). */
  cell: number;
  rest: number;
  width: number;
  height: number;
  /** Where the middle of the board's surface is drawn. */
  cx: number;
  cy: number;
};

const reach = (yaw: number) => {
  "worklet";
  return Math.abs(Math.cos(yaw)) + Math.abs(Math.sin(yaw));
};

/**
 * A board of `n` squares a side that fits `width` however it's turned and
 * tilted: it draws smaller when it has to, and the view keeps its height.
 * `tallest` is the height of the tallest thing that will stand on it.
 */
export const tableFor = (n: number, width: number, yaw: number, tallest: number, tilt = REST_TILT): Table => {
  "worklet";
  const across = n + RIM * 2;
  const rest = width / (across * reach(REST_YAW));
  // What shows above the board's back edge (a piece on the back row), the board itself, and its front edge, in squares.
  const above = (rise: number, squash: number) => Math.max(0, tallest * rise - RIM * squash);
  const height = (above(RISE, SQUASH) + across * reach(REST_YAW) * SQUASH + SLAB * RISE) * rest;
  const [squash, rise] = [Math.sin(tilt), Math.cos(tilt)];
  const flat = across * reach(yaw) * squash;
  const tall = above(rise, squash) + flat + SLAB * rise;
  const cell = Math.min(width / (across * reach(yaw)), height / tall);
  return { n, yaw, squash, rise, cell, rest, width, height, cx: width / 2, cy: (height - tall * cell) / 2 + (above(rise, squash) + flat / 2) * cell };
};

/** A point of the table's surface, turned with the board: still in squares, but seen from where the viewer stands. */
export const turned = (yaw: number, x: number, y: number): Point => {
  "worklet";
  return { x: x * Math.cos(yaw) - y * Math.sin(yaw), y: x * Math.sin(yaw) + y * Math.cos(yaw) };
};

export const project = (table: Table, x: number, y: number, z = 0): Point => {
  "worklet";
  const at = turned(table.yaw, x, y);
  return { x: table.cx + at.x * table.cell, y: table.cy + at.y * table.squash * table.cell - z * table.rise * table.cell };
};

/** The middle of a square (counted along each row from the back left), in squares. */
export const squareCentre = (n: number, square: number): Point => ({ x: (square % n) - (n - 1) / 2, y: Math.floor(square / n) - (n - 1) / 2 });

/**
 * The square under a finger, or null off the board. It goes by the board's
 * surface and looks straight through the pieces, so a tall piece never takes
 * the tap meant for the empty square behind it. The rim counts as the square
 * beside it.
 */
export const squareAt = (table: Table, sx: number, sy: number): number | null => {
  "worklet";
  const { n, yaw, cell } = table;
  const at = turned(-yaw, (sx - table.cx) / cell, (sy - table.cy) / (cell * table.squash));
  const half = n / 2;
  if (Math.abs(at.x) > half + RIM || Math.abs(at.y) > half + RIM) return null;
  const slot = (along: number) => Math.min(n - 1, Math.max(0, Math.floor(along + half)));
  return slot(at.y) * n + slot(at.x);
};

/**
 * Which quarter of a turn the board is in, from 0 to 3. Pieces that stay in
 * their own squares hide each other in the same order all through a quarter,
 * so they're put in order once for each.
 */
export const quarterOf = (yaw: number) => {
  "worklet";
  return ((Math.floor(yaw / QUARTER_TURN) % 4) + 4) % 4;
};

/** How near the viewer a spot is in a quarter: draw the smaller first. A stack's pieces share a spot, so height breaks the tie. */
export const nearness = (quarter: number, x: number, y: number, z = 0) => turned((quarter + 0.5) * QUARTER_TURN, x, y).y + z * 0.001;

/** A piece's shape, in squares. A round one uses only `w`, its width. */
export type Solid = {
  shape: "round" | "square";
  w: number;
  /** A square one's depth, when it isn't as deep as it's wide (a wall). */
  d?: number;
  h: number;
  /** A hole sunk in its top. */
  hollow?: boolean;
  /** What it's made of: the two woods differ in brightness, not just colour, and so do the two stones, in the players' colours. `board` is the table's own. */
  wood: "light" | "dark" | "clay" | "slate" | "board";
  /** Turned on its own square by this much. */
  turn?: number;
};

/** A square piece's four sides: which way each faces, how far out it stands and how wide it is, in squares. */
export const sidesOf = (solid: Solid) => {
  const w = solid.w / 2;
  const d = (solid.d ?? solid.w) / 2;
  return [
    { id: "front", nx: 0, ny: 1, out: d, length: w * 2 },
    { id: "right", nx: 1, ny: 0, out: w, length: d * 2 },
    { id: "back", nx: 0, ny: -1, out: d, length: w * 2 },
    { id: "left", nx: -1, ny: 0, out: w, length: d * 2 },
  ] as const;
};

/**
 * How one of those sides looks on a piece turned by `angle`: where its
 * middle is from the piece's own, in squares; how much of its width shows (1
 * facing the viewer, 0 edge on or facing away); the slope its foot is drawn
 * at; and its light, from -1, facing away from it, to 1, facing it.
 */
export const sideSeen = ({ nx, ny, out }: { nx: number; ny: number; out: number }, angle: number, squash: number) => {
  "worklet";
  const normal = turned(angle, nx, ny);
  return { x: normal.x * out, y: normal.y * out, facing: normal.y < 0.02 ? 0 : normal.y, slope: Math.atan2(-normal.x * squash, normal.y), light: normal.x * LIGHT.x + normal.y * LIGHT.y };
};

/** How far the floor of a hole `deep` squares down slides toward the viewer, in the plane of a top turned by `angle`. */
export const floorSlide = (deep: number, angle: number, tilt = REST_TILT): Point => {
  "worklet";
  return turned(-angle, 0, deep / Math.tan(tilt));
};

/** Where the shadow of a piece's top falls from its foot, on a table turned by `angle` (0 for how the viewer sees it). */
export const shadowTip = (solid: Pick<Solid, "h">, angle: number): Point => {
  "worklet";
  return turned(-angle, SHADOW.x * solid.h, SHADOW.y * solid.h);
};

/** `t` of the way from one `#rrggbb` colour to another. (The World's palette has the same, but loads with the garden.) */
export const mixHex = (from: string, to: string, t: number) => {
  "worklet";
  const step = (at: number) => {
    const [a, b] = [from, to].map((hex) => parseInt(hex.slice(at, at + 2), 16));
    return Math.round(a + (b - a) * t).toString(16).padStart(2, "0");
  };
  return `#${step(1)}${step(3)}${step(5)}`;
};

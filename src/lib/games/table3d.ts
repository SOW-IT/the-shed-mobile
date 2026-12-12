// The 3D café table's geometry: a square board seen from above and in front,
// turned by `yaw`, with solid pieces standing on it. No game's rules are in
// here. The projection is parallel (nothing shrinks with distance), so the
// same square is as easy to tap at the back as at the front, and a tap maps
// back to a square with plain arithmetic.
//
// Lengths are in squares: x runs right and y toward the viewer from the
// middle of the board, z up from its surface. Screen positions are in points
// from the view's top left corner.

/** How high the camera looks down from, in radians. */
const ELEVATION = (56 * Math.PI) / 180;
/** How much a length lying on the table, away from the viewer, shortens. */
export const SQUASH = Math.sin(ELEVATION);
/** How much of an upright length shows. */
export const RISE = Math.cos(ELEVATION);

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
  /** Points to a square, now and when the board is at rest (part way through a turn it's smaller). */
  cell: number;
  rest: number;
  width: number;
  height: number;
  /** Where the middle of the board's surface is drawn. */
  cx: number;
  cy: number;
};

const reach = (yaw: number) => Math.abs(Math.cos(yaw)) + Math.abs(Math.sin(yaw));

/**
 * A board of `n` squares a side that fills `width` however it's turned: it
 * draws smaller part way through a turn, and the view keeps its height.
 * `tallest` is the height of the tallest thing that will stand on it.
 */
export const tableFor = (n: number, width: number, yaw: number, tallest: number): Table => {
  const across = n + RIM * 2;
  const cell = width / (across * reach(yaw));
  const rest = width / (across * reach(REST_YAW));
  const flat = width * SQUASH;
  // A piece on the back row stands above the board's back edge.
  const above = Math.max(0, tallest * RISE - RIM * SQUASH) * rest;
  return { n, yaw, cell, rest, width, height: above + flat + SLAB * RISE * rest, cx: width / 2, cy: above + flat / 2 };
};

/** A point of the table's surface, turned with the board: still in squares, but seen from where the viewer stands. */
const turned = (yaw: number, x: number, y: number): Point => ({
  x: x * Math.cos(yaw) - y * Math.sin(yaw),
  y: x * Math.sin(yaw) + y * Math.cos(yaw),
});

export const project = (table: Table, x: number, y: number, z = 0): Point => {
  const at = turned(table.yaw, x, y);
  return { x: table.cx + at.x * table.cell, y: table.cy + at.y * SQUASH * table.cell - z * RISE * table.cell };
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
  const { n, yaw, cell } = table;
  const at = turned(-yaw, (sx - table.cx) / cell, (sy - table.cy) / (cell * SQUASH));
  const half = n / 2;
  if (Math.abs(at.x) > half + RIM || Math.abs(at.y) > half + RIM) return null;
  const slot = (along: number) => Math.min(n - 1, Math.max(0, Math.floor(along + half)));
  return slot(at.y) * n + slot(at.x);
};

/** How near the viewer a spot is: draw the smaller first. A stack's pieces share a spot, so height breaks the tie. */
export const nearness = (yaw: number, x: number, y: number, z = 0) => turned(yaw, x, y).y + z * 0.001;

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

type Side = {
  id: "front" | "back" | "left" | "right";
  /** The side's width on the piece, and where its middle is drawn from the piece's own middle, in squares. */
  length: number;
  x: number;
  y: number;
  /** How much of the width shows (1 facing the viewer, 0 edge on), and the slope its foot is drawn at. */
  facing: number;
  slope: number;
  /** From -1, facing away from the light, to 1, facing it. */
  light: number;
};

/** The sides of a square piece the viewer can see: one, or two when it's turned. */
export const sidesSeen = (solid: Solid, yaw: number): Side[] => {
  const angle = yaw + (solid.turn ?? 0);
  const w = solid.w / 2;
  const d = (solid.d ?? solid.w) / 2;
  const sides = [
    { id: "front", nx: 0, ny: 1, out: d, length: w * 2 },
    { id: "right", nx: 1, ny: 0, out: w, length: d * 2 },
    { id: "back", nx: 0, ny: -1, out: d, length: w * 2 },
    { id: "left", nx: -1, ny: 0, out: w, length: d * 2 },
  ] as const;
  return sides.flatMap(({ id, nx, ny, out, length }) => {
    const normal = turned(angle, nx, ny);
    if (normal.y < 0.02) return [];
    return [{ id, length, x: normal.x * out, y: normal.y * out, facing: normal.y, slope: Math.atan2(-normal.x * SQUASH, normal.y), light: normal.x * LIGHT.x + normal.y * LIGHT.y }];
  });
};

/** How far the floor of a hole `deep` squares down slides toward the viewer, in the plane of a top turned by `angle`. */
export const floorSlide = (deep: number, angle: number): Point => turned(-angle, 0, (deep * RISE) / SQUASH);

/** Where the shadow of a piece's top falls from its foot, on a table turned by `angle` (0 for how the viewer sees it). */
export const shadowTip = (solid: Solid, angle: number): Point => turned(-angle, SHADOW.x * solid.h, SHADOW.y * solid.h);

/** `t` of the way from one `#rrggbb` colour to another. (The World's palette has the same, but loads with the garden.) */
export const mixHex = (from: string, to: string, t: number) => {
  const step = (at: number) => {
    const [a, b] = [from, to].map((hex) => parseInt(hex.slice(at, at + 2), 16));
    return Math.round(a + (b - a) * t).toString(16).padStart(2, "0");
  };
  return `#${step(1)}${step(3)}${step(5)}`;
};

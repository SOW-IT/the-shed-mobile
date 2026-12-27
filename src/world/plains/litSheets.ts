import type { ImageStyle } from "react-native";

export type Side = "left" | "right";
type Cell = { pose: "standing" | "flying" | "dying"; side: Side };

/** Every picture of a lit monster's body, in the order its sheet holds them. `side`: the side of it the map's sun is on. One that never flies has the first three. */
export const BODY_CELLS: readonly Cell[] = [
  { pose: "standing", side: "left" },
  { pose: "standing", side: "right" },
  { pose: "dying", side: "left" },
  { pose: "flying", side: "left" },
  { pose: "flying", side: "right" },
];
/** The white shapes of where a light on each side falls. One that never flies has the first two. */
export const EDGE_CELLS: readonly Cell[] = BODY_CELLS.filter(({ pose }) => pose !== "dying");

export const cellsFor = (cells: readonly Cell[], flies: boolean) => cells.filter(({ pose }) => flies || pose !== "flying");

/** The gap between two cells, as a share of a cell. Each cell's edge is drawn on into it, so none shows its neighbour. */
export const CELL_GAP = 1 / 8;
const STEP = 1 + CELL_GAP;

/** Where a sheet lies in a box the size of one cell, which has to cut off the rest, for that cell to fill it. */
const placed = (cells: readonly Cell[], flies: boolean) => {
  const held = cellsFor(cells, flies);
  const wide = STEP * held.length - CELL_GAP;
  return held.map((cell, n) => ({ ...cell, style: { position: "absolute", left: 0, top: 0, width: `${100 * wide}%`, height: "100%", transform: [{ translateX: `${(-100 * STEP * n) / wide}%` }] } satisfies ImageStyle }));
};
const SHEETS = { body: { still: placed(BODY_CELLS, false), winged: placed(BODY_CELLS, true) }, edge: { still: placed(EDGE_CELLS, false), winged: placed(EDGE_CELLS, true) } };

/** The style that shows one cell of a monster's sheet. One with no picture in the air is drawn there as it stands. */
export const sheetStyle = (sheet: keyof typeof SHEETS, flies: boolean, { pose, side }: Cell): ImageStyle => {
  const cells = SHEETS[sheet][flies ? "winged" : "still"];
  const cell = cells.find((one) => one.pose === pose && (pose === "dying" || one.side === side)) ?? cells.find((one) => one.side === side);
  return (cell ?? cells[0]).style;
};

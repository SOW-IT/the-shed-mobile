import type { ImageStyle } from "react-native";
import type { MoodTint } from "./moodLight";

export type Side = "left" | "right";
type Cell = { pose: "standing" | "flying" | "dying"; side: Side };

export const BODY_CELLS: readonly Cell[] = [
  { pose: "standing", side: "left" },
  { pose: "standing", side: "right" },
  { pose: "dying", side: "left" },
  { pose: "flying", side: "left" },
  { pose: "flying", side: "right" },
];
export const EDGE_CELLS: readonly Cell[] = BODY_CELLS.filter(({ pose }) => pose !== "dying");

export const cellsFor = (cells: readonly Cell[], flies: boolean) => cells.filter(({ pose }) => flies || pose !== "flying");

export const CELL_GAP = 1 / 8;
const STEP = 1 + CELL_GAP;

const placed = (cells: readonly Cell[], flies: boolean) => {
  const held = cellsFor(cells, flies);
  const wide = STEP * held.length - CELL_GAP;
  return held.map((cell, n) => ({ ...cell, style: { position: "absolute", left: 0, top: 0, width: `${100 * wide}%`, height: "100%", transform: [{ translateX: `${(-100 * STEP * n) / wide}%` }] } satisfies ImageStyle }));
};
const SHEETS = { body: { still: placed(BODY_CELLS, false), winged: placed(BODY_CELLS, true) }, edge: { still: placed(EDGE_CELLS, false), winged: placed(EDGE_CELLS, true) } };

export const sheetStyle = (sheet: keyof typeof SHEETS, flies: boolean, { pose, side }: Cell): ImageStyle => {
  const cells = SHEETS[sheet][flies ? "winged" : "still"];
  const cell = cells.find((one) => one.pose === pose && (pose === "dying" || one.side === side)) ?? cells.find((one) => one.side === side);
  return (cell ?? cells[0]).style;
};

export const GLOW_CELLS: readonly MoodTint[] = ["ember", "arcane", "holy", "frost", "heal"];
export const GLOW_SIZE = 192;

const glowPlace = (tint: MoodTint) => ({ position: "absolute", left: 0, top: 0, width: GLOW_SIZE * GLOW_CELLS.length, height: GLOW_SIZE, transform: [{ translateX: -GLOW_SIZE * GLOW_CELLS.indexOf(tint) }] }) satisfies ImageStyle;
export const GLOW_STYLES: Record<MoodTint, ImageStyle> = { ember: glowPlace("ember"), arcane: glowPlace("arcane"), holy: glowPlace("holy"), frost: glowPlace("frost"), heal: glowPlace("heal") };

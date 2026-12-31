import type { ImageSourcePropType, ImageStyle } from "react-native";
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

export const cellsFor = (cells: readonly Cell[], flies: boolean) => cells.filter(({ pose }) => flies || pose !== "flying");

export const CELL_GAP = 1 / 8;
const STEP = 1 + CELL_GAP;

const placed = (cells: readonly Cell[], flies: boolean) => {
  const held = cellsFor(cells, flies);
  const wide = STEP * held.length - CELL_GAP;
  return held.map((cell, n) => ({ ...cell, style: { position: "absolute", left: 0, top: 0, width: `${100 * wide}%`, height: "100%", transform: [{ translateX: `${(-100 * STEP * n) / wide}%` }] } satisfies ImageStyle }));
};
const SHEET = { still: placed(BODY_CELLS, false), winged: placed(BODY_CELLS, true) };

export const sheetStyle = (flies: boolean, { pose, side }: Cell): ImageStyle => {
  const cells = SHEET[flies ? "winged" : "still"];
  const cell = cells.find((one) => one.pose === pose && (pose === "dying" || one.side === side)) ?? cells.find((one) => one.side === side);
  return (cell ?? cells[0]).style;
};

export const GLOW_CELLS: readonly MoodTint[] = ["ember", "arcane", "holy", "frost", "heal"];
export const GLOW_SIZE = 192;

const glowPlace = (tint: MoodTint) => ({ position: "absolute", left: 0, top: 0, width: GLOW_SIZE * GLOW_CELLS.length, height: GLOW_SIZE, transform: [{ translateX: -GLOW_SIZE * GLOW_CELLS.indexOf(tint) }] }) satisfies ImageStyle;
export const GLOW_STYLES: Record<MoodTint, ImageStyle> = { ember: glowPlace("ember"), arcane: glowPlace("arcane"), holy: glowPlace("holy"), frost: glowPlace("frost"), heal: glowPlace("heal") };

export type Part = "standing" | "dying" | "spoil";
type Box = { x: number; y: number; w: number; h: number };
export const PACKED: { width: number; height: number; parts: Record<Part, Box> } = {
  width: 736,
  height: 256,
  parts: { standing: { x: 0, y: 0, w: 256, h: 256 }, dying: { x: 288, y: 0, w: 256, h: 256 }, spoil: { x: 576, y: 0, w: 160, h: 139 } },
};
const partPlace = (part: Part) => {
  const { x, y, w, h } = PACKED.parts[part];
  return { position: "absolute", left: 0, top: 0, width: `${(100 * PACKED.width) / w}%`, height: `${(100 * PACKED.height) / h}%`, transform: [{ translateX: `${(-100 * x) / PACKED.width}%` }, { translateY: `${(-100 * y) / PACKED.height}%` }] } satisfies ImageStyle;
};
export const PART_STYLES: Record<Part, ImageStyle> = { standing: partPlace("standing"), dying: partPlace("dying"), spoil: partPlace("spoil") };
export const partMask = (part: Part) => {
  const { x, y, w, h } = PACKED.parts[part];
  const at = (from: number, size: number, whole: number) => (whole === size ? 0 : (100 * from) / (whole - size));
  return `${at(x, w, PACKED.width)}% ${at(y, h, PACKED.height)}% / ${(100 * PACKED.width) / w}% ${(100 * PACKED.height) / h}% no-repeat`;
};

export type PackedCell = { sheet: ImageSourcePropType; part: Part; of: string };
export type Picture = ImageSourcePropType | PackedCell;
export const isCell = (picture: Picture): picture is PackedCell => typeof picture === "object" && picture !== null && "part" in picture;

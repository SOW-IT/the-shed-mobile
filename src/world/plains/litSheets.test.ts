import { describe, expect, it, test } from "vitest";
import { BODY_CELLS, CELL_GAP, cellsFor, EDGE_CELLS, sheetStyle, type Side } from "./litSheets";

const SHEETS = { body: BODY_CELLS, edge: EDGE_CELLS };
const SIDES: Side[] = ["left", "right"];
const share = (value: unknown) => Number(String(value).replace("%", "")) / 100;

/** The part of a sheet a style shows in its box, in cells and the gaps between them. */
const shownBy = (sheet: keyof typeof SHEETS, flies: boolean, style: ReturnType<typeof sheetStyle>) => {
  const cells = cellsFor(SHEETS[sheet], flies);
  const width = share(style.width);
  expect(width).toBeCloseTo(cells.length + (cells.length - 1) * CELL_GAP, 9);
  const [{ translateX }] = style.transform as [{ translateX: string }];
  const at = (-share(translateX) * width) / (1 + CELL_GAP);
  expect(at).toBeCloseTo(Math.round(at), 9);
  return cells[Math.round(at)];
};

describe("a lit monster's sheet", () => {
  const poses = [false, true].flatMap((flies) => (flies ? (["standing", "flying"] as const) : (["standing"] as const)).flatMap((pose) => SIDES.map((side) => ({ flies, pose, side }))));

  test.each(poses)("shows it $pose with the light on its $side (can fly: $flies)", ({ flies, pose, side }) => {
    for (const sheet of ["body", "edge"] as const) expect(shownBy(sheet, flies, sheetStyle(sheet, flies, { pose, side }))).toEqual({ pose, side });
  });

  test.each([false, true])("shows it falling whichever way it faced (can fly: %s)", (flies) => {
    for (const side of SIDES) expect(shownBy("body", flies, sheetStyle("body", flies, { pose: "dying", side })).pose).toBe("dying");
  });

  it("keeps a light on the side it falls on as a monster dies", () => {
    for (const side of SIDES) expect(shownBy("edge", false, sheetStyle("edge", false, { pose: "dying", side }))).toEqual({ pose: "standing", side });
  });

  it("shows one with no picture in the air as it stands", () => {
    for (const side of SIDES) expect(shownBy("body", false, sheetStyle("body", false, { pose: "flying", side }))).toEqual({ pose: "standing", side });
  });

  it("gives the same style each time, so a monster that hasn't turned is left alone", () => {
    expect(sheetStyle("body", true, { pose: "flying", side: "left" })).toBe(sheetStyle("body", true, { pose: "flying", side: "left" }));
  });
});

import { describe, expect, it, test } from "vitest";
import { BODY_CELLS, CELL_GAP, cellsFor, sheetStyle, type Side } from "./litSheets";

const SIDES: Side[] = ["left", "right"];
const share = (value: unknown) => Number(String(value).replace("%", "")) / 100;

const shownBy = (flies: boolean, style: ReturnType<typeof sheetStyle>) => {
  const cells = cellsFor(BODY_CELLS, flies);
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
    expect(shownBy(flies, sheetStyle(flies, { pose, side }))).toEqual({ pose, side });
  });

  test.each([false, true])("shows it falling whichever way it faced (can fly: %s)", (flies) => {
    for (const side of SIDES) expect(shownBy(flies, sheetStyle(flies, { pose: "dying", side })).pose).toBe("dying");
  });

  it("shows one with no picture in the air as it stands", () => {
    for (const side of SIDES) expect(shownBy(false, sheetStyle(false, { pose: "flying", side }))).toEqual({ pose: "standing", side });
  });

  it("gives the same style each time, so a monster that hasn't turned is left alone", () => {
    expect(sheetStyle(true, { pose: "flying", side: "left" })).toBe(sheetStyle(true, { pose: "flying", side: "left" }));
  });
});

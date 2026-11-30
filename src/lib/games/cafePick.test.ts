import { describe, expect, test } from "vitest";
import { DOTS_BOXES, dropRow, newBoard } from "../../../shared/cafeGames";
import { columnAt, crossOf, dotsLayout, fiveLayout, fivePointAt, fourLayout, layoutFor, lineEnds, mancalaLayout, mancalaPitAt, mancalaSpot, memoryCardAt, memoryLayout, moveAt, nearestLine, reversiLayout, reversiSquareAt, ticTacToeCellAt, sowingMs, sowStepMs, ticTacToeLayout, TRAY_BORDER } from "./cafePick";

const SIZE = 360;
const H_LINES = (DOTS_BOXES + 1) * DOTS_BOXES;

describe("four in a row", () => {
  const layout = fourLayout(SIZE);
  const inner = TRAY_BORDER + layout.pad;
  const xOf = (col: number) => inner + col * layout.cell + layout.cell / 2;

  test("the column under the finger, wherever it is up or down the board", () => {
    expect(layout).toMatchObject({ cell: 46, width: 7, height: 6 });
    expect(columnAt(layout, xOf(3), 20)).toBe(3);
    expect(columnAt(layout, xOf(3), inner + 5 * layout.cell)).toBe(3);
    expect(columnAt(layout, xOf(6), 40)).toBe(6);
  });

  test("the rim's padding counts as the nearest column, past the tray counts as off the board", () => {
    expect(columnAt(layout, 2, 40)).toBe(0);
    expect(columnAt(layout, inner * 2 + 7 * layout.cell - 1, 40)).toBe(6);
    expect(columnAt(layout, -1, 40)).toBeNull();
    expect(columnAt(layout, xOf(2), inner * 2 + 6 * layout.cell + 1)).toBeNull();
    expect(columnAt(layout, xOf(2), -3)).toBeNull();
  });

  test("the piece lands on the lowest empty row, and a full column takes nothing", () => {
    const board = newBoard("fourInARow");
    const shape = layoutFor("fourInARow", SIZE);
    expect(moveAt(shape, board, xOf(4), 30)).toBe(4);
    expect(dropRow(board.cells, 4)).toBe(5);
    const cells = [...board.cells];
    for (let row = 0; row < 6; row++) cells[row * 7 + 4] = row % 2 ? 1 : 2;
    cells[5 * 7 + 2] = 1;
    expect(dropRow(cells, 2)).toBe(4);
    expect(moveAt(shape, { cells }, xOf(4), 30)).toBeNull();
    expect(moveAt(shape, { cells }, xOf(2), 30)).toBe(2);
  });
});

describe("tic-tac-toe", () => {
  const layout = ticTacToeLayout(SIZE);
  const inner = TRAY_BORDER + layout.pad;
  const at = (slot: number) => inner + slot * layout.pitch + layout.cell / 2;

  test("the square under the finger, with each gap split between its neighbours", () => {
    expect(ticTacToeCellAt(layout, at(1), at(1))).toBe(4);
    expect(ticTacToeCellAt(layout, at(2), at(0))).toBe(2);
    expect(ticTacToeCellAt(layout, inner + layout.cell + layout.gap / 2 - 1, at(0))).toBe(0);
    expect(ticTacToeCellAt(layout, inner + layout.cell + layout.gap / 2 + 1, at(0))).toBe(1);
    expect(ticTacToeCellAt(layout, at(0), -1)).toBeNull();
  });

  test("a taken square takes nothing", () => {
    const shape = layoutFor("ticTacToe", SIZE);
    const cells = newBoard("ticTacToe").cells.map((_, i) => (i === 4 ? 1 : 0));
    expect(moveAt(shape, { cells }, at(1), at(1))).toBeNull();
    expect(moveAt(shape, { cells }, at(0), at(1))).toBe(3);
  });
});

describe("five in a row", () => {
  const layout = fiveLayout(SIZE);
  const inner = TRAY_BORDER + layout.pad;
  const at = (slot: number) => inner + slot * layout.cell + layout.cell / 2;

  test("the point under the finger, and the row and column through it", () => {
    expect(layout).toMatchObject({ n: 13, cell: 25, span: 325 });
    const index = fivePointAt(layout, at(9), at(6));
    expect(index).toBe(6 * 13 + 9);
    expect(crossOf(index!, 13)).toEqual({ row: 6, col: 9 });
    expect(crossOf(0, 13)).toEqual({ row: 0, col: 0 });
    expect(crossOf(168, 13)).toEqual({ row: 12, col: 12 });
  });

  test("the rim snaps to the edge points; past the tray, or on a stone, takes nothing", () => {
    expect(fivePointAt(layout, 1, 1)).toBe(0);
    expect(fivePointAt(layout, inner * 2 + layout.span, inner * 2 + layout.span)).toBe(168);
    expect(fivePointAt(layout, inner * 2 + layout.span + 1, at(3))).toBeNull();
    const shape = layoutFor("fiveInARow", SIZE);
    const cells = newBoard("fiveInARow").cells.map((_, i) => (i === 84 ? 2 : 0));
    expect(moveAt(shape, { cells }, at(6), at(6))).toBeNull();
    expect(moveAt(shape, { cells }, at(7), at(6))).toBe(85);
  });
});

describe("dots and boxes", () => {
  const layout = dotsLayout(SIZE);
  const local = (x: number, y: number) => [x + TRAY_BORDER, y + TRAY_BORDER] as const;
  const dot = (n: number) => layout.pad + n * layout.step;

  test("the stick nearest the finger, across or down", () => {
    expect(layout).toMatchObject({ step: 62, span: 300 });
    expect(nearestLine(layout, ...local(dot(0) + 30, dot(0) + 4))).toBe(0);
    expect(nearestLine(layout, ...local(dot(0) + 4, dot(0) + 30))).toBe(H_LINES);
    expect(nearestLine(layout, ...local(dot(2) + 31, dot(3) - 6))).toBe(3 * DOTS_BOXES + 2);
    expect(nearestLine(layout, ...local(dot(4) + 3, dot(1) + 20))).toBe(H_LINES + 1 * (DOTS_BOXES + 1) + 4);
  });

  test("near a corner peg, the stick it's closest along wins", () => {
    expect(nearestLine(layout, ...local(dot(1) + 12, dot(1) + 2))).toBe(1 * DOTS_BOXES + 1);
    expect(nearestLine(layout, ...local(dot(1) + 2, dot(1) + 12))).toBe(H_LINES + 1 * (DOTS_BOXES + 1) + 1);
  });

  test("stick ends run peg to peg", () => {
    expect(lineEnds(layout, 0)).toEqual({ from: { x: dot(0), y: dot(0) }, to: { x: dot(1), y: dot(0) } });
    expect(lineEnds(layout, H_LINES)).toEqual({ from: { x: dot(0), y: dot(0) }, to: { x: dot(0), y: dot(1) } });
  });

  test("a drawn stick or a point past the tray takes nothing", () => {
    const shape = layoutFor("dotsAndBoxes", SIZE);
    const cells = newBoard("dotsAndBoxes").cells.map((_, i) => (i === 0 ? 1 : 0));
    expect(moveAt(shape, { cells }, ...local(dot(0) + 30, dot(0) + 2))).toBeNull();
    expect(moveAt(shape, { cells }, ...local(dot(0) + 30, dot(1) - 2))).toBe(DOTS_BOXES);
    expect(nearestLine(layout, -1, 40)).toBeNull();
    expect(nearestLine(layout, 40, layout.span + TRAY_BORDER * 2 + 1)).toBeNull();
  });
});

describe("letting go", () => {
  test("letting go off the board places nothing, in every game", () => {
    for (const kind of ["fourInARow", "ticTacToe", "dotsAndBoxes", "fiveInARow"] as const) {
      const shape = layoutFor(kind, SIZE);
      const board = newBoard(kind);
      expect(moveAt(shape, board, -4, 60)).toBeNull();
      expect(moveAt(shape, board, 60, -4)).toBeNull();
      expect(moveAt(shape, board, SIZE + 40, 60)).toBeNull();
      expect(moveAt(shape, board, 60, SIZE + 40)).toBeNull();
      expect(moveAt(shape, board, 60, 60)).not.toBeNull();
    }
  });
});

describe("reversi", () => {
  const layout = reversiLayout(SIZE);
  const inner = TRAY_BORDER + layout.pad;
  const at = (slot: number) => inner + slot * layout.cell + layout.cell / 2;

  test("finds the square under the finger, and only takes a legal one", () => {
    expect(reversiSquareAt(layout, at(3), at(2))).toBe(19);
    expect(reversiSquareAt(layout, -1, at(2))).toBeNull();
    const shape = layoutFor("reversi", SIZE);
    const board = newBoard("reversi");
    expect(moveAt(shape, board, at(3), at(2))).toBe(19);
    expect(moveAt(shape, board, at(0), at(0))).toBeNull();
    expect(moveAt(shape, board, at(3), at(3))).toBeNull();
    expect(moveAt(shape, { ...board, turn: "b" }, at(3), at(2))).toBeNull();
    expect(moveAt(shape, { ...board, turn: "b" }, at(4), at(2))).toBe(20);
  });

  test("fits a phone: eight squares across an iPhone SE's board", () => {
    const small = reversiLayout(240);
    expect(small.cell * small.n + small.pad * 2 + TRAY_BORDER * 2).toBeLessThanOrEqual(240);
    expect(small.disc).toBeGreaterThan(20);
  });
});

describe("mancala", () => {
  const layout = mancalaLayout(SIZE);
  const inner = TRAY_BORDER + layout.pad;
  const middle = (index: number, on = layout) => {
    const spot = mancalaSpot(on, index);
    return { x: TRAY_BORDER + on.pad + spot.x + spot.w / 2, y: TRAY_BORDER + on.pad + spot.y + spot.h / 2 };
  };

  test("stands on end, sowing counter-clockwise: the near pits down the left into the store at the bottom, the far ones up the right", () => {
    expect(mancalaSpot(layout, 0)).toMatchObject({ x: 0 });
    expect(mancalaSpot(layout, 5).y).toBeGreaterThan(mancalaSpot(layout, 0).y);
    expect(mancalaSpot(layout, 6).y).toBeGreaterThan(mancalaSpot(layout, 5).y);
    expect(mancalaSpot(layout, 7).x).toBeGreaterThan(0);
    expect(mancalaSpot(layout, 7).y).toBe(mancalaSpot(layout, 5).y);
    expect(mancalaSpot(layout, 12).y).toBe(mancalaSpot(layout, 0).y);
    expect(mancalaSpot(layout, 13).y).toBe(0);
    expect(mancalaSpot(layout, 13).w).toBe(layout.width);
  });

  test("turns round for the second player, so their pits are nearest them", () => {
    const theirs = mancalaLayout(SIZE, "b");
    expect(mancalaSpot(theirs, 7)).toMatchObject({ x: 0, y: mancalaSpot(layout, 0).y });
    expect(mancalaSpot(theirs, 13).y).toBe(mancalaSpot(layout, 6).y);
    expect(mancalaPitAt(theirs, middle(7, theirs).x, middle(7, theirs).y)).toBe(7);
    expect(mancalaPitAt(theirs, middle(0, theirs).x, middle(0, theirs).y)).toBe(0);
  });

  test("finds the pit under the finger, not a store or off the board, and only takes a pit with stones of the player whose turn it is", () => {
    for (let pit = 0; pit < 13; pit++) if (pit !== 6) expect(mancalaPitAt(layout, middle(pit).x, middle(pit).y)).toBe(pit);
    expect(mancalaPitAt(layout, middle(6).x, middle(6).y)).toBeNull();
    expect(mancalaPitAt(layout, middle(13).x, middle(13).y)).toBeNull();
    expect(mancalaPitAt(layout, -1, inner + 80)).toBeNull();
    const shape = layoutFor("mancala", SIZE);
    const board = newBoard("mancala");
    expect(moveAt(shape, board, middle(2).x, middle(2).y)).toBe(2);
    expect(moveAt(shape, board, middle(9).x, middle(9).y)).toBeNull();
    expect(moveAt(shape, { ...board, turn: "b" }, middle(9).x, middle(9).y)).toBe(9);
    expect(moveAt(shape, { ...board, cells: board.cells.map((n, i) => (i === 2 ? 0 : n)) }, middle(2).x, middle(2).y)).toBeNull();
  });

  test("fits a phone: every pit 44pt or more each way, even on an iPhone SE", () => {
    const small = mancalaLayout(260);
    expect(small.colW).toBeGreaterThanOrEqual(44);
    expect(small.pitH).toBeGreaterThanOrEqual(44);
    expect(small.width + small.pad * 2 + TRAY_BORDER * 2).toBeLessThanOrEqual(260);
  });

  test("shows a sowing a stone at a time, in two seconds or less", () => {
    expect(sowStepMs(4)).toBe(170);
    expect(sowStepMs(40)).toBe(70);
    expect(sowingMs(4)).toBe(680);
    expect(sowingMs(12)).toBeLessThanOrEqual(2000);
  });
});

describe("memory match", () => {
  const layout = memoryLayout(SIZE);
  const inner = TRAY_BORDER + layout.pad;
  const xOf = (col: number) => inner + col * (layout.cardW + layout.gap) + layout.cardW / 2;
  const yOf = (row: number) => inner + row * (layout.cardH + layout.gap) + layout.cardH / 2;

  test("four cards across and six down, each a full touch target, fitting the board", () => {
    expect(layout.cardW).toBeGreaterThanOrEqual(44);
    expect(layout.cardH).toBeGreaterThanOrEqual(44);
    expect(layout.width + inner * 2).toBeLessThanOrEqual(SIZE);
    expect(memoryLayout(240).cardH).toBeGreaterThanOrEqual(44);
  });

  test("the cards shorten to the room the screen has, but never under 44pt", () => {
    const roomy = memoryLayout(SIZE);
    const short = memoryLayout(SIZE, 340);
    expect(short.cardW).toBe(roomy.cardW);
    expect(short.cardH).toBeLessThan(roomy.cardH);
    expect(short.height + (TRAY_BORDER + short.pad) * 2).toBeLessThanOrEqual(340);
    expect(memoryLayout(SIZE, 100).cardH).toBe(44);
    const shape = layoutFor("memoryMatch", SIZE, "a", 340);
    expect(shape.kind === "memoryMatch" && shape.layout.cardH).toBe(short.cardH);
  });

  test("a finger picks the card under it, or the nearer one in a gap, and only a face-down card is a move", () => {
    expect(memoryCardAt(layout, xOf(0), yOf(0))).toBe(0);
    expect(memoryCardAt(layout, xOf(3), yOf(5))).toBe(23);
    expect(memoryCardAt(layout, xOf(1), yOf(2))).toBe(9);
    expect(memoryCardAt(layout, inner + layout.cardW + 1, yOf(0))).toBe(0);
    expect(memoryCardAt(layout, inner + layout.cardW + layout.gap - 1, yOf(0))).toBe(1);
    expect(memoryCardAt(layout, -1, yOf(0))).toBeNull();
    expect(memoryCardAt(layout, xOf(0), inner * 2 + layout.height + 1)).toBeNull();
    const shape = layoutFor("memoryMatch", SIZE);
    const board = newBoard("memoryMatch");
    expect(moveAt(shape, board, xOf(2), yOf(1))).toBe(6);
    expect(moveAt(shape, { ...board, cells: board.cells.map((_, i) => (i === 6 ? 4 : 0)) }, xOf(2), yOf(1))).toBeNull();
  });
});

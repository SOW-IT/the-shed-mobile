import { afterEach, expect, test, vi } from "vitest";
import { webBrush } from "./golfWebBrush";

type Drawn = { on: string; what: string; alpha: number };
/** How a canvas is zoomed and moved: a, b, c, d, e and f of its transform. */
type Camera = readonly number[];
type Move = { what: string; camera: Camera; area?: readonly number[] };

const STILL: Camera = [1, 0, 0, 1, 0, 0];

const names = new WeakMap<HTMLCanvasElement, string>();

/** A canvas that notes what's drawn on it, and in `moves` the camera it was drawn through. */
const fakeCanvas = (name: string, drawn: Drawn[], moves: Move[]) => {
  let alpha = 1;
  let camera = STILL;
  const saved: Camera[] = [];
  const note = (what: string, area?: readonly number[]) => {
    drawn.push({ on: name, what, alpha });
    moves.push({ what: `${name}: ${what}`, camera, ...(area ? { area } : {}) });
  };
  const ink = new Proxy({} as CanvasRenderingContext2D, {
    get: (_, key) => {
      if (key === "getTransform") return () => camera;
      if (key === "setTransform") return (...to: number[] | [Camera]) => (camera = typeof to[0] === "number" ? (to as number[]) : to[0]);
      if (key === "save") return () => saved.push(camera);
      if (key === "restore") return () => (camera = saved.pop() ?? camera);
      if (key === "clearRect") return (...area: number[]) => note("clear", area);
      if (key === "fill") return () => note("fill");
      if (key === "drawImage") return (from: HTMLCanvasElement, ...at: number[]) => note(names.get(from) ?? "?", at);
      return () => {};
    },
    set: (_, key, value) => {
      if (key === "globalAlpha") alpha = Number(value);
      return true;
    },
  });
  const canvas = Object.assign({} as HTMLCanvasElement, { width: 300, height: 150, getContext: () => ink });
  names.set(canvas, name);
  return { canvas, ink };
};

const setUp = () => {
  const drawn: Drawn[] = [];
  const moves: Move[] = [];
  let made = 0;
  vi.stubGlobal("document", { createElement: () => fakeCanvas(`sheet ${++made}`, drawn, moves).canvas });
  const { canvas, ink } = fakeCanvas("board", drawn, moves);
  return { canvas, ink, drawn, moves, made: () => made };
};

const SIDE = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }];

afterEach(() => vi.unstubAllGlobals());

test("frame after frame, see-through pieces are drawn on the same cleared sheet", () => {
  const { canvas, ink, drawn, made } = setUp();
  const sheets: HTMLCanvasElement[] = [];
  for (let frame = 0; frame < 60; frame++) {
    const brush = webBrush(canvas, ink, sheets);
    brush.faded(0.4, () => brush.shape(SIDE, "red"));
    brush.faded(0.2, () => brush.shape(SIDE, "blue"));
  }
  expect(made()).toBe(1);
  expect(drawn.slice(-6)).toEqual([
    { on: "sheet 1", what: "clear", alpha: 1 },
    { on: "sheet 1", what: "fill", alpha: 1 },
    { on: "board", what: "sheet 1", alpha: 0.4 },
    { on: "sheet 1", what: "clear", alpha: 1 },
    { on: "sheet 1", what: "fill", alpha: 1 },
    { on: "board", what: "sheet 1", alpha: 0.2 },
  ]);
});

test("a see-through piece inside another gets a sheet of its own", () => {
  const { canvas, ink, drawn, made } = setUp();
  const brush = webBrush(canvas, ink, []);
  brush.faded(0.5, () => {
    brush.shape(SIDE, "red");
    brush.faded(0.25, () => brush.shape(SIDE, "blue"));
  });
  expect(made()).toBe(2);
  expect(drawn.filter(({ what }) => what !== "clear")).toEqual([
    { on: "sheet 1", what: "fill", alpha: 1 },
    { on: "sheet 2", what: "fill", alpha: 1 },
    { on: "sheet 1", what: "sheet 2", alpha: 0.25 },
    { on: "board", what: "sheet 1", alpha: 0.5 },
  ]);
});

test("the sheet follows the board's size", () => {
  const { canvas, ink } = setUp();
  const sheets: HTMLCanvasElement[] = [];
  const draw = () => webBrush(canvas, ink, sheets).faded(0.5, () => {});
  draw();
  canvas.width = 1170;
  canvas.height = 2532;
  draw();
  expect(sheets.map(({ width, height }) => [width, height])).toEqual([[1170, 2532]]);
});

test("however the board is zoomed and moved, all of the sheet is cleared and copied", () => {
  const { canvas, ink, moves } = setUp();
  const zoomed: Camera = [3, 0, 0, 3, 40, -25];
  ink.setTransform(...(zoomed as [number, number, number, number, number, number]));
  const sheets: HTMLCanvasElement[] = [];
  for (let frame = 0; frame < 2; frame++) {
    const brush = webBrush(canvas, ink, sheets);
    brush.faded(0.4, () => brush.shape(SIDE, "red"));
    brush.shape(SIDE, "green");
  }
  // The second frame: its sheet still has the first one's camera.
  expect(moves.slice(-4)).toEqual([
    { what: "sheet 1: clear", camera: STILL, area: [0, 0, 300, 150] },
    { what: "sheet 1: fill", camera: zoomed },
    { what: "board: sheet 1", camera: STILL, area: [0, 0] },
    { what: "board: fill", camera: zoomed },
  ]);
});

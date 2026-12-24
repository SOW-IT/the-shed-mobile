import { afterEach, expect, test, vi } from "vitest";
import { webBrush } from "./golfWebBrush";

type Drawn = { on: string; what: string; alpha: number };

const names = new WeakMap<HTMLCanvasElement, string>();

/** A canvas that notes what's drawn on it. */
const fakeCanvas = (name: string, drawn: Drawn[]) => {
  let alpha = 1;
  const note = (what: string) => drawn.push({ on: name, what, alpha });
  const ink = new Proxy({} as CanvasRenderingContext2D, {
    get: (_, key) => {
      if (key === "clearRect") return () => note("clear");
      if (key === "fill") return () => note("fill");
      if (key === "drawImage") return (from: HTMLCanvasElement) => note(names.get(from) ?? "?");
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
  let made = 0;
  vi.stubGlobal("document", { createElement: () => fakeCanvas(`sheet ${++made}`, drawn).canvas });
  const { canvas, ink } = fakeCanvas("board", drawn);
  return { canvas, ink, drawn, made: () => made };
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

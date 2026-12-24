import type { Brush, Pt } from "./golfBrush";

/**
 * Draws a hole on a canvas. `sheets` holds the see-through layers `faded` draws on, so the next frame uses them again:
 * at a phone's 3x they're about 12 MB each, and a hole can need two a frame.
 */
export const webBrush = (canvas: HTMLCanvasElement, first: CanvasRenderingContext2D, sheets: HTMLCanvasElement[]): Brush => {
  let ink = first;
  let deep = 0;
  const follow = (points: readonly Pt[], close: boolean) => {
    points.forEach(({ x, y }, n) => (n === 0 ? ink.moveTo(x, y) : ink.lineTo(x, y)));
    if (close) ink.closePath();
  };
  const trace = (points: readonly Pt[], close: boolean) => {
    ink.beginPath();
    follow(points, close);
  };
  const joined = (areas: readonly (readonly Pt[])[]) => {
    ink.beginPath();
    areas.forEach((area) => follow(area, true));
  };
  const at = (alpha: number, draw: () => void) => {
    ink.globalAlpha = alpha;
    draw();
    ink.globalAlpha = 1;
  };
  const round = (x: number, y: number, rx: number, ry: number) => {
    ink.beginPath();
    ink.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, Math.PI * 2);
  };
  return {
    shapes: (areas, fill, more = []) => {
      joined([...areas, ...more]);
      ink.fillStyle = fill;
      ink.fill();
    },
    shape: (points, fill) => {
      trace(points, true);
      ink.fillStyle = fill;
      ink.fill();
    },
    oval: (x, y, rx, ry, fill, alpha = 1) =>
      at(alpha, () => {
        round(x, y, rx, ry);
        ink.fillStyle = fill;
        ink.fill();
      }),
    ring: (x, y, rx, ry, width, colour, alpha = 1) =>
      at(alpha, () => {
        round(x, y, rx, ry);
        ink.lineWidth = width;
        ink.strokeStyle = colour;
        ink.stroke();
      }),
    line: (points, width, colour, alpha = 1) =>
      at(alpha, () => {
        trace(points, false);
        ink.lineWidth = width;
        ink.lineCap = "round";
        ink.lineJoin = "round";
        ink.strokeStyle = colour;
        ink.stroke();
      }),
    within: (areas, draw) => {
      ink.save();
      joined(areas);
      ink.clip();
      draw();
      ink.restore();
    },
    faded: (alpha, draw) => {
      const sheet = (sheets[deep] ??= document.createElement("canvas"));
      const layer = sheet.getContext("2d");
      if (!layer) return draw();
      if (sheet.width !== canvas.width) sheet.width = canvas.width;
      if (sheet.height !== canvas.height) sheet.height = canvas.height;
      layer.setTransform(1, 0, 0, 1, 0, 0);
      layer.clearRect(0, 0, sheet.width, sheet.height);
      const outer = ink;
      layer.setTransform(outer.getTransform());
      ink = layer;
      deep += 1;
      draw();
      deep -= 1;
      ink = outer;
      ink.save();
      ink.setTransform(1, 0, 0, 1, 0, 0);
      at(alpha, () => ink.drawImage(sheet, 0, 0));
      ink.restore();
    },
    squashed: ({ x, y }, turn, along, across, draw) => {
      ink.save();
      ink.translate(x, y);
      ink.rotate(turn);
      ink.scale(along, across);
      ink.rotate(-turn);
      ink.translate(-x, -y);
      draw();
      ink.restore();
    },
    kept: (_, draw) => draw(),
  };
};

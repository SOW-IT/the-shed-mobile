import { useLayoutEffect, useRef } from "react";
import type { Brush, Pt } from "./golfBrush";
import { paintGolf, type Painted } from "./golfPaint";

const brushFor = (canvas: HTMLCanvasElement, first: CanvasRenderingContext2D): Brush => {
  let ink = first;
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
      const sheet = document.createElement("canvas");
      sheet.width = canvas.width;
      sheet.height = canvas.height;
      const layer = sheet.getContext("2d");
      if (!layer) return draw();
      const outer = ink;
      layer.setTransform(outer.getTransform());
      ink = layer;
      draw();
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

export const GolfCanvas = ({ cam, hole, scene, live, aim, calm }: Painted) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { width, height, shown } = cam;
  useLayoutEffect(() => {
    const node = canvas.current;
    const ink = node?.getContext("2d");
    if (!node || !ink) return;
    const sharp = window.devicePixelRatio || 1;
    const [wide, tall] = [Math.round(width * sharp), Math.round(height * sharp)];
    if (node.width !== wide) node.width = wide;
    if (node.height !== tall) node.height = tall;
    ink.setTransform(1, 0, 0, 1, 0, 0);
    ink.fillStyle = scene.lawn;
    ink.fillRect(0, 0, wide, tall);
    ink.setTransform(sharp * shown.scale, 0, 0, sharp * shown.scale, sharp * shown.x, sharp * shown.y);
    paintGolf(brushFor(node, ink), { cam, hole, scene, live, aim, calm });
  }, [cam, width, height, shown, hole, scene, live, aim, calm]);
  return <canvas ref={canvas} style={{ position: "absolute", left: 0, top: 0, width, height, pointerEvents: "none" }} data-testid="golf-stage" />;
};

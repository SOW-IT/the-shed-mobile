import { useLayoutEffect, useRef } from "react";
import { paintGolf, type Painted } from "./golfPaint";
import { webBrush } from "./golfWebBrush";

export const GolfCanvas = ({ cam, hole, scene, live, aim, calm }: Painted) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const sheets = useRef<HTMLCanvasElement[]>([]);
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
    paintGolf(webBrush(node, ink, sheets.current), { cam, hole, scene, live, aim, calm });
  }, [cam, width, height, shown, hole, scene, live, aim, calm]);
  return <canvas ref={canvas} style={{ position: "absolute", left: 0, top: 0, width, height, pointerEvents: "none" }} data-testid="golf-stage" />;
};

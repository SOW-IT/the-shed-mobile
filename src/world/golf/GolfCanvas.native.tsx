import { ClipOp, PaintStyle, Skia, SkiaPictureView, StrokeCap, StrokeJoin, type SkCanvas, type SkColor, type SkPaint, type SkPath, type SkPicture } from "@shopify/react-native-skia";
import { useMemo } from "react";
import { StyleSheet } from "react-native";
import type { Brush, Pt } from "./golfBrush";
import { paintGolf, type Painted } from "./golfPaint";

const EVERYWHERE = { x: -4000, y: -4000, width: 8000, height: 8000 };
const colours = new Map<string, SkColor>();
const colourOf = (css: string): SkColor => {
  const known = colours.get(css);
  if (known) return known;
  const colour = Skia.Color(css);
  colours.set(css, colour);
  return colour;
};

const makePaint = (style: PaintStyle): SkPaint => {
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  paint.setStyle(style);
  paint.setStrokeCap(StrokeCap.Round);
  paint.setStrokeJoin(StrokeJoin.Round);
  return paint;
};

const seenOnce = new WeakSet<object>();
const pictures = new WeakMap<object, SkPicture>();
const paths = new WeakMap<object, SkPath>();

const joined = (areas: readonly (readonly Pt[])[]): SkPath => {
  const known = paths.get(areas);
  if (known) return known;
  const builder = Skia.PathBuilder.Make();
  for (const area of areas) builder.addPoly([...area], true);
  const made = builder.build();
  paths.set(areas, made);
  return made;
};

const withMore = (areas: readonly (readonly Pt[])[], more: readonly (readonly Pt[])[]): SkPath => {
  if (more.length === 0) return joined(areas);
  const builder = Skia.PathBuilder.Make().addPath(joined(areas));
  for (const area of more) builder.addPoly([...area], true);
  return builder.build();
};

let paints: { fill: SkPaint; stroke: SkPaint; fade: SkPaint } | null = null;

const brushFor = (first: SkCanvas): Brush => {
  let canvas = first;
  const { fill, stroke, fade } = (paints ??= { fill: makePaint(PaintStyle.Fill), stroke: makePaint(PaintStyle.Stroke), fade: makePaint(PaintStyle.Fill) });
  const tint = (paint: SkPaint, css: string, alpha: number) => {
    const colour = colourOf(css);
    paint.setColor(colour);
    if (alpha < 1) paint.setAlphaf(colour[3] * alpha);
    return paint;
  };
  const inside = (draw: () => void) => {
    draw();
    canvas.restore();
  };
  const path = (points: readonly Pt[], close: boolean) => Skia.Path.Polygon([...points], close);
  return {
    shapes: (areas, css, more = []) => canvas.drawPath(withMore(areas, more), tint(fill, css, 1)),
    shape: (points, css) => canvas.drawPath(path(points, true), tint(fill, css, 1)),
    oval: (x, y, rx, ry, css, alpha = 1) => {
      if (rx === ry) canvas.drawCircle(x, y, rx, tint(fill, css, alpha));
      else canvas.drawOval({ x: x - rx, y: y - ry, width: rx * 2, height: ry * 2 }, tint(fill, css, alpha));
    },
    ring: (x, y, rx, ry, width, css, alpha = 1) => {
      stroke.setStrokeWidth(width);
      canvas.drawOval({ x: x - rx, y: y - ry, width: rx * 2, height: ry * 2 }, tint(stroke, css, alpha));
    },
    line: (points, width, css, alpha = 1) => {
      stroke.setStrokeWidth(width);
      tint(stroke, css, alpha);
      if (points.length === 2) canvas.drawLine(points[0].x, points[0].y, points[1].x, points[1].y, stroke);
      else canvas.drawPath(path(points, false), stroke);
    },
    within: (areas, draw) => {
      canvas.save();
      canvas.clipPath(joined(areas), ClipOp.Intersect, true);
      inside(draw);
    },
    faded: (alpha, draw) => {
      fade.setAlphaf(alpha);
      canvas.saveLayer(fade);
      inside(draw);
    },
    squashed: (at, turn, along, across, draw) => {
      const degrees = (turn * 180) / Math.PI;
      canvas.save();
      canvas.translate(at.x, at.y);
      canvas.rotate(degrees, 0, 0);
      canvas.scale(along, across);
      canvas.rotate(-degrees, 0, 0);
      canvas.translate(-at.x, -at.y);
      inside(draw);
    },
    kept: (owner, draw) => {
      const known = pictures.get(owner);
      if (known) return canvas.drawPicture(known);
      if (!seenOnce.has(owner)) {
        seenOnce.add(owner);
        return draw();
      }
      const recorder = Skia.PictureRecorder();
      const outer = canvas;
      canvas = recorder.beginRecording(EVERYWHERE);
      draw();
      canvas = outer;
      const picture = recorder.finishRecordingAsPicture();
      pictures.set(owner, picture);
      canvas.drawPicture(picture);
    },
  };
};

export const GolfCanvas = ({ cam, hole, scene, live, aim, calm }: Painted) => {
  const picture = useMemo(() => {
    const recorder = Skia.PictureRecorder();
    const canvas = recorder.beginRecording({ x: 0, y: 0, width: cam.width, height: cam.height });
    canvas.drawColor(colourOf(scene.lawn));
    canvas.translate(cam.shown.x, cam.shown.y);
    canvas.scale(cam.shown.scale, cam.shown.scale);
    paintGolf(brushFor(canvas), { cam, hole, scene, live, aim, calm });
    return recorder.finishRecordingAsPicture();
  }, [cam, hole, scene, live, aim, calm]);
  return <SkiaPictureView picture={picture} opaque pointerEvents="none" style={StyleSheet.absoluteFill} testID="golf-stage" />;
};

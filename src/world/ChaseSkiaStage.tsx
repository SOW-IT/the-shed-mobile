// Garden Dash's board drawn with Skia: the same scene as ChaseStage, as one
// picture a frame on one native canvas instead of hundreds of views. The
// game loads this only on a build that has Skia's native module (see
// `hasSkia`); everywhere else, and until the figures are ready, it's
// ChaseStage.
//
// The figures are the World's avatars, drawn with views. Each is drawn once
// in each of its three drawings, snapshotted into an image, and the canvas
// places those images in depth order with everything else.

import type { Look } from "@shared/world";
// native-guarded: ChaseGame imports this file only once hasSkia() has found RNSkiaModule
import { ClipOp, FilterMode, makeImageFromView, MipmapMode, PaintStyle, Skia, SkiaPictureView, StrokeCap, type SkCanvas, type SkColor, type SkImage, type SkPaint } from "@shopify/react-native-skia";
import { memo, useEffect, useMemo, useRef, useState, type ComponentRef, type RefObject } from "react";
import { StyleSheet, View } from "react-native";
import type { ChaseState } from "@/lib/games/chase";
import { QUAD_SIZE, quadHomography } from "./camera";
import { BEHIND, CHASER_LOOKS, figurePose, HUG_HEADINGS, PERSON_UNITS } from "./chaseFigurePose";
import type { ChaseScene, FigureId } from "./chaseScene";
import { ChaseOverlays, ChaseStage, ChaseSky, useChaseScene } from "./ChaseStage";
import { CHASE_FIGURE_S, chaseFigureBox, chaseFigureHeight, ChaseFigureFrame } from "./GameAvatars";
import type { Prim } from "./gardenScene";
import { shade } from "./palette";

type FigureArt = readonly [SkImage, SkImage, SkImage];
type Wanted = { key: string; look: Look; hug: number };

const FIGURES: readonly FigureId[] = ["player", "joshk", "wilfred", "joshq"];

/** A figure's three drawings, by look and the way it turns for the hug. Kept for every later run. */
const art = new Map<string, FigureArt>();
const artKey = (look: Look, hug: number) => `${hug}|${JSON.stringify(look)}`;

const wantedFor = (look: Look): Wanted[] =>
  FIGURES.map((figure) => {
    const who = figure === "player" ? look : CHASER_LOOKS[figure];
    return { key: artKey(who, HUG_HEADINGS[figure]), look: who, hug: HUG_HEADINGS[figure] };
  });

/**
 * Room around each snapshot, in pixels. A figure draws a little past its
 * box (the hug's shoes go below the foot line), and a snapshot keeps only
 * what is inside the view it is taken of.
 */
const SHEET_PAD = Math.ceil(CHASE_FIGURE_S * 0.25);

/** Two frames: long enough for views just mounted to have been drawn on screen. */
const afterPaint = () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

/**
 * The figures' drawings, as views, under the board, while they're
 * snapshotted. Gone once they are; a look already snapshotted isn't drawn
 * again.
 */
const FigureSheet = ({ wanted, onDone, onFailed }: { wanted: Wanted[]; onDone: () => void; onFailed: () => void }) => {
  const refs = useRef<(ComponentRef<typeof View> | null)[]>([]);
  useEffect(() => {
    let live = true;
    const snap = async () => {
      await afterPaint();
      const images = await Promise.all(
        // eslint-disable-next-line no-restricted-syntax -- Skia types the ref as a class component; a View's ref is a host instance, which it takes at run time
        refs.current.slice(0, wanted.length * 3).map((view) => makeImageFromView({ current: view } as unknown as RefObject<number>)),
      );
      if (!live) return;
      if (images.some((image) => !image)) throw new Error("A figure came back empty");
      const sheets = wanted.map((want, i): [string, FigureArt] => {
        const [a, b, c] = images.slice(i * 3, i * 3 + 3);
        if (!a || !b || !c) throw new Error("A figure came back empty");
        return [want.key, [a, b, c]];
      });
      for (const [key, figure] of sheets) art.set(key, figure);
      onDone();
    };
    snap().catch(() => live && onFailed());
    return () => {
      live = false;
    };
  }, [wanted, onDone, onFailed]);
  return (
    <>
      {wanted.flatMap((want, i) => {
        const { width, height } = chaseFigureBox(want.look);
        return ([0, 1, 2] as const).map((frame) => (
          <View
            key={`${want.key}-${frame}`}
            ref={(view) => {
              refs.current[i * 3 + frame] = view;
            }}
            collapsable={false}
            pointerEvents="none"
            style={[styles.sheet, { width: width + SHEET_PAD * 2, height: height + SHEET_PAD * 2 }]}
          >
            <View style={[styles.sheetFigure, { width, height }]}>
              <ChaseFigureFrame look={want.look} heading={frame === 2 ? want.hug : BEHIND} frame={frame} />
            </View>
          </View>
        ));
      })}
    </>
  );
};

/** Paints and colours, made once and reused for every shape of every frame. */
class Painter {
  private colours = new Map<string, SkColor>();
  private fills = new Map<string, SkPaint>();
  stroke: SkPaint;
  image: SkPaint;
  private dash = new Map<number, ReturnType<typeof Skia.PathEffect.MakeDash>>();

  constructor() {
    this.stroke = Skia.Paint();
    this.stroke.setAntiAlias(true);
    this.stroke.setStyle(PaintStyle.Stroke);
    this.image = Skia.Paint();
    this.image.setAntiAlias(true);
  }

  colour(css: string): SkColor {
    let colour = this.colours.get(css);
    if (!colour) {
      // Colours come from the palette and its shades: a few hundred at most.
      if (this.colours.size > 4000) this.colours.clear();
      colour = Skia.Color(css);
      this.colours.set(css, colour);
    }
    return colour;
  }

  fillOf(css: string) {
    let paint = this.fills.get(css);
    if (!paint) {
      // The lawn interpolates between worlds. Bound the cache even across long runs.
      if (this.fills.size >= 512) this.fills.clear();
      paint = Skia.Paint();
      paint.setAntiAlias(true);
      paint.setColor(this.colour(css));
      this.fills.set(css, paint);
    }
    return paint;
  }

  strokeOf(css: string, width: number, round: boolean, dashed = 0) {
    this.stroke.setColor(this.colour(css));
    this.stroke.setStrokeWidth(width);
    this.stroke.setStrokeCap(round ? StrokeCap.Round : StrokeCap.Butt);
    if (dashed > 0) {
      // React Native's dashed border on iOS: dashes and gaps each three widths long.
      let effect = this.dash.get(dashed);
      if (!effect) {
        effect = Skia.PathEffect.MakeDash([dashed * 3, dashed * 3], 0);
        this.dash.set(dashed, effect);
      }
      this.stroke.setPathEffect(effect);
    } else this.stroke.setPathEffect(null);
    return this.stroke;
  }
}

let painter: Painter | null = null;

const SQUARE = { x: 0, y: 0, width: QUAD_SIZE, height: QUAD_SIZE };

/** An ellipse as `Ellipse` in Shapes.tsx draws it: a circle squashed upright, with its ink and its toon steps. */
const drawEllipse = (canvas: SkCanvas, p: Painter, e: Extract<Prim, { kind: "ellipse" }>) => {
  const { cx, cy, rx, ry, fill, ink, inkColour, dashed, ramp } = e;
  if (rx <= 0 || ry <= 0) return;
  const squash = ry / rx;
  const ring = dashed || fill === "transparent";
  // Plain fills need no save, translation, scale or restore.
  if (!ring && !ink && !ramp) {
    canvas.drawOval({ x: cx - rx, y: cy - ry, width: rx * 2, height: ry * 2 }, p.fillOf(fill));
    return;
  }
  const solidInk = ink && !ring ? ink : 0;
  const inner = rx - solidInk;
  canvas.save();
  canvas.translate(cx, cy);
  canvas.scale(1, squash);
  if (ring) {
    // A see-through ellipse with ink is a ring: the ink as a border, inside the edge.
    if (ink && inkColour) {
      const width = ink / Math.max(0.3, squash);
      canvas.drawCircle(0, 0, rx - width / 2, p.strokeOf(inkColour, width, false, dashed ? width : 0));
    }
  } else {
    // Ink is a circle behind the fill.
    if (solidInk && inkColour) canvas.drawCircle(0, 0, rx, p.fillOf(inkColour));
    if (ramp && inner > 0) {
      // The toon steps, clipped to the ball: a shaded base, the lit ball up and to the right, and a highlight.
      canvas.drawCircle(0, 0, inner, p.fillOf(shade(fill, -0.14)));
      canvas.save();
      canvas.clipRRect({ rect: { x: -inner, y: -inner, width: inner * 2, height: inner * 2 }, rx: inner, ry: inner }, ClipOp.Intersect, true);
      canvas.drawCircle(inner * 0.095, -inner * 0.245, inner * 0.975, p.fillOf(fill));
      canvas.drawCircle(inner * 0.225, -inner * 0.425, inner * 0.275, p.fillOf(shade(fill, 0.22)));
      canvas.restore();
    } else if (inner > 0) {
      canvas.drawCircle(0, 0, inner, p.fillOf(fill));
    }
  }
  canvas.restore();
};

const drawPrim = (canvas: SkCanvas, p: Painter, prim: Prim) => {
  if (prim.kind === "line") {
    canvas.drawLine(prim.a.x, prim.a.y, prim.b.x, prim.b.y, p.strokeOf(prim.colour, prim.width, true));
    return;
  }
  if (prim.kind === "ellipse") {
    drawEllipse(canvas, p, prim);
    return;
  }
  const matrix = quadHomography(prim.pts);
  if (!matrix.every(Number.isFinite)) return;
  const radius = prim.radius ?? 0;
  canvas.save();
  canvas.concat(matrix);
  if (radius > 0) canvas.drawRRect({ rect: SQUARE, rx: radius, ry: radius }, p.fillOf(prim.fill));
  else canvas.drawRect(SQUARE, p.fillOf(prim.fill));
  // A border, as React Native draws one: inside the edge, over the fill.
  const border = prim.border ?? 0;
  if (border > 0 && prim.borderColour) {
    const half = border / 2;
    const r = Math.max(0, radius - half);
    canvas.drawRRect(
      { rect: { x: half, y: half, width: QUAD_SIZE - border, height: QUAD_SIZE - border }, rx: r, ry: r },
      p.strokeOf(prim.borderColour, border, false)
    );
  }
  canvas.restore();
};

/** One frame of the run, as a picture for the canvas. */
const record = (scene: ChaseScene, state: ChaseState, width: number, height: number, look: Look) => {
  const p = (painter ??= new Painter());
  const recorder = Skia.PictureRecorder();
  const canvas = recorder.beginRecording({ x: 0, y: 0, width, height });
  const top = Math.max(0, scene.horizon);
  canvas.drawRect({ x: 0, y: top, width, height: Math.max(0, height - top) }, p.fillOf(scene.lawn));
  for (const prim of scene.ground) drawPrim(canvas, p, prim);
  // Everyone keeps their own height, against the same unit.
  const unit = PERSON_UNITS / chaseFigureHeight(look);
  for (const item of scene.items) {
    if ("prims" in item) {
      for (const prim of item.prims) drawPrim(canvas, p, prim);
      continue;
    }
    const who = item.figure === "player" ? look : CHASER_LOOKS[item.figure];
    const drawings = art.get(artKey(who, HUG_HEADINGS[item.figure]));
    if (!drawings) continue;
    const pose = figurePose(state, item.figure);
    const image = drawings[pose.frame];
    const box = chaseFigureBox(who);
    const k = (item.spot.scale * unit) / CHASE_FIGURE_S;
    canvas.save();
    // About the figure's foot, as the views' "bottom center" transform origin.
    canvas.translate(item.spot.x, item.spot.y);
    canvas.scale(k, k * pose.squash);
    if (pose.tilt) canvas.rotate(pose.tilt, 0, 0);
    canvas.drawImageRectOptions(
      image,
      { x: 0, y: 0, width: image.width(), height: image.height() },
      // The image has the sheet's padding round the box: the foot stays where it was.
      { x: -box.width / 2 - SHEET_PAD, y: -box.height - SHEET_PAD, width: box.width + SHEET_PAD * 2, height: box.height + SHEET_PAD * 2 },
      FilterMode.Linear,
      MipmapMode.Linear,
      p.image
    );
    canvas.restore();
  }
  return recorder.finishRecordingAsPicture();
};

type StageProps = { state: ChaseState; width: number; height: number; look: Look; calm?: boolean };

export const ChaseSkiaStage = memo(function ChaseSkiaStage({ state, width, height, look, calm }: StageProps) {
  const wanted = useMemo(() => wantedFor(look), [look]);
  const missing = useMemo(() => wanted.filter((want) => !art.has(want.key)), [wanted]);
  const [, setSnapped] = useState(0);
  const [failed, setFailed] = useState(false);
  const onDone = useMemo(() => () => setSnapped((n) => n + 1), []);
  const onFailed = useMemo(() => () => setFailed(true), []);
  const ready = !failed && wanted.every((want) => art.has(want.key));
  if (!ready) {
    // The views until the figures are pictures, or for good if they can't be.
    return (
      <>
        {failed ? null : <FigureSheet wanted={missing} onDone={onDone} onFailed={onFailed} />}
        <ChaseStage state={state} width={width} height={height} look={look} calm={calm} />
      </>
    );
  }
  return <SkiaBoard state={state} width={width} height={height} look={look} calm={calm} />;
});

const SkiaBoard = ({ state, width, height, look, calm }: StageProps) => {
  const { scene, below } = useChaseScene(state, width, height, calm);
  const full = height + below;
  const picture = useMemo(() => record(scene, state, width, full, look), [scene, state, width, full, look]);
  return (
    <View pointerEvents="none" style={[styles.board, { width, height: full }]} testID="chase-board">
      <ChaseSky scene={scene} width={width} />
      <SkiaPictureView picture={picture} opaque={false} style={{ width, height: full }} testID="chase-skia" />
      <ChaseOverlays scene={scene} />
    </View>
  );
};

const styles = StyleSheet.create({
  board: { position: "absolute", left: 0, top: 0, overflow: "hidden" },
  sheet: { position: "absolute", left: 0, top: 0 },
  sheetFigure: { position: "absolute", left: SHEET_PAD, top: SHEET_PAD },
});

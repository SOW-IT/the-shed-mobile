import { aimDots } from "../../lib/golf/golfAim";
import { ageOf, BACK_AFTER, CUP_TIME, cupDrop, dustOf, flagRise, ringsOf, specksOf, squashAt, type At, type GolfEvent, type GolfEventKind, type Speck } from "../../lib/golf/golfEffects";
import type { Aim, Live } from "../../lib/golf/golfLive";
import { BALL_R, groundAt, type Hole } from "../../../shared/golf/physics";
import { worldColours } from "../../worldColours";
import { shade } from "../palette";
import type { Brush, Pt } from "./golfBrush";
import type { GolfCamera } from "./golfCamera";
import { ringAt, type Caster } from "./golfShadow";
import type { Drawn } from "./golfDrawShapes";
import { BALL, buildGolfScene, depthsFor, drawFlag, drawSolid, flagCasts, glintsOf, isHidden, movingSolids, type GolfScene, type Piece } from "./golfScene";

const c = worldColours.golf;
const DRAWN = 1.12;
const CUP_R = 0.3;
const CUP_ROOM = 1.6;
const GROW = 0.22;
const STREAK_FROM = 2.5;
const FAINT = 0.16;
const DOT = 0.095;

type Tones = Record<Speck["tone"], string>;
const WATER: Tones = { bright: c.waterEdge, soft: c.ball, deep: c.waterDeep };
const SAND: Tones = { bright: c.sand, soft: c.sand, deep: c.sandDark };
const SPARKS: Tones = { bright: c.aimHot, soft: c.ball, deep: c.slider };
const tonesOf = (kind: GolfEventKind): Tones => (kind === "splash" ? WATER : kind === "sand" ? SAND : SPARKS);

const litSide = (dx: number, dy: number, r: number, corners: number): Pt[] =>
  Array.from({ length: corners }, (_, n) => {
    const turn = (n / corners) * Math.PI * 2;
    const [ux, uy] = [Math.cos(turn), Math.sin(turn)];
    const along = ux * dx + uy * dy;
    const reach = Math.min(1, along + Math.sqrt(along * along + r * r - dx * dx - dy * dy));
    return { x: ux * reach, y: uy * reach };
  });
const BALL_LIT = litSide(0.095, -0.245, 0.975, 40);
const sized = (points: readonly Pt[], x: number, y: number, r: number): Pt[] => points.map((point) => ({ x: x + point.x * r, y: y + point.y * r }));

const drawPrim = (brush: Brush, prim: Drawn) => {
  if (prim.kind === "quad") brush.shape(prim.pts, prim.fill);
  else if (prim.kind === "line") brush.line([prim.a, prim.b], prim.width, prim.colour);
  else if (prim.kind === "ellipse") brush.oval(prim.cx, prim.cy, prim.rx, prim.ry, prim.fill);
  else {
    const { x, y, r, fill } = prim;
    brush.oval(x, y, r, r, shade(fill, -0.2));
    brush.oval(x + r * 0.05, y - r * 0.09, r * 0.89, r * 0.89, fill);
    brush.oval(x + r * 0.24, y - r * 0.28, r * 0.6, r * 0.6, shade(fill, 0.13));
    brush.oval(x + r * 0.33, y - r * 0.47, r * 0.23, r * 0.19, shade(fill, 0.34));
  }
};

const drawBallBody = (brush: Brush, cam: GolfCamera, centre: At, r: number) => {
  const { x, y } = cam.project(centre);
  brush.oval(x, y, r, r, shade(c.ball, -0.14));
  brush.shape(sized(BALL_LIT, x, y, r), c.ball);
};

const drawSinking = (brush: Brush, cam: GolfCamera, hole: Hole, event: GolfEvent, age: number) => {
  const { x, z } = hole.cup;
  const y = groundAt(hole, x, z)?.y ?? 0;
  const drop = cupDrop(age, event, hole.cup);
  const centre: At = [x + drop.x, y + BALL_R + drop.y, z + drop.z];
  const cup = cam.project([x, y, z]);
  const wide = CUP_R * cup.scale;
  const tilt = (cam.eye[1] - y) / Math.hypot(cam.eye[0] - x, cam.eye[1] - y, cam.eye[2] - z);
  const deep = drop.y < -0.08;
  const room = deep ? wide : wide * CUP_ROOM;
  const top = cup.y - wide * CUP_ROOM * 2;
  const lip = Array.from({ length: 21 }, (_, n) => {
    const turn = (n / 20) * Math.PI;
    return { x: cup.x + Math.cos(turn) * room, y: cup.y + wide * tilt * (deep ? Math.sin(turn) : 1) };
  });
  brush.within([[{ x: cup.x - room, y: top }, { x: cup.x + room, y: top }, ...lip]], () => drawBallBody(brush, cam, centre, BALL_R * cam.project(centre).scale * DRAWN));
};

const drawBall = (brush: Brush, cam: GolfCamera, hole: Hole, live: Live, calm: boolean) => {
  const last = live.events.at(-1);
  const since = last ? ageOf(last, live.tick, live.carry) : Infinity;
  if (live.outcome === "holed") {
    if (last) drawSinking(brush, cam, hole, last, calm ? CUP_TIME : since);
    return;
  }
  const lost = live.outcome === "lost" && !calm;
  if (lost && since < BACK_AFTER) return;
  const grown = lost ? Math.min(1, (since - BACK_AFTER) / GROW) : 1;
  const { x, y, z, vx, vz } = live.ball;
  const centre: At = [x, y + BALL_R, z];
  const at = cam.project(centre);
  const r = BALL_R * at.scale * DRAWN * grown;
  const speed = Math.hypot(vx, vz);
  const trail = calm || speed < STREAK_FROM ? [] : live.trail;
  if (trail.length > 0) {
    const spots = [...trail, [x, y, z] as const].map((spot) => cam.project([spot[0], spot[1] + BALL_R * 0.8, spot[2]]));
    const sides = spots.map((spot, n) => {
      const [before, after] = [spots[Math.max(0, n - 1)], spots[Math.min(spots.length - 1, n + 1)]];
      const long = Math.hypot(after.x - before.x, after.y - before.y) || 1;
      const half = (BALL_R * spot.scale * 0.85 * n) / (spots.length - 1);
      const [ox, oy] = [(-(after.y - before.y) / long) * half, ((after.x - before.x) / long) * half];
      return [{ x: spot.x + ox, y: spot.y + oy }, { x: spot.x - ox, y: spot.y - oy }] as const;
    });
    brush.faded(Math.min(0.38, speed * 0.05), () => brush.shapes(sides.slice(1).map((side, n) => [sides[n][0], side[0], side[1], sides[n][1]]), c.ball));
  }
  const body = () => drawBallBody(brush, cam, centre, r);
  const squash = calm ? null : squashAt(live.events, live.tick);
  if (!squash || squash.by === 0) return body();
  const { along } = squash;
  const to = cam.project([centre[0] + along[0] * 0.2, centre[1] + along[1] * 0.2, centre[2] + along[2] * 0.2]);
  brush.squashed(at, Math.atan2(to.y - at.y, to.x - at.x), 1 - squash.by, 1 + squash.by * 0.6, body);
};

const drawSpecks = (brush: Brush, cam: GolfCamera, specks: readonly Speck[], tones: Tones) => {
  for (const { at, r, tone, alpha } of specks) {
    const spot = cam.project(at);
    brush.oval(spot.x, spot.y, r * spot.scale, r * spot.scale, tones[tone], alpha);
  }
};

const drawEffects = (brush: Brush, cam: GolfCamera, hole: Hole, live: Live) => {
  for (const event of live.events) {
    const age = ageOf(event, live.tick, live.carry);
    for (const { at, r, alpha } of ringsOf(event, age)) {
      const spot = cam.project(at);
      const tilt = (cam.eye[1] - at[1]) / Math.hypot(cam.eye[0] - at[0], cam.eye[1] - at[1], cam.eye[2] - at[2]);
      brush.ring(spot.x, spot.y, r * spot.scale, r * spot.scale * tilt, Math.max(1.5, spot.scale * 0.05), event.kind === "post" ? c.ball : c.waterEdge, alpha);
    }
    drawSpecks(brush, cam, specksOf(event, age), tonesOf(event.kind));
  }
  if (live.outcome === "rolling") drawSpecks(brush, cam, dustOf(hole, live.ball, live.tick), SAND);
};

const drawAim = (brush: Brush, cam: GolfCamera, hole: Hole, live: Live, aim: Aim) => {
  for (const { at: [x, y, z], left } of aimDots(hole, live.ball, aim, live.tick)) {
    const spot = cam.project([x, y + 0.05, z]);
    const r = spot.scale * DOT * (0.45 + 0.55 * left);
    brush.oval(spot.x, spot.y, r * 1.35, r * 1.35, c.shadow, left);
    brush.oval(spot.x, spot.y, r, r, c.aim, 0.35 + 0.65 * left);
  }
};

const ballRings = new WeakMap<object, Caster>();

const ballCasts = (live: Live, calm: boolean): Caster | null => {
  const last = live.events.at(-1);
  if (live.outcome === "holed" || (live.outcome === "lost" && !calm && last && ageOf(last, live.tick, live.carry) < BACK_AFTER)) return null;
  const known = ballRings.get(live.ball);
  if (known) return known;
  const { x, y, z } = live.ball;
  const rings = [...ringAt(x, y, z, BALL_R * 0.8), ...ringAt(x, y + BALL_R, z, BALL_R * DRAWN), ...ringAt(x, y + BALL_R * 1.7, z, BALL_R * 0.6)];
  if (live.outcome !== "rolling") ballRings.set(live.ball, rings);
  return rings;
};

const flagsUp = new WeakMap<Hole, { rise: number; casts: Caster[] }>();

const flagCastsAt = (hole: Hole, rise: number): Caster[] => {
  const known = flagsUp.get(hole);
  if (known?.rise === rise) return known.casts;
  const casts = flagCasts(hole, rise);
  flagsUp.set(hole, { rise, casts });
  return casts;
};

type Turf = NonNullable<Piece["turf"]>;
const fallen = new WeakMap<Turf, WeakMap<Caster, Pt[] | null>>();
const lastPassing = new WeakMap<Turf, Pt[][]>();

const fallOf = (turf: Turf, caster: Caster): Pt[] | null => {
  let known = fallen.get(turf);
  if (!known) {
    known = new WeakMap();
    fallen.set(turf, known);
  }
  const area = known.get(caster);
  if (area !== undefined) return area;
  const made = turf.fall(caster, true);
  known.set(caster, made);
  return made;
};

const passingOn = (turf: Turf, passing: readonly Caster[], lasting: readonly Caster[]): { areas: Pt[][]; steady: boolean } => {
  const areas: Pt[][] = [];
  for (const caster of passing) {
    const area = turf.fall(caster, false);
    if (area) areas.push(area);
  }
  const moved = areas.length;
  for (const caster of lasting) {
    const area = fallOf(turf, caster);
    if (area) areas.push(area);
  }
  if (moved > 0 || areas.length === 0) return { areas, steady: false };
  const last = lastPassing.get(turf);
  if (last && last.length === areas.length && last.every((area, n) => area === areas[n])) return { areas: last, steady: true };
  lastPassing.set(turf, areas);
  return { areas, steady: true };
};

export type Painted = { cam: GolfCamera; hole: Hole; scene: GolfScene; live: Live; aim: Aim | null; calm: boolean };

const OVERHANG = 70;
const onScreen = ({ width, height }: GolfCamera, { x, y, scale }: GolfCamera["shown"]) => {
  const [left, top, right, bottom] = [-x / scale - OVERHANG, -y / scale - OVERHANG, (width - x) / scale + OVERHANG, (height - y) / scale + OVERHANG];
  return (box: { left: number; right: number; top: number; bottom: number } | undefined) => !box || (box.right > left && box.left < right && box.bottom > top && box.top < bottom);
};

type Layer = { order: number; piece: Piece | null; moving: Moving | null };
type Moving = ReturnType<typeof movingSolids>[number];

export const paintGolf = (brush: Brush, { cam: { drawn: cam, shown }, hole, scene, live, aim, calm }: Painted) => {
  const { pieces, stack } = buildGolfScene(cam, hole, scene);
  const moving = movingSolids(hole, live.tick);
  const seen = onScreen(cam, shown);
  const rise = calm ? 0 : flagRise(hole.cup, live.ball);
  const at = depthsFor(cam, stack, hole, live.ball, moving);
  const ballCast = ballCasts(live, calm);
  const rolling = live.outcome === "rolling";
  const passing = moving.flatMap((solid) => (solid.casts ? [solid.casts] : []));
  if (ballCast && rolling) passing.push(ballCast);
  const lasting = [...(ballCast && !rolling ? [ballCast] : []), ...flagCastsAt(hole, rise)];
  const layers: Layer[] = [];
  for (const piece of pieces) if (seen(piece.box)) layers.push({ order: piece.turf ? at(piece.under ?? piece.key) - 0.5 : at(piece.key), piece, moving: null });
  for (const solid of moving) layers.push({ order: at(solid.key), piece: null, moving: solid });
  layers.push({ order: at(BALL), piece: null, moving: null });
  let showing: Piece | null = null;
  let faint = false;
  const all = () => {
    if (showing) for (const prim of showing.prims) drawPrim(brush, prim);
  };
  const still = () => (faint ? brush.faded(FAINT, all) : all());
  const drawTurf = (piece: Piece, turf: Turf) => {
    const within = (draw: () => void) => (turf.region.length > 0 ? brush.within(turf.region, draw) : draw());
    const { areas, steady } = passingOn(turf, passing, lasting);
    const shade = () => within(() => brush.shapes(turf.shadows, c.shadow, areas));
    brush.kept(piece, () => {
      all();
      if (turf.marks.length > 0) within(() => turf.marks.forEach((prim) => drawPrim(brush, prim)));
    });
    if (areas.length === 0) brush.kept(turf, shade);
    else if (steady) brush.kept(areas, shade);
    else shade();
    for (const { a, b, alpha } of glintsOf(hole, piece.key, calm ? 0 : live.tick)) {
      const from = cam.project(a);
      brush.line([from, cam.project(b)], Math.max(1, from.scale * 0.05), c.glint, alpha);
    }
  };
  layers.sort((a, b) => a.order - b.order);
  for (const { piece, moving: solid } of layers) {
    if (solid) {
      for (const prim of drawSolid(cam, solid).prims) drawPrim(brush, prim);
    } else if (!piece) {
      drawBall(brush, cam, hole, live, calm);
    } else {
      faint = piece.faint === true;
      const waving = piece.key === "flag" && !calm;
      showing = waving ? drawFlag(cam, hole, live.tick / 26, rise) : piece;
      if (piece.turf) drawTurf(piece, piece.turf);
      else if (waving) still();
      else brush.kept(piece, still);
    }
  }
  if (!calm) drawEffects(brush, cam, hole, live);
  if (live.outcome !== "holed" && isHidden(cam, hole, live.ball)) {
    const { x, y, scale } = cam.project([live.ball.x, live.ball.y + BALL_R, live.ball.z]);
    const r = BALL_R * scale * DRAWN;
    brush.oval(x, y, r, r, c.glass);
    brush.ring(x, y, r, r, 2 / shown.scale, c.ball);
  }
  if (aim) drawAim(brush, cam, hole, live, aim);
};

import { PICTURE_SCALE, type MapBox } from "../../../shared/plainsLayout";
import type { Camera, ScreenPoint, Vec3 } from "../camera";

/** How much the ground is squashed front to back, as the field pictures are drawn. */
export const TILT = PICTURE_SCALE.down / PICTURE_SCALE.across;
/** How much shorter what stands is drawn than it is. */
export const RISE = 0.95;

/**
 * How much of the field every screen sees, in map units squared (across × screen-tall): the same on a phone and on
 * the biggest browser window, so a bigger screen draws the field bigger and never shows more of it (Daniel, 14 Dec
 * 2026). Before, the zoom followed the window's height only: an iPhone 17 Pro saw 14 × 6.5 units and a 2560 × 1440
 * window 30 × 17. This is about 1.7 times the phone's old view.
 */
export const SEEN_AREA = 160;
/** A window narrower or wider than these sees less than SEEN_AREA, not a longer strip of the map. */
const ASPECTS = { tallest: 0.45, widest: 2.4 } as const;
/** The least zoom: a window this small sees less, rather than drawing everyone too small to tap. */
const MIN_SCALE = 30;

/**
 * Points per map unit for a field `width` × `height` points: the one rule for how much of the map a screen shows.
 * The camera, what is drawn, the minimap's rectangle and the plants' sight all go through it.
 */
export const plainsScale = (width: number, height: number) => {
  const aspect = Math.max(ASPECTS.tallest, Math.min(ASPECTS.widest, width / Math.max(1, height)));
  const across = Math.sqrt(SEEN_AREA * aspect);
  const tall = across / aspect;
  return Math.max(MIN_SCALE, width / across, height / tall);
};

/** How much of the map a field `width` × `height` points shows: map units across, and front to back. */
export const plainsSight = (width: number, height: number) => {
  const k = plainsScale(width, height);
  return { across: width / k, deep: height / (k * TILT) };
};

const settle = (focus: number, half: number, low: number, high: number) => (high - low <= 2 * half ? (low + high) / 2 : Math.max(low + half, Math.min(high - half, focus)));

export type PlainsCamera = Camera & { k: number; focus: { x: number; z: number } };

/**
 * The camera over a map whose picture covers `art`: it follows you and stops at the picture's edges, or centres a
 * picture smaller than the screen. `bottomClear` is how many points the HUD takes at the bottom: at the map's
 * bottom edge the camera goes on past the art by that much, so someone
 * standing there is drawn above the HP and EXP bars, not under them.
 */
export const plainsCamera = (width: number, height: number, follow: { x: number; z: number }, art: MapBox, bottomClear = 0): PlainsCamera => {
  const k = plainsScale(width, height);
  return cameraOn(width, height, k, {
    x: settle(follow.x, width / 2 / k, art.minX, art.maxX),
    z: settle(follow.z, height / 2 / (k * TILT), art.minZ, art.maxZ + bottomClear / (k * TILT)),
  });
};

export const originCamera = (width: number, height: number): PlainsCamera => {
  const k = plainsScale(width, height);
  return cameraOn(width, height, k, { x: width / 2 / k, z: height / 2 / (k * TILT) });
};

export const flatPoint = (k: number, x: number, y: number, z: number) => {
  "worklet";
  return { x: x * k, y: z * k * TILT - y * k * RISE };
};

export const fixedCamera = (width: number, height: number, k: number, focus: { x: number; z: number }): PlainsCamera => cameraOn(width, height, k, focus);

const cameraOn = (width: number, height: number, k: number, focus: { x: number; z: number }): PlainsCamera => {
  const project = (p: Vec3): ScreenPoint => ({
    x: width / 2 + (p[0] - focus.x) * k,
    y: height / 2 + (p[2] - focus.z) * k * TILT - p[1] * k * RISE,
    depth: p[2],
    scale: k,
  });
  const ground = (sx: number, sy: number) => ({ x: focus.x + (sx - width / 2) / k, z: focus.z + (sy - height / 2) / (k * TILT) });
  return { width, height, eye: [focus.x, 10, focus.z], project, ground, k, focus };
};

export const inView = (cam: PlainsCamera, at: { x: number; z: number }, reach: number, tall: number) => {
  const foot = cam.project([at.x, 0, at.z]);
  const side = reach * cam.k;
  return foot.x > -side && foot.x < cam.width + side && foot.y > -side && foot.y < cam.height + tall * cam.k;
};

export const depthOf = (z: number) => Math.round(z * 100);

export type Sight = { minX: number; maxX: number; minZ: number; maxZ: number };

const SIGHT_STEP = 2;

const cellOf = (at: number) => Math.round(at / SIGHT_STEP) * SIGHT_STEP || 0;

export const sightCell = (cam: PlainsCamera) => ({ x: cellOf(cam.focus.x), z: cellOf(cam.focus.z) });

export const sightAround = (width: number, height: number, cell: { x: number; z: number }): Sight => {
  const seen = plainsSight(width, height);
  const halfWide = seen.across / 2 + SIGHT_STEP / 2;
  const halfDeep = seen.deep / 2 + SIGHT_STEP / 2;
  return { minX: cell.x - halfWide, maxX: cell.x + halfWide, minZ: cell.z - halfDeep, maxZ: cell.z + halfDeep };
};

/** The part of the map this camera shows, which stops at the map's edges as it does. */
export const sightOf = ({ width, height, k, focus }: PlainsCamera): Sight => {
  const [across, deep] = [width / 2 / k, height / 2 / (k * TILT)];
  return { minX: focus.x - across, maxX: focus.x + across, minZ: focus.z - deep, maxZ: focus.z + deep };
};

export const inSight = (sight: Sight, at: { x: number; z: number }, reach: number, tall: number) =>
  at.x > sight.minX - reach && at.x < sight.maxX + reach && at.z > sight.minZ - reach / TILT && at.z < sight.maxZ + (tall * RISE) / TILT;

type ScreenSpot = { x: number; y: number };

/**
 * A ground lane `radius` wide each side of the segment from `a` to `b` (both projected), as a rotated rounded box on
 * screen: the ground squashes by TILT front to back, so the lane's thickness and its end caps follow the screen
 * direction of the lane (CodeRabbit on #787). `long` is the box's length, end caps included.
 */
export const laneOnScreen = (a: ScreenSpot, b: ScreenSpot, radius: number, k: number) => {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const ux = length ? (b.x - a.x) / length : 0;
  const uy = length ? (b.y - a.y) / length : 1;
  const thick = 2 * radius * k * Math.hypot(uy, TILT * ux);
  const cap = radius * k * Math.hypot(ux, TILT * uy);
  return { long: length + 2 * cap, thick, angle: Math.atan2(b.y - a.y, b.x - a.x) };
};

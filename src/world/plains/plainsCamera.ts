import { MAP_ART } from "../../../shared/plains";
import type { Camera, ScreenPoint, Vec3 } from "../camera";

const ART_PIXELS = { width: 1376, height: 768 };
export const TILT = (ART_PIXELS.height / ART_PIXELS.width) * ((MAP_ART.maxX - MAP_ART.minX) / (MAP_ART.maxZ - MAP_ART.minZ));
const RISE = 0.95;
const UNITS_TALL = 6.5;
const MIN_SCALE = 44;
const MAX_SCALE = 84;

const plainsScale = (height: number) => Math.max(MIN_SCALE, Math.min(MAX_SCALE, height / UNITS_TALL));

const settle = (focus: number, half: number, low: number, high: number) => (high - low <= 2 * half ? (low + high) / 2 : Math.max(low + half, Math.min(high - half, focus)));

export type PlainsCamera = Camera & { k: number; focus: { x: number; z: number } };

/**
 * `bottomClear` is how many points the HUD takes at the bottom: at the map's
 * bottom edge the camera goes on past the art by that much, so someone
 * standing there is drawn above the HP and EXP bars, not under them.
 */
export const plainsCamera = (width: number, height: number, follow: { x: number; z: number }, bottomClear = 0): PlainsCamera => {
  const k = plainsScale(height);
  const focus = {
    x: settle(follow.x, width / 2 / k, MAP_ART.minX, MAP_ART.maxX),
    z: settle(follow.z, height / 2 / (k * TILT), MAP_ART.minZ, MAP_ART.maxZ + bottomClear / (k * TILT)),
  };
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

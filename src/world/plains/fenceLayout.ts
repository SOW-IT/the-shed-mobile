import { FENCE_Z, MAP_ART } from "../../../shared/plains";
import type { PlainsCamera } from "./plainsCamera";

const POST_GAP = 1.2;
const POST_WIDE = 0.17;
const POST_TALL = 0.78;
const RAIL_THICK = 0.1;
const RAIL_HEIGHTS = [0.26, 0.56] as const;
const SHADOW_DEEP = 0.22;

type FenceBox = { left: number; top: number; width: number; height: number };
type FenceLayout = { posts: FenceBox[]; rails: FenceBox[]; shadow: FenceBox; line: number };

export const fencePostXs = (): number[] => {
  const count = Math.round((MAP_ART.maxX - MAP_ART.minX) / POST_GAP);
  return Array.from({ length: count + 1 }, (_, i) => MAP_ART.minX + i * POST_GAP);
};

export const fenceLayout = (cam: PlainsCamera): FenceLayout => {
  const k = cam.k;
  const left = cam.project([MAP_ART.minX, 0, FENCE_Z]).x;
  const right = cam.project([MAP_ART.maxX, 0, FENCE_Z]).x;
  const foot = cam.project([0, 0, FENCE_Z]).y;
  const top = cam.project([0, POST_TALL, FENCE_Z]).y;
  const posts = fencePostXs().map((x) => {
    const at = cam.project([x, 0, FENCE_Z]).x;
    return { left: at - (POST_WIDE * k) / 2, top, width: POST_WIDE * k, height: foot - top };
  });
  const rails = RAIL_HEIGHTS.map((y) => {
    const middle = cam.project([0, y, FENCE_Z]).y;
    return { left, top: middle - (RAIL_THICK * k) / 2, width: right - left, height: RAIL_THICK * k };
  });
  const shadow = { left, top: foot - (SHADOW_DEEP * k) / 2, width: right - left, height: SHADOW_DEEP * k };
  return { posts, rails, shadow, line: foot };
};

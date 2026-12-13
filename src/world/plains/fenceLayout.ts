import { FENCE_Z, type MapBox } from "../../../shared/plainsLayout";
import type { PlainsCamera } from "./plainsCamera";

/** About how far apart the posts stand: a map's fence is split evenly, with a post at each end. */
const POST_GAP = 1.2;
const POST_WIDE = 0.17;
const POST_TALL = 0.78;
const RAIL_THICK = 0.1;
const RAIL_HEIGHTS = [0.26, 0.56] as const;
const SHADOW_DEEP = 0.22;
/** How wide the gap in the fence is at a gate on that side. */
const GATE_GAP = 2.4;

type FenceBox = { left: number; top: number; width: number; height: number };
type FenceLayout = { posts: FenceBox[]; rails: FenceBox[]; shadow: FenceBox; line: number };

export const fencePostXs = ({ minX, maxX }: Pick<MapBox, "minX" | "maxX">): number[] => {
  const count = Math.round((maxX - minX) / POST_GAP);
  return Array.from({ length: count + 1 }, (_, i) => minX + (i * (maxX - minX)) / count);
};

/** `gates`: where along the fence each gate through it stands. The rails stop at a post either side of it. */
export const fenceLayout = (cam: PlainsCamera, art: MapBox, gates: readonly number[] = []): FenceLayout => {
  const k = cam.k;
  const left = cam.project([art.minX, 0, FENCE_Z]).x;
  const right = cam.project([art.maxX, 0, FENCE_Z]).x;
  const foot = cam.project([0, 0, FENCE_Z]).y;
  const top = cam.project([0, POST_TALL, FENCE_Z]).y;
  const gaps = gates.map((x) => ({ from: x - GATE_GAP / 2, to: x + GATE_GAP / 2 })).sort((a, b) => a.from - b.from);
  const standing = [...fencePostXs(art).filter((x) => gaps.every((gap) => x < gap.from || x > gap.to)), ...gaps.flatMap((gap) => [gap.from, gap.to])];
  const posts = standing.map((x) => {
    const at = cam.project([x, 0, FENCE_Z]).x;
    return { left: at - (POST_WIDE * k) / 2, top, width: POST_WIDE * k, height: foot - top };
  });
  const ends = [art.minX, ...gaps.flatMap((gap) => [gap.from, gap.to]), art.maxX].map((x) => cam.project([x, 0, FENCE_Z]).x);
  const rails = RAIL_HEIGHTS.flatMap((y) => {
    const top = cam.project([0, y, FENCE_Z]).y - (RAIL_THICK * k) / 2;
    return Array.from({ length: gaps.length + 1 }, (_, i) => ({ left: ends[2 * i], top, width: ends[2 * i + 1] - ends[2 * i], height: RAIL_THICK * k }));
  });
  const shadow = { left, top: foot - (SHADOW_DEEP * k) / 2, width: right - left, height: SHADOW_DEEP * k };
  return { posts, rails, shadow, line: foot };
};

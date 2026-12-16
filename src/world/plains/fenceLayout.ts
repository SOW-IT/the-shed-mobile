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
  const count = Math.max(1, Math.round((maxX - minX) / POST_GAP));
  return Array.from({ length: count + 1 }, (_, i) => minX + (i * (maxX - minX)) / count);
};

/** `gates`: where along the fence each gate through it stands. The rails stop at a post either side of it. */
export const fenceLayout = (cam: PlainsCamera, art: MapBox, gates: readonly number[] = []): FenceLayout => {
  const k = cam.k;
  const left = cam.project([art.minX, 0, FENCE_Z]).x;
  const right = cam.project([art.maxX, 0, FENCE_Z]).x;
  const foot = cam.project([0, 0, FENCE_Z]).y;
  const top = cam.project([0, POST_TALL, FENCE_Z]).y;
  // Each gap cut to the fence's length, and gaps that meet made one (CodeRabbit on #932).
  const gaps: { from: number; to: number }[] = [];
  for (const x of [...gates].sort((a, b) => a - b)) {
    const gap = { from: Math.max(art.minX, x - GATE_GAP / 2), to: Math.min(art.maxX, x + GATE_GAP / 2) };
    const last = gaps.at(-1);
    if (gap.to <= gap.from) continue;
    if (last && gap.from <= last.to) last.to = Math.max(last.to, gap.to);
    else gaps.push(gap);
  }
  // Space each uninterrupted run independently so a gate never squeezes its last span.
  const standing = gaps.flatMap((gap, i) => {
    const minX = gaps[i - 1]?.to ?? art.minX;
    return minX === gap.from ? [minX] : fencePostXs({ minX, maxX: gap.from });
  });
  const minX = gaps.at(-1)?.to ?? art.minX;
  standing.push(...(minX === art.maxX ? [minX] : fencePostXs({ minX, maxX: art.maxX })));
  const posts = standing.map((x) => {
    const at = cam.project([x, 0, FENCE_Z]).x;
    return { left: at - (POST_WIDE * k) / 2, top, width: POST_WIDE * k, height: foot - top };
  });
  const ends = [art.minX, ...gaps.flatMap((gap) => [gap.from, gap.to]), art.maxX].map((x) => cam.project([x, 0, FENCE_Z]).x);
  const rails = RAIL_HEIGHTS.flatMap((y) => {
    const top = cam.project([0, y, FENCE_Z]).y - (RAIL_THICK * k) / 2;
    // A gate at either end of the fence leaves no rail on that side.
    return Array.from({ length: gaps.length + 1 }, (_, i) => ({ left: ends[2 * i], top, width: ends[2 * i + 1] - ends[2 * i], height: RAIL_THICK * k })).filter((rail) => rail.width > 0);
  });
  const shadow = { left, top: foot - (SHADOW_DEEP * k) / 2, width: right - left, height: SHADOW_DEEP * k };
  return { posts, rails, shadow, line: foot };
};

/** The painted strips share one post at each join. Never stretch a strip across a portal. */
export const fenceSections = ({ posts, rails }: FenceLayout) => {
  const ordered = [...posts].sort((a, b) => a.left - b.left);
  const sections: (FenceBox & { spans: number })[] = [];
  const joined = (i: number) => {
    if (i + 1 >= ordered.length) return false;
    const mid = (ordered[i].left + ordered[i + 1].left + ordered[i].width) / 2;
    return rails.some((rail) => mid >= rail.left && mid <= rail.left + rail.width);
  };
  for (let i = 0; i < ordered.length;) {
    const first = ordered[i];
    let last = i;
    while (last - i < 4 && joined(last)) last++;
    sections.push({ ...first, width: ordered[last].left - first.left + first.width, spans: last - i });
    i = joined(last) ? last : last + 1;
  }
  return sections;
};

import { describe, expect, test } from "vitest";
import { artOf, FENCE_Z, FIELD_TOP } from "../../../shared/plains";
import { fenceLayout, fencePostXs, fenceSections } from "./fenceLayout";
import { originCamera } from "./plainsCamera";

describe("the fence along the top of a map", () => {
  const art = artOf("plains1");
  const cam = originCamera(900, 700);
  const fence = fenceLayout(cam, art);

  test("posts run the whole width of the field art, evenly", () => {
    const xs = fencePostXs(art);
    expect(xs[0]).toBe(art.minX);
    expect(xs.at(-1)).toBeCloseTo(art.maxX, 9);
    expect(fence.posts).toHaveLength(xs.length);
    expect(fence.rails).toHaveLength(2);
    for (const rail of fence.rails) {
      expect(rail.left).toBeCloseTo(cam.project([art.minX, 0, FENCE_Z]).x, 9);
      expect(rail.left + rail.width).toBeCloseTo(cam.project([art.maxX, 0, FENCE_Z]).x, 9);
    }
  });

  test("a wider or narrower map's fence still has a post at each end and none far apart", () => {
    for (const wide of [19.2, 31.2, 37.2]) {
      const xs = fencePostXs({ minX: -wide / 2, maxX: wide / 2 });
      expect(xs[0]).toBe(-wide / 2);
      expect(xs.at(-1)).toBeCloseTo(wide / 2, 9);
      for (const [i, x] of xs.slice(1).entries()) expect(Math.abs(x - xs[i] - 1.2)).toBeLessThan(0.05);
    }
  });

  test("the rails sit between the posts' feet and tops, and the posts stand on the fence line", () => {
    for (const post of fence.posts) expect(post.top + post.height).toBeCloseTo(fence.line, 9);
    for (const rail of fence.rails) {
      expect(rail.top).toBeGreaterThan(fence.posts[0].top);
      expect(rail.top + rail.height).toBeLessThan(fence.line);
    }
  });

  test("a gate on the fence's side opens a gap in it, with a post either side and no rail across", () => {
    const gate = 4;
    const opened = fenceLayout(cam, art, [gate]);
    const gateAt = cam.project([gate, 0, FENCE_Z]).x;
    const across = ({ left, width }: { left: number; width: number }) => left < gateAt && left + width > gateAt;
    expect(opened.rails).toHaveLength(4);
    expect(opened.rails.some(across)).toBe(false);
    expect(fence.rails.every(across)).toBe(true);
    const beside = opened.posts.map((post) => Math.abs(post.left + post.width / 2 - gateAt) / cam.k).sort((a, b) => a - b);
    expect(beside[0]).toBeCloseTo(1.2, 9);
    expect(beside[1]).toBeCloseTo(1.2, 9);
    expect(Math.max(...opened.rails.map((rail) => rail.left + rail.width))).toBeCloseTo(cam.project([art.maxX, 0, FENCE_Z]).x, 9);
  });

  test("gates near the ends, or close together, cut the fence once and never leave a rail running backwards (CodeRabbit on #932)", () => {
    const xs = (posts: readonly { left: number; width: number }[]) => posts.map((post) => (post.left + post.width / 2 - cam.project([0, 0, FENCE_Z]).x) / cam.k);
    const edge = fenceLayout(cam, art, [art.maxX - 0.6]);
    for (const rail of edge.rails) expect(rail.width).toBeGreaterThan(0);
    expect(edge.rails).toHaveLength(2);
    expect(Math.max(...xs(edge.posts))).toBeCloseTo(art.maxX, 9);
    const pair = fenceLayout(cam, art, [1, 0]);
    expect(pair.rails).toHaveLength(4);
    for (const x of xs(pair.posts)) expect(x <= -1.2 + 1e-9 || x >= 2.2 - 1e-9, `${x}`).toBe(true);
    for (const rail of pair.rails) expect(rail.width).toBeGreaterThan(0);
  });

  test("someone at the walkable top stands in front of the fence on screen", () => {
    expect(cam.project([0, 0, FIELD_TOP]).y).toBeGreaterThan(fence.line);
  });
});

test("painted strips stop at each north gate and share a post at joins", () => {
  const cam = originCamera(900, 700);
  const layout = fenceLayout(cam, artOf("plains1"), [-6, 5]);
  const sections = fenceSections(layout);
  expect(sections.length).toBeLessThan(layout.posts.length);
  for (const post of layout.posts) {
    expect(sections.some((s) => s.left <= post.left && s.left + s.width >= post.left + post.width - 0.001)).toBe(true);
  }
  for (const gate of [-6, 5]) {
    const x = cam.project([gate, 0, FENCE_Z]).x;
    expect(sections.every((s) => x < s.left || x > s.left + s.width)).toBe(true);
  }
});

test("a gate four spans from the edge ends its strip without a duplicate cap", () => {
  const cam = originCamera(900, 700);
  const layout = fenceLayout(cam, { ...artOf("plains1"), minX: -6, maxX: 6 }, [0]);
  expect(fenceSections(layout).map((section) => section.spans)).toEqual([4, 4]);
  const offset = fenceLayout(cam, artOf("plains1"), [0.35, 7.6]);
  for (const strip of fenceSections(offset)) {
    const pitch = (strip.width - offset.posts[0].width) / strip.spans / cam.k;
    expect(pitch).toBeGreaterThan(1);
    expect(pitch).toBeLessThan(1.4);
  }
});

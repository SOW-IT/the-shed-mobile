import { describe, expect, test } from "vitest";
import { artOf, FENCE_Z, FIELD_TOP } from "../../../shared/plains";
import { fenceLayout, fencePostXs } from "./fenceLayout";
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

  test("someone at the walkable top stands in front of the fence on screen", () => {
    expect(cam.project([0, 0, FIELD_TOP]).y).toBeGreaterThan(fence.line);
  });
});

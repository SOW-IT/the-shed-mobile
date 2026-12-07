import { describe, expect, test } from "vitest";
import { FENCE_Z, FIELD_TOP, MAP_ART } from "../../../shared/plains";
import { fenceLayout, fencePostXs } from "./fenceLayout";
import { originCamera } from "./plainsCamera";

describe("the fence along the top of a map", () => {
  const cam = originCamera(900, 700);
  const fence = fenceLayout(cam);

  test("posts run the whole width of the field art, evenly", () => {
    const xs = fencePostXs();
    expect(xs[0]).toBe(MAP_ART.minX);
    expect(xs.at(-1)).toBeCloseTo(MAP_ART.maxX, 9);
    expect(fence.posts).toHaveLength(xs.length);
    expect(fence.rails).toHaveLength(2);
    for (const rail of fence.rails) {
      expect(rail.left).toBeCloseTo(cam.project([MAP_ART.minX, 0, FENCE_Z]).x, 9);
      expect(rail.left + rail.width).toBeCloseTo(cam.project([MAP_ART.maxX, 0, FENCE_Z]).x, 9);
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

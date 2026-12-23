import { expect, test } from "vitest";
import { groundAt, newGlider, terrainLod } from "../../lib/games/glider";
import { outline, terrainSlopes } from "./gliderTerrain";

test.each([6, 16, 32, 100])("Day %i: no drawn slope or bleed rises above the ridden ground", (day) => {
  const { hills, worldEnd } = newGlider(1, 1.95, day);
  for (const zoom of [1, 0.55, 0.3]) {
    const { strip, chunk } = terrainLod(zoom);
    let above = -Infinity;
    let below = -Infinity;
    let covered = 0;
    const check = (from: number, to: number) => {
      const slopes = terrainSlopes(hills, from, to, strip);
      const points = outline(slopes);
      const checkEdge = (x: number, width: number, start: number, end: number) => {
        // Include the full overlap, with probes between the renderer’s samples.
        for (let i = 0; i <= 31; i++) {
          const t = i / 31;
          const error = start + (end - start) * t - groundAt(hills, x + width * t).y;
          above = Math.max(above, error);
          below = Math.max(below, -error);
        }
      };
      expect(points[0].x).toBe(from);
      expect(points[points.length - 1].x).toBeGreaterThan(to);
      for (const [i, { x, width, start, end }] of slopes.entries()) {
        expect(x).toBeLessThanOrEqual(covered);
        covered = x + width;
        checkEdge(x, width, start, end);
        const a = points[i];
        const b = points[i + 1];
        checkEdge(a.x, b.x - a.x, a.y, b.y);
      }
    };
    for (let x = 0; x < worldEnd; x += chunk) {
      check(x, Math.min(worldEnd, x + chunk));
      if (x + chunk > worldEnd) check(worldEnd, x + chunk);
    }
    expect(covered).toBeGreaterThan(worldEnd);
    expect(above).toBeLessThanOrEqual(1e-7);
    // A flat line far under the hills would pass the first bound alone.
    expect(below).toBeLessThan(3);
  }
});

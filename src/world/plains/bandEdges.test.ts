import { describe, expect, test } from "vitest";
import { MONSTERS, ribbonPath, type MoveSpec } from "../../../shared/plains";
import { bandEdges, roundEnds } from "./bandEdges";

type Spot = { x: number; z: number };
const ribbon = MONSTERS["paper-dragon"].moves?.find((move) => move.kind === "ribbon") as MoveSpec;
const turn = (a: Spot, b: Spot, c: Spot) => Math.sign((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x));
const cross = ([a, b]: Spot[], [c, d]: Spot[]) => turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;
const sides = (edge: Spot[]) => edge.slice(1).map((p, i) => [edge[i], p]);

describe("bandEdges", () => {
  test("a straight band keeps its width all along", () => {
    const [one, other] = bandEdges([{ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 2, z: 0 }], 0.5);
    for (const [i, p] of one.entries()) expect(Math.hypot(p.x - other[i].x, p.z - other[i].z)).toBeCloseTo(1);
  });

  test("its round ends reach just as far past the line as its sides do beside it, and meet them", () => {
    const path = ribbonPath(ribbon, { from: { x: 0, z: -4 }, to: { x: 0, z: 4 } }, "terraces4");
    const sidesOf = bandEdges(path, ribbon.radius);
    for (const [n, arc] of roundEnds(path, ribbon.radius).entries()) {
      const [end, inner] = n === 0 ? [path[0], path[1]] : [path[path.length - 1], path[path.length - 2]];
      for (const p of arc) {
        expect(Math.hypot(p.x - end.x, p.z - end.z)).toBeCloseTo(ribbon.radius);
        expect((p.x - end.x) * (inner.x - end.x) + (p.z - end.z) * (inner.z - end.z)).toBeLessThan(1e-9);
      }
      for (const [i, corner] of [arc[0], arc[arc.length - 1]].entries()) {
        const side = sidesOf[i][n * (path.length - 1)];
        expect(Math.hypot(corner.x - side.x, corner.z - side.z)).toBeLessThan(1e-6);
      }
    }
  });

  // The first picture of the dragon's S (26 Dec) had a small triangle and stray lines inside each of its bends.
  test.each([4, 6, 8, 10, 12])("the Paper Dragon's S, %i long, never folds over itself", (long) => {
    const path = ribbonPath(ribbon, { from: { x: 0, z: -long / 2 }, to: { x: 0, z: long / 2 } }, "terraces4");
    for (const edge of bandEdges(path, ribbon.radius)) {
      const lines = sides(edge);
      const folds = lines.flatMap((a, i) => lines.slice(i + 2).filter((b) => cross(a, b)));
      expect(folds).toEqual([]);
    }
  });
});

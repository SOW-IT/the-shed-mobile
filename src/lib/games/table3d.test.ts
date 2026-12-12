import { describe, expect, test } from "vitest";
import { floorSlide, mixHex, nearness, project, QUARTER_TURN, quarterOf, REST_TILT, REST_YAW, RISE, shadowTip, sideSeen, sidesOf, SLAB, SQUASH, squareAt, squareCentre, tableFor, type Solid } from "./table3d";
import { TILTS } from "./tableView";

const SE_WIDTH = 276;
const TALL = 0.98;
const box: Solid = { shape: "square", w: 0.6, h: TALL, wood: "light" };
/** The sides of a square piece the viewer can see. */
const sidesSeen = (solid: Solid, yaw: number) =>
  sidesOf(solid)
    .map(({ id, length, ...side }) => ({ id, length, ...sideSeen(side, yaw + (solid.turn ?? 0), SQUASH) }))
    .filter((side) => side.facing > 0);
const YAWS = [REST_YAW, 0, 0.4, REST_YAW + QUARTER_TURN, REST_YAW - QUARTER_TURN, REST_YAW + 2 * QUARTER_TURN];

describe("the 3D table", () => {
  test("a tap on the middle of any square finds it, whichever way the board is turned, for boards of any size", () => {
    for (const n of [4, 5]) {
      for (const yaw of YAWS) {
        const table = tableFor(n, 340, yaw, TALL);
        for (let square = 0; square < n * n; square++) {
          const { x, y } = squareCentre(n, square);
          const at = project(table, x, y);
          expect(squareAt(table, at.x, at.y)).toBe(square);
        }
      }
    }
  });

  test("a tap just inside each corner of a square still finds it", () => {
    const table = tableFor(4, SE_WIDTH, REST_YAW, TALL);
    for (let square = 0; square < 16; square++) {
      const { x, y } = squareCentre(4, square);
      for (const dx of [-0.48, 0.48]) {
        for (const dy of [-0.48, 0.48]) {
          const at = project(table, x + dx, y + dy);
          expect(squareAt(table, at.x, at.y)).toBe(square);
        }
      }
    }
  });

  test("a tall piece doesn't take the tap for the empty square behind it", () => {
    const table = tableFor(4, SE_WIDTH, REST_YAW, TALL);
    const front = squareCentre(4, 9);
    const top = project(table, front.x, front.y, TALL);
    expect(squareAt(table, top.x, top.y)).toBe(5);
  });

  test("the rim counts as the square beside it, and off the board is nothing", () => {
    const table = tableFor(4, SE_WIDTH, 0, TALL);
    const rim = project(table, -2.1, -1.5);
    expect(squareAt(table, rim.x, rim.y)).toBe(0);
    const off = project(table, -2.4, -1.5);
    expect(squareAt(table, off.x, off.y)).toBeNull();
    expect(squareAt(table, 2, 2)).toBeNull();
  });

  test("the squares are 44pt apart or more on an iPhone SE", () => {
    const table = tableFor(4, SE_WIDTH, REST_YAW, TALL);
    expect(table.cell).toBeGreaterThanOrEqual(44);
    expect(table.cell * SQUASH).toBeGreaterThanOrEqual(44);
  });

  test("the board and the tallest piece on it stay inside the view however it's turned and tilted, and the view keeps its size", () => {
    for (const [n, tallest] of [[4, TALL], [5, 0.6]]) {
      const rest = tableFor(n, 340, REST_YAW, tallest);
      const edge = n / 2 + 0.16;
      const back = (n - 1) / 2;
      for (let yaw = -Math.PI; yaw <= Math.PI; yaw += 0.05) {
        for (const tilt of [TILTS.min, REST_TILT, TILTS.max]) {
          const table = tableFor(n, 340, yaw, tallest, tilt);
          expect(table.height).toBeCloseTo(rest.height);
          expect(table.rest).toBeCloseTo(rest.cell);
          for (const [x, y] of [[-edge, -edge], [edge, -edge], [-edge, edge], [edge, edge]]) {
            for (const z of [0, -SLAB]) {
              const at = project(table, x, y, z);
              expect(at.x).toBeGreaterThanOrEqual(-0.01);
              expect(at.x).toBeLessThanOrEqual(340.01);
              expect(at.y).toBeGreaterThanOrEqual(-0.01);
              expect(at.y).toBeLessThanOrEqual(table.height + 0.01);
            }
          }
          for (const [x, y] of [[-back, -back], [back, -back], [-back, back], [back, back]]) {
            expect(project(table, x, y, tallest).y - 0.34 * table.squash * table.cell).toBeGreaterThanOrEqual(-0.01);
          }
        }
      }
    }
  });

  test("nearer spots are drawn later all through a quarter turn, and a stack from the bottom up", () => {
    expect([-0.1, 0.1, QUARTER_TURN + 0.1, -QUARTER_TURN - 0.1].map(quarterOf)).toEqual([3, 0, 1, 2]);
    const spots = Array.from({ length: 16 }, (_, square) => squareCentre(4, square));
    for (let yaw = -Math.PI; yaw <= Math.PI; yaw += 0.07) {
      const table = tableFor(4, 340, yaw, TALL);
      const quarter = quarterOf(yaw);
      for (const a of spots) {
        for (const b of spots) {
          // Side by side on the board's own rows or columns: the one lower on the screen is in front.
          if ((a.x === b.x) === (a.y === b.y)) continue;
          const lower = project(table, a.x, a.y).y - project(table, b.x, b.y).y;
          if (Math.abs(lower) > 0.01) expect(Math.sign(nearness(quarter, a.x, a.y) - nearness(quarter, b.x, b.y))).toBe(Math.sign(lower));
        }
      }
    }
    expect(nearness(0, 0, 1, 0.5)).toBeGreaterThan(nearness(0, 0, 1));
    // A stack never jumps in front of the square before it.
    expect(nearness(0, 0, 0, 10)).toBeLessThan(nearness(0, 0, 1));
  });

  test("a square piece shows one side face on and two when turned, the one toward the light the brighter", () => {
    expect(sidesSeen(box, 0).map((side) => side.id)).toEqual(["front"]);
    const seen = sidesSeen(box, REST_YAW);
    expect(seen.map((side) => side.id).sort()).toEqual(["front", "left"]);
    const light = Object.fromEntries(seen.map((side) => [side.id, side.light]));
    expect(light.left).toBeGreaterThan(light.front);
    expect(sidesSeen({ ...box, turn: -REST_YAW }, REST_YAW)).toHaveLength(1);
  });

  test("the sides it shows span the whole width of the piece", () => {
    const wall: Solid = { ...box, w: 0.8, d: 0.2 };
    for (const yaw of [0.3, 0.8, 1.2, 2.5]) {
      const across = sidesSeen(wall, yaw).reduce((sum, side) => sum + side.length * side.facing, 0);
      expect(across).toBeCloseTo(0.8 * Math.abs(Math.cos(yaw)) + 0.2 * Math.abs(Math.sin(yaw)));
    }
  });

  test("a hole's floor slides toward the viewer whichever way its piece is turned", () => {
    for (const angle of [0, 0.5, 2]) {
      const { x, y } = floorSlide(0.2, angle);
      expect(x * Math.cos(angle) - y * Math.sin(angle)).toBeCloseTo(0);
      expect((x * Math.sin(angle) + y * Math.cos(angle)) * SQUASH).toBeCloseTo(0.2 * RISE);
    }
  });

  test("a taller piece throws a longer shadow, the same way for the viewer however the board is turned", () => {
    const long = shadowTip(box, 0);
    expect(Math.hypot(long.x, long.y)).toBeGreaterThan(Math.hypot(...Object.values(shadowTip({ ...box, h: 0.3 }, 0))));
    const { x, y } = shadowTip(box, 0.7);
    expect(x * Math.cos(0.7) - y * Math.sin(0.7)).toBeCloseTo(long.x);
  });

  test("mixes colours", () => {
    const grey = (channel: string) => `#${channel.repeat(3)}`;
    const [black, white] = [grey("00"), grey("ff")];
    expect(mixHex(black, white, 0.5)).toBe(grey("80"));
    expect(mixHex(black, white, 0)).toBe(black);
    expect(mixHex(black, white, 1)).toBe(white);
  });
});

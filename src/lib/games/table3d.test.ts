import { describe, expect, test } from "vitest";
import { floorSlide, mixHex, nearness, project, QUARTER_TURN, REST_YAW, RISE, shadowTip, sidesSeen, SQUASH, squareAt, squareCentre, tableFor, type Solid } from "./table3d";

const SE_WIDTH = 276;
const TALL = 0.98;
const box: Solid = { shape: "square", w: 0.6, h: TALL, wood: "light" };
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

  test("the board and the tallest piece on it stay inside the view all the way round, and the view keeps its size", () => {
    const rest = tableFor(4, 340, REST_YAW, TALL);
    for (let yaw = -Math.PI; yaw <= Math.PI; yaw += 0.05) {
      const table = tableFor(4, 340, yaw, TALL);
      expect(table.height).toBeCloseTo(rest.height);
      expect(table.rest).toBeCloseTo(rest.cell);
      for (const [x, y] of [[-2.16, -2.16], [2.16, -2.16], [-2.16, 2.16], [2.16, 2.16]]) {
        const at = project(table, x, y);
        expect(at.x).toBeGreaterThanOrEqual(-0.01);
        expect(at.x).toBeLessThanOrEqual(340.01);
        expect(at.y).toBeGreaterThanOrEqual(-0.01);
        expect(at.y).toBeLessThanOrEqual(table.height + 0.01);
      }
    }
    const back = project(rest, 1.5, -1.5, TALL);
    expect(back.y - 0.34 * SQUASH * rest.cell).toBeGreaterThanOrEqual(0);
  });

  test("nearer spots are drawn later, and a stack from the bottom up", () => {
    expect(nearness(0, 0, 1)).toBeGreaterThan(nearness(0, 0, -1));
    expect(nearness(QUARTER_TURN, 1, 0)).toBeGreaterThan(nearness(QUARTER_TURN, -1, 0));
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

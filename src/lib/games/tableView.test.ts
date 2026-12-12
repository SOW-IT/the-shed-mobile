import { describe, expect, test } from "vitest";
import { project, QUARTER_TURN, REST_TILT, REST_YAW, squareCentre, tableFor } from "./table3d";
import { aimedAt, dragged, gripped, isStraight, MAX_ZOOM, nextQuarter, REST_EYE, squareUnder, straightened, TAP_SLOP, TILTS, zoomedAt, type Eye, type Frame, type Grip, type Touch } from "./tableView";

const SE: Frame = { n: 4, width: 276, tallest: 0.98 };
const { cx, cy, cell, height } = tableFor(SE.n, SE.width, REST_YAW, SE.tallest);

/** Where a point of the board is on the screen: what the scene's own transform does. */
const seenAt = (frame: Frame, eye: Eye, x: number, y: number, z = 0) => {
  const table = tableFor(frame.n, frame.width, eye.yaw, frame.tallest, eye.tilt);
  const at = project(table, x, y, z);
  return { x: table.cx + (at.x - table.cx) * eye.zoom + eye.panX, y: table.cy + (at.y - table.cy) * eye.zoom + eye.panY };
};

/** Fingers put down one after another, moved through each step in turn, and the view and grip they end with. */
const play = (eye: Eye, downs: Touch[], ...steps: Touch[][]) => {
  let grip: Grip | null = null;
  const down: Touch[] = [];
  for (const touch of downs) {
    down.push(touch);
    grip = gripped(SE, eye, grip, [...down]);
  }
  if (!grip) throw new Error("nothing touched the board");
  let now = { grip, eye };
  for (const step of steps) now = dragged(SE, now.eye, now.grip, step);
  return now;
};
const finger = (x: number, y: number, id = 1): Touch => ({ id, x, y });
const front = finger(cx, cy + cell);
const back = finger(cx, cy - cell);
const moved = (touch: Touch, dx: number, dy: number): Touch => ({ ...touch, x: touch.x + dx, y: touch.y + dy });

describe("moving the 3D table", () => {
  test("a tap finds its square at any angle, tilt and zoom, wherever the board has been slid", () => {
    for (const frame of [SE, { n: 5, width: 340, tallest: 0.6 }]) {
      for (let yaw = -3.1; yaw < 3.1; yaw += 0.37) {
        for (const tilt of [TILTS.min, REST_TILT, TILTS.max]) {
          for (const [zoom, panX, panY] of [[1, 0, 0], [1.7, 60, -40], [MAX_ZOOM, -120, 90]]) {
            for (let square = 0; square < frame.n ** 2; square++) {
              const { x, y } = squareCentre(frame.n, square);
              const eye = { yaw, tilt, zoom, panX, panY };
              const at = seenAt(frame, eye, x + 0.4, y - 0.4);
              expect(squareUnder(frame, eye, at.x, at.y)).toBe(square);
            }
          }
        }
      }
    }
  });

  test("a finger that hardly moves is a tap, and moves nothing", () => {
    const { grip, eye } = play(REST_EYE, [front], [moved(front, TAP_SLOP - 1, 0)], [moved(front, 0, 2)]);
    expect(grip.doing).toBe("tap");
    expect(eye).toEqual(REST_EYE);
  });

  test("a finger that goes further turns the board, even when it comes back to where it started", () => {
    const out = moved(front, 60, 0);
    const { grip, eye } = play(REST_EYE, [front], [moved(front, 10, 0)], [out], [front]);
    expect(grip.doing).toBe("turn");
    expect(eye.tilt).toBe(REST_TILT);
    expect(play(REST_EYE, [front], [moved(front, 10, 0)], [out]).eye.yaw).not.toBeCloseTo(REST_YAW);
    // It starts from where the finger first counted as a drag, so the board doesn't jump.
    expect(play(REST_EYE, [front], [moved(front, 10, 0)]).eye).toEqual(REST_EYE);
  });

  test("the part of the board being held goes the way the finger does, near half or far", () => {
    for (const [held, y] of [[front, 1.5], [back, -1.5]] as const) {
      const { eye } = play(REST_EYE, [held], [moved(held, 10, 0)], [moved(held, 50, 0)]);
      expect(seenAt(SE, eye, 0, y).x).toBeGreaterThan(seenAt(SE, REST_EYE, 0, y).x + 15);
      const down = play(REST_EYE, [held], [moved(held, 0, 10)], [moved(held, 0, 60)]).eye;
      expect(Math.sign(down.tilt - REST_TILT)).toBe(Math.sign(y));
    }
  });

  test("a drag across doesn't tilt the board, and a tilt stops where the pieces stay readable", () => {
    expect(play(REST_EYE, [front], [moved(front, 10, 0)], [moved(front, 120, 14)]).eye.tilt).toBe(REST_TILT);
    expect(play(REST_EYE, [front], [moved(front, 0, 10)], [moved(front, 0, 900)]).eye.tilt).toBe(TILTS.max);
    expect(play(REST_EYE, [front], [moved(front, 0, -10)], [moved(front, 0, -900)]).eye.tilt).toBe(TILTS.min);
    // Tall (0.98) and short (0.34) still differ by a quarter of a square at the highest, and at the lowest a tall piece doesn't reach the middle of the square behind.
    expect((0.98 - 0.34) * Math.cos(TILTS.max)).toBeGreaterThan(0.23);
    expect(0.98 * Math.cos(TILTS.min)).toBeLessThan(Math.sin(TILTS.min));
  });

  test("two fingers zoom about the spot between them, within limits", () => {
    const [a, b] = [finger(cx - 30, cy, 1), finger(cx + 50, cy + 20, 2)];
    const apart = [moved(a, -20, -5), moved(b, 20, 5)];
    const { grip, eye } = play(REST_EYE, [a, b], apart);
    expect(grip.doing).toBe("pinch");
    expect(eye.zoom).toBeGreaterThan(1.4);
    const middle = { x: cx + 10, y: cy + 10 };
    const under = { x: (middle.x - cx) / 1, y: (middle.y - cy) / 1 };
    expect((middle.x - cx - eye.panX) / eye.zoom).toBeCloseTo(under.x);
    expect((middle.y - cy - eye.panY) / eye.zoom).toBeCloseTo(under.y);
    expect(play(REST_EYE, [a, b], [moved(a, -900, 0), moved(b, 900, 0)]).eye.zoom).toBe(MAX_ZOOM);
    expect(play(eye, [a, b], [moved(a, 39, 10), moved(b, -39, -10)]).eye).toMatchObject({ zoom: 1 });
  });

  test("zoomed in, two fingers slide the board, no further than its edges; at the normal zoom it stays put", () => {
    const zoomed = zoomedAt(SE, REST_EYE, 2, { x: cx, y: cy }, { x: cx, y: cy });
    const [a, b] = [finger(cx - 30, cy, 1), finger(cx + 30, cy, 2)];
    const slid = play(zoomed, [a, b], [moved(a, 25, -15), moved(b, 25, -15)]).eye;
    expect(slid).toMatchObject({ zoom: 2, yaw: REST_YAW });
    expect(slid.panX - zoomed.panX).toBeCloseTo(25);
    expect(slid.panY - zoomed.panY).toBeCloseTo(-15);
    const far = play(zoomed, [a, b], [moved(a, 900, 900), moved(b, 900, 900)]).eye;
    expect(far.panX).toBeCloseTo(SE.width / 2);
    expect(far.panY).toBeCloseTo(height / 2);
    const still = play(REST_EYE, [a, b], [moved(a, 40, 40), moved(b, 40, 40)]).eye;
    expect([still.panX, still.panY].map(Math.abs)).toEqual([0, 0]);
  });

  test("a second finger or a lifted one never leaves a tap behind, or a turn after a pinch", () => {
    const { grip, eye } = play(REST_EYE, [front, { ...back, id: 2 }]);
    expect(grip.doing).toBe("pinch");
    const spent: Grip = { ...grip, doing: "spent" };
    expect(dragged(SE, eye, spent, [moved(front, 80, 0)])).toEqual({ grip: spent, eye });
  });

  test("turned while zoomed in, it turns about what's in the middle of the view", () => {
    const zoomed: Eye = { ...REST_EYE, zoom: 2, panX: 40, panY: -30 };
    const now = aimedAt(SE, zoomed, REST_YAW + 0.5, REST_TILT);
    const table = tableFor(4, SE.width, REST_YAW, SE.tallest);
    const [sx, sy] = [-40 / (2 * table.cell), 30 / (2 * table.cell * table.squash)];
    const spot = { x: sx * Math.cos(-REST_YAW) - sy * Math.sin(-REST_YAW), y: sx * Math.sin(-REST_YAW) + sy * Math.cos(-REST_YAW) };
    const at = seenAt(SE, now, spot.x, spot.y);
    expect(at.x).toBeCloseTo(cx);
    expect(Math.abs(at.y - tableFor(4, SE.width, now.yaw, SE.tallest).cy)).toBeLessThan(0.01);
  });

  test("the arrows go to the next straight view from any angle, and back to normal takes the short way", () => {
    expect(nextQuarter(REST_YAW, 1)).toBeCloseTo(REST_YAW + QUARTER_TURN);
    expect(nextQuarter(REST_YAW, -1)).toBeCloseTo(REST_YAW - QUARTER_TURN);
    expect(nextQuarter(REST_YAW + 0.8, 1)).toBeCloseTo(REST_YAW + QUARTER_TURN);
    expect(nextQuarter(REST_YAW + 0.8, -1)).toBeCloseTo(REST_YAW);
    // All but there already: on to the next.
    expect(nextQuarter(REST_YAW - 0.05, 1)).toBeCloseTo(REST_YAW + QUARTER_TURN);
    expect(isStraight(REST_EYE)).toBe(true);
    expect(isStraight({ ...REST_EYE, yaw: REST_YAW - 3 * QUARTER_TURN })).toBe(true);
    for (const off of [{ yaw: 0.4 }, { tilt: TILTS.max }, { zoom: 1.5 }]) {
      expect(isStraight({ ...REST_EYE, ...off })).toBe(false);
      expect(isStraight(straightened({ ...REST_EYE, ...off }))).toBe(true);
    }
    expect(straightened({ ...REST_EYE, yaw: REST_YAW + 5 }).yaw).toBeCloseTo(REST_YAW + 3 * QUARTER_TURN);
  });
});

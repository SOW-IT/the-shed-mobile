import { describe, expect, test } from "vitest";
import { KICK_TOUCH, restingBall, type Ball } from "../../shared/ball";
import { WALK_SPEED, type Walk } from "../../shared/world";
import { missedTouch } from "./missedKick";

// A ball resting at the origin, and a walk along z straight through it, 3 units each side.
const BALL: Ball = { ...restingBall(), x: 0, z: 0 };
const THROUGH: Walk = { fromX: 0, fromZ: -3, toX: 0, toZ: 3, startedAt: 0 };
const msTo = (distance: number) => (distance / WALK_SPEED) * 1000;

describe("missedTouch", () => {
  test("a walk that passed through the ball while the stage stood still reaches it on the way", () => {
    const hit = missedTouch(THROUGH, BALL, 0, msTo(6));
    expect(hit).not.toBeNull();
    // It's caught as it comes within reach, before the ball, not past it.
    expect(hit!.me.z).toBeLessThan(0);
    expect(hit!.me.z).toBeGreaterThan(-KICK_TOUCH - 0.2);
    expect(hit!.me.heading).toBeCloseTo(0);
  });

  test("a walk that never comes within reach misses", () => {
    expect(missedTouch({ ...THROUGH, fromX: 1, toX: 1 }, BALL, 0, msTo(6))).toBeNull();
  });

  test("the stretch is only the one the stage stood still for", () => {
    // Stood still from the start to half a unit out: the ball was still ahead.
    expect(missedTouch(THROUGH, BALL, 0, msTo(2))).toBeNull();
  });

  test("touching the ball when the stage stopped doesn't kick it again", () => {
    // Stopped already in reach (that touch was kicked when it began), resumed past it.
    expect(missedTouch(THROUGH, BALL, msTo(3), msTo(6))).toBeNull();
  });

  test("reaching where the ball is after the walk has ended isn't a kick", () => {
    const stopsShort: Walk = { fromX: 0, fromZ: -3, toX: 0, toZ: -1, startedAt: 0 };
    expect(missedTouch(stopsShort, BALL, 0, msTo(6))).toBeNull();
  });
});

import { describe, expect, test } from "vitest";
import { newChase, stepChase, swipe, type ChaseState, type Swipe } from "./chase";
import { SWIPE_MIN, touchDown, touchMove, type ChaseTouch } from "./chaseTouch";

/** Drags a finger through the points given, and returns every swipe it made. */
const drag = (start: ChaseTouch, points: [number, number][]) => {
  const swipes: Swipe[] = [];
  let touch = start;
  for (const [x, y] of points) {
    const moved = touchMove(touch, x, y);
    touch = moved.touch;
    if (moved.swipe) swipes.push(moved.swipe);
  }
  return { swipes, touch };
};

describe("one touch, one action", () => {
  test("a finger that moves far enough swipes, the way it mostly went", () => {
    expect(drag(touchDown(100, 100), [[100 - SWIPE_MIN, 104]]).swipes).toEqual(["left"]);
    expect(drag(touchDown(100, 100), [[100 + SWIPE_MIN, 96]]).swipes).toEqual(["right"]);
    expect(drag(touchDown(100, 100), [[103, 100 - SWIPE_MIN]]).swipes).toEqual(["up"]);
    expect(drag(touchDown(100, 100), [[97, 100 + SWIPE_MIN]]).swipes).toEqual(["down"]);
    expect(drag(touchDown(100, 100), [[100 + SWIPE_MIN - 1, 100]]).swipes).toEqual([]);
  });

  test("dragging on, or holding, after a swipe does nothing more: one lane, not two", () => {
    const points: [number, number][] = [];
    for (let x = 100; x <= 400; x += 6) points.push([x, 100]);
    // Held still at the end, for a long time.
    for (let i = 0; i < 200; i++) points.push([400, 100]);
    const { swipes, touch } = drag(touchDown(100, 100), points);
    expect(swipes).toEqual(["right"]);
    expect(touch.used).toBe(true);
    // And in the run: from the left lane, that whole drag moves you to the middle, not across the path.
    let state: ChaseState = { ...newChase(1), lane: -1, laneX: -1 };
    for (const way of swipes) state = swipe(state, way);
    for (let i = 0; i < 60; i++) state = stepChase(state, 1 / 60);
    expect(state.lane).toBe(0);
    expect(state.laneX).toBe(0);
  });

  test("a finger that changes its mind after swiping doesn't swipe again: no jump on the end of a lane change", () => {
    const { swipes } = drag(touchDown(200, 400), [[160, 400], [160, 300], [300, 300], [300, 500]]);
    expect(swipes).toEqual(["left"]);
  });

  test("lifting and coming down again swipes again", () => {
    const first = drag(touchDown(100, 100), [[160, 100], [220, 100]]);
    const second = drag(touchDown(220, 100), [[280, 100], [340, 100]]);
    expect([...first.swipes, ...second.swipes]).toEqual(["right", "right"]);
  });

  test("the touch that starts the run is its action: dragging it on does nothing", () => {
    expect(drag(touchDown(100, 300, true), [[100, 200], [200, 200]]).swipes).toEqual([]);
  });
});

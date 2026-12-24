import { describe, expect, test } from "vitest";
import { between, canZoom, draggedBy, FIT, FLATTEST, isFit, keepInView, leanTo, lookAhead, onScreen, openOn, pinned, STEEPEST, wrapped, zoomStep, zoomTo } from "./golfView";

const SIZE = { width: 390, height: 844 };
const MIDDLE = { x: 195, y: 422 };

describe("zooming", () => {
  test("a pinch keeps the spot between the fingers under them", () => {
    const from = zoomTo(FIT, 2, MIDDLE, MIDDLE, SIZE);
    const held = { x: 150, y: 400 };
    const to = { x: 170, y: 380 };
    const spot = { x: (held.x - from.x) / from.zoom, y: (held.y - from.y) / from.zoom };
    const on = onScreen(zoomTo(from, 2.5, held, to, SIZE), spot);
    expect(on.x).toBeCloseTo(to.x, 6);
    expect(on.y).toBeCloseTo(to.y, 6);
  });

  test("it stops at both ends", () => {
    const close = zoomTo(FIT, 99, MIDDLE, MIDDLE, SIZE);
    const far = zoomTo(FIT, 0.01, MIDDLE, MIDDLE, SIZE);
    expect(canZoom(close, true)).toBe(false);
    expect(canZoom(far, false)).toBe(false);
  });

  test("the buttons stop at the whole course on the way past", () => {
    const near = { ...FIT, zoom: 1.2 };
    const far = { ...FIT, zoom: 0.8 };
    expect(zoomStep(near, false, MIDDLE, SIZE).zoom).toBe(1);
    expect(zoomStep(far, true, MIDDLE, SIZE).zoom).toBe(1);
  });

  test("a hole opens close on the ball, low down, with the way ahead above it", () => {
    const tee = { x: 230, y: 640 };
    const view = openOn(tee, SIZE);
    expect(view.zoom).toBeGreaterThan(1);
    expect(onScreen(view, tee).x).toBeCloseTo(195, 6);
    expect(onScreen(view, tee).y).toBeGreaterThan(SIZE.height * 0.65);
    expect(lookAhead(view, tee, SIZE)).toBe(view);
  });

  test("a zoomed-in ball that has stopped up the screen is brought down again", () => {
    const view = openOn({ x: 230, y: 640 }, SIZE);
    const at = onScreen(lookAhead(view, { x: 230, y: 200 }, SIZE), { x: 230, y: 200 });
    expect(at.y).toBeCloseTo(SIZE.height / 2, 6);
  });

  test("a turn keeps the ball where it is, however far that moves the course, and a pinch after it doesn't jump", () => {
    const turned = { ...pinned(zoomTo(FIT, 1.5, MIDDLE, MIDDLE, SIZE), { x: 20, y: 100 }, { x: 300, y: 620 }) };
    expect(onScreen(turned, { x: 20, y: 100 })).toEqual({ x: 300, y: 620 });
    const next = zoomTo(turned, turned.zoom, MIDDLE, { x: MIDDLE.x + 1, y: MIDDLE.y + 1 }, SIZE);
    expect(Math.hypot(next.x - turned.x, next.y - turned.y)).toBeLessThan(2);
  });

  test("a rolling ball stays in the picture", () => {
    const view = zoomTo(FIT, 2.5, MIDDLE, MIDDLE, SIZE);
    const ball = { x: 60, y: 120 };
    const at = onScreen(keepInView(view, ball, SIZE), ball);
    expect(at.x).toBeGreaterThan(0);
    expect(at.y).toBeGreaterThan(0);
    expect(keepInView(view, MIDDLE, SIZE)).toBe(view);
  });
});

describe("dragging", () => {
  test("sideways turns all the way round without a jump, and never tilts", () => {
    let last = FIT;
    let total = 0;
    for (let dx = 5; dx <= 900; dx += 5) {
      const view = draggedBy(FIT, dx, 0);
      const step = wrapped(last.turn - view.turn);
      expect(step).toBeGreaterThan(0);
      expect(step).toBeLessThan(5);
      expect(view.tilt).toBe(FIT.tilt);
      total += step;
      last = view;
    }
    expect(total).toBeGreaterThanOrEqual(359.9);
  });

  test("sideways settles on the square-on views, and stays put when the finger does", () => {
    expect(Math.abs(draggedBy({ ...FIT, turn: 45 }, -100, 0).turn - 90)).toBeLessThan(5 * 0.4);
    for (const turn of [-179, -91, -4, 0, 3, 20, 88]) expect(draggedBy({ ...FIT, turn }, 0, 0).turn).toBeCloseTo(turn, 9);
  });

  test("up and down tilts, stops at the ends, and never turns", () => {
    expect(draggedBy(FIT, 0, 900)).toEqual({ ...FIT, tilt: STEEPEST });
    expect(draggedBy(FIT, 0, -900)).toEqual({ ...FIT, tilt: FLATTEST });
  });
});

test("turning goes the short way and lands exactly", () => {
  const from = leanTo(FIT, 170, 48);
  const to = leanTo(FIT, -170, 60);
  expect(Math.abs(between(from, to, 0.5).turn)).toBeCloseTo(180, 6);
  expect(between(from, to, 1)).toEqual(to);
  expect(isFit(between(to, FIT, 1))).toBe(true);
});

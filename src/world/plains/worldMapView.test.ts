import { describe, expect, test } from "vitest";
import { PLAINS } from "../../../shared/plains";
import { HEIGHT, type MapPlace, METRO_PANEL, REGIONS, SPOTS, UNDERGROUND, WIDTH } from "./worldMapLayout";
import {
  type Box,
  canZoom,
  clampCamera,
  COMPACT_BELOW,
  COMPACT_LABEL_SIZE,
  COMPACT_MARK,
  detailAt,
  DOT,
  fitCamera,
  fitScale,
  isFit,
  markScale,
  MAX_SCALE,
  MIN_SCALE,
  onScreen,
  openingCamera,
  panCamera,
  pastSlop,
  doubleTapCamera,
  DOUBLE_TAP_MS,
  DOUBLE_TAP_REACH,
  DRAG_SLOP,
  fingersCamera,
  gripCamera,
  gripOf,
  type Finger,
  pinchCamera,
  revealHere,
  revealSpot,
  REGION_TITLE_FONT,
  regionTitleBox,
  regionTitleScale,
  regionTitlesFar,
  shortName,
  spotBoxes,
  pairTap,
  stepCamera,
  tapsTogether,
  touchBox,
  wheelCamera,
  ZOOM_STEP,
  zoomAt,
  zoomRange,
} from "./worldMapView";

// The smallest phone held sideways, whose whole screen the map fills (since 14 Dec; 619x267 was the card it sat in before).
const PHONE = { width: 667, height: 375 };
const TABLET = { width: 852, height: 389 };
const places = Object.keys(SPOTS) as MapPlace[];
const titleOf = (place: MapPlace) => (place === "garden" ? "The Garden" : PLAINS[place].title);
const TOUCH = 0.5;
const apart = (a: Box, b: Box) => a.right <= b.left + TOUCH || b.right <= a.left + TOUCH || a.bottom <= b.top + TOUCH || b.bottom <= a.top + TOUCH;
const at = (b: Box, point: { x: number; y: number }): Box => ({ left: b.left + point.x, right: b.right + point.x, top: b.top + point.y, bottom: b.bottom + point.y });
// The zooms where the marks change, as well as 40 between the least and the most: the names are at their largest for
// the marks just as they get their label paper back (0.6), and spaced zooms stepped over it, where The Caverns' name
// touched The Lantern Camp's.
const TITLES_NEAR_FROM = 0.6;
const scales = [...Array.from({ length: 40 }, (_, i) => MIN_SCALE + ((MAX_SCALE - MIN_SCALE) * i) / 39), TITLES_NEAR_FROM, COMPACT_BELOW].sort((a, b) => a - b);

describe("the World map's camera", () => {
  test("opens at the given scale centred on where you are, and never leaves the board's edge inside the window", () => {
    const camera = openingCamera(1.5, SPOTS.plains3, PHONE);
    expect(camera.scale).toBe(1.5);
    expect(onScreen(camera, SPOTS.plains3).x).toBeCloseTo(PHONE.width / 2, 5);
    expect(openingCamera(1.5, SPOTS.garden, PHONE).x).toBe(0);
    expect(openingCamera(1.5, null, PHONE)).toEqual({ scale: 1.5, x: 0, y: 0 });
    const far = openingCamera(1.5, { x: WIDTH, y: HEIGHT }, PHONE);
    expect(far.x).toBe(PHONE.width - WIDTH * 1.5);
    expect(far.y).toBe(PHONE.height - HEIGHT * 1.5);
  });

  test("a board smaller than the window sits in its middle, with sea round it", () => {
    const small = clampCamera({ scale: 0.4, x: -300, y: 40 }, TABLET);
    expect(small.x).toBe((TABLET.width - WIDTH * 0.4) / 2);
    expect(small.y).toBe((TABLET.height - HEIGHT * 0.4) / 2);
  });

  test("zooming keeps the point under the fingers or pointer where it was", () => {
    const range = zoomRange(PHONE, 1);
    const start = openingCamera(1, SPOTS.plains3, PHONE);
    const focal = onScreen(start, SPOTS.plains3);
    const zoomed = zoomAt(start, 2, focal, PHONE, range);
    expect(zoomed.scale).toBe(2);
    expect(onScreen(zoomed, SPOTS.plains3).x).toBeCloseTo(focal.x, 5);
    expect(onScreen(zoomed, SPOTS.plains3).y).toBeCloseTo(focal.y, 5);
  });

  test("a pinch follows its fingers as they move, from where it started", () => {
    const range = zoomRange(PHONE, 1);
    const start = openingCamera(1.5, SPOTS.plains2, PHONE);
    const startFocal = onScreen(start, SPOTS.plains2);
    const moved = { x: startFocal.x + 20, y: startFocal.y - 10 };
    const pinched = pinchCamera(start, 1.2, startFocal, moved, PHONE, range);
    expect(pinched.scale).toBeCloseTo(1.8, 5);
    expect(onScreen(pinched, SPOTS.plains2).x).toBeCloseTo(moved.x, 5);
    expect(onScreen(pinched, SPOTS.plains2).y).toBeCloseTo(moved.y, 5);
  });

  test("zoom stays between the whole board fitting the window and the most zoom, and never below today's framing's own floor", () => {
    const range = zoomRange(PHONE, 1);
    expect(range.least).toBeCloseTo(fitScale(PHONE), 5);
    expect(range.least).toBeLessThan(1);
    expect(range.most).toBe(MAX_SCALE);
    const start = openingCamera(1, SPOTS.garden, PHONE);
    expect(zoomAt(start, 99, { x: 0, y: 0 }, PHONE, range).scale).toBe(MAX_SCALE);
    expect(zoomAt(start, 0.01, { x: 0, y: 0 }, PHONE, range).scale).toBe(range.least);
    expect(fitScale({ width: 100, height: 100 })).toBe(MIN_SCALE);
    expect(zoomRange({ width: 3000, height: 3000 }, 1.4)).toEqual({ least: 1.4, most: 2.8 });
  });

  test("fit all shows the whole board on every iPhone held sideways, the smallest (375 high) too", () => {
    for (const screen of [375, 390, 393, 402, 430, 440]) {
      const window = { width: 2.17 * screen, height: screen };
      const fit = fitCamera(window, zoomRange(window, 1));
      expect(HEIGHT * fit.scale, `${screen} high`).toBeLessThanOrEqual(window.height + 1e-9);
    }
  });

  test("fit all shows the whole board inside the window", () => {
    const range = zoomRange(PHONE, 1);
    const fit = fitCamera(PHONE, range);
    expect(fit.x).toBeGreaterThanOrEqual(0);
    expect(fit.y).toBeGreaterThanOrEqual(0);
    expect(fit.x + WIDTH * fit.scale).toBeLessThanOrEqual(PHONE.width + 1e-9);
    expect(fit.y + HEIGHT * fit.scale).toBeLessThanOrEqual(PHONE.height + 1e-9);
    expect(isFit(fit, PHONE, range)).toBe(true);
    expect(isFit(openingCamera(1.5, null, PHONE), PHONE, range)).toBe(false);
  });

  test("the buttons step by a set factor, round where you are while you're in the window, and stop at the ends", () => {
    const range = zoomRange(PHONE, 1);
    const start = openingCamera(1, SPOTS.plains2, PHONE);
    const mine = onScreen(start, SPOTS.plains2);
    const closer = stepCamera(start, 1, SPOTS.plains2, PHONE, range);
    expect(closer.scale).toBeCloseTo(ZOOM_STEP, 5);
    expect(onScreen(closer, SPOTS.plains2).x).toBeCloseTo(mine.x, 5);
    expect(onScreen(closer, SPOTS.plains2).y).toBeCloseTo(mine.y, 5);
    const away = stepCamera(openingCamera(2, SPOTS.garden, PHONE), -1, SPOTS.forest3, PHONE, range);
    expect(away.scale).toBeCloseTo(2 / ZOOM_STEP, 5);
    let camera = start;
    for (let i = 0; i < 10; i++) camera = stepCamera(camera, 1, null, PHONE, range);
    expect(camera.scale).toBe(MAX_SCALE);
    expect(canZoom(camera, 1, range)).toBe(false);
    expect(canZoom(camera, -1, range)).toBe(true);
    for (let i = 0; i < 10; i++) camera = stepCamera(camera, -1, null, PHONE, range);
    expect(camera.scale).toBe(range.least);
    expect(canZoom(camera, -1, range)).toBe(false);
  });

  test("zooming in with the buttons keeps your 'You are here' mark whole in the window, not only your dot", () => {
    const range = zoomRange(PHONE, 1);
    let camera = openingCamera(1, SPOTS.garden, PHONE);
    for (let i = 0; i < 4; i++) {
      camera = stepCamera(camera, 1, SPOTS.garden, PHONE, range);
      const at = onScreen(camera, SPOTS.garden);
      const tag = spotBoxes(camera.scale, "The Garden").here;
      expect(at.x + tag.left, `step ${i}`).toBeGreaterThanOrEqual(0);
      expect(at.y + tag.top, `step ${i}`).toBeGreaterThanOrEqual(0);
      expect(at.x + tag.right, `step ${i}`).toBeLessThanOrEqual(PHONE.width);
    }
    const tucked = revealHere({ scale: 2, x: -60, y: 0 }, SPOTS.garden, PHONE);
    expect(onScreen(tucked, SPOTS.garden).x + spotBoxes(2, "The Garden").here.left).toBeGreaterThanOrEqual(0);
    const wide = { width: 40, height: 40 };
    expect(revealHere({ scale: 2, x: -60, y: -20 }, SPOTS.garden, wide)).toEqual(clampCamera({ scale: 2, x: -60, y: -20 }, wide));
  });

  test("focusing a place off the window pans just enough to show it, and leaves a shown one alone", () => {
    const camera = openingCamera(2, SPOTS.garden, PHONE);
    let moved = 0;
    for (const place of ["plains1", "forest1", "beach1"] as const) {
      const title = PLAINS[place].title;
      const shown = revealSpot(camera, SPOTS[place], title, PHONE);
      const at = onScreen(shown, SPOTS[place]);
      const box = touchBox(2, title);
      expect(at.x + box.left, place).toBeGreaterThanOrEqual(-0.5);
      expect(at.x + box.right, place).toBeLessThanOrEqual(PHONE.width + 0.5);
      expect(at.y + box.top, place).toBeGreaterThanOrEqual(-0.5);
      expect(at.y + box.bottom, place).toBeLessThanOrEqual(PHONE.height + 0.5);
      expect(revealSpot(shown, SPOTS[place], title, PHONE), `${place} again`).toEqual(shown);
      if (shown.x !== camera.x || shown.y !== camera.y) moved++;
    }
    expect(moved, "at least one of them started off the window").toBeGreaterThan(0);
  });

  test("dragging pans, and stops at the board's edges", () => {
    const start = openingCamera(1.5, SPOTS.plains2, PHONE);
    const moved = panCamera(start, -30, 10, PHONE);
    expect(moved.x).toBeCloseTo(start.x - 30, 5);
    expect(panCamera(start, 5000, 5000, PHONE)).toMatchObject({ x: 0, y: 0 });
  });

  describe("fingers on the map", () => {
    const range = zoomRange(PHONE, 1);
    const start = openingCamera(1.5, SPOTS.plains2, PHONE);
    const under = (camera: typeof start, at: { x: number; y: number }) => ({ x: (at.x - camera.x) / camera.scale, y: (at.y - camera.y) / camera.scale });
    const finger = (id: number, x: number, y: number): Finger => ({ id, x, y });
    const drag = (camera: typeof start, path: Finger[][]) => path.slice(1).reduce((was, now, i) => fingersCamera(was, path[i] ?? [], now, PHONE, range), camera);

    test("a drag keeps the map point under the finger under it, step after step", () => {
      const down = finger(1, 300, 130);
      const spot = under(start, down);
      const path = [0, 1, 2, 3, 4].map((step) => [finger(1, 300 - step * 12, 130 + step * 5)]);
      const end = drag(start, path);
      const lifted = path.at(-1)?.[0] ?? down;
      expect(end.scale).toBe(start.scale);
      expect(under(end, lifted).x).toBeCloseTo(spot.x, 5);
      expect(under(end, lifted).y).toBeCloseTo(spot.y, 5);
    });

    test("it moves the map as far as the finger, whatever the zoom", () => {
      for (const scale of [1, 1.5, MAX_SCALE]) {
        const camera = openingCamera(scale, SPOTS.plains2, PHONE);
        const moved = fingersCamera(camera, [finger(1, 300, 130)], [finger(1, 290, 132)], PHONE, range);
        expect(moved, `at ${scale}`).toEqual({ scale, x: camera.x - 10, y: camera.y + 2 });
      }
    });

    test("a pinch zooms round the point between the fingers, and pans with them", () => {
      const was = [finger(1, 250, 130), finger(2, 350, 130)];
      const spot = under(start, { x: 300, y: 130 });
      const now = [finger(1, 220, 120), finger(2, 360, 120)];
      const pinched = fingersCamera(start, was, now, PHONE, range);
      expect(pinched.scale).toBeCloseTo(Math.min(range.most, start.scale * 1.4), 5);
      expect(under(pinched, { x: 290, y: 120 }).x).toBeCloseTo(spot.x, 5);
      expect(under(pinched, { x: 290, y: 120 }).y).toBeCloseTo(spot.y, 5);
    });

    test("putting a second finger down or lifting one moves nothing", () => {
      const one = [finger(1, 300, 130)];
      const two = [finger(1, 300, 130), finger(2, 360, 160)];
      expect(fingersCamera(start, one, two, PHONE, range)).toEqual(clampCamera(start, PHONE));
      expect(fingersCamera(start, two, one, PHONE, range)).toEqual(clampCamera(start, PHONE));
      expect(fingersCamera(start, one, [finger(3, 10, 10)], PHONE, range)).toEqual(clampCamera(start, PHONE));
    });

    test("pinch, lift one finger, carry on dragging: no jump, and the map follows the finger left", () => {
      const pinched = drag(start, [
        [finger(1, 250, 130), finger(2, 350, 130)],
        [finger(1, 240, 130), finger(2, 360, 130)],
      ]);
      const left = finger(2, 360, 130);
      const spot = under(pinched, left);
      const lifted = fingersCamera(pinched, [finger(1, 240, 130), left], [left], PHONE, range);
      expect(lifted).toEqual(clampCamera(pinched, PHONE));
      const dragged = fingersCamera(lifted, [left], [finger(2, 330, 140)], PHONE, range);
      expect(under(dragged, { x: 330, y: 140 }).x).toBeCloseTo(spot.x, 5);
      expect(under(dragged, { x: 330, y: 140 }).y).toBeCloseTo(spot.y, 5);
    });

    test("at an edge the map stops, and it comes back the moment the finger turns round", () => {
      const atEdge = fingersCamera(start, [finger(1, 300, 130)], [finger(1, 300 + 5000, 130)], PHONE, range);
      expect(atEdge.x).toBe(0);
      const back = fingersCamera(atEdge, [finger(1, 5300, 130)], [finger(1, 5280, 130)], PHONE, range);
      expect(back.x).toBeCloseTo(-20, 5);
    });

    /** Two fingers 100 apart pan `by` along the line between them, 6 points a frame, both moves in each frame. */
    const panTogether = (camera: typeof start, window: typeof PHONE, by: number, y = 130) => {
      const at = (moved: number) => [finger(1, 150 + moved, y), finger(2, 250 + moved, y)];
      const within = zoomRange(window, 1);
      let grip = gripOf(camera, at(0));
      let now = camera;
      for (let moved = 6; moved <= Math.abs(by); moved += 6) ({ camera: now, grip } = gripCamera(grip, now, at(moved * Math.sign(by)), window, within));
      return now;
    };

    test("two fingers moving together pan without zooming, at the most zoom, the least, and pressed against an edge (Fable on #954)", () => {
      const top = clampCamera({ ...start, scale: range.most }, PHONE);
      const panned = panTogether(top, PHONE, -48);
      expect(panned).toEqual({ scale: range.most, x: top.x - 48, y: top.y });
      const upright = { width: 390, height: 844 };
      const upRange = zoomRange(upright, 1);
      const whole = clampCamera({ scale: upRange.least, x: 0, y: 0 }, upright);
      for (const by of [60, -60]) expect(panTogether(whole, upright, by, 400), `whole map, ${by}`).toEqual(whole);
      const atLeft = clampCamera({ scale: upRange.most, x: 0, y: -300 }, upright);
      expect(panTogether(atLeft, upright, 60, 400)).toEqual(atLeft);
      // Pushed 60 into the edge, then back 30: the map comes away from it at once.
      let grip = gripOf(atLeft, [finger(1, 150, 400), finger(2, 250, 400)]);
      let camera = atLeft;
      for (const moved of [30, 60, 30]) ({ camera, grip } = gripCamera(grip, camera, [finger(1, 150 + moved, 400), finger(2, 250 + moved, 400)], upright, upRange));
      expect(camera.x).toBeCloseTo(-30, 5);
    });

    test("at the most zoom against an edge, a two-finger pan that comes one finger at a time doesn't zoom out (CodeRabbit on #954)", () => {
      const twoRange = { least: range.least, most: 2 };
      const atEdge = { scale: 2, x: 0, y: -200 };
      let grip = gripOf(atEdge, [finger(1, 250, 130), finger(2, 350, 130)]);
      let camera = atEdge;
      for (const now of [
        [finger(1, 250, 130), finger(2, 355, 130)],
        [finger(1, 255, 130), finger(2, 355, 130)],
      ])
        ({ camera, grip } = gripCamera(grip, camera, now, PHONE, twoRange));
      expect(camera).toEqual(atEdge);
    });

    test("a grip is measured from where the fingers took hold, and starts again where the map is when a finger changes", () => {
      const grip = gripOf(start, [finger(1, 300, 130)]);
      const moved = gripCamera(grip, start, [finger(1, 290, 130)], PHONE, range);
      expect(moved.grip).toBe(grip);
      expect(moved.camera.x).toBeCloseTo(start.x - 10, 5);
      const second = gripCamera(moved.grip, moved.camera, [finger(1, 290, 130), finger(2, 350, 160)], PHONE, range);
      expect(second.camera).toBe(moved.camera);
      expect(second.grip).toEqual(gripOf(moved.camera, [finger(1, 290, 130), finger(2, 350, 160)]));
    });

    test("an edge stops the map on its own axis, and it comes back the moment the finger turns round", () => {
      const grip = gripOf(start, [finger(1, 300, 130)]);
      const edge = gripCamera(grip, start, [finger(1, 5300, 140)], PHONE, range);
      expect(edge.camera.x).toBe(0);
      expect(edge.camera.y).toBeCloseTo(start.y + 10, 5);
      expect(edge.grip.fingers).toBe(grip.fingers);
      const back = gripCamera(edge.grip, edge.camera, [finger(1, 5280, 150)], PHONE, range).camera;
      expect(back.x).toBeCloseTo(-20, 5);
      expect(back.y).toBeCloseTo(start.y + 20, 5);
    });

    test("a pinch past the most zoom zooms back out once the fingers close in a little, not only back where the limit was (Fable on #954)", () => {
      const from = clampCamera({ ...start, scale: 1.6 }, PHONE);
      const two = [finger(1, 250, 130), finger(2, 350, 130)];
      const apart = (times: number) => [finger(1, 300 - 50 * times, 130), finger(2, 300 + 50 * times, 130)];
      let { camera, grip } = gripCamera(gripOf(from, two), from, apart(3), PHONE, range);
      expect(camera.scale).toBe(range.most);
      ({ camera, grip } = gripCamera(grip, camera, apart(2.7), PHONE, range));
      expect(camera.scale, "past the limit, a closing pinch zooms out within a tenth").toBeLessThan(range.most);
      expect(camera.scale).toBeCloseTo((range.most * 1.05 * 2.7) / 3, 5);
    });

    test("lifting one finger of a pinch keeps its zoom, and the finger left drags on from there", () => {
      const two = [finger(1, 250, 130), finger(2, 350, 130)];
      const spread = [finger(1, 230, 130), finger(2, 370, 130)];
      const pinched = gripCamera(gripOf(start, two), start, spread, PHONE, range);
      expect(pinched.camera.scale).toBeCloseTo(Math.min(range.most, start.scale * 1.4), 5);
      const left = finger(2, 370, 130);
      const lifted = gripCamera(pinched.grip, pinched.camera, [left], PHONE, range);
      expect(lifted.camera).toBe(pinched.camera);
      const spot = { x: (left.x - lifted.camera.x) / lifted.camera.scale, y: (left.y - lifted.camera.y) / lifted.camera.scale };
      const dragged = gripCamera(lifted.grip, lifted.camera, [finger(2, 340, 140)], PHONE, range).camera;
      expect(dragged.scale).toBe(pinched.camera.scale);
      expect((340 - dragged.x) / dragged.scale).toBeCloseTo(spot.x, 5);
      expect((140 - dragged.y) / dragged.scale).toBeCloseTo(spot.y, 5);
    });

    test("fingers too close together to measure don't zoom", () => {
      const same = [finger(1, 300, 130), finger(2, 300, 130)];
      expect(fingersCamera(start, same, [finger(1, 290, 130), finger(2, 310, 130)], PHONE, range).scale).toBe(start.scale);
    });

    test("a touch is a drag only once a finger is past the slop", () => {
      const down = [finger(1, 100, 100)];
      expect(pastSlop(down, [finger(1, 100 + DRAG_SLOP, 100)])).toBe(false);
      expect(pastSlop(down, [finger(1, 100 + DRAG_SLOP + 1, 100)])).toBe(true);
      expect(pastSlop(down, [finger(2, 400, 100)])).toBe(false);
    });

    test("a double tap's second tap lands near its first: a tap on one place and another far off is no double tap", () => {
      expect(tapsTogether(null, { x: 300, y: 130 })).toBe(true);
      expect(tapsTogether({ x: 300, y: 130 }, { x: 300 + DOUBLE_TAP_REACH, y: 130 })).toBe(true);
      expect(tapsTogether({ x: 300, y: 130 }, { x: 300 + DOUBLE_TAP_REACH + 1, y: 130 })).toBe(false);
      // The world-map-zoom check's The Forest 1, then The Metro 1, on the whole map (16 Dec).
      expect(tapsTogether({ x: 210, y: 240 }, { x: 600, y: 60 })).toBe(false);
    });

    test("on the web, single taps pair into a double tap: near and soon after, and a far tap starts a new pair", () => {
      const a = { x: 210, y: 240, at: 1000 };
      expect(pairTap(null, a)).toEqual({ zoom: false, last: a });
      expect(pairTap(a, { x: 220, y: 245, at: 1300 })).toEqual({ zoom: true, last: null });
      // Too late: the first of a new pair.
      const late = { x: 215, y: 240, at: 1000 + DOUBLE_TAP_MS + 1 };
      expect(pairTap(a, late)).toEqual({ zoom: false, last: late });
      // Tap A, tap B far off, tap B again: B's two taps zoom (Fable on #988).
      const b = { x: 600, y: 60, at: 1200 };
      const afterB = pairTap(pairTap(null, a).last, b);
      expect(afterB).toEqual({ zoom: false, last: b });
      expect(pairTap(afterB.last, { x: 602, y: 61, at: 1450 }).zoom).toBe(true);
      // A third tap straight after a double tap is the first of a new pair, not a second zoom.
      expect(pairTap(null, { ...a, at: 1400 }).zoom).toBe(false);
    });

    test("a double tap zooms in a step round where it landed", () => {
      const at = { x: 300, y: 130 };
      const spot = under(start, at);
      const zoomed = doubleTapCamera(start, at, PHONE, range);
      expect(zoomed.scale).toBeCloseTo(Math.min(range.most, start.scale * ZOOM_STEP), 5);
      expect(under(zoomed, at).x).toBeCloseTo(spot.x, 5);
    });
  });

  test("the wheel pans, and with ctrl (a trackpad pinch) zooms round the pointer", () => {
    const range = zoomRange(PHONE, 1);
    const start = openingCamera(1.5, SPOTS.plains2, PHONE);
    expect(wheelCamera(start, { deltaX: 20, deltaY: 0, zoom: false, at: { x: 0, y: 0 } }, PHONE, range).x).toBeCloseTo(start.x - 20, 5);
    const pointer = onScreen(start, SPOTS.plains2);
    const zoomed = wheelCamera(start, { deltaX: 0, deltaY: -50, zoom: true, at: pointer }, PHONE, range);
    expect(zoomed.scale).toBeGreaterThan(start.scale);
    expect(onScreen(zoomed, SPOTS.plains2).x).toBeCloseTo(pointer.x, 5);
  });
});

describe("the World map's marks as you zoom", () => {
  test("they grow with the board, and keep a floor once zoomed out, where names shorten", () => {
    expect(markScale(1)).toBe(1);
    expect(markScale(1.2)).toBe(1.2);
    expect(markScale(MAX_SCALE)).toBe(MAX_SCALE);
    expect(detailAt(COMPACT_BELOW)).toBe("full");
    expect(detailAt(COMPACT_BELOW - 0.01)).toBe("compact");
    expect(markScale(0.5)).toBe(COMPACT_MARK);
    // On the smallest phone held sideways the marks shrink a little more: a dot is still 20 px or more, and text stays 10.
    expect(markScale(MIN_SCALE)).toBeLessThan(COMPACT_MARK);
    expect(DOT * markScale(MIN_SCALE)).toBeGreaterThanOrEqual(20);
    expect(COMPACT_LABEL_SIZE).toBeGreaterThanOrEqual(10);
    expect(12 * COMPACT_BELOW).toBeGreaterThanOrEqual(10);
    expect(shortName("The Plains 3")).toBe("3");
    expect(shortName("The Garden")).toBe("Garden");
    expect(shortName("The Lantern Camp")).toBe("Camp");
  });

  test("at every zoom, no spot's dot, badge, names or 'You are here' mark covers another spot's", () => {
    for (const scale of scales) {
      const camera = { scale, x: 0, y: 0 };
      for (const a of places) {
        const mine = spotBoxes(scale, titleOf(a));
        const where = onScreen(camera, SPOTS[a]);
        for (const b of places) {
          if (a === b) continue;
          const theirs = spotBoxes(scale, titleOf(b));
          const there = onScreen(camera, SPOTS[b]);
          for (const one of [mine.here, mine.badge, ...mine.labels]) for (const other of [theirs.dot, theirs.badge, ...theirs.labels]) expect(apart(at(one, where), at(other, there)), `${a} over ${b} at ${scale.toFixed(2)}`).toBe(true);
        }
      }
    }
  });

  test("at every zoom, no spot's touch area lies over the dot or names of a spot drawn under it, so a tap picks the spot it lands on", () => {
    for (const scale of scales) {
      const camera = { scale, x: 0, y: 0 };
      for (const [drawn, a] of places.entries()) {
        const touch = at(touchBox(scale, titleOf(a)), onScreen(camera, SPOTS[a]));
        for (const b of places.slice(0, drawn)) {
          const theirs = spotBoxes(scale, titleOf(b));
          const there = onScreen(camera, SPOTS[b]);
          for (const other of [theirs.dot, ...theirs.labels]) expect(apart(touch, at(other, there)), `${a}'s touch area over ${b} at ${scale.toFixed(2)}`).toBe(true);
        }
      }
    }
  });

  test("region names never drop below the smallest readable size, and lose their label paper zoomed far out", () => {
    for (const scale of scales) expect(REGION_TITLE_FONT * regionTitleScale(scale), scale.toFixed(2)).toBeGreaterThanOrEqual(COMPACT_LABEL_SIZE);
    expect(regionTitlesFar(MIN_SCALE)).toBe(true);
    expect([regionTitlesFar(TITLES_NEAR_FROM - 0.001), regionTitlesFar(TITLES_NEAR_FROM)]).toEqual([true, false]);
    expect(regionTitlesFar(1)).toBe(false);
  });

  test("at every zoom each area of more than one place shows its name, inside the board, covering no spot and no other name", () => {
    for (const scale of scales) {
      const camera = { scale, x: 0, y: 0 };
      const named = REGIONS.flatMap((region) => {
        const where = regionTitlesFar(scale) ? region.farTitleAt : region.titleAt;
        expect(where === null, region.title).toBe(region.places.length === 1);
        return where ? [{ region, title: at(regionTitleBox(scale, region.title), onScreen(camera, where)) }] : [];
      });
      expect(named).toHaveLength(10);
      for (const { region, title } of named) {
        expect(title.left >= 0 && title.top >= 0 && title.right <= WIDTH * scale && title.bottom <= HEIGHT * scale, `${region.title} inside the board at ${scale.toFixed(2)}`).toBe(true);
        // Zoomed far out a panel's name stays in its own panel: "Caverns" once hung over The Metro's and "Metro" past its
        // bottom (Fable on #980). Closer in, The Caverns' name sits on its label paper across the panel's bottom edge.
        const panel = !regionTitlesFar(scale) ? null : region.ground === "caverns" ? UNDERGROUND : region.ground === "metro" ? METRO_PANEL : null;
        if (panel) expect(title.left >= panel.left * scale && title.top >= panel.top * scale && title.right <= panel.right * scale && title.bottom <= panel.bottom * scale, `${region.title} inside its panel at ${scale.toFixed(2)}`).toBe(true);
        for (const other of named) if (other.region !== region) expect(apart(title, other.title), `${region.title} over ${other.region.title} at ${scale.toFixed(2)}`).toBe(true);
        for (const place of places) {
          const boxes = spotBoxes(scale, titleOf(place));
          const there = onScreen(camera, SPOTS[place]);
          for (const one of [boxes.here, boxes.badge, boxes.dot, ...boxes.labels]) expect(apart(title, at(one, there)), `${region.title} over ${place} at ${scale.toFixed(2)}`).toBe(true);
        }
      }
    }
  });
});

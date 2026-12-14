import { describe, expect, test } from "vitest";
import { artOf, inBounds } from "../../../shared/plains";
import { depthOf, fixedCamera, flatPoint, inSight, inView, laneOnScreen, originCamera, plainsCamera, plainsScale, plainsSight, SEEN_AREA, sightAround, sightCell, TILT } from "./plainsCamera";

const ART = artOf("plains1");
const bottomEdge = inBounds({ x: 0, z: 99 }, "plains1");

test("someone at the map's bottom edge is drawn above the HUD's bottom strip", () => {
  const cam = plainsCamera(1280, 800, bottomEdge, ART, 60);
  expect(cam.project([bottomEdge.x, 0, bottomEdge.z]).y).toBeLessThan(800 - 60);
  expect(plainsCamera(1280, 800, bottomEdge, ART).project([bottomEdge.x, 0, bottomEdge.z]).y).toBeGreaterThan(800 - 60);
});

test("away from the bottom edge the clearance changes nothing", () => {
  const middle = { x: 0, z: 0 };
  expect(plainsCamera(1280, 800, middle, ART, 60).focus).toEqual(plainsCamera(1280, 800, middle, ART).focus);
});

test("only what can show on screen counts as in view, with room for its width and height", () => {
  const cam = plainsCamera(844, 390, { x: 0, z: 0 }, ART);
  const halfWide = 844 / 2 / cam.k;
  const halfDeep = 390 / 2 / (cam.k * TILT);
  const down = (units: number) => ({ x: 0, z: halfDeep + units / TILT });
  expect(inView(cam, { x: 0, z: 0 }, 1, 2)).toBe(true);
  expect(inView(cam, { x: halfWide + 0.9, z: 0 }, 1, 2)).toBe(true);
  expect(inView(cam, { x: halfWide + 1.1, z: 0 }, 1, 2)).toBe(false);
  expect(inView(cam, { x: -halfWide - 1.1, z: 0 }, 1, 2)).toBe(false);
  expect(inView(cam, { x: halfWide, z: 0 }, 0, 0)).toBe(false);
  expect(inView(cam, down(1.5), 1, 2)).toBe(true);
  expect(inView(cam, down(1.5), 1, 1)).toBe(false);
  expect(inView(cam, { x: 0, z: -halfDeep - 1.5 / TILT }, 1, 2)).toBe(false);
});

test("the origin camera draws the world where the following camera does, less one shift", () => {
  const cam = plainsCamera(844, 390, { x: 3.3, z: -1.7 }, ART);
  const flat = originCamera(844, 390);
  const shift = cam.project([0, 0, 0]);
  expect(flat.project([0, 0, 0])).toMatchObject({ x: 0, y: 0 });
  expect(flat.k).toBe(cam.k);
  for (const point of [[2, 0, 5], [-7.5, 1.4, 0.25], [9, 2.9, -6]] as const) {
    const seen = cam.project([...point]);
    const drawn = flat.project([...point]);
    expect(drawn.x + shift.x).toBeCloseTo(seen.x, 9);
    expect(drawn.y + shift.y).toBeCloseTo(seen.y, 9);
  }
});

test("the shared-value drawing puts a point where the origin camera does", () => {
  const flat = originCamera(844, 390);
  for (const [x, y, z] of [[2, 0, 5], [-7.5, 1.4, 0.25], [9, 2.9, -6]] as const) {
    const drawn = flat.project([x, y, z]);
    const point = flatPoint(flat.k, x, y, z);
    expect(point.x).toBeCloseTo(drawn.x, 9);
    expect(point.y).toBeCloseTo(drawn.y, 9);
  }
});

test("what is in sight covers the screen wherever the camera is inside its cell", () => {
  const spots = [-9, -4.2, 0, 3.7, 8.5];
  for (const x of [-0.99, 0, 0.6, 0.99]) {
    for (const z of [-0.99, 0.3, 0.99]) {
      const cam = plainsCamera(844, 390, { x, z }, ART);
      const cell = sightCell(cam);
      const sight = sightAround(844, 390, cell);
      for (const px of spots) for (const pz of spots) if (inView(cam, { x: px, z: pz }, 0.6, 0.6)) expect(inSight(sight, { x: px, z: pz }, 0.6, 0.6)).toBe(true);
    }
  }
});

test("the cell only changes every two tiles, and far things are out of sight", () => {
  expect(sightCell(plainsCamera(844, 390, { x: 0.4, z: 0.9 }, ART))).toEqual(sightCell(plainsCamera(844, 390, { x: -0.6, z: -0.2 }, ART)));
  expect(sightCell(plainsCamera(844, 390, { x: 1.2, z: 0 }, ART))).toEqual({ x: 2, z: 0 });
  const sight = sightAround(844, 390, { x: 0, z: 0 });
  expect(inSight(sight, { x: sight.maxX + 1, z: 0 }, 0.6, 0.6)).toBe(false);
  expect(inSight(sight, { x: 0, z: sight.minZ - 2 }, 0.6, 0.6)).toBe(false);
  expect(inSight(sight, { x: 0, z: 0 }, 0.6, 0.6)).toBe(true);
});

test("things further down the field are drawn over things further up", () => {
  expect(depthOf(2.01)).toBeGreaterThan(depthOf(2));
  expect(depthOf(-3)).toBeLessThan(depthOf(-2.99));
  expect(Number.isInteger(depthOf(1.23456))).toBe(true);
});

test("a lunge's lane on screen is as wide as the ground it hits, whichever way it runs (CodeRabbit on #787)", () => {
  const cam = plainsCamera(932, 430, { x: 0, z: 0 }, ART, 0);
  const lane = (to: { x: number; z: number }) => laneOnScreen(cam.project([0, 0, 0]), cam.project([to.x, 0, to.z]), 0.55, cam.k);
  // Running down the screen (along z), its width runs across the screen: not squashed.
  const down = lane({ x: 0, z: 2 });
  expect(down.thick).toBeCloseTo(1.1 * cam.k);
  expect(down.long).toBeCloseTo((2 + 1.1) * cam.k * TILT);
  expect(down.angle).toBeCloseTo(Math.PI / 2);
  // Running across the screen (along x), its width runs down the screen: squashed by TILT.
  const across = lane({ x: 2, z: 0 });
  expect(across.thick).toBeCloseTo(1.1 * cam.k * TILT);
  expect(across.long).toBeCloseTo((2 + 1.1) * cam.k);
  // No length: a round spot.
  expect(laneOnScreen({ x: 5, y: 5 }, { x: 5, y: 5 }, 0.55, 10)).toMatchObject({ long: 0.55 * 10 * 2 * TILT, thick: 1.1 * 10 });
});

test("a fixed camera draws its focus in the middle of its box at the scale it was given", () => {
  const cam = fixedCamera(112, 72, 18, { x: 1.5, z: -0.4 });
  const middle = cam.project([1.5, 0, -0.4]);
  expect(middle.x).toBe(56);
  expect(middle.y).toBe(36);
  expect(cam.k).toBe(18);
  expect(cam.project([2.5, 0, -0.4]).x).toBe(56 + 18);
});

describe("every screen sees the same amount of the field", () => {
  // The window sizes, and the field each draws: a phone (and a touch browser) held upright draws the field turned.
  const SCREENS = { phone: [390, 844], turnedPhone: [844, 390], iPhone17ProSideways: [874, 402], laptop: [1280, 800], desktop: [1920, 1080], big: [2560, 1440] } as const;
  const areaOf = ([width, height]: readonly [number, number]) => {
    const seen = plainsSight(width, height);
    return seen.across * seen.deep;
  };

  test.each(Object.entries(SCREENS))("%s sees SEEN_AREA of the map", (_, size) => {
    expect(areaOf(size)).toBeCloseTo(SEEN_AREA / TILT, 6);
  });

  test("a bigger window draws the field bigger instead of showing more", () => {
    expect(plainsScale(2560, 1440)).toBeCloseTo(2 * plainsScale(1280, 720), 9);
    expect(plainsCamera(2560, 1440, { x: 0, z: 0 }, ART).k).toBe(plainsScale(2560, 1440));
  });

  test("the camera, the sight and the minimap's rectangle are the same box", () => {
    for (const [width, height] of Object.values(SCREENS)) {
      const cam = plainsCamera(width, height, { x: 0, z: 0 }, ART);
      const seen = plainsSight(width, height);
      const corner = cam.ground(0, 0);
      const far = cam.ground(width, height);
      if (!corner || !far) throw new Error("the camera found no ground under its corners");
      expect(far.x - corner.x).toBeCloseTo(seen.across, 9);
      expect(far.z - corner.z).toBeCloseTo(seen.deep, 9);
      const sight = sightAround(width, height, { x: 0, z: 0 });
      expect(sight.maxX - sight.minX).toBeCloseTo(seen.across + 2, 9);
      expect(sight.maxZ - sight.minZ).toBeCloseTo(seen.deep + 2, 9);
    }
  });

  test("a window stranger than a phone or a wide monitor sees less, never a longer strip", () => {
    for (const [width, height] of [[3800, 800], [500, 1600]] as const) expect(areaOf([width, height])).toBeLessThan(SEEN_AREA / TILT);
    expect(plainsSight(3800, 800).across).toBeCloseTo(plainsSight(2400, 1000).across, 9);
  });

  test("a tiny window keeps a tappable zoom and sees less", () => {
    expect(plainsScale(240, 120)).toBe(30);
    expect(areaOf([240, 120])).toBeLessThan(SEEN_AREA / TILT);
  });
});

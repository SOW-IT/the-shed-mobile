import { expect, test } from "vitest";
import { buildHole, courseFor } from "../../../shared/golf/course";
import { worldColours } from "../../worldColours";
import { FIT } from "../../lib/golf/golfView";
import { hit, liveAt, passTime } from "../../lib/golf/golfLive";
import { shade } from "../palette";
import type { Brush } from "./golfBrush";
import { golfCamera } from "./golfCamera";
import { paintGolf } from "./golfPaint";
import { glintsOf, sceneFor } from "./golfScene";

const PHONE = { width: 390, height: 844, top: 120, bottom: 90 };
const SCENE = sceneFor("2026-12-23");

const recorder = () => {
  const strokes: unknown[][] = [];
  const inside = (name: string, draw: () => void) => {
    strokes.push([name]);
    draw();
  };
  const brush: Brush = {
    shape: (...args) => strokes.push(["shape", ...args]),
    shapes: (...args) => strokes.push(["shapes", ...args]),
    oval: (...args) => strokes.push(["oval", ...args]),
    ring: (...args) => strokes.push(["ring", ...args]),
    line: (...args) => strokes.push(["line", ...args]),
    within: (_, draw) => inside("within", draw),
    faded: (_, draw) => inside("faded", draw),
    squashed: (_at, _turn, _along, _across, draw) => inside("squashed", draw),
    kept: (_, draw) => draw(),
  };
  return { brush, strokes };
};

test.each([["today", courseFor("2026-12-23").holes[0]], ["windmill", buildHole("windmill", "paint")], ["doors", buildHole("doors", "paint")]] as const)("%s paints with finite numbers through a whole shot", (_, hole) => {
  const cam = golfCamera(hole, PHONE, { ...FIT, turn: 30 });
  let live = hit(liveAt(hole, null), [0, -1000, 70, 0]);
  for (let n = 0; n < 120; n++) {
    live = passTime(hole, live, 1 / 30);
    if (n % 6 !== 0) continue;
    const { brush, strokes } = recorder();
    paintGolf(brush, { cam, hole, scene: SCENE, live, aim: null, calm: false });
    expect(strokes.length).toBeGreaterThan(200);
    expect(JSON.stringify(strokes)).not.toContain("null");
  }
});

test("aiming only adds dots, each with its shadow", () => {
  const hole = buildHole("dogleg", "paint");
  const cam = golfCamera(hole, PHONE);
  const live = liveAt(hole, null);
  const painted = (aim: { dx: number; dz: number; power: number } | null) => {
    const { brush, strokes } = recorder();
    paintGolf(brush, { cam, hole, scene: SCENE, live, aim, calm: true });
    return strokes;
  };
  const plain = painted(null);
  const aimed = painted({ dx: 0, dz: -1000, power: 60 });
  expect(aimed.slice(0, plain.length)).toEqual(plain);
  const dots = aimed.slice(plain.length);
  expect(dots.length).toBeGreaterThan(8);
  expect(dots.every(([name]) => name === "oval")).toBe(true);
});

test("a ball behind something is drawn as a ring on top", () => {
  const hole = buildHole("underpass", "paint");
  const { brush, strokes } = recorder();
  const live = liveAt(hole, null);
  paintGolf(brush, { cam: golfCamera(hole, PHONE, { ...FIT, tilt: 60 }), hole, scene: SCENE, live: { ...live, ball: { ...live.ball, x: 0, y: 0, z: 0 } }, aim: null, calm: true });
  expect(strokes.at(-1)?.[0]).toBe("ring");
});

test.each(["doors", "windmill", "dare", "spinner"] as const)("%s keeps shadows on the grass and under the nearest wall, whatever moves", (kind) => {
  const hole = buildHole(kind, "paint");
  const cam = golfCamera(hole, PHONE);
  for (const tick of [0, 40, 95, 150]) {
    const { brush, strokes } = recorder();
    paintGolf(brush, { cam, hole, scene: SCENE, live: { ...liveAt(hole, null), tick }, aim: null, calm: true });
    const shadows = strokes.flatMap(([name], n) => (name === "shapes" ? [n] : []));
    expect(shadows).toHaveLength(hole.slabs.length + 1);
    for (const n of shadows) expect(strokes[n][2]).toBe(worldColours.golf.shadow);
    for (const n of shadows.slice(1)) expect(strokes[n - 1][0]).toBe("within");
    const nearest = strokes.findLastIndex(([name, , fill]) => name === "shape" && fill === shade(SCENE.rail, 0.08));
    expect(nearest).toBeGreaterThan(shadows[shadows.length - 1]);
  }
});

test("pond glints stay on the water", () => {
  const hole = buildHole("bridge", "paint");
  for (const tick of [0, 100, 900]) {
    const glints = hole.slabs.flatMap((_, i) => glintsOf(hole, `slab${i}`, tick));
    expect(glints).toHaveLength(hole.ponds.length * 5);
    for (const { a, b, alpha } of glints) {
      expect(hole.ponds.some((pond) => a[0] > pond.x0 && b[0] < pond.x1 && a[2] > pond.z0 && a[2] < pond.z1)).toBe(true);
      expect(alpha).toBeGreaterThan(0);
      expect(alpha).toBeLessThanOrEqual(1);
    }
  }
});

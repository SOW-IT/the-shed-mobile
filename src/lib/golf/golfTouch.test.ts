import { expect, test } from "vitest";
import { buildHole, courseFor, NINE } from "../../../shared/golf/course";
import { ballAt } from "../../../shared/golf/physics";
import { aimDots, reachOf } from "./golfAim";
import { bumpFor } from "./golfBumps";
import { flagRise, type GolfEvent, type GolfEventKind } from "./golfEffects";
import { liveAt } from "./golfLive";

const event = (kind: GolfEventKind, speed = 3): GolfEvent => ({ kind, tick: 0, at: [0, 0, 0], speed, nx: 1, nz: 0 });

test("harder knocks feel harder and gentle ones are silent", () => {
  expect([2, 6, 11].map((speed) => bumpFor(event("hit", speed)))).toEqual(["light", "medium", "heavy"]);
  expect([1, 3, 6, 11].map((speed) => bumpFor(event("rail", speed)))).toEqual([null, "light", "medium", "heavy"]);
  expect(bumpFor(event("land", 1))).toBeNull();
  expect(bumpFor(event("land", 2))).toBe("light");
  expect([bumpFor(event("cup")), bumpFor(event("splash")), bumpFor(event("fell")), bumpFor(event("sand"))]).toEqual(["good", "bad", "bad", null]);
});

test("the flag lifts smoothly as the ball comes near", () => {
  const rises = [3, 1.5, 1.2, 0.9, 0.6, 0.45, 0].map((x) => flagRise({ x: 0, z: 0 }, { x, z: 0 }));
  expect(rises[0]).toBe(0);
  expect(rises[1]).toBe(0);
  expect(rises).toEqual([...rises].sort((a, b) => a - b));
  expect(rises[6]).toBe(rises[5]);
});

test("the aim dots are worked out again only when something they depend on changes", () => {
  const aim = { dx: 0, dz: -1000, power: 50 };
  const still = buildHole("dogleg", "touch");
  const { ball } = liveAt(still, null);
  const first = aimDots(still, ball, aim, 0);
  expect(aimDots(still, ball, aim, 500)).toBe(first);
  expect(aimDots(still, ball, { ...aim, power: 60 }, 500)).not.toBe(first);
  const moving = buildHole("doors", "touch");
  const start = liveAt(moving, null).ball;
  const early = aimDots(moving, start, aim, 0);
  expect(aimDots(moving, start, aim, 3)).toBe(early);
  expect(aimDots(moving, start, aim, 12)).not.toBe(early);
});

test("a longer pull shows more dots, evenly spaced and never past its reach", () => {
  const hole = { ...buildHole("dogleg", "touch"), rails: [], ponds: [], blocks: [], posts: [], sands: [] };
  const { ball } = liveAt(hole, null);
  const shown = [10, 40, 70, 100].map((power) => ({ power, dots: aimDots(hole, ball, { dx: 0, dz: -1000, power }, 0) }));
  const counts = shown.map(({ dots }) => dots.length);
  expect(counts[0]).toBeGreaterThan(0);
  expect(counts).toEqual([...new Set(counts)].sort((a, b) => a - b));
  for (const { power, dots } of shown) {
    const end = dots[dots.length - 1];
    expect(Math.hypot(end.at[0] - ball.x, end.at[2] - ball.z)).toBeLessThan(reachOf(power));
    expect(dots.map(({ left }) => left)).toEqual(dots.map(({ left }) => left).sort((a, b) => b - a));
  }
});

test("pulling harder never shows fewer dots, even towards water", () => {
  const hole = buildHole("pond", "touch");
  const { ball } = liveAt(hole, null);
  const counts = [20, 40, 60, 80, 100].map((power) => aimDots(hole, ball, { dx: 0, dz: -1000, power }, 0).length);
  expect(counts).toEqual([...counts].sort((a, b) => a - b));
});

test("the dots stay beside the hole and run on past it, however soft the pull", () => {
  const hole = { ...buildHole("dogleg", "touch"), rails: [], ponds: [], blocks: [], posts: [], sands: [] };
  const { ball } = liveAt(hole, null);
  for (const power of [1, 5, 20, 60, 100]) {
    const aim = { dx: 0, dz: -1000, power };
    const open = aimDots({ ...hole, cup: { x: ball.x, z: ball.z - 50 } }, ball, aim, 0);
    expect(open.length).toBeGreaterThan(1);
    for (const away of [0.2, 0.5, 1, 2]) {
      expect(aimDots({ ...hole, cup: { x: ball.x, z: ball.z - away } }, ball, aim, 0)).toEqual(open);
    }
  }
});

test("the dots show wherever the ball has stopped: in sand, in a corner and beside water", () => {
  const dogleg = courseFor(NINE).holes[0];
  const dare = courseFor(NINE).holes[4];
  const spots = [
    { hole: dogleg, x: -0.742, z: -2.427 },
    { hole: dogleg, x: 3.241, z: 5.926 },
    { hole: dare, x: 0.022, z: -1.612 },
  ];
  for (const { hole, x, z } of spots) {
    const ball = ballAt(hole, { x, z });
    for (let turn = 0; turn < 24; turn++) {
      for (const power of [1, 5, 20, 50, 100]) {
        const aim = { dx: Math.round(Math.cos((turn * Math.PI) / 12) * 1000), dz: Math.round(Math.sin((turn * Math.PI) / 12) * 1000), power };
        expect(aimDots(hole, ball, aim, 0).length, `${hole.name} ${turn} ${power}`).toBeGreaterThan(0);
      }
    }
  }
});

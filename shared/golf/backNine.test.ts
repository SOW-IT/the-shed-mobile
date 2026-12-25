import { expect, test } from "vitest";
import { sloppyHits, solveHole } from "../../src/lib/golf/testSolver";
import { backNine, MOST_HITS } from "./backNine";
import { ballAt, playShot, teeBall, timedOut } from "./physics";

const SLOW = 60_000;
const holes = backNine();
const holeOf = (kind: string) => {
  const found = holes.find((hole) => hole.kind === kind);
  if (!found) throw new Error(`no ${kind}`);
  return found;
};
const named = holes.map((hole, i) => ({ name: hole.name, hole, dx: i % 2 ? 600 : -600 }));

test.each(named)("$name can be finished in par and takes the solver more than one hit", { timeout: SLOW, tags: ["simulation"] }, ({ hole }) => {
  const solved = solveHole(hole, hole.par);
  expect(solved?.length).toBeGreaterThan(1);
});

test.each(named)("$name never traps a ball", { timeout: SLOW, tags: ["simulation"] }, ({ hole, dx }) => {
  const stray = playShot(hole, teeBall(hole), [dx, -800, 90, 40]);
  if (stray.outcome !== "holed") expect(solveHole(hole, MOST_HITS, stray.ball)).not.toBeNull();
});

const beside = holes
  .filter((hole) => hole.sliders.length > 0)
  .map((hole) => ({ name: hole.name, hole: { ...hole, ponds: [] } }));

test.each(beside)("$name's moving blocks never push a ball off the course", ({ hole }) => {
  for (const { x0, x1, z0, z1, travel } of hole.sliders) {
    const reach = Math.abs(travel);
    for (let x = x0 - reach; x <= x1 + reach; x += 0.2) {
      for (const at of [0, 97, 211]) expect(playShot(hole, ballAt(hole, { x, z: (z0 + z1) / 2 }), [0, -1000, 1, at]).outcome).not.toBe("lost");
    }
  }
}, SLOW);

test("a ball that drops under the ridge is lost", () => {
  const ridge = holeOf("ridge");
  expect(playShot(ridge, teeBall(ridge), [242, -970, 80, 0]).outcome).toBe("lost");
});

test("a shot that runs out of time over a gap is lost, not left in mid-air", () => {
  const clockwork = holeOf("clockwork");
  const resting = teeBall(clockwork);
  expect(timedOut(clockwork, { ...resting, x: 0, z: 0 })).toBeNull();
  expect(timedOut(clockwork, resting)).toEqual(resting);
});

test("they get harder from the first to the middle to the last", { timeout: SLOW, tags: ["simulation"] }, () => {
  const careless = [0, 6, 8].map((n) => [3, 60].reduce((sum, seed) => sum + sloppyHits(holes[n], MOST_HITS, seed), 0));
  expect(careless[0]).toBeGreaterThan(7);
  expect(careless[1]).toBeGreaterThan(careless[0]);
  expect(careless[2]).toBeGreaterThan(careless[1]);
});

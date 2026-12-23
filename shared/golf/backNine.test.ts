import { expect, test } from "vitest";
import { sloppyHits, solveHole } from "../../src/lib/golf/testSolver";
import { backNine, MOST_HITS } from "./backNine";
import { playShot, teeBall } from "./physics";

const SLOW = 60_000;
const holes = backNine();
const named = holes.map((hole, i) => ({ name: hole.name, hole, dx: i % 2 ? 600 : -600 }));

test.each(named)("$name can be finished in par and never in one", ({ hole }) => {
  const solved = solveHole(hole, hole.par);
  expect(solved?.length).toBeGreaterThan(1);
}, SLOW);

test.each(named)("$name never traps a ball", ({ hole, dx }) => {
  const stray = playShot(hole, teeBall(hole), [dx, -800, 90, 40]);
  if (stray.outcome !== "holed") expect(solveHole(hole, MOST_HITS, stray.ball)).not.toBeNull();
}, SLOW);

test("they get harder from the first to the middle to the last", () => {
  const careless = [0, 4, 8].map((n) => [3, 60].reduce((sum, seed) => sum + sloppyHits(holes[n], MOST_HITS, seed), 0));
  expect(careless[0]).toBeGreaterThan(7);
  expect(careless[1]).toBeGreaterThan(careless[0]);
  expect(careless[2]).toBeGreaterThan(careless[1]);
}, SLOW);

import { expect, test } from "vitest";
import { basicTargets } from "../../../shared/plains";
import { JOBS, type Job } from "../../../shared/plainsJobs";
import { reachRingBox, reachRingOf } from "./reachRing";
import { TILT } from "./plainsCamera";

const JOB_LIST = Object.keys(JOBS) as Job[];
const ahead = (z: number) => ({ id: 1, x: 0, z, bornAt: -60_000 });
const aimer = { x: 0, z: 0, heading: 0, lockedOn: null };
const hits = (job: Job | undefined, z: number) => basicTargets(0, aimer, [ahead(z)], job).targets.length === 1;

test("the ring is as far as each class's basic attack lands: a monster just inside it is hit, one just past it isn't", () => {
  expect(JOB_LIST).toEqual(expect.arrayContaining(["warrior", "archer", "mage", "rogue"]));
  for (const job of [...JOB_LIST, undefined]) {
    const radius = reachRingOf({ job, dead: false }, "on");
    if (radius === null) throw new Error(`no ring for ${job ?? "no class"}`);
    expect({ job, inside: hits(job, radius - 0.01) }).toEqual({ job, inside: true });
    expect({ job, past: hits(job, radius + 0.01) }).toEqual({ job, past: false });
  }
});

test("each class's ring is its own: the Archer's and Mage's shots reach furthest, the Rogue's stab least", () => {
  const radius = (job: Job) => reachRingOf({ job, dead: false }, "on");
  expect({ warrior: radius("warrior"), archer: radius("archer"), mage: radius("mage"), rogue: radius("rogue") }).toEqual({ warrior: 2, archer: 5.5, mage: 4.5, rogue: 1.5 });
});

test("no ring with the setting off, while you are down, or with no fighter yet", () => {
  expect(reachRingOf({ job: "mage", dead: false }, "off")).toBeNull();
  expect(reachRingOf({ job: "mage", dead: true }, "on")).toBeNull();
  expect(reachRingOf(null, "on")).toBeNull();
});

/**
 * How far from its middle, in units on the ground, a drawn box's outline is the way `degrees` points on the ground. A
 * ground spot d units off is drawn at (d k cos, d k TILT sin) on screen; undo the box's own squash to get the spot in
 * the box, which is a rounded rectangle (a corner can't be rounder than half its shorter side, as on the web and in
 * React Native), and find the d where it leaves it.
 */
const outlineUnits = (box: { width: number; height: number; borderRadius: number; transform: readonly { scaleY: number }[] }, k: number, degrees: number) => {
  const squash = box.transform[0]?.scaleY ?? 1;
  const half = { x: box.width / 2, y: box.height / 2 };
  const corner = Math.min(box.borderRadius, half.x, half.y);
  const inside = (x: number, y: number) => {
    if (Math.abs(x) > half.x || Math.abs(y) > half.y) return false;
    const cx = Math.abs(x) - (half.x - corner);
    const cy = Math.abs(y) - (half.y - corner);
    return cx <= 0 || cy <= 0 || Math.hypot(cx, cy) <= corner;
  };
  const angle = (degrees * Math.PI) / 180;
  let [lo, hi] = [0, 100];
  for (let n = 0; n < 60; n++) {
    const d = (lo + hi) / 2;
    if (inside(d * k * Math.cos(angle), (d * k * TILT * Math.sin(angle)) / squash)) lo = d;
    else hi = d;
  }
  return lo;
};

test("the ring is as far every way round, the diagonals too: a squashed circle, not a pill", () => {
  const k = 48;
  const box = reachRingBox(5.5, k);
  expect(box.transform).toEqual([{ scaleY: TILT }]);
  for (const degrees of [0, 20, 45, 70, 90, 135, 225, 315]) expect({ degrees, units: outlineUnits(box, k, degrees) }).toEqual({ degrees, units: expect.closeTo(5.5, 6) as number });
  // The box #1034 first drew: TILT as tall, unsquashed, with a half-width corner: a pill, 6.1 units on the diagonal.
  const pill = { width: box.width, height: box.width * TILT, borderRadius: box.width / 2, transform: [] };
  expect(outlineUnits(pill, k, 45)).toBeGreaterThan(6);
});

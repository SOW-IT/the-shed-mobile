import { expect, test } from "vitest";
import { basicTargets } from "../../../shared/plains";
import { JOBS, type Job } from "../../../shared/plainsJobs";
import { reachRingOf } from "./reachRing";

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

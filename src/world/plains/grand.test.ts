import { expect, it } from "vitest";
import { jobRadius, starfall, starfallMarks, type JobSkillId } from "../../../shared/plainsJobs";
import type { SeenFighter } from "../../../shared/plainsRoom";
import { raidView } from "./crowdBench";
import { darkTestView } from "./darkTest";
import { keptFor } from "./fieldEffects";
import { grandAfterMs, grandOf, MOST, rankOfSize, shakeOf, type Grand } from "./grand";
import type { Effect } from "./usePlainsRoom";

const NOW = 50_000;
type Zone = Extract<Effect, { kind: "zone" }>;
const zone = (skill: Zone["skill"] & JobSkillId, since: number, over: Partial<Zone> = {}): Zone => ({ id: 1, kind: "zone", skill, x: 1, z: 0.5, heading: 0.4, size: jobRadius(skill, 5), lasts: 500, at: NOW - 500 - since, ...over });
const field = (effects: Effect[], me: Partial<SeenFighter> = {}) => ({ now: NOW, me: { ...darkTestView("alone", NOW, false).me, x: 0, z: 0, job: "warrior" as const, ...me }, others: [], effects });
const drawn = (items: readonly Grand[], art: Grand["art"]) => items.filter((item) => item.art === art);
/** How far from its middle a picture's own circle reaches, in units: 0.46 of its width, as it is painted. */
const reach = (item: Grand) => 0.46 * item.wide;

it("draws Earthquake's ring and cracks out to exactly what it hit, at every rank", () => {
  for (const rank of [1, 3, 5]) {
    const size = jobRadius("earthquake", rank);
    const items = grandOf(field([zone("earthquake", 400, { size })]));
    expect(reach(drawn(items, "ring-gold")[0])).toBeCloseTo(size, 5);
    expect(reach(drawn(items, "cracks-gold")[0])).toBeCloseTo(size, 5);
  }
});

it("never shows a landing's mark wider than the landing", () => {
  const size = jobRadius("earthquake", 5);
  for (let left = 500; left > 0; left -= 20) for (const mark of drawn(grandOf(field([zone("earthquake", -left)])), "sigil-warrior")) expect(reach(mark)).toBeLessThanOrEqual(size + 1e-9);
});

it("lands each of Meteor Shower's and Starfall's three on its own mark, one after another", () => {
  for (const [skill, ground] of [["meteorshower", "crater-fire"], ["starfall", "gust-wind"]] as const) {
    const fall = starfall(5, skill);
    const spots = starfallMarks({ x: 1, z: 0.5 }, 0.4, fall.stars, fall.step);
    const at = NOW - fall.lastsMs - 200;
    const all = drawn(grandOf(field([zone(skill, 0, { lasts: fall.lastsMs, at })])), ground);
    expect(all.map(({ x, z }) => ({ x, z }))).toEqual(spots);
    const first = drawn(grandOf(field([zone(skill, 0, { lasts: fall.lastsMs, at: NOW - fall.landsMs - 50 })])), ground);
    expect(first.map(({ x, z }) => ({ x, z }))).toEqual([spots[0]]);
  }
});

it("is bigger at rank 5 than at rank 1", () => {
  const at = (level: number) => grandOf({ ...field([zone("earthquake", 200)]), skills: { jobLearned: [{ id: "earthquake", level }] } });
  expect(at(5).length).toBeGreaterThan(at(1).length);
  expect(drawn(at(5), "pillar-gold")[0].wide).toBeGreaterThan(drawn(at(1), "pillar-gold")[0].wide);
  // Another player's is read from its size, where that grows.
  expect(rankOfSize("sanctuary", jobRadius("sanctuary", 1))).toBe(0);
  expect(rankOfSize("sanctuary", jobRadius("sanctuary", 5))).toBe(1);
  expect(rankOfSize("earthquake", jobRadius("earthquake", 1))).toBe(0.5);
});

it("shows another player's fainter, without the light over the whole field or the shake", () => {
  const mine = field([zone("earthquake", 60)]);
  const theirs = field([zone("earthquake", 60, { caster: "someone" })]);
  const brightest = (items: readonly Grand[]) => Math.max(...items.map((item) => item.opacity));
  expect(brightest(grandOf(theirs))).toBeLessThanOrEqual(0.5);
  expect(brightest(grandOf(mine))).toBeGreaterThan(0.9);
  expect(grandOf(mine).some((item) => item.wide === 30)).toBe(true);
  expect(grandOf(theirs).some((item) => item.wide === 30)).toBe(false);
  expect(shakeOf(mine)).not.toEqual({ x: 0, y: 0 });
  expect(shakeOf(theirs)).toEqual({ x: 0, y: 0 });
});

it("shakes only for a moment, and never far", () => {
  for (let since = -100; since < 1000; since += 10) {
    const { x, y } = shakeOf(field([zone("earthquake", since)]));
    expect(Math.hypot(x, y)).toBeLessThan(10);
    if (since < 0 || since >= 260) expect([x, y]).toEqual([0, 0]);
  }
});

it("leaves its mark on the ground a while, kept that long, and goes without it first on a slow phone", () => {
  const late = zone("earthquake", 1500);
  expect(drawn(grandOf(field([late])), "cracks-gold")).toHaveLength(1);
  expect(grandOf(field([late]), 1)).toHaveLength(0);
  expect(grandOf(field([zone("earthquake", 100)]), 1).length).toBeGreaterThan(5);
  expect(grandOf(field([zone("earthquake", 100)]), 2).length).toBeLessThan(grandOf(field([zone("earthquake", 100)]), 1).length);
  expect(keptFor(late, 1600)).toBeGreaterThanOrEqual(late.lasts + grandAfterMs("earthquake"));
  expect(grandOf(field([zone("earthquake", grandAfterMs("earthquake") + 1)]))).toHaveLength(0);
});

it("gathers round a caster who is holding a skill, and not round one who has fallen", () => {
  const holding = { charging: NOW - 400, charged: "earthquake" as const };
  expect(drawn(grandOf(field([], holding)), "sigil-warrior")).toHaveLength(1);
  expect(grandOf(field([], { ...holding, dead: true }))).toHaveLength(0);
  expect(grandOf(field([]))).toHaveLength(0);
});

it("never draws more than its most, however many cast at once, with every picture its own", () => {
  let busiest = 0;
  for (let elapsed = 0; elapsed < 16_000; elapsed += 50) {
    const items = grandOf(raidView(elapsed, "mountains3"));
    busiest = Math.max(busiest, items.length);
    expect(new Set(items.map((item) => item.key)).size).toBe(items.length);
    for (const item of items) for (const n of [item.x, item.z, item.wide, item.opacity, item.high ?? 0, item.turn ?? 0]) expect(Number.isFinite(n)).toBe(true);
  }
  expect(busiest).toBeLessThanOrEqual(MOST);
  expect(busiest).toBeGreaterThan(30);
});

it("draws the ground's pictures first, so what stands is over them", () => {
  const items = grandOf(raidView(5200, "plains1"));
  const standing = items.findIndex((item) => !item.flat);
  expect(items.slice(standing).every((item) => !item.flat)).toBe(true);
});

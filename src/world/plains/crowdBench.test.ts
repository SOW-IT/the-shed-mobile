import { expect, test } from "vitest";
import { crowdView, frameSample, gapsRead } from "./crowdBench";

test("a fixed crowd moves, swings, lands hits and switches targets without despawning", () => {
  const start = crowdView(0, true);
  expect(start.monsters).toHaveLength(16);
  expect(new Set(start.monsters.map((m) => m.id)).size).toBe(16);
  expect(start.me.lockedOn).toBe(1);
  expect(start.me.swingAt).toBe(start.now);
  const hit = crowdView(350, true);
  expect(hit.monsters[0].hitAt).toBe(hit.now);
  expect(hit.monsters[4].x).not.toBe(start.monsters[4].x);
  expect(crowdView(2400, true).me.lockedOn).toBe(2);
  expect(crowdView(350, true)).toEqual(hit);
  const walk = crowdView(350, false);
  expect(walk.monsters).toHaveLength(0);
  expect(walk.me.swingAt).toBeNull();
  expect(walk.me.x).toBe(hit.me.x);
  expect(walk.me.x).not.toBe(start.me.x);
});

test("discard warmup and use actual intervals including a late final frame", () => {
  const sample = frameSample();
  expect(sample(0)).toBeNull();
  for (let i = 0; i < 600; i++) expect(sample(3000 + i * 20)).toBeNull();
  expect(sample(15020)).toEqual({ fps: 49.9, meanMs: 20.03, p95Ms: 20, worstMs: 40, over33: 1 });
});

test("no frames at all still read as something", () => {
  expect(gapsRead([])).toEqual({ fps: 0, meanMs: 0, p95Ms: 0, worstMs: 0, over33: 0 });
});

test("the Metro warns, passes and clears once per lap, with no train on other maps", () => {
  const start = crowdView(0, false, "metro1");
  const arrival = start.now + 2500;
  expect(start.trains?.["0"]).toBe(arrival);
  expect(crowdView(3000, true, "metro1").trains?.["0"]).toBe(arrival);
  expect(crowdView(3500, true, "metro1").trains).toBeUndefined();
  expect(crowdView(6000, false, "metro1").trains?.["0"]).toBe(arrival + 6000);
  expect(crowdView(3000, true, "forest1").trains).toBeUndefined();
});

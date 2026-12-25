import { expect, test } from "vitest";
import { PLAINS } from "../../../shared/plains";
import { crowdView, frameSample, rotaView, uiFrame, uiRead, uiSample, withParty, workSample } from "./crowdBench";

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

test("a fight with spells has only the map's own monsters, with or without a boss", () => {
  const kindsIn = (map: "plains1" | "mountains3") => crowdView(0, true, map, true).monsters.map((m) => m.kind);
  expect(PLAINS.plains1.boss).toBeUndefined();
  for (const kind of kindsIn("plains1")) expect(PLAINS.plains1.monsters).toContain(kind);
  expect(kindsIn("mountains3")[12]).toBe(PLAINS.mountains3.boss?.kind);
});

test("the UI thread times its own window, and is waited for", () => {
  const sample = uiSample();
  for (let ms = 0; ms < 14990; ms += 20) uiFrame(sample, 500 + ms);
  expect(sample.gaps).toHaveLength(599);
  expect(sample.done).toBe(false);
  uiFrame(sample, 500 + 15040);
  expect(sample.done).toBe(true);
  expect(uiRead(sample.gaps, 15050)).toEqual({ fps: 49.8, meanMs: 20.07, p95Ms: 20, worstMs: 60, over33: 1 });
  uiFrame(sample, 500 + 15060);
  expect(sample.gaps).toHaveLength(600);
});

test("a UI thread that never finishes is waited for, then reads as missing, not as nought", () => {
  expect(uiRead(null, 15010)).toBeUndefined();
  expect(uiRead(null, 17100)).toBeNull();
  expect(uiRead([], 15010)).toBeNull();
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

test("a burst in a party's fight names whose it is, so another player's is drawn as theirs", () => {
  const casters = new Set<string | undefined>();
  for (const part of [0, 1, 2]) for (let elapsed = 0; elapsed < 30_000; elapsed += 100) for (const effect of rotaView(elapsed, "mountains3", part).effects) if (effect.kind === "stomp") casters.add(effect.by);
  expect(casters).not.toContain(undefined);
  expect([...casters].some((by) => by !== "me")).toBe(true);
});

test("a party's fight always has its ten numbers up, each keeping its id while it is", () => {
  const seen = new Map<number, number>();
  for (let elapsed = 0; elapsed < 3000; elapsed += 16) {
    const view = withParty(crowdView(elapsed, true, "plains1", true));
    const numbers = view.effects.filter((e) => e.kind === "damage");
    expect(numbers).toHaveLength(10);
    expect(new Set(view.effects.map((e) => e.id)).size).toBe(view.effects.length);
    for (const { id, at } of numbers) {
      expect(view.now - at).toBeGreaterThanOrEqual(0);
      expect(view.now - at).toBeLessThan(800);
      const before = seen.get(id);
      if (before !== undefined && Math.abs(before - at) > 1) expect(at - before).toBeGreaterThan(1500);
      seen.set(id, at);
    }
  }
});

test("a frame's work is counted from its start until all it set going is done, one frame at a time", () => {
  let now = 0;
  const waiting: (() => void)[] = [];
  const work = workSample((done) => waiting.push(done), () => now);
  expect(work.read()).toBeNull();
  work.begin(0);
  expect(waiting).toHaveLength(0);
  for (const took of [4, 6, 20]) {
    work.begin(6000);
    work.begin(6000);
    expect(waiting).toHaveLength(1);
    now += took;
    waiting.pop()?.();
  }
  expect(work.read()).toEqual({ meanMs: 10, p95Ms: 20 });
});

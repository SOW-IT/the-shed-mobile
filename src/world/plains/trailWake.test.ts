import { expect, test } from "vitest";
import { DASH_DISTANCE, DASH_MS, PIERCE_DISTANCE } from "../../../shared/plains";
import { blinkOf, wakeOf, type MovingTrail } from "./trailWake";

test("a trail grows from where you started up to your back, never ahead of you (Daniel, 6 Dec)", () => {
  const skills: MovingTrail[] = ["dash", "pierce", "twinstab", "rush", "dodge", "rollshot"];
  for (const skill of skills) {
    for (let age = 0; age <= 900; age += 10) {
      const wake = wakeOf(skill, 2, age, 7);
      if (!wake) continue;
      expect(wake.head).toBeLessThanOrEqual(1 - 0.22 / 2 + 1e-9);
      expect(wake.tail).toBeLessThanOrEqual(wake.head);
      for (const ghost of wake.ghosts) expect(ghost.share).toBeLessThanOrEqual(1 - 0.22 / 2 + 1e-9);
    }
  }
  const half = wakeOf("dash", DASH_DISTANCE, DASH_MS / 2, 7);
  expect(half?.head).toBeCloseTo(0.5 - 0.22 / DASH_DISTANCE, 5);
  expect(half?.ghosts.every((g) => g.share <= 0.5)).toBe(true);
});

test("the trail fades from where you were, and is gone soon after you stop", () => {
  const early = wakeOf("dash", DASH_DISTANCE, 100, 7);
  const late = wakeOf("dash", DASH_DISTANCE, DASH_MS + 100, 7);
  expect(early?.tail).toBe(0);
  expect(late?.tail).toBeGreaterThan(0);
  expect(wakeOf("dash", DASH_DISTANCE, DASH_MS + 300, 7)).toBeNull();
  expect(wakeOf("dash", 0, 100, 7)).toBeNull();
  expect(wakeOf("dash", DASH_DISTANCE, -1, 7)).toBeNull();
});

test("Pierce's trail stays short behind you", () => {
  const wake = wakeOf("pierce", PIERCE_DISTANCE, 250, 7);
  expect(wake).not.toBeNull();
  expect(((wake?.head ?? 0) - (wake?.tail ?? 0)) * PIERCE_DISTANCE).toBeLessThanOrEqual(1.4 + 1e-9);
  expect(wake?.ghosts.every((g) => ((wake?.head ?? 0) - g.share) * PIERCE_DISTANCE <= 1.4 + 1e-9)).toBe(true);
});

test("Blink's rings show only from the blink to 380 ms after it, never before it starts", () => {
  expect(blinkOf(-20)).toBeNull();
  expect(blinkOf(0)).toEqual({ out: 0, inn: 0 });
  expect(blinkOf(130)).toEqual({ out: 0.5, inn: 130 / 380 });
  expect(blinkOf(380)).toEqual({ out: 1, inn: 1 });
  expect(blinkOf(381)).toBeNull();
});

test("a trail cut short by a wall still tells its ghosts apart", () => {
  const wake = wakeOf("rush", 0.1, 30, 5);
  const ghosts = wake?.ghosts ?? [];
  expect(ghosts.length).toBeGreaterThan(1);
  expect(new Set(ghosts.map((ghost) => ghost.nth)).size).toBe(ghosts.length);
});

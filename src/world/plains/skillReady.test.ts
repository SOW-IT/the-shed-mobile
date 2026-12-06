import { expect, test } from "vitest";
import { cooldownLeft, flashAt, flashes, FLASH_MS, stillFlashAt } from "./skillReady";

const atMs = (ms: number) => flashAt(ms / FLASH_MS);

test("the time left on a cooldown is rounded up to 50 ms steps and never below 0", () => {
  expect(cooldownLeft(undefined, 1000)).toBe(0);
  expect(cooldownLeft(0, 1000)).toBe(0);
  expect(cooldownLeft(900, 1000)).toBe(0);
  expect(cooldownLeft(2234, 1000)).toBe(1250);
  expect(cooldownLeft(2250, 1000)).toBe(1250);
  expect(cooldownLeft(2000, 1000)).toBe(1000);
  expect(cooldownLeft(1001, 1000)).toBe(50);
});

test("a slot flashes only when it goes from cooling to ready without a reconnect", () => {
  expect(flashes(true, false, false)).toBe(true);
  expect(flashes(false, false, false)).toBe(false);
  expect(flashes(false, true, false)).toBe(false);
  expect(flashes(true, true, false)).toBe(false);
  expect(flashes(true, false, true)).toBe(false);
});

test("the flash pops the icon, lights the border gold and starts the halo at the moment it is ready", () => {
  expect(atMs(0)).toEqual({ icon: 1.18, halo: 1, haloOpacity: 0.9, border: 2.5, gold: 1 });
});

test("for the first 150 ms the icon holds its pop while the halo grows to 1.15", () => {
  const held = atMs(150);
  expect(held.icon).toBeCloseTo(1.18);
  expect(held.halo).toBeCloseTo(1.15);
  expect(held.haloOpacity).toBeCloseTo(0.9);
  expect(held.border).toBeCloseTo(2.5);
  expect(held.gold).toBeCloseTo(1);
});

test("by 450 ms everything is back at rest and the halo has grown to 1.45 and faded out", () => {
  expect(atMs(450)).toEqual({ icon: 1, halo: 1.45, haloOpacity: 0, border: 1.5, gold: 0 });
  expect(flashAt(2)).toEqual(atMs(450));
  expect(flashAt(-1)).toEqual(atMs(0));
});

test("the icon never shrinks below its size and the halo only grows while it fades", () => {
  const steps = Array.from({ length: 46 }, (_, i) => atMs(i * 10));
  for (const look of steps) expect(look.icon).toBeGreaterThanOrEqual(1);
  for (let i = 1; i < steps.length; i++) {
    expect(steps[i].halo).toBeGreaterThanOrEqual(steps[i - 1].halo);
    expect(steps[i].haloOpacity).toBeLessThanOrEqual(steps[i - 1].haloOpacity);
    expect(steps[i].gold).toBeLessThanOrEqual(steps[i - 1].gold);
  }
});

test("with motion quieted the border stays gold for the whole flash with no pop or halo, then goes back", () => {
  for (const t of [0, 0.5, 0.99]) expect(stillFlashAt(t)).toEqual({ icon: 1, halo: 1, haloOpacity: 0, border: 2.5, gold: 1 });
  expect(stillFlashAt(1)).toEqual({ icon: 1, halo: 1, haloOpacity: 0, border: 1.5, gold: 0 });
});

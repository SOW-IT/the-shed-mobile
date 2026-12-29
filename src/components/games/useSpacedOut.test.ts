import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { spacedOut } from "./useSpacedOut";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

test("a value that changes now and then shows at once", () => {
  const seen: number[] = [];
  const { offer } = spacedOut(0, (value: number) => seen.push(value), 100);
  offer(1);
  expect(seen).toEqual([1]);
  vi.advanceTimersByTime(500);
  offer(2);
  expect(seen).toEqual([1, 2]);
});

test("a kept score put back just after the first one shows at once", () => {
  const seen: number[] = [];
  const { offer } = spacedOut(0, (value: number) => seen.push(value), 100);
  offer(0);
  offer(41);
  expect(seen).toEqual([41]);
});

test("a value that changes every frame shows ten times a second, and always ends on the last one", () => {
  const seen: number[] = [];
  const { offer } = spacedOut(0, (value: number) => seen.push(value), 100);
  for (let frame = 1; frame <= 60; frame++) {
    offer(frame);
    vi.advanceTimersByTime(1000 / 60);
  }
  expect(seen.length).toBeGreaterThanOrEqual(9);
  expect(seen.length).toBeLessThanOrEqual(11);
  vi.advanceTimersByTime(100);
  expect(seen.at(-1)).toBe(60);
});

test("nothing shows after it stops", () => {
  const seen: number[] = [];
  const { offer, stop } = spacedOut(0, (value: number) => seen.push(value), 100);
  offer(1);
  offer(2);
  stop();
  vi.advanceTimersByTime(500);
  expect(seen).toEqual([1]);
});

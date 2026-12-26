import { expect, test, vi } from "vitest";
import { openUntilSettled } from "./sweepScreen.mjs";

const screen = (...answers) => ({ open: vi.fn(async () => {}), settled: vi.fn(async () => answers.shift()) });

test("a screen that settles is opened once", async () => {
  const it = screen(true);
  expect(await openUntilSettled(it)).toEqual({ settled: true, tries: 1 });
  expect(it.open).toHaveBeenCalledTimes(1);
});

test("a screen that ran out of time is opened once more, and passes if it settles then", async () => {
  const it = screen(false, true);
  expect(await openUntilSettled(it)).toEqual({ settled: true, tries: 2 });
  expect(it.open).toHaveBeenCalledTimes(2);
});

test("a screen that never settles is still broken, after two tries", async () => {
  const it = screen(false, false, true);
  expect(await openUntilSettled(it)).toEqual({ settled: false, tries: 2 });
  expect(it.open).toHaveBeenCalledTimes(2);
});

test("a screen that fails to open isn't tried again", async () => {
  const open = vi.fn(async () => Promise.reject(new Error("net::ERR")));
  await expect(openUntilSettled({ open, settled: async () => true })).rejects.toThrow("net::ERR");
  expect(open).toHaveBeenCalledTimes(1);
});

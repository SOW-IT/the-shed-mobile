import { expect, test, vi } from "vitest";
import { screenOpener } from "./sweepScreen.mjs";

const screen = (...answers) => ({ open: vi.fn(async () => {}), settled: vi.fn(async () => answers.shift()) });

test("a screen that settles is opened once", async () => {
  const it = screen(true);
  expect(await screenOpener()(it)).toEqual({ settled: true, tries: 1 });
  expect(it.open).toHaveBeenCalledTimes(1);
});

test("a screen that ran out of time is opened once more, and passes if it settles then", async () => {
  const it = screen(false, true);
  expect(await screenOpener()(it)).toEqual({ settled: true, tries: 2 });
  expect(it.open).toHaveBeenCalledTimes(2);
});

test("a screen that never settles is still broken, after two tries", async () => {
  const it = screen(false, false, true);
  expect(await screenOpener()(it)).toEqual({ settled: false, tries: 2 });
  expect(it.open).toHaveBeenCalledTimes(2);
});

test("a screen that fails to open isn't tried again", async () => {
  const open = vi.fn(async () => Promise.reject(new Error("net::ERR")));
  await expect(screenOpener()({ open, settled: async () => true })).rejects.toThrow("net::ERR");
  expect(open).toHaveBeenCalledTimes(1);
});

test("a run gives three screens a second try, so a slow machine can't run past the job's time limit", async () => {
  const openScreen = screenOpener();
  const tries = [];
  for (let i = 0; i < 5; i += 1) tries.push((await openScreen(screen(false, true))).tries);
  expect(tries).toEqual([2, 2, 2, 1, 1]);
  expect(await openScreen(screen(true))).toEqual({ settled: true, tries: 1 });
});

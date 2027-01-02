import { expect, test, vi } from "vitest";
import { screenOpener } from "./sweepScreen.mjs";

const answer = (settled) => (settled ? { settled, why: null } : { settled, why: "it still shows a spinner" });
const screen = (...answers) => ({ open: vi.fn(async () => {}), settled: vi.fn(async () => answer(answers.shift())) });

test("a screen that settles is opened once", async () => {
  const it = screen(true);
  expect(await screenOpener()(it)).toEqual({ settled: true, why: null, tries: 1, firstTry: null });
  expect(it.open).toHaveBeenCalledTimes(1);
});

test("a screen that ran out of time is opened once more, and passes if it settles then, with what held it up", async () => {
  const it = screen(false, true);
  expect(await screenOpener()(it)).toEqual({ settled: true, why: null, tries: 2, firstTry: "it still shows a spinner" });
  expect(it.open).toHaveBeenCalledTimes(2);
});

test("a screen that never settles is still broken, after two tries", async () => {
  const it = screen(false, false, true);
  expect(await screenOpener()(it)).toMatchObject({ settled: false, tries: 2, why: "it still shows a spinner" });
  expect(it.open).toHaveBeenCalledTimes(2);
});

test("a screen that fails to open isn't tried again", async () => {
  const open = vi.fn(async () => Promise.reject(new Error("net::ERR")));
  await expect(screenOpener()({ open, settled: async () => answer(true) })).rejects.toThrow("net::ERR");
  expect(open).toHaveBeenCalledTimes(1);
});

test("a run gives three screens a second try, so a slow machine can't run past the job's time limit", async () => {
  const openScreen = screenOpener();
  const tries = [];
  for (let i = 0; i < 5; i += 1) tries.push((await openScreen(screen(false, true))).tries);
  expect(tries).toEqual([2, 2, 2, 1, 1]);
  expect(await openScreen(screen(true))).toMatchObject({ settled: true, tries: 1 });
});

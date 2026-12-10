import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { lagFor, laggedLine } from "./lagSim";

const flag = globalThis as { plainsLag?: boolean };

describe("the pretend bad network", () => {
  beforeEach(() => {
    vi.stubGlobal("__DEV__", true);
  });

  afterEach(() => {
    delete flag.plainsLag;
    vi.unstubAllGlobals();
  });

  test("is 150 ms give or take 50, with the odd 300 ms spike", () => {
    expect(lagFor(() => 0.5)).toBe(150);
    expect(lagFor(() => 0.99)).toBeCloseTo(199, 0);
    expect(lagFor(() => 0)).toBe(400);
  });

  test("is off unless switched on, and never lets a message overtake an earlier one", () => {
    const waits: number[] = [];
    const ran: string[] = [];
    const line = laggedLine((run, ms) => {
      waits.push(ms);
      run();
    }, () => 0.5);
    line(() => ran.push("now"), 1000);
    expect(waits).toEqual([]);
    flag.plainsLag = true;
    const spiky = [0.5, 0, 0.5, 0.5];
    const lagged = laggedLine((run, ms) => {
      waits.push(ms);
      run();
    }, () => spiky.shift() ?? 0.5);
    lagged(() => ran.push("first"), 1000);
    lagged(() => ran.push("second"), 1010);
    expect(waits).toEqual([450, 440]);
    delete flag.plainsLag;
    lagged(() => ran.push("after"), 1020);
    expect(waits).toEqual([450, 440, 430]);
    expect(ran).toEqual(["now", "first", "second", "after"]);
  });

  test("runs in the order things came even when two timers due together fire the other way round, so a socket's close never overtakes its last message", () => {
    flag.plainsLag = true;
    const timers: (() => void)[] = [];
    const ran: string[] = [];
    const line = laggedLine((run) => timers.push(run), () => 0.5);
    line(() => ran.push("teleport answer"), 1000);
    line(() => ran.push("close"), 1000);
    timers.reverse().forEach((fire) => fire());
    expect(ran).toEqual(["teleport answer", "close"]);
  });
});

test("a release build never lags, even when asked", () => {
  vi.stubGlobal("__DEV__", false);
  flag.plainsLag = true;
  const waits: number[] = [];
  laggedLine((run, ms) => {
    waits.push(ms);
    run();
  })(() => undefined, 1000);
  expect(waits).toEqual([]);
  delete flag.plainsLag;
  vi.unstubAllGlobals();
});

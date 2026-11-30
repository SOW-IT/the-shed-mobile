import { describe, expect, test } from "vitest";
import { frameLines, frameStats, newFrameMeter, noteFrame, pauseMeter, resetMeter } from "./frameMeter";

describe("frame meter", () => {
  test("times each frame from the one before, under all and its groups", () => {
    const meter = newFrameMeter();
    noteFrame(meter, 0, ["start"]);
    noteFrame(meter, 1000 / 60, ["start"]);
    noteFrame(meter, 3000 / 60, ["garden"]);
    const stats = Object.fromEntries(frameStats(meter).map((s) => [s.group, s]));
    expect(stats.all.frames).toBe(2);
    expect(stats.start.frames).toBe(1);
    expect(stats.garden.worst).toBeCloseTo(2000 / 60);
    // The 33 ms frame dropped one: one of three vsyncs missed.
    expect(stats.all.dropped).toBeCloseTo(1 / 3);
    expect(stats.start.dropped).toBe(0);
  });

  test("a new run starts from nothing: the last run's frames aren't in its readings", () => {
    const meter = newFrameMeter();
    noteFrame(meter, 0, ["start"]);
    noteFrame(meter, 16, ["start"]);
    resetMeter(meter);
    noteFrame(meter, 100, []);
    noteFrame(meter, 133, []);
    expect(frameStats(meter)).toEqual([expect.objectContaining({ group: "all", frames: 1, worst: 33 })]);
  });

  test("a pause starts the clock again, so it isn't counted as a slow frame", () => {
    const meter = newFrameMeter();
    noteFrame(meter, 0, []);
    noteFrame(meter, 16, []);
    pauseMeter(meter);
    noteFrame(meter, 5000, []);
    noteFrame(meter, 5016, []);
    expect(frameStats(meter)[0]).toMatchObject({ frames: 2, worst: 16 });
    expect(frameLines(meter)[0]).toBe("all 16.0 ms, p95 16, worst 16, 0% dropped (2)");
  });
});

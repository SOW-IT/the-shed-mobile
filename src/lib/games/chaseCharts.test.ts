// @vitest-environment node
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { BOARD_RUNS, cornerTimes, gapChartSvg, gapsLaid, OLD_SPEED, oldSpeedAt, paceAlong, speedChartSvg } from "./chaseCharts";
import { speedAt } from "./chase";

describe("Garden Dash's pace charts", () => {
  test("the old curve is the one the game had: 11, levelling off at 25", () => {
    expect(oldSpeedAt(0)).toBe(OLD_SPEED.start);
    expect(oldSpeedAt(1e6)).toBeCloseTo(OLD_SPEED.top);
    // A leaderboard run's end is where the old curve's pace says.
    const old = paceAlong(oldSpeedAt, 400);
    for (const run of BOARD_RUNS) expect(old.find((p) => p.t >= run.seconds)?.d ?? 0).toBeGreaterThan(run.score / 1.3);
  });

  test("the speed chart draws both curves, the old top speed and where each world starts", () => {
    const svg = speedChartSvg();
    expect(svg.match(/<path d='M/g)?.length).toBeGreaterThanOrEqual(2);
    expect(svg).toContain("old top speed (25)");
    expect(svg).toContain(">Forest<");
    expect(svg).toContain("best run on the leaderboard ended here");
    expect(paceAlong(speedAt, 60).at(-1)?.v).toBeGreaterThan(paceAlong(oldSpeedAt, 60).at(-1)?.v ?? 0);
  });

  test("the gap chart draws the spread from the generator, and one run's corners come unevenly where they used to come evenly", () => {
    expect(gapChartSvg()).toContain("short, 1.9–2.6 s");
    const gaps = gapsLaid(20, 30).map((g) => g.seconds);
    expect(Math.min(...gaps)).toBeLessThan(2.7);
    expect(Math.max(...gaps)).toBeGreaterThan(6.5);
    const { now, old } = cornerTimes(7, 90);
    const between = (times: number[]) => times.slice(1).map((t, i) => t - times[i]);
    expect(Math.min(...between(now))).toBeLessThan(Math.min(...between(old)));
  });

  // `node scripts/chase-charts.mjs` sets CHASE_CHARTS_OUT, and this writes the charts there.
  // eslint-disable-next-line no-process-env -- the chart script's out directory, read only by this test
  const out = process.env.CHASE_CHARTS_OUT ?? "";
  test.runIf(out !== "")("writes the charts", () => {
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, "garden-dash-speed.svg"), speedChartSvg());
    writeFileSync(join(out, "garden-dash-gaps.svg"), gapChartSvg());
  });
});

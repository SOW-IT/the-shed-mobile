import { describe, expect, it } from "vitest";
import { DRAIN_MS, drainAt, drainLasts, dropShare, easeOut, keepShare, planDrain, restingAt, RISE_MS, takeShare, TRAIL_HOLD_MS, TRAIL_MS, tweenAt } from "./hpDrain";

const near = (value: number, want: number) => expect(value).toBeCloseTo(want, 6);

describe("an HP bar's drain", () => {
  it("eases a monster's bar down over DRAIN_MS, with no faded part", () => {
    const plan = planDrain({ fill: 1, lag: 1 }, 0.8, false);
    const at = (ms: number) => drainAt(plan, ms);
    near(at(0).fill, 1);
    near(at(DRAIN_MS / 2).fill, 1 - 0.2 * easeOut(0.5));
    near(at(DRAIN_MS).fill, 0.8);
    for (const ms of [0, 50, 100, 150, 200, 400, 800]) near(at(ms).lag, at(ms).fill);
    expect(drainLasts(plan)).toBe(DRAIN_MS);
  });

  it("goes down a little every frame, faster at first, and never back up", () => {
    const plan = planDrain({ fill: 1, lag: 1 }, 0.6, false);
    const frames = Array.from({ length: 16 }, (_, n) => drainAt(plan, n * 16).fill);
    for (let n = 1; n < frames.length; n++) expect(frames[n]).toBeLessThanOrEqual(frames[n - 1]);
    expect(frames[1] - frames[2]).toBeGreaterThan(frames[10] - frames[11]);
    expect(1 - frames[1]).toBeLessThan(0.4 / 4);
  });

  it("keeps your own lost part faded for TRAIL_HOLD_MS, then drains it to the bar by TRAIL_HOLD_MS + TRAIL_MS", () => {
    const plan = planDrain({ fill: 1, lag: 1 }, 0.7, true);
    const at = (ms: number) => drainAt(plan, ms);
    near(at(DRAIN_MS).fill, 0.7);
    near(at(DRAIN_MS).lag, 1);
    near(at(TRAIL_HOLD_MS).lag, 1);
    near(at(TRAIL_HOLD_MS + TRAIL_MS / 2).lag, 1 - 0.3 * easeOut(0.5));
    near(at(TRAIL_HOLD_MS + TRAIL_MS).lag, 0.7);
    expect(drainLasts(plan)).toBe(TRAIL_HOLD_MS + TRAIL_MS);
  });

  it("holds the faded part where a run of quick hits began, until after the last of them", () => {
    const first = planDrain({ fill: 1, lag: 1 }, 0.8, true);
    const shown = drainAt(first, 150);
    const second = planDrain(shown, 0.6, true);
    near(drainAt(second, 0).fill, shown.fill);
    near(drainAt(second, 0).lag, 1);
    near(drainAt(second, TRAIL_HOLD_MS).lag, 1);
    near(drainAt(second, TRAIL_HOLD_MS + TRAIL_MS).lag, 0.6);
  });

  it("goes on down from wherever it is when the next hit lands mid-drain", () => {
    const first = planDrain({ fill: 1, lag: 1 }, 0.5, false);
    const shown = drainAt(first, 100);
    const second = planDrain(shown, 0.4, false);
    near(drainAt(second, 0).fill, shown.fill);
    near(drainAt(second, DRAIN_MS).fill, 0.4);
  });

  it("rises on a heal with no faded part, and a heal mid-trail takes the faded part away", () => {
    const heal = planDrain({ fill: 0.5, lag: 0.5 }, 0.9, true);
    for (const ms of [0, 100, RISE_MS]) near(drainAt(heal, ms).lag, drainAt(heal, ms).fill);
    near(drainAt(heal, RISE_MS).fill, 0.9);
    const hurt = planDrain({ fill: 1, lag: 1 }, 0.4, true);
    const healed = planDrain(drainAt(hurt, 300), 0.6, true);
    near(drainAt(healed, 0).lag, drainAt(healed, 0).fill);
    near(drainAt(healed, RISE_MS).fill, 0.6);
  });

  it("drains a corpse's bar from the monster's last share to empty", () => {
    const plan = planDrain(drainAt(restingAt(0.35), 0), 0, false);
    near(drainAt(plan, 0).fill, 0.35);
    near(drainAt(plan, DRAIN_MS).fill, 0);
  });

  it("rests where it is with no change", () => {
    near(drainAt(restingAt(0.42), 0).fill, 0.42);
    near(drainAt(restingAt(0.42), 1000).lag, 0.42);
    expect(tweenAt({ from: 0.2, to: 0.1, delay: 50, ms: 0 }, 10)).toBe(0.2);
    expect(tweenAt({ from: 0.2, to: 0.1, delay: 50, ms: 0 }, 60)).toBe(0.1);
  });
});

describe("a corpse's starting share", () => {
  it("is the monster's last share while its bar is drawn, and for a moment after it goes", () => {
    keepShare(7, 1, 1000);
    keepShare(7, 0.3, 60_000);
    expect(takeShare(7, 90_000)).toBe(0.3);
    dropShare(7, 90_000);
    expect(takeShare(7, 91_000)).toBe(0.3);
    expect(takeShare(7, 92_001)).toBeUndefined();
    expect(takeShare(8, 1000)).toBeUndefined();
    expect(takeShare(undefined, 1000)).toBeUndefined();
  });
});

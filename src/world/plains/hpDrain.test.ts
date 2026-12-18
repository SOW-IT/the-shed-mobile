import { describe, expect, it } from "vitest";
import { corpseShare, DRAIN_MS, drainAt, drainDriver, drainLasts, dropBar, easeOut, hurtShown, keepBar, ownDrop, planDrain, restingAt, RISE_MS, takeShare, TRAIL_HOLD_MS, TRAIL_MS, tweenAt } from "./hpDrain";

const near = (value: number | null | undefined, want: number) => expect(value).toBeCloseTo(want, 6);

describe("an HP bar's drain", () => {
  it("eases a monster's bar down over DRAIN_MS, with no faded part", () => {
    const plan = planDrain({ fill: 1, lag: 1 }, 0.8, "ease");
    const at = (ms: number) => drainAt(plan, ms);
    near(at(0).fill, 1);
    near(at(DRAIN_MS / 2).fill, 1 - 0.2 * easeOut(0.5));
    near(at(DRAIN_MS).fill, 0.8);
    for (const ms of [0, 50, 100, 150, 200, 400, 800]) near(at(ms).lag, at(ms).fill);
    expect(drainLasts(plan)).toBe(DRAIN_MS);
  });

  it("goes down a little every frame, faster at first, and never back up", () => {
    const plan = planDrain({ fill: 1, lag: 1 }, 0.6, "ease");
    const frames = Array.from({ length: 16 }, (_, n) => drainAt(plan, n * 16).fill);
    for (let n = 1; n < frames.length; n++) expect(frames[n]).toBeLessThanOrEqual(frames[n - 1]);
    expect(frames[1] - frames[2]).toBeGreaterThan(frames[10] - frames[11]);
    expect(1 - frames[1]).toBeLessThan(0.4 / 4);
  });

  it("keeps your own lost part faded for TRAIL_HOLD_MS, then drains it to the bar by TRAIL_HOLD_MS + TRAIL_MS", () => {
    const plan = planDrain({ fill: 1, lag: 1 }, 0.7, "trail");
    const at = (ms: number) => drainAt(plan, ms);
    near(at(DRAIN_MS).fill, 0.7);
    near(at(DRAIN_MS).lag, 1);
    near(at(TRAIL_HOLD_MS).lag, 1);
    near(at(TRAIL_HOLD_MS + TRAIL_MS / 2).lag, 1 - 0.3 * easeOut(0.5));
    near(at(TRAIL_HOLD_MS + TRAIL_MS).lag, 0.7);
    expect(drainLasts(plan)).toBe(TRAIL_HOLD_MS + TRAIL_MS);
  });

  it("snaps a loss that was no hit, with no faded part", () => {
    const plan = planDrain({ fill: 0.6, lag: 0.6 }, 0.4, "snap");
    near(drainAt(plan, 0).fill, 0.4);
    near(drainAt(plan, 0).lag, 0.4);
    expect(drainLasts(plan)).toBe(0);
  });

  it("holds the faded part where a run of quick hits began, until after the last of them", () => {
    const first = planDrain({ fill: 1, lag: 1 }, 0.8, "trail");
    const shown = drainAt(first, 150);
    const second = planDrain(shown, 0.6, "trail");
    near(drainAt(second, 0).fill, shown.fill);
    near(drainAt(second, 0).lag, 1);
    near(drainAt(second, TRAIL_HOLD_MS).lag, 1);
    near(drainAt(second, TRAIL_HOLD_MS + TRAIL_MS).lag, 0.6);
  });

  it("rises on a heal with no faded part, and a heal mid-trail takes the faded part away", () => {
    const heal = planDrain({ fill: 0.5, lag: 0.5 }, 0.9, "trail");
    for (const ms of [0, 100, RISE_MS]) near(drainAt(heal, ms).lag, drainAt(heal, ms).fill);
    near(drainAt(heal, RISE_MS).fill, 0.9);
    const hurt = planDrain({ fill: 1, lag: 1 }, 0.4, "trail");
    const healed = planDrain(drainAt(hurt, 300), 0.6, "trail");
    near(drainAt(healed, 0).lag, drainAt(healed, 0).fill);
    near(drainAt(healed, RISE_MS).fill, 0.6);
  });

  it("rests where it is with no change", () => {
    near(drainAt(restingAt(0.42), 0).fill, 0.42);
    near(drainAt(restingAt(0.42), 1000).lag, 0.42);
    expect(tweenAt({ from: 0.2, to: 0.1, delay: 50, ms: 0 }, 10)).toBe(0.2);
    expect(tweenAt({ from: 0.2, to: 0.1, delay: 50, ms: 0 }, 60)).toBe(0.1);
  });
});

describe("a bar's driver, as useHpDrain runs it", () => {
  it("starts resting on its first share and plans nothing for the same share again", () => {
    const bar = drainDriver(0.7);
    near(bar.shownAt(5000), 0.7);
    expect(bar.to(0.7, "ease", 5000, false)).toBeNull();
  });

  it("plans each change from what is on screen at that moment", () => {
    const bar = drainDriver(1);
    bar.to(0.5, "ease", 1000, false);
    const midway = bar.shownAt(1100);
    expect(midway).toBeGreaterThan(0.5);
    expect(midway).toBeLessThan(1);
    const next = bar.to(0.3, "ease", 1100, false);
    near(next ? drainAt(next, 0).fill : null, midway);
    near(bar.shownAt(1100 + DRAIN_MS), 0.3);
  });

  it("snaps every change with Reduce Motion (still), with no faded part", () => {
    const bar = drainDriver(1);
    const plan = bar.to(0.4, "trail", 1000, true);
    expect(plan ? drainLasts(plan) : null).toBe(0);
    near(bar.shownAt(1000), 0.4);
    near(plan ? drainAt(plan, 0).lag : null, 0.4);
  });
});

describe("your own HUD bar's wiring", () => {
  it("fades the lost part only when a hit on you is shown, and snaps otherwise", () => {
    expect(ownDrop(true)).toBe("trail");
    expect(ownDrop(false)).toBe("snap");
  });

  it("counts only your own hurt numbers as a hit on you", () => {
    expect(hurtShown([{ kind: "damage", mine: true }])).toBe(true);
    expect(hurtShown([{ kind: "damage", mine: false }, { kind: "heal" }, { kind: "label" }])).toBe(false);
    expect(hurtShown([])).toBe(false);
  });
});

describe("a corpse's bar", () => {
  it("starts from what the monster's bar shows mid-drain, not the share it was heading to", () => {
    const bar = drainDriver(1);
    keepBar(7, bar);
    bar.to(0.45, "ease", 1000, false);
    const shown = takeShare(7, 1120);
    expect(shown).toBeGreaterThan(0.45);
    near(shown, bar.shownAt(1120));
  });

  it("keeps what the bar showed as it went for a moment, then forgets it", () => {
    const bar = drainDriver(0.3);
    keepBar(8, bar);
    near(takeShare(8, 60_000), 0.3);
    dropBar(8, bar, 90_000);
    near(takeShare(8, 91_000), 0.3);
    expect(takeShare(8, 92_001)).toBeUndefined();
    expect(takeShare(9, 1000)).toBeUndefined();
    expect(takeShare(undefined, 1000)).toBeUndefined();
  });

  it("lets a newer bar for the same id stand when an older one goes", () => {
    const old = drainDriver(0.2);
    const fresh = drainDriver(0.9);
    keepBar(10, old);
    keepBar(10, fresh);
    dropBar(10, old, 1000);
    near(takeShare(10, 50_000), 0.9);
  });

  it("drains from the monster's last share to empty over DRAIN_MS from when it is first drawn", () => {
    near(corpseShare(0.35, 0, false), 0.35);
    near(corpseShare(0.35, DRAIN_MS / 2, false), 0.35 * (1 - easeOut(0.5)));
    near(corpseShare(0.35, DRAIN_MS, false), 0);
    near(corpseShare(undefined, 0, false), 0);
    near(corpseShare(0.35, 0, true), 0);
  });
});

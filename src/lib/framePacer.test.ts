import { describe, expect, it } from "vitest";
import { newFramePacer, newPaceKeeper } from "./framePacer";

const screen = () => {
  const asks: (() => void)[] = [];
  const pacer = newFramePacer((flush) => asks.push(flush), () => 5);
  return { pacer, asks, frame: () => asks.shift()?.() };
};

describe("frames paced by the screen", () => {
  it("asks the screen once however many callbacks wait, and runs them in order", () => {
    const { pacer, asks, frame } = screen();
    const ran: string[] = [];
    pacer.next(() => ran.push("a"));
    pacer.next((at) => ran.push(`b${at}`));
    expect(asks).toHaveLength(1);
    frame();
    expect(ran).toEqual(["a", "b5"]);
  });

  it("keeps a loop going a frame at a time, with never more than one ask waiting", () => {
    const { pacer, asks, frame } = screen();
    let ticks = 0;
    const loop = () => {
      ticks += 1;
      pacer.next(loop);
    };
    pacer.next(loop);
    for (let n = 1; n <= 5; n++) {
      frame();
      expect(ticks).toBe(n);
      expect(asks).toHaveLength(1);
    }
  });

  it("starts fresh for a new game while something else still draws", () => {
    let now = 0;
    const asks: { flush: () => void; screens: number }[] = [];
    const pacer = newFramePacer((flush, screens) => asks.push({ flush, screens }), () => now);
    const loop = () => void pacer.next(loop);
    pacer.next(loop);
    const play = (ms: number) => {
      for (const until = now + ms; now < until; ) {
        const ask = asks.shift();
        now += ask?.screens === 2 ? 1000 / 60 : 14;
        ask?.flush();
      }
    };
    play(1000);
    expect(asks[0].screens).toBe(2);
    pacer.startFresh();
    asks.shift()?.flush();
    expect(asks[0].screens).toBe(1);
  });

  it("stops asking once nothing waits, and starts again when something does", () => {
    const { pacer, asks, frame } = screen();
    pacer.next(() => {});
    frame();
    frame();
    expect(asks).toHaveLength(0);
    let ran = false;
    pacer.next(() => (ran = true));
    frame();
    expect(ran).toBe(true);
  });

  it("drops a callback before its frame, and during it", () => {
    const { pacer, frame } = screen();
    const ran: string[] = [];
    pacer.drop(pacer.next(() => ran.push("before")));
    const ids: number[] = [];
    pacer.next(() => pacer.drop(ids[0]));
    ids.push(pacer.next(() => ran.push("during")));
    frame();
    expect(ran).toEqual([]);
  });

  it("runs the rest of the frame when a callback throws, and carries on after", () => {
    const { pacer, frame } = screen();
    let ran = false;
    let alongside = false;
    pacer.next(() => {
      throw new Error("broken game");
    });
    pacer.next(() => (alongside = true));
    expect(frame).toThrow("broken game");
    expect(alongside).toBe(true);
    pacer.next(() => (ran = true));
    frame();
    expect(ran).toBe(true);
  });
});

describe("a steady 60 when 120 is out of reach", () => {
  const waits = (keeper: ReturnType<typeof newPaceKeeper>, gapMs: number, ms: number, from = 0) => {
    const asked: number[] = [];
    let at = from;
    for (; at < from + ms; at += asked.at(-1) === 2 ? 1000 / 60 : gapMs) asked.push(keeper.screensToWait(at));
    return { asked, at, twos: asked.filter((screens) => screens === 2).length };
  };

  it("leaves a game alone that keeps up, that holds 80 or more, or whose screen is at 60", () => {
    for (const gap of [1000 / 120, 1000 / 90, 1000 / 60, 40]) expect(waits(newPaceKeeper(), gap, 3000).twos).toBe(0);
  });

  it("waits two screens a frame once a game can't hold 80, then tries again", () => {
    const { asked } = waits(newPaceKeeper(), 14, 7000);
    const first = asked.indexOf(2);
    expect(first).toBe(30);
    const back = asked.indexOf(1, first);
    expect(back - first).toBeGreaterThan(290);
    expect(asked.indexOf(2, back)).toBeGreaterThan(back);
  });

  it("doesn't drop to 30 when the screen itself slows to 60 meanwhile", () => {
    const keeper = newPaceKeeper();
    const { at } = waits(keeper, 14, 1000);
    expect(keeper.screensToWait(at)).toBe(2);
    const asked: number[] = [];
    let now = at;
    for (let n = 0; n < 200; n++) {
      now += (asked.at(-1) ?? 2) * (1000 / 60);
      asked.push(keeper.screensToWait(now));
    }
    expect(asked.lastIndexOf(2)).toBeLessThan(10);
  });

  it("tries less often while it stays slow, and forgets that once a game keeps up", () => {
    const keeper = newPaceKeeper();
    const slow = waits(keeper, 14, 60_000);
    const tries = slow.asked.filter((screens, n) => screens === 1 && slow.asked[n - 1] === 2).length;
    expect(tries).toBeLessThanOrEqual(4);
    const quick = waits(keeper, 1000 / 120, 60_000, slow.at);
    expect(quick.asked.slice(-300)).not.toContain(2);
    const again = waits(keeper, 14, 6000, quick.at).asked;
    expect(again.lastIndexOf(1)).toBeGreaterThan(again.indexOf(2));
  });

  it("keeps trying less often when frames shown at a steady 60 come just before a try", () => {
    const keeper = newPaceKeeper();
    const { asked } = waits(keeper, 15, 60_000);
    expect(asked.filter((screens, n) => screens === 1 && asked[n - 1] === 2).length).toBeLessThanOrEqual(4);
  });

  it("doesn't count time spent in the background or with nothing to draw", () => {
    const keeper = newPaceKeeper();
    expect(waits(keeper, 14, 300).twos).toBe(0);
    keeper.rest();
    expect(waits(keeper, 14, 300, 10_000).twos).toBe(0);
    expect(waits(keeper, 14, 600, 20_000).twos).toBeGreaterThan(0);
    keeper.rest();
    expect(keeper.screensToWait(20_700)).toBe(1);
    expect(keeper.screensToWait(60_000)).toBe(1);
  });
});

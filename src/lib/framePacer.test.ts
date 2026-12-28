import { describe, expect, it } from "vitest";
import { newFramePacer } from "./framePacer";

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

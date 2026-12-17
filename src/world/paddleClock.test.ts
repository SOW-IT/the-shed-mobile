import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { AMBIENT_FRAME_MS } from "./frameClock";
import { paddleAlong } from "./paddleClock";

describe("paddleAlong", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test("every paddler ticks from one timer, in the same callback", () => {
    const order: string[] = [];
    const stopA = paddleAlong(() => order.push("a"));
    const stopB = paddleAlong(() => order.push("b"));
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(AMBIENT_FRAME_MS);
    expect(order).toEqual(["a", "b"]);
    stopA();
    stopB();
  });

  test("a paddler that stops no longer ticks, and the timer stops with the last", () => {
    const a = vi.fn();
    const b = vi.fn();
    const stopA = paddleAlong(a);
    const stopB = paddleAlong(b);
    stopA();
    vi.advanceTimersByTime(AMBIENT_FRAME_MS * 3);
    expect(a).not.toHaveBeenCalled();
    expect(b).toHaveBeenCalledTimes(3);
    expect(vi.getTimerCount()).toBe(1);
    stopB();
    expect(vi.getTimerCount()).toBe(0);
  });

  test("it starts again for a paddler after everyone has stopped", () => {
    paddleAlong(vi.fn())();
    const c = vi.fn();
    const stopC = paddleAlong(c);
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(AMBIENT_FRAME_MS);
    expect(c).toHaveBeenCalledTimes(1);
    stopC();
    expect(vi.getTimerCount()).toBe(0);
  });
});

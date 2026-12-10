import { describe, expect, test, vi } from "vitest";
import { sendOrDrop, shut, type Socket } from "./index";

const socketThat = (send: (data: string) => void, close: (code?: number, reason?: string) => void = () => undefined): Socket => ({
  accept: () => undefined,
  send,
  close,
  addEventListener: () => undefined,
});

describe("sending to a phone", () => {
  test("a send that works neither closes the socket nor drops the player", async () => {
    const sent: string[] = [];
    const close = vi.fn();
    const drop = vi.fn();
    sendOrDrop(socketThat((data) => sent.push(data), close), "hi", drop);
    await Promise.resolve();
    expect(sent).toEqual(["hi"]);
    expect(close).not.toHaveBeenCalled();
    expect(drop).not.toHaveBeenCalled();
  });

  test("a send that throws closes the socket with 1011 and drops the player once the current step is done", async () => {
    const close = vi.fn();
    const drop = vi.fn();
    sendOrDrop(
      socketThat(() => {
        throw new Error("socket gone");
      }, close),
      "hi",
      drop,
    );
    expect(close).toHaveBeenCalledWith(1011, "send failed");
    expect(drop).not.toHaveBeenCalled();
    await Promise.resolve();
    expect(drop).toHaveBeenCalledTimes(1);
  });

  test("a socket that also throws on close is still dropped", async () => {
    const drop = vi.fn();
    const broken = socketThat(
      () => {
        throw new Error("socket gone");
      },
      () => {
        throw new Error("already closed");
      },
    );
    expect(() => shut(broken, 1000, "bye")).not.toThrow();
    sendOrDrop(broken, "hi", drop);
    await Promise.resolve();
    expect(drop).toHaveBeenCalledTimes(1);
  });
});

import { describe, expect, test, vi } from "vitest";
import * as worker from "./index";
import { sendOrDrop, shut, type Socket } from "./index";
import { ARRIVING_CAP, arrivals, isHello, MESSAGE_CHARS, MESSAGES_A_SECOND, MESSAGES_AT_ONCE, messageLimit, networkOf } from "./limits";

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

describe("what a phone may send", () => {
  test("a message every frame at 120 a second is never too many", () => {
    let now = 0;
    const allowed = messageLimit(() => now);
    for (let i = 0; i < 120 * 60; i++) {
      now += 1000 / 120;
      expect(allowed("{}")).toBe(true);
    }
  });

  test("a phone back from a lost connection sends all it kept at once, but no more than that", () => {
    let now = 0;
    const allowed = messageLimit(() => now);
    for (let i = 0; i < MESSAGES_AT_ONCE; i++) expect(allowed("{}")).toBe(true);
    expect(allowed("{}")).toBe(false);
    now += 1000;
    for (let i = 0; i < MESSAGES_A_SECOND; i++) expect(allowed("{}")).toBe(true);
    expect(allowed("{}")).toBe(false);
    now -= 5000;
    expect(allowed("{}")).toBe(false);
  });

  test("a message is text", () => {
    expect(messageLimit(() => 0)(new ArrayBuffer(2))).toBe(false);
  });

  test("a message may be as long as a hello with a big token, and no longer", () => {
    const allowed = messageLimit(() => 0);
    expect(allowed("x".repeat(MESSAGE_CHARS))).toBe(true);
    expect(allowed("x".repeat(MESSAGE_CHARS + 1))).toBe(false);
  });
});

describe("phones arriving", () => {
  test("a network has only so many at the door, and one that says hello or leaves makes room", () => {
    const { arrive } = arrivals();
    const settle = Array.from({ length: ARRIVING_CAP }, () => arrive("1.2.3.4"));
    expect(settle.every(Boolean)).toBe(true);
    expect(arrive("1.2.3.4")).toBeNull();
    expect(arrive("5.6.7.8")).not.toBeNull();
    settle[0]?.();
    settle[0]?.();
    expect(arrive("1.2.3.4")).not.toBeNull();
    expect(arrive("1.2.3.4")).toBeNull();
  });

  test("the addresses of one home count as one network", () => {
    expect(networkOf("1.2.3.4")).toBe("1.2.3.4");
    expect(networkOf("2001:db8:0:12::1")).toBe(networkOf("2001:0DB8:0000:0012:aaaa:bbbb:cccc:dddd"));
    expect(networkOf("2001:db8::1")).toBe("20010db8000000");
    expect(networkOf("2001:db8:0:13::1")).toBe(networkOf("2001:db8:0:12::1"));
    expect(networkOf("2001:db8:0:112::1")).not.toBe(networkOf("2001:db8:0:12::1"));
    expect(networkOf(null)).toBe("unknown");
  });

  test("only a hello counts as one", () => {
    expect(isHello('{"t":"hello","token":"a"}')).toBe(true);
    for (const data of ['{"t":"ping"}', "hello", "null", "3"]) expect(isHello(data)).toBe(false);
  });
});

// Cloudflare takes each export for a way in, and won't start the server over one that is a plain value.
test("the server's main file exports only functions, classes and its handler", () => {
  const { default: handler, ...others } = worker;
  expect(typeof handler.fetch).toBe("function");
  for (const [name, value] of Object.entries(others)) expect(typeof value, name).toBe("function");
});

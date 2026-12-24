import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import * as worker from "./index";
import { sendOrDrop, shut, type Socket } from "./index";
import { ARRIVING_CAP, arrivals, isHello, MESSAGE_CHARS, MESSAGES_A_SECOND, MESSAGES_AT_ONCE, messageLimit, networkOf } from "./limits";

// The server takes WebSocketPair from the runtime as it loads: vitest runs this before the imports.
const pair = vi.hoisted(() => {
  const made: { make: () => object } = { make: () => ({}) };
  Reflect.set(globalThis, "WebSocketPair", function WebSocketPair() {
    return made.make();
  });
  return made;
});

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

describe("a map room's door", () => {
  type Listener = (event: { data?: unknown }) => void;
  const phone = () => {
    const listeners = new Map<string, Listener[]>();
    return {
      accept: vi.fn(),
      send: vi.fn(),
      close: vi.fn(),
      addEventListener: (type: string, listener: Listener) => void listeners.set(type, [...(listeners.get(type) ?? []), listener]),
      fire: (type: string, data?: unknown) => listeners.get(type)?.forEach((listener) => listener({ data })),
    };
  };
  let phones: ReturnType<typeof phone>[] = [];

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, "log").mockImplementation(() => {});
    phones = [];
    vi.stubGlobal("fetch", () => Promise.reject(new Error("no network")));
    pair.make = () => {
      const socket = phone();
      phones.push(socket);
      return { 0: {}, 1: socket };
    };
    // The runtime's own Response can't be a 101.
    vi.stubGlobal("Response", class {
      status: number;
      constructor(_body: unknown, init?: { status?: number }) {
        this.status = init?.status ?? 200;
      }
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const room = () => new worker.MapRoom(null, { CONVEX_SITE_URL: "https://example.test" } as ConstructorParameters<typeof worker.MapRoom>[1]);
  const knock = async (at: worker.MapRoom, from = "1.2.3.4") =>
    (await at.fetch(new Request("https://room.test/rooms/plains1/1", { headers: { Upgrade: "websocket", "CF-Connecting-IP": from } }))).status;
  const fill = async (at: worker.MapRoom) => {
    for (let i = 0; i < ARRIVING_CAP; i++) expect(await knock(at)).toBe(101);
    expect(await knock(at)).toBe(429);
  };

  test("a full room on one Wi-Fi gets in at once, and one more waits", async () => {
    const at = room();
    await fill(at);
    expect(await knock(at, "5.6.7.8")).toBe(101);
  });

  test("a place is free again after a hello, a close, an error, a refusal, or 10 seconds", async () => {
    const at = room();
    await fill(at);
    for (const leave of [
      () => phones[0].fire("message", '{"t":"hello","token":"a"}'),
      () => phones[1].fire("close"),
      () => phones[2].fire("error"),
      () => phones[3].fire("message", new ArrayBuffer(2)),
    ]) {
      leave();
      expect(await knock(at)).toBe(101);
      expect(await knock(at)).toBe(429);
    }
    vi.advanceTimersByTime(10_000);
    expect(phones[4].close.mock.calls).toEqual([[1000, "timeout"]]);
    await fill(at);
  });

  test("a phone that sends what no phone does is closed once", async () => {
    const at = room();
    await knock(at);
    phones[0].fire("message", "x".repeat(MESSAGE_CHARS + 1));
    phones[0].fire("message", "x".repeat(MESSAGE_CHARS + 1));
    expect(phones[0].close.mock.calls).toEqual([[1008, "not a phone's messages"]]);
  });
});

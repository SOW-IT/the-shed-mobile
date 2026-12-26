import { anyApi } from "convex/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ReconnectingConvexClient } from "./reconnectingClient";

const app = vi.hoisted(() => ({ listeners: new Set<(state: string) => void>(), platform: { OS: "ios" } }));
vi.mock("react-native", () => ({
  Platform: app.platform,
  AppState: {
    addEventListener: (_: string, listener: (state: string) => void) => {
      app.listeners.add(listener);
      return { remove: () => app.listeners.delete(listener) };
    },
  },
}));

type Message = { type: string; baseVersion?: number; value?: string };

/** The connections the client opens, each answered as a server that accepts every token. */
class FakeSocket {
  static opened: FakeSocket[] = [];
  onopen?: () => void;
  onmessage?: (event: { data: string }) => void;
  onclose?: (event: { code: number; reason: string }) => void;
  onerror?: () => void;
  readyState = 1;
  tokens: (string | undefined)[] = [];
  version = { querySet: 0, identity: 0, ts: "AAAAAAAAAAA=" };
  constructor() {
    FakeSocket.opened.push(this);
    setTimeout(() => this.onopen?.(), 0);
  }
  send(text: string) {
    const message = JSON.parse(text) as Message;
    if (message.type !== "Authenticate") return;
    this.tokens.push(message.value);
    const startVersion = this.version;
    this.version = { ...startVersion, identity: startVersion.identity + 1 };
    this.say({ type: "Transition", startVersion, endVersion: this.version, modifications: [] });
  }
  say(message: object) {
    setTimeout(() => this.onmessage?.({ data: JSON.stringify(message) }), 0);
  }
  refuseToken() {
    this.say({ type: "AuthError", error: "expired", baseVersion: this.version.identity, authUpdateAttempted: false });
  }
  close() {
    this.readyState = 3;
    setTimeout(() => this.onclose?.({ code: 1000, reason: "" }), 0);
  }
}

let made = 0;
const jwt = () => {
  const part = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, "");
  const iat = Math.floor(Date.now() / 1000);
  return `${part({ alg: "none" })}.${part({ iat, exp: iat + 3600, n: made++ })}.x`;
};
const offline = () => Promise.reject(new TypeError("Network request failed"));
const socket = () => {
  const last = FakeSocket.opened.at(-1);
  if (!last) throw new Error("the client never connected");
  return last;
};

let client: ReconnectingConvexClient | undefined;
/** Signed in, then the server refuses the token while the refresh does what `refresh` says. */
const refusedWhile = async (refresh: () => Promise<string | null>) => {
  client = new ReconnectingConvexClient("https://test.convex.cloud", { unsavedChangesWarning: false, logger: false });
  const fetchToken = vi.fn(() => Promise.resolve<string | null>(jwt()));
  const signedIn = vi.fn();
  client.setAuth(fetchToken, signedIn);
  // Something has to be asked for before the client connects.
  client.watchQuery(anyApi.directory.orgChart).onUpdate(() => {});
  await vi.advanceTimersByTimeAsync(100);
  expect(signedIn).toHaveBeenLastCalledWith(true);
  expect(signedIn).not.toHaveBeenCalledWith(false);
  expect(FakeSocket.opened).toHaveLength(1);

  fetchToken.mockClear();
  fetchToken.mockImplementation(refresh);
  socket().refuseToken();
  await vi.advanceTimersByTimeAsync(100);
  expect(fetchToken).toHaveBeenCalledTimes(1);
  return { client, fetchToken, signedIn };
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("WebSocket", FakeSocket);
  FakeSocket.opened = [];
});
afterEach(() => {
  void client?.close();
  vi.unstubAllGlobals();
  app.platform.OS = "ios";
  vi.useRealTimers();
});

test("a refresh that fails is tried again until it works, and the connection opens again", async () => {
  const { fetchToken, signedIn } = await refusedWhile(offline);
  await vi.advanceTimersByTimeAsync(120_000);
  // After 1, 2, 4, 8 and 16 s, then every 30 s.
  expect(fetchToken).toHaveBeenCalledTimes(8);
  expect(FakeSocket.opened).toHaveLength(1);

  const token = jwt();
  fetchToken.mockResolvedValue(token);
  await vi.advanceTimersByTimeAsync(30_100);
  expect(FakeSocket.opened).toHaveLength(2);
  expect(socket().tokens).toEqual([token]);
  expect(signedIn).not.toHaveBeenCalledWith(false);
  expect(app.listeners.size).toBe(0);
});

test("coming back to the app tries again at once", async () => {
  const { fetchToken } = await refusedWhile(offline);
  await vi.advanceTimersByTimeAsync(40_000);
  const tries = fetchToken.mock.calls.length;
  fetchToken.mockResolvedValue(jwt());
  for (const listener of [...app.listeners]) listener("background");
  await vi.advanceTimersByTimeAsync(10);
  expect(fetchToken).toHaveBeenCalledTimes(tries);
  for (const listener of [...app.listeners]) listener("active");
  await vi.advanceTimersByTimeAsync(10);
  expect(fetchToken).toHaveBeenCalledTimes(tries + 1);
  expect(FakeSocket.opened).toHaveLength(2);
});

test("a refused refresh signs out at once, and isn't tried again", async () => {
  const { fetchToken, signedIn } = await refusedWhile(() => Promise.resolve(null));
  expect(signedIn).toHaveBeenLastCalledWith(false);
  expect(FakeSocket.opened).toHaveLength(2);
  await vi.advanceTimersByTimeAsync(120_000);
  expect(fetchToken).toHaveBeenCalledTimes(1);
});

test("signing out while it's trying ends it, signed out and connected", async () => {
  const { fetchToken, signedIn } = await refusedWhile(offline);
  // What the auth library answers once there's no refresh token left.
  fetchToken.mockResolvedValue(null);
  await vi.advanceTimersByTimeAsync(1_100);
  expect(signedIn).toHaveBeenLastCalledWith(false);
  expect(FakeSocket.opened).toHaveLength(2);
  await vi.advanceTimersByTimeAsync(120_000);
  expect(fetchToken).toHaveBeenCalledTimes(2);
});

// As the auth provider does it: clearAuth on signing out, setAuth on signing in, both at once when the sign-in is replaced.
test.each([
  ["signing out, then in again,", offline, 5_000],
  ["a sign-in that replaces it", offline, 0],
  ["a sign-in while a try hasn't answered", () => new Promise<null>(() => {}), 0],
])("%s opens the connection with the new token", async (_, refresh, signedOutMs) => {
  const { client, fetchToken } = await refusedWhile(refresh);
  await vi.advanceTimersByTimeAsync(20_000);
  const tries = fetchToken.mock.calls.length;
  client.clearAuth();
  if (signedOutMs > 0) await vi.advanceTimersByTimeAsync(signedOutMs);
  const token = jwt();
  const signedInAgain = vi.fn();
  client.setAuth(() => Promise.resolve(token), signedInAgain);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(FakeSocket.opened.length).toBeGreaterThan(1);
  expect(socket().tokens).toContain(token);
  expect(signedInAgain).toHaveBeenLastCalledWith(true);
  // The one before isn't asked again.
  expect(fetchToken).toHaveBeenCalledTimes(tries);
  expect(app.listeners.size).toBe(0);
});

test("closing the client ends the wait", async () => {
  const { client, fetchToken } = await refusedWhile(offline);
  await vi.advanceTimersByTimeAsync(5_000);
  const tries = fetchToken.mock.calls.length;
  expect(app.listeners.size).toBe(1);
  void client.close();
  await vi.advanceTimersByTimeAsync(120_000);
  expect(app.listeners.size).toBe(0);
  expect(fetchToken).toHaveBeenCalledTimes(tries);
  expect(FakeSocket.opened).toHaveLength(1);
});

test("the browser coming back online tries again at once", async () => {
  app.platform.OS = "web";
  vi.stubGlobal("window", new EventTarget());
  const { fetchToken } = await refusedWhile(offline);
  await vi.advanceTimersByTimeAsync(40_000);
  const tries = fetchToken.mock.calls.length;
  window.dispatchEvent(new Event("online"));
  await vi.advanceTimersByTimeAsync(10);
  expect(fetchToken).toHaveBeenCalledTimes(tries + 1);
});

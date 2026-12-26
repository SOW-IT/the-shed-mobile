import { ConvexReactClient, type AuthTokenFetcher } from "convex/react";
import { AppState, Platform } from "react-native";

const FIRST_WAIT_MS = 1_000;
const LONGEST_WAIT_MS = 30_000;

/** Waits this long, or less when the app or the browser is back, or the sign-in is over. */
const pause = (ms: number, over: AbortSignal) =>
  new Promise<void>((resolve) => {
    const web = Platform.OS === "web" && typeof window !== "undefined";
    const done = () => {
      clearTimeout(timer);
      appState.remove();
      over.removeEventListener("abort", done);
      if (web) window.removeEventListener("online", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") done();
    });
    over.addEventListener("abort", done);
    if (web) window.addEventListener("online", done);
  });

/** Asks again until there's an answer. Null is one: the sign-in is over. */
const untilAnswered = async (ask: () => ReturnType<AuthTokenFetcher>, over: AbortSignal) => {
  for (let wait = FIRST_WAIT_MS; !over.aborted; wait = Math.min(wait * 2, LONGEST_WAIT_MS)) {
    try {
      return await ask();
    } catch {
      if (!over.aborted) await pause(wait, over);
    }
  }
  return null;
};

/** The answer, or null as soon as the sign-in is over. */
const unlessOver = (answer: ReturnType<AuthTokenFetcher>, over: AbortSignal) =>
  new Promise<Awaited<typeof answer>>((resolve, reject) => {
    const end = () => resolve(null);
    if (over.aborted) end();
    over.addEventListener("abort", end);
    answer.then(resolve, reject).finally(() => over.removeEventListener("abort", end));
  });

/**
 * The Convex client closes its connection when the server refuses a token, and
 * opens it again once the token is refreshed. Convex 1.51 never opens it again
 * if the refresh throws, as it does on a bad network, or if a new sign-in comes
 * before the refresh is answered: the app stays on old data until it's
 * restarted. So here a refresh never throws, and it's answered before a new
 * sign-in starts.
 */
export class ReconnectingConvexClient extends ConvexReactClient {
  private signIn = new AbortController();
  private refreshing = 0;

  override setAuth(...[fetchToken, ...listeners]: Parameters<ConvexReactClient["setAuth"]>) {
    this.signIn.abort();
    this.signIn = new AbortController();
    const { signal } = this.signIn;
    const start = () => {
      if (signal.aborted) return;
      super.setAuth(async (args) => {
        if (!args.forceRefreshToken) return fetchToken(args);
        this.refreshing++;
        try {
          return await unlessOver(untilAnswered(() => fetchToken(args), signal), signal);
        } finally {
          this.refreshing--;
        }
      }, ...listeners);
    };
    // Convex takes the answer to the last sign-in's refresh, and opens the connection, before the timer.
    if (this.refreshing > 0) setTimeout(start, 0);
    else start();
  }

  override clearAuth() {
    super.clearAuth();
    this.signIn.abort();
  }

  override close() {
    this.signIn.abort();
    return super.close();
  }
}

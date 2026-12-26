import { ConvexReactClient, type AuthTokenFetcher } from "convex/react";
import { AppState, Platform } from "react-native";

const FIRST_WAIT_MS = 1_000;
const LONGEST_WAIT_MS = 30_000;

/** Waits this long, or less when something says a new try may go differently. */
const pause = (ms: number) =>
  new Promise<void>((resolve) => {
    const web = Platform.OS === "web" && typeof window !== "undefined";
    const done = () => {
      clearTimeout(timer);
      appState.remove();
      if (web) {
        window.removeEventListener("online", done);
        window.removeEventListener("storage", onStorage);
      }
      resolve();
    };
    // Another tab signed out, or has a new token. Left waiting, a sign-in that follows
    // would drop this refresh unanswered, and the connection would stay closed.
    const onStorage = ({ key }: StorageEvent) => {
      if (key === null || key.startsWith("__convexAuth")) done();
    };
    const timer = setTimeout(done, ms);
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") done();
    });
    if (web) {
      window.addEventListener("online", done);
      window.addEventListener("storage", onStorage);
    }
  });

/** Asks again until there's an answer. Null is one: the sign-in is over. */
const untilAnswered =
  (fetchToken: AuthTokenFetcher): AuthTokenFetcher =>
  async (args) => {
    for (let wait = FIRST_WAIT_MS; ; wait = Math.min(wait * 2, LONGEST_WAIT_MS)) {
      try {
        return await fetchToken(args);
      } catch {
        await pause(wait);
      }
    }
  };

/**
 * The Convex client closes its connection when the server refuses a token, and
 * opens it again once the token is refreshed. If the refresh throws, as it does
 * on a bad network, Convex (1.51) never opens it again, and the app stays on
 * old data until it's restarted. So here a refresh never throws.
 */
export class ReconnectingConvexClient extends ConvexReactClient {
  override setAuth(...[fetchToken, ...listeners]: Parameters<ConvexReactClient["setAuth"]>) {
    super.setAuth(untilAnswered(fetchToken), ...listeners);
  }
}

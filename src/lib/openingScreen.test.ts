import { describe, expect, test } from "vitest";
import { nobodySignedIn, opensSignedOut } from "./openingScreen";

const OUT = { isLoading: false, isAuthenticated: false, hasToken: false };
const IN = { isLoading: false, isAuthenticated: true, hasToken: true };
const LOADING = { isLoading: true, isAuthenticated: false, hasToken: false };
const CONFIRMING = { isLoading: false, isAuthenticated: false, hasToken: true };

describe("nobodySignedIn", () => {
  test("only once it's known, and not while a sign-in is being confirmed", () => {
    expect(nobodySignedIn(OUT)).toBe(true);
    expect(nobodySignedIn(IN)).toBe(false);
    expect(nobodySignedIn(LOADING)).toBe(false);
    expect(nobodySignedIn(CONFIRMING)).toBe(false);
  });
});

describe("opensSignedOut", () => {
  test("signed out, the app's own start goes on to Games", () => {
    expect(opensSignedOut(OUT, "/", {}, false)).toBe(true);
    // What a sign-in that didn't finish leaves in the address isn't a page.
    expect(opensSignedOut(OUT, "/", { web: "1" }, false)).toBe(true);
  });

  test("signed in, or not known yet, it doesn't", () => {
    for (const session of [IN, LOADING, CONFIRMING]) expect(opensSignedOut(session, "/", {}, false)).toBe(false);
  });

  test("a link to a page opens that page", () => {
    for (const path of ["/org", "/churches", "/person/a", "/checkin/abc", "/games/stack", "/games"]) {
      expect(opensSignedOut(OUT, path, {}, false)).toBe(false);
    }
    expect(opensSignedOut(OUT, "/", { tab: "review" }, false)).toBe(false);
    expect(opensSignedOut(OUT, "/", { focus: "abc" }, false)).toBe(false);
  });

  test("signing out isn't opening the app", () => {
    expect(opensSignedOut(OUT, "/", {}, true)).toBe(false);
  });
});

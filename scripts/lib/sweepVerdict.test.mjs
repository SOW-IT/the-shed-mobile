import { expect, test, vi } from "vitest";
import { brokenLine, flakyScreens, secondLook } from "./sweepVerdict.mjs";

const result = (role, route, bad, errors = bad ? ["not ready after 15s"] : []) => ({ role, route, template: route, bad, errors, consoleErrors: [], text: "Home" });
const pass = (role, ...routes) => ({ role: [role, role === "out" ? null : `${role}@sow.org.au`], routes: routes.map((route) => ({ template: route, route })) });
const passes = [pass("out", "/", "/home"), pass("staff", "/home", "/world")];

test("a screen that was broken and is fine on a second look is listed as flaky, with what was wrong the first time", async () => {
  const open = vi.fn(async () => [result("staff", "/world", false)]);
  const keep = vi.fn();
  const results = await secondLook([result("staff", "/home", false), result("staff", "/world", true)], { passes, open, keep });
  expect(open).toHaveBeenCalledWith([pass("staff", "/world")]);
  expect(keep).toHaveBeenCalledTimes(1);
  expect(results.filter((r) => r.bad)).toEqual([]);
  expect(flakyScreens(results).map((r) => brokenLine({ ...r, ...r.firstLook }))).toEqual(["staff /world: not ready after 15s"]);
});

test("a screen that is broken both times stays broken", async () => {
  const again = { ...result("staff", "/world", true), errors: ["Error: boom"] };
  const results = await secondLook([result("staff", "/world", true)], { passes, open: async () => [again], keep: () => {} });
  expect(results.map(brokenLine)).toEqual(["staff /world: Error: boom"]);
  expect(flakyScreens(results)).toEqual([]);
});

test.each([
  ["a role that couldn't sign in", [result("staff", "(sign-in)", true)]],
  ["more broken screens than chance breaks", Array.from({ length: 7 }, (_, i) => result("staff", `/games/${i}`, true))],
  ["nothing broken", [result("staff", "/world", false)]],
])("%s isn't opened again", async (_, first) => {
  const open = vi.fn();
  const all = [pass("staff", "/world", ...first.map((r) => r.route).filter((route) => route.startsWith("/games")))];
  expect(await secondLook(first, { passes: all, open, keep: () => {} })).toEqual(first);
  expect(open).not.toHaveBeenCalled();
});

test("a broken screen with no error is told by its console, its small targets or its words", () => {
  expect(brokenLine({ ...result("out", "/", true, []), unexpectedConsole: ["404 (Not\n Found)"] })).toBe("out /: 404 (Not Found)");
  expect(brokenLine({ ...result("out", "/", true, []), tapTargets: { failing: [{}] } })).toBe("out /: 1 tap target(s) too small");
  expect(brokenLine({ ...result("out", "/", true, []), text: "Something went wrong" })).toBe('out /: it shows "Something went wrong"');
});

test("a console error the sweep lets pass is never given as the reason", () => {
  const noisy = { ...result("out", "/", true, []), consoleErrors: ["expo-notifications is not supported"], unexpectedConsole: [] };
  expect(brokenLine({ ...noisy, tapTargets: { failing: [{}] } })).toBe("out /: 1 tap target(s) too small");
});

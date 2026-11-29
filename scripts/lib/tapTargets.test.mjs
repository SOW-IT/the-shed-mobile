import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { allRoutes } from "./verifyPlan.mjs";
import { allowedBy, checkAllowList, describeTarget, judgeTargets } from "./tapTargets.mjs";

const bell = { label: "Notifications", role: "button", testId: "bell", width: 24, height: 26 };
const link = { label: "Read more", role: "a", testId: null, width: 70, height: 18 };

describe("allowedBy", () => {
  test("an exact label covers it on every screen", () => {
    const entry = { label: "Notifications", reason: "a test entry" };
    expect(allowedBy(bell, "/home", [entry])).toBe(entry);
    expect(allowedBy(bell, "/profile", [entry])).toBe(entry);
  });

  test("the test id counts as a name", () => {
    expect(allowedBy(bell, "/home", [{ label: "bell", reason: "a test entry" }])).not.toBeNull();
  });

  test("a label is exact, not a substring", () => {
    expect(allowedBy(bell, "/home", [{ label: "Notif", reason: "a test entry" }])).toBeNull();
  });

  test("a pattern matches part of the label", () => {
    expect(allowedBy(link, "/home", [{ pattern: "^Read", reason: "a test entry" }])).not.toBeNull();
    expect(allowedBy(link, "/home", [{ pattern: "^more", reason: "a test entry" }])).toBeNull();
  });

  test("routes limit it to those screens", () => {
    const entry = { label: "Notifications", routes: ["/home"], reason: "a test entry" };
    expect(allowedBy(bell, "/home", [entry])).toBe(entry);
    expect(allowedBy(bell, "/profile", [entry])).toBeNull();
  });

  test("a role limits it to that kind of element", () => {
    expect(allowedBy(bell, "/home", [{ label: "Notifications", role: "a", reason: "a test entry" }])).toBeNull();
    expect(allowedBy(bell, "/home", [{ label: "Notifications", role: "button", reason: "a test entry" }])).not.toBeNull();
  });

  test("a target with no label or test id can't be allow-listed: give it a label", () => {
    const blank = { label: "", role: "button", testId: null, width: 10, height: 10 };
    expect(allowedBy(blank, "/home", [{ label: "", reason: "a test entry" }])).toBeNull();
    expect(allowedBy(blank, "/home", [{ pattern: ".*", reason: "a test entry" }])).toBeNull();
  });
});

describe("judgeTargets", () => {
  test("splits failing and allowed", () => {
    const allowList = [{ label: "Read more", reason: "a test entry" }];
    expect(judgeTargets([bell, link], "/home", allowList)).toEqual({ failing: [bell], allowed: [link] });
  });

  test("an empty allow-list fails every target", () => {
    expect(judgeTargets([bell], "/home", [])).toEqual({ failing: [bell], allowed: [] });
  });
});

describe("checkAllowList", () => {
  test("a good entry passes", () => {
    expect(checkAllowList([{ label: "x", reason: "inline link in a sentence" }])).toEqual([]);
    expect(checkAllowList([{ pattern: "^x", routes: ["/home"], reason: "inline link in a sentence" }])).toEqual([]);
  });

  test("every entry needs a reason", () => {
    expect(checkAllowList([{ label: "x" }])).toEqual(["tap-targets-allow.json entry 1 has no reason"]);
    expect(checkAllowList([{ label: "x", reason: "todo" }])).toEqual(["tap-targets-allow.json entry 1 has no reason"]);
  });

  test("label or pattern, not both or neither", () => {
    expect(checkAllowList([{ reason: "inline link in a sentence" }])).toEqual([
      "tap-targets-allow.json entry 1 needs one of label or pattern",
    ]);
    expect(checkAllowList([{ label: "x", pattern: "x", reason: "inline link in a sentence" }])).toEqual([
      "tap-targets-allow.json entry 1 needs one of label or pattern",
    ]);
  });

  test("a pattern must compile", () => {
    expect(checkAllowList([{ pattern: "(", reason: "inline link in a sentence" }])).toEqual([
      "tap-targets-allow.json entry 1 has a bad pattern",
    ]);
  });

  test("routes is a non-empty list", () => {
    expect(checkAllowList([{ label: "x", routes: [], reason: "inline link in a sentence" }])).toEqual([
      "tap-targets-allow.json entry 1: routes must be a non-empty list",
    ]);
    expect(checkAllowList([{ label: "x", routes: "/home", reason: "inline link in a sentence" }])).toEqual([
      "tap-targets-allow.json entry 1: routes must be a non-empty list",
    ]);
  });

  test("the checked-in allow-list is valid", () => {
    const allowList = JSON.parse(readFileSync(new URL("../verify/tap-targets-allow.json", import.meta.url), "utf8"));
    expect(checkAllowList(allowList)).toEqual([]);
  });

  test("its routes are feature-map routes", () => {
    const allowList = JSON.parse(readFileSync(new URL("../verify/tap-targets-allow.json", import.meta.url), "utf8"));
    const map = JSON.parse(readFileSync(new URL("../verify/feature-map.json", import.meta.url), "utf8"));
    const known = new Set(allRoutes(map));
    const unknown = allowList.flatMap((entry) => entry.routes ?? []).filter((route) => !known.has(route));
    expect(unknown).toEqual([]);
  });
});

describe("describeTarget", () => {
  test("size, role and label", () => {
    expect(describeTarget(bell)).toBe('24×26 button "Notifications"');
  });

  test("falls back to the test id, then says it has no label", () => {
    expect(describeTarget({ ...bell, label: "" })).toBe('24×26 button "bell"');
    expect(describeTarget({ ...bell, label: "", testId: null })).toBe('24×26 button "(no label)"');
  });
});

import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import {
  DEFAULT_IOS_BUILD_CAP,
  IN_FLIGHT_STATUSES,
  autoDecision,
  buildsThisMonth,
  inFlightBuilds,
  monthStart,
  reachesMonthStart,
  summaryMarkdown,
} from "./easStagingAuto.mjs";

const NOW = new Date("2026-11-29T17:00:00Z");
const CURRENT = "2385bd5f00000000000000000000000000000000";
const OLD = "9f1c2e4a00000000000000000000000000000000";
const ios = (reason, over = {}) => ({ platform: "ios", reason, current: CURRENT, last: CURRENT, lastLabel: "2.13.72 (build 43)", ...over });
const count = (iosBuilds) => ({ since: "2026-11-01", ios: iosBuilds, android: 2, total: iosBuilds + 2 });

describe("autoDecision", () => {
  test.each(["unchanged", "not-published", "forced"])("a match (%s) skips quietly", (reason) => {
    const result = autoDecision({ decision: ios(reason), count: count(3) });
    expect(result).toMatchObject({ build: false, needed: false, outcome: "match" });
    expect(result.message).toBe("main's iOS fingerprint 2385bd5 matches 2.13.72 (build 43), 2385bd5, so the staging app takes main over the air. Nothing to build.");
  });

  test.each(["changed", "no-earlier-build", "no-recorded-fingerprint"])("%s builds", (reason) => {
    const result = autoDecision({ decision: ios(reason, { last: OLD }), count: count(3) });
    expect(result).toMatchObject({ build: true, needed: true, outcome: "build" });
  });

  test("names the old build and both fingerprints", () => {
    expect(autoDecision({ decision: ios("changed", { last: OLD }), count: count(3) }).message).toBe(
      "main's iOS fingerprint 2385bd5 differs from 2.13.72 (build 43), 9f1c2e4. Building and submitting staging iOS."
    );
    expect(autoDecision({ decision: ios("no-earlier-build", { last: null, lastLabel: null }) }).message).toMatch(/differs from no finished staging build/);
  });

  test("a matching build with no finished submission isn't rebuilt every night", () => {
    const result = autoDecision({ decision: ios("not-submitted"), count: count(3) });
    expect(result).toMatchObject({ build: false, needed: false, outcome: "not-submitted" });
    expect(result.message).toMatch(/run EAS Staging by hand/);
  });

  test("a staging build already under way stops a second", () => {
    const result = autoDecision({ decision: ios("changed", { last: OLD }), inFlight: [{ status: "IN_QUEUE" }], count: count(3) });
    expect(result).toMatchObject({ build: false, needed: true, outcome: "in-flight" });
    expect(result.message).toMatch(/already in queue/);
  });

  test("stops at the monthly iOS cap, leaving room for production", () => {
    expect(DEFAULT_IOS_BUILD_CAP).toBeLessThan(15);
    expect(autoDecision({ decision: ios("changed", { last: OLD }), count: count(11) }).build).toBe(true);
    const held = autoDecision({ decision: ios("changed", { last: OLD }), count: count(12) });
    expect(held).toMatchObject({ build: false, needed: true, outcome: "over-cap" });
    expect(held.message).toMatch(/12 iOS builds have run since 2026-11-01, at the nightly cap of 12/);
    expect(autoDecision({ decision: ios("changed", { last: OLD }), count: count(12), cap: 13 }).build).toBe(true);
  });

  test("an incomplete count holds the build, even below the cap", () => {
    const held = autoDecision({ decision: ios("changed", { last: OLD }), count: { ...count(0), complete: false } });
    expect(held).toMatchObject({ build: false, needed: true, outcome: "count-incomplete" });
    expect(held.message).toMatch(/stopped before 2026-11-01, so this month's iOS build count \(at least 0\) is unknown/);
    expect(autoDecision({ decision: ios("changed", { last: OLD }), count: { ...count(3), complete: true } }).build).toBe(true);
    expect(autoDecision({ decision: ios("unchanged"), count: { ...count(0), complete: false } }).outcome).toBe("match");
  });

  test("a dry run or a branch never builds", () => {
    expect(autoDecision({ decision: ios("changed", { last: OLD }), count: count(3), dryRun: true })).toMatchObject({
      build: false,
      needed: true,
      outcome: "dry-run",
    });
    expect(autoDecision({ decision: ios("changed", { last: OLD }), count: count(3), onMain: false }).message).toMatch(/Dry run \(not on main\)/);
  });

  test("pretend_changed takes a match down the build path", () => {
    const result = autoDecision({ decision: ios("not-published"), count: count(3), dryRun: true, pretendChanged: true });
    expect(result).toMatchObject({ build: false, needed: true, outcome: "dry-run" });
    expect(result.message).toBe(
      "main's iOS fingerprint 2385bd5 differs from 2.13.72 (build 43), 2385bd5 (pretend_changed: treated as changed). Dry run: would build and submit staging iOS."
    );
  });

  test("refuses to guess without a decision", () => {
    expect(() => autoDecision({ decision: undefined })).toThrow(/no decision for iOS/);
  });
});

describe("build counting", () => {
  const builds = [
    { platform: "IOS", status: "FINISHED", createdAt: "2026-11-28T04:58:12Z" },
    { platform: "ANDROID", status: "ERRORED", createdAt: "2026-11-20T00:00:00Z" },
    { platform: "IOS", status: "CANCELED", createdAt: "2026-11-15T00:00:00Z" },
    { platform: "IOS", status: "FINISHED", createdAt: "2026-10-31T23:59:59Z" },
  ];

  test("counts every build this calendar month (UTC), cancelled ones too", () => {
    expect(monthStart(NOW).toISOString()).toBe("2026-11-01T00:00:00.000Z");
    expect(buildsThisMonth(builds, NOW)).toEqual({ since: "2026-11-01", ios: 2, android: 1, total: 3 });
    expect(buildsThisMonth(undefined, NOW)).toEqual({ since: "2026-11-01", ios: 0, android: 0, total: 0 });
  });

  test("knows when the listing reaches the start of the month", () => {
    expect(reachesMonthStart(builds, NOW)).toBe(true);
    expect(reachesMonthStart(builds.slice(0, 2), NOW)).toBe(false);
    expect(reachesMonthStart([], NOW)).toBe(false);
  });

  test("asks build:list for every unfinished status, spelled its way", () => {
    expect(IN_FLIGHT_STATUSES).toEqual(["new", "in-queue", "in-progress", "pending-cancel"]);
    expect(inFlightBuilds(IN_FLIGHT_STATUSES.map((status) => ({ status: status.toUpperCase().replace(/-/g, "_") })))).toHaveLength(4);
  });

  test("finds builds that haven't finished", () => {
    const listed = [{ status: "FINISHED" }, { status: "IN_PROGRESS" }, { status: "new" }, { status: "ERRORED" }, {}];
    expect(inFlightBuilds(listed).map((build) => build.status)).toEqual(["IN_PROGRESS", "new"]);
    expect(inFlightBuilds(null)).toEqual([]);
  });
});

test("the summary logs the build count", () => {
  const result = autoDecision({ decision: ios("unchanged"), count: count(3) });
  expect(summaryMarkdown({ result, count: { ...count(3), complete: true }, cap: 12 })).toMatchInlineSnapshot(`
    "### Nightly staging build (iOS)

    main's iOS fingerprint 2385bd5 matches 2.13.72 (build 43), 2385bd5, so the staging app takes main over the air. Nothing to build.

    EAS builds since 2026-11-01: 3 iOS (nightly cap 12), 2 Android, 5 in all."
  `);
  expect(summaryMarkdown({ result, count: { ...count(3), complete: false }, cap: 12 })).toMatch(/at least/);
  expect(summaryMarkdown({ result, count: null, cap: 12 })).toMatch(/unavailable/);
});

// The nightly workflow builds staging iOS and nothing else.
describe("eas-staging-auto.yml", () => {
  const workflow = readFileSync(new URL("../../.github/workflows/eas-staging-auto.yml", import.meta.url), "utf8");
  const code = workflow
    .split("\n")
    .filter((line) => !line.trim().startsWith("#"))
    .join("\n");
  const commands = code.split("\n").filter((line) => /\beas (build|update|submit)\b/.test(line));

  test("runs on a schedule and by hand, nothing else", () => {
    const on = workflow.match(/^on:\n((?:[ \t]+.*\n|[ \t]*\n)*)/m)?.[1] ?? "";
    expect([...on.matchAll(/^ {2}(\w+):/gm)].map((match) => match[1])).toEqual(["schedule", "workflow_dispatch"]);
  });

  test("its only EAS command builds staging iOS", () => {
    expect(commands).toHaveLength(1);
    expect(commands[0]).toMatch(/eas build --platform ios --profile staging --non-interactive --auto-submit/);
    expect(code).not.toMatch(/production/);
    expect(code).not.toMatch(/\beas update\b/);
  });

  test("never builds on a dry run or off main", () => {
    expect(workflow).toMatch(/if: steps\.decide\.outputs\.build == 'true' && env\.DRY_RUN != 'true' && github\.ref == 'refs\/heads\/main'/);
    expect(workflow).toMatch(/PLATFORM_INPUT: ios\n {10}FORCE: "false"/);
  });
});

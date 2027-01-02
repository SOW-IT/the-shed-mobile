import { existsSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { blocking, describeChecks, parseQuarantine, passedOnSecondTry, runChecks, verdictOf, warmUpFor } from "./verifyChecks.mjs";
import { readFeatureMap } from "./verifyPlan.mjs";

const checks = ["a", "b", "c"].map((name) => ({ name, file: `${name}.yaml` }));
// A clock that moves on by `step` seconds each time it's read.
const clock = (step = 1) => {
  let t = 0;
  return () => (t += step * 1000);
};

describe("runChecks", () => {
  test("runs the checks after a failing one, and gives each a verdict", async () => {
    const ran = [];
    const results = await runChecks(checks, async ({ name }) => {
      ran.push(name);
      return name === "c" ? null : `${name} broke`;
    }, { platform: "web", now: clock() });
    expect(ran).toEqual(["a", "b", "c"]);
    expect(results.map((r) => [r.name, r.platform, r.verdict])).toEqual([["a", "web", "fail"], ["b", "web", "fail"], ["c", "web", "pass"]]);
    expect(results[0].runs).toEqual([{ ok: false, seconds: 1, why: "a broke" }]);
  });

  test("repeat runs each check that many times in a row; mixed results are flaky", async () => {
    const order = [];
    const results = await runChecks(checks.slice(0, 2), async ({ name }, attempt) => {
      order.push(`${name}${attempt}`);
      return name === "a" && attempt === 2 ? "lost the seat" : null;
    }, { platform: "ios", repeat: 3, now: clock() });
    expect(order).toEqual(["a1", "a2", "a3", "b1", "b2", "b3"]);
    expect(results.map((r) => r.verdict)).toEqual(["flaky", "pass"]);
    expect(blocking(results).map((r) => r.name)).toEqual(["a"]);
  });

  test("with a second try, a check that failed runs once more after the others, and is listed as flaky when it passes then", async () => {
    const order = [];
    const broken = { a: ["lost a step", null], b: ["broke", "broke again"] };
    const results = await runChecks(checks, async ({ name }, attempt) => {
      order.push(`${name}${attempt}`);
      return broken[name]?.[attempt - 1] ?? null;
    }, { platform: "web", secondTry: true, now: clock() });
    expect(order).toEqual(["a1", "b1", "c1", "a2", "b2"]);
    expect(results.map((r) => r.verdict)).toEqual(["flaky", "fail", "pass"]);
    expect(results.filter(passedOnSecondTry).map((r) => r.name)).toEqual(["a"]);
    expect(blocking(results).map((r) => r.name)).toEqual(["b"]);
    expect(describeChecks(results)).toBe(["checks passed: c; 1 of 3 checks failed: b (0 of 2 runs passed); flaky, failed and then passed on a second try: a", "b #1: broke", "b #2: broke again", "a: lost a step"].join("\n"));
  });

  test("more failures than chance makes get no second try", async () => {
    let runs = 0;
    const results = await runChecks(["a", "b", "c", "d"].map((name) => ({ name })), async () => (runs++ < 4 ? "broke" : null), { platform: "web", secondTry: true, now: clock() });
    expect(runs).toBe(4);
    expect(blocking(results)).toHaveLength(4);
  });

  test("a quarantined check still runs, and doesn't block", async () => {
    const quarantine = [{ check: "b", platform: "web", owner: "night-bugs", reason: "r", since: "2026-11-29" }];
    const results = await runChecks(checks, async ({ name }) => (name === "b" ? "broke" : null), { platform: "web", quarantine, now: clock() });
    expect(results[1]).toMatchObject({ verdict: "fail", quarantine: { owner: "night-bugs" } });
    expect(blocking(results)).toEqual([]);
  });

  test("a quarantine with firstRunCounts still blocks when the first run fails, but not when only later runs do", async () => {
    const quarantine = [{ check: "a", platform: "web", owner: "o", reason: "r", since: "2026-11-29", firstRunCounts: true }];
    const later = await runChecks(checks.slice(0, 1), async (_check, attempt) => (attempt === 1 ? null : "replayed"), { platform: "web", repeat: 3, quarantine, now: clock() });
    expect(later[0].verdict).toBe("flaky");
    expect(blocking(later)).toEqual([]);
    const first = await runChecks(checks.slice(0, 1), async () => "no coin chip", { platform: "web", repeat: 3, quarantine, now: clock() });
    expect(blocking(first).map((r) => r.name)).toEqual(["a"]);
    expect(describeChecks(first)).toMatch(/^1 of 1 checks failed: a \(0 of 3 runs passed\)\na #1: no coin chip/);
  });

  test("quarantine is per platform", async () => {
    const quarantine = [{ check: "a", platform: "ios", owner: "o", reason: "r", since: "2026-11-29" }];
    const results = await runChecks(checks.slice(0, 1), async () => "broke", { platform: "web", quarantine, now: clock() });
    expect(blocking(results)).toHaveLength(1);
  });

  test("a pass within a fifth of the limit is near it", async () => {
    const results = await runChecks(checks.slice(0, 2), async () => null, { platform: "ios", limitSeconds: 300, now: (() => {
      const times = [0, 250_000, 250_000, 260_000];
      return () => times.shift();
    })() });
    expect(results.map((r) => [r.slowestSeconds, r.nearLimit])).toEqual([[250, true], [10, false]]);
  });

  test("no checks, no results", async () => {
    await expect(runChecks([], async () => "unused")).resolves.toEqual([]);
  });
});

describe("verdictOf", () => {
  test("pass, fail, flaky", () => {
    expect(verdictOf([{ ok: true }, { ok: true }])).toBe("pass");
    expect(verdictOf([{ ok: false }, { ok: false }])).toBe("fail");
    expect(verdictOf([{ ok: true }, { ok: false }])).toBe("flaky");
  });
});

describe("describeChecks", () => {
  const result = (name, oks, extra = {}) => ({
    name, platform: "web", verdict: verdictOf(oks.map((ok) => ({ ok }))), quarantine: null, nearLimit: false, slowestSeconds: 10,
    runs: oks.map((ok) => ({ ok, seconds: 10, why: ok ? null : `${name} broke` })), ...extra,
  });

  test("names what passed, what failed and why", () => {
    expect(describeChecks([result("a", [false]), result("b", [false]), result("c", [true])])).toBe("checks passed: c; 2 of 3 checks failed: a, b\na: a broke\nb: b broke");
  });

  test("counts the runs of a repeated check, and numbers its failures", () => {
    expect(describeChecks([result("mahjong", [true, false, false])])).toBe("1 of 1 checks flaky: mahjong (flaky) (1 of 3 runs passed)\nmahjong #1: mahjong broke\nmahjong #2: mahjong broke");
  });

  test("says which checks are quarantined and who owns them, and which ran near the limit", () => {
    const text = describeChecks([
      result("outfits", [false], { quarantine: { owner: "fix-outfits-check" } }),
      result("backyard-chat", [true], { nearLimit: true, slowestSeconds: 287 }),
    ]);
    expect(text).toBe("checks passed: backyard-chat; quarantined, not counted: outfits fail, owner fix-outfits-check; near the 300 s limit: backyard-chat 287 s\noutfits: outfits broke");
  });

  test("nothing to say about no checks", () => {
    expect(describeChecks([])).toBe("");
  });
});

describe("parseQuarantine", () => {
  const entry = { check: "mahjong", platform: "web", owner: "night-bugs", reason: "leaves the admin seated", since: "2026-11-29" };
  const exists = (name) => name === "mahjong";

  test("reads entries", () => {
    expect(parseQuarantine(JSON.stringify([entry]), exists)).toEqual([entry]);
  });

  test.each([
    [{ ...entry, owner: "" }, /needs a "owner"/],
    [{ ...entry, reason: undefined }, /needs a "reason"/],
    [{ ...entry, platform: "android" }, /platform is "web" or "ios"/],
    [{ ...entry, since: "yesterday" }, /YYYY-MM-DD/],
    [{ ...entry, check: "mahjongg" }, /no web check named "mahjongg"/],
  ])("rejects %o", (bad, message) => {
    expect(() => parseQuarantine(JSON.stringify([bad]), exists)).toThrow(message);
  });

  test("keeps firstRunCounts, and takes only true or false", () => {
    expect(parseQuarantine(JSON.stringify([{ ...entry, firstRunCounts: true }]), exists)).toEqual([{ ...entry, firstRunCounts: true }]);
    expect(() => parseQuarantine(JSON.stringify([{ ...entry, firstRunCounts: "yes" }]), exists)).toThrow(/firstRunCounts is true or false/);
  });

  test("rejects the same check twice", () => {
    expect(() => parseQuarantine(JSON.stringify([entry, entry]), exists)).toThrow(/quarantined twice/);
  });

  test("the committed quarantine is valid and names real checks", () => {
    const dir = new URL("../verify/", import.meta.url);
    const file = (name, platform) => new URL(`checks/${name}.${platform === "web" ? "web.mjs" : "ios.yaml"}`, dir);
    expect(() => parseQuarantine(readFileSync(new URL("quarantine.json", dir), "utf8"), (name, platform) => existsSync(file(name, platform)))).not.toThrow();
  });
});

describe("warmUpFor", () => {
  const map = {
    smoke: ["/", "/org"],
    areas: {
      world: { routes: ["/world?sheet=arcade", "/games"], checks: ["arcade-podium"] },
      games: { routes: ["/games", "/games/hop"], checks: ["arcade-podium", "hop"] },
      music: { routes: ["/music"], checks: ["setlist"] },
    },
  };
  const named = (...names) => names.map((name) => ({ name, file: `${name}.web.mjs` }));

  test("builds the World signed in when a check's area opens it", () => {
    expect(warmUpFor(named("arcade-podium"), map)).toEqual({ routes: ["/", "/world"], roles: ["out", "admin"] });
  });

  test("opens only the first smoke screen, signed out, when no check's area opens the World", () => {
    expect(warmUpFor(named("hop", "setlist"), map)).toEqual({ routes: ["/"], roles: ["out"] });
    expect(warmUpFor([], map)).toEqual({ routes: ["/"], roles: ["out"] });
  });

  test("the real map builds the World for the checks that open it", () => {
    const real = readFeatureMap();
    for (const name of ["arcade-podium", "mahjong", "outfits"]) expect(warmUpFor(named(name), real).routes).toContain("/world");
  });
});

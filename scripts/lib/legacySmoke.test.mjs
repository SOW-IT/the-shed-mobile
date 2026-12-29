import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PNG } from "pngjs";
import { describe, expect, test } from "vitest";
import { failureReason, gameIds, landscapeShots, screenshots, smokeFlow } from "./legacySmoke.mjs";

describe("gameIds", () => {
  test("reads every game from shared/games.ts", () => {
    expect(gameIds()).toContain("hop");
    expect(gameIds('export const GAME_IDS = ["a", "b-c"] as const;')).toEqual(["a", "b-c"]);
    expect(() => gameIds("nothing here")).toThrow(/no GAME_IDS/);
  });
});

describe("smokeFlow", () => {
  const flow = smokeFlow({ games: ["hop", "glider"], secret: "s3cret", missing: { glider: { notVisible: ["Tilt to steer", "id:glider-skia"] } } });

  test("knows the Games list by any of its games, as it opens where it was last scrolled to", () => {
    const lists = flow.split('- openLink: "theshedmobile://games"').slice(1);
    expect(lists).toHaveLength(3);
    for (const list of lists) expect(list).toContain('id: "games-open-(hop|glider)"\n');
    expect(lists[1].slice(0, lists[1].indexOf("scrollUntilVisible"))).not.toContain('"games-open-hop"');
  });

  test("starts, signs in, opens Home, the World and each game, and leaves each", () => {
    expect(flow).toMatch(/^appId: au\.org\.sow\.theshed\n---\n- launchApp:/);
    expect(flow).toContain('- openLink: "theshedmobile://e2e-auth?email=sweep.admin%40sow.org.au&secret=s3cret"');
    expect(flow).toContain('- openLink: "theshedmobile://home"');
    // Each link says Open when iOS asks first.
    expect(flow.match(/- openLink:/g).length).toBe(flow.match(/- tapOn: "Open"/g).length);
    // ...and taps again, once the dialog settles, for as long as it stays up.
    expect(flow.match(/- repeat:\n {4}while:\n {6}visible: "Open in \.\*"\n {4}times: 5\n {4}commands:\n {6}- waitForAnimationToEnd:\n {10}timeout: 2000\n {6}- tapOn: "Open"/g).length).toBe(flow.match(/- openLink:/g).length);
    expect(flow).toContain('- assertNotVisible: "Sign in"');
    // Waits for the sign-in to finish, not just for its spinner.
    const signIn = flow.indexOf("e2e-auth?email=");
    const busy = flow.indexOf('    notVisible:\n      id: "e2e-auth-busy"', signIn);
    expect(busy).toBeGreaterThan(signIn);
    expect(busy).toBeLessThan(flow.indexOf("theshedmobile://home", signIn));
    // One "Try again" on an error screen, then the check that fails the run.
    expect(flow).toContain('          text: "Try again"');
    // After the retry, it waits for the loaded screen before the check.
    expect(flow).toMatch(/Try again"\n {10}optional: true\n {6}- extendedWaitUntil:\n {10}visible:\n {12}id: world-title|Try again"\n {10}optional: true\n {6}- extendedWaitUntil:\n {10}visible:\n {12}id: "world-title"/);
    expect(flow).not.toContain("waitForAnimationToEnd:\n          timeout: 10000");
    // Signed in only once the signed-in top bar shows, not when "Sign in" goes.
    const home = flow.indexOf('- openLink: "theshedmobile://home"');
    expect(flow.indexOf('      text: "Open menu.*"\n    timeout: 120000', home)).toBeGreaterThan(home);
    // A screen that errors on the way in gets one "Try again", then must load.
    const world = flow.indexOf('- openLink: "theshedmobile://world"');
    const opening = flow.slice(world, flow.indexOf("takeScreenshot", world));
    expect(opening).toMatch(/id: "world-title"\n {4}timeout: 60000\n {4}optional: true\n- runFlow:[^]*Try again[^]*\n- extendedWaitUntil:\n {4}visible:\n {6}id: "world-title"\n {4}timeout: 60000\n/);
    expect(flow.indexOf('    notVisible: "Sign in"')).toBe(-1);
    expect(flow).toContain('      id: "world-title"');
    for (const game of ["hop", "glider"]) {
      expect(flow).toContain(`    id: "games-open-${game}"`);
      expect(flow).toMatch(new RegExp(`- takeScreenshot: "\\d+-game-${game}"`));
    }
    expect(flow.match(/- tapOn: "Back to the games"/g)).toHaveLength(2);
    // Each game is tapped once the list has settled, and again if the list is still showing.
    for (const game of ["hop", "glider"]) {
      expect(flow).toContain(
        `- waitForAnimationToEnd:\n    timeout: 3000\n- tapOn:\n    id: "games-open-${game}"\n- extendedWaitUntil:\n    visible:\n      text: "Back to the games"\n    timeout: 15000\n    optional: true\n- runFlow:\n    when:\n      visible:\n        id: "games-open-${game}"\n    commands:\n      - tapOn:\n          id: "games-open-${game}"\n`
      );
    }
    expect(flow.match(/something went wrong/g).length).toBeGreaterThanOrEqual(6);
  });

  test("checks each game's fallback leaves its native feature out", () => {
    expect(flow).toContain('    text: "Tilt to steer"');
    expect(flow).toContain('    id: "glider-skia"');
  });
});

describe("smokeFlow for staging", () => {
  test("opens the staging app by its own id and scheme", () => {
    const flow = smokeFlow({ games: ["hop"], secret: "s", profile: "staging" });
    expect(flow).toMatch(/^appId: au\.org\.sow\.theshed\.staging\n/);
    expect(flow).toContain('- openLink: "theshedmobilestaging://home"');
    expect(flow).not.toContain('"theshedmobile://');
    expect(() => smokeFlow({ games: [], secret: "s", profile: "development" })).toThrow(/No app/);
  });
});

describe("landscapeShots", () => {
  const png = (width, height) => PNG.sync.write(new PNG({ width, height }));

  test("names the screenshots wider than tall", () => {
    const dir = mkdtempSync(join(tmpdir(), "legacy-smoke-"));
    writeFileSync(join(dir, "01-start.png"), png(10, 20));
    mkdirSync(join(dir, "run"));
    writeFileSync(join(dir, "run", "05-game-glider.png"), png(20, 10));
    writeFileSync(join(dir, "notes.txt"), "not a screenshot");
    expect(screenshots(dir)).toEqual(["01-start.png", join("run", "05-game-glider.png")]);
    expect(landscapeShots(dir)).toEqual([join("run", "05-game-glider.png")]);
  });
});

describe("failureReason", () => {
  const report = (failure) => `<testsuites><testsuite><testcase id="flow"><failure>${failure}</failure></testcase></testsuite></testsuites>`;

  test("gives the report's failure, unescaped", () => {
    expect(failureReason({ report: report("Element not found: Text matching regex: &quot;Home&quot;"), code: 1 })).toBe('Element not found: Text matching regex: "Home"');
  });

  test("says the driver stopped answering when Maestro couldn't reach it (2.14.119, attempt 2)", () => {
    expect(failureReason({ report: report("Unable to set permissions for app au.org.sow.theshed: Failed to connect to /127.0.0.1:53038"), code: 1 })).toBe(
      "Unable to set permissions for app au.org.sow.theshed: Failed to connect to /127.0.0.1:53038 (Maestro's iOS driver stopped answering)"
    );
  });

  test("names a driver that never started when there is no report (2.14.119, attempt 1)", () => {
    const log = [
      "iOS driver not ready in time, consider increasing timeout by configuring MAESTRO_DRIVER_STARTUP_TIMEOUT env variable",
      "xcuitest.installer.LocalXCTestInstaller$IOSDriverTimeoutException: iOS driver not ready in time",
      "\tat maestro.utils.Metrics.measured(Metrics.kt:48)",
    ].join("\n");
    expect(failureReason({ log, code: 1 })).toMatch(/^Maestro's iOS driver didn't start on the simulator in time/);
  });

  test("says when the attempt ran past its time limit, before anything else", () => {
    expect(failureReason({ report: report("x"), code: 143, timedOut: true, minutes: 25 })).toBe("Maestro ran past 25 minutes and was stopped, so the attempt has no report");
  });

  test("falls back to Maestro's last error line, then its exit code", () => {
    expect(failureReason({ log: "Running flow\njava.io.IOException: Broken pipe\n\tat x.y(Z.kt:1)\n", code: 1 })).toBe("Maestro stopped with no report: java.io.IOException: Broken pipe");
    expect(failureReason({ log: "", code: 137 })).toBe("Maestro exited with code 137 and wrote no report");
  });
});

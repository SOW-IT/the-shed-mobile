import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { CLOSE_PEOPLE, RELAUNCH_TRIES, SIGN_IN_RETRIES, UPRIGHT_STEPS, WARM_UP_TAP, relaunchFlow, relaunchTracker, resetSteps } from "./iosRelaunch.mjs";

describe("WARM_UP_TAP", () => {
  test("is one tap on the status bar, sent once", () => {
    expect(WARM_UP_TAP).toEqual(["- tapOn:", '    point: "15%,2%"', "    retryTapIfNoChange: false", "    waitToSettleTimeoutMs: 500"]);
  });

  test("is in the reset before a check only when the driver was just restarted", () => {
    expect(resetSteps(false)).toEqual(UPRIGHT_STEPS);
    expect(resetSteps(true)).toEqual([...UPRIGHT_STEPS, ...WARM_UP_TAP]);
    const verify = readFileSync(new URL("../verify.mjs", import.meta.url), "utf8");
    expect(verify).toContain("...resetSteps(freshDriver)");
    // The first reset of each check takes no tap; only the one after stopDriver and a fresh launch does.
    expect(verify).toContain("const resetOnce = (freshDriver = false) =>");
    expect(verify.match(/resetOnce\([^)]*\)/g)).toEqual(["resetOnce()", "resetOnce(true)"]);
    const restart = verify.indexOf("await stopDriver(udid);\n          spawnSync(\"xcrun\", [\"simctl\", \"terminate\"");
    expect(restart).toBeGreaterThan(0);
    expect(verify.indexOf("resetOnce(true)")).toBeGreaterThan(restart);
  });

  test("comes first in the route pass and the relaunch, on the Org screen", () => {
    const verify = readFileSync(new URL("../verify.mjs", import.meta.url), "utf8");
    const flow = verify.slice(verify.indexOf("const iosFlow ="), verify.indexOf("const startFrameServer"));
    expect(flow.indexOf('- assertNotVisible: \\"Sign in\\"')).toBeGreaterThan(0);
    expect(flow.indexOf("...WARM_UP_TAP")).toBeGreaterThan(flow.indexOf('- assertNotVisible: \\"Sign in\\"'));
    expect(flow.indexOf("...WARM_UP_TAP")).toBeLessThan(flow.indexOf("visit(\"admin\""));
    const relaunch = relaunchFlow({ bundleId: "b", scheme: "s", adminEmail: "a@example.org", secret: "x" }).split("\n");
    const tap = relaunch.indexOf("- tapOn:");
    expect(relaunch.filter((line) => line.startsWith("- tapOn:"))).toHaveLength(1);
    expect(relaunch.findIndex((line) => line.startsWith("- assertVisible: \"Open menu"))).toBeGreaterThan(0);
    expect(tap).toBeGreaterThan(relaunch.findIndex((line) => line.startsWith("- assertVisible: \"Open menu")));
  });
});

describe("CLOSE_PEOPLE", () => {
  test("ends the route pass with the People list closed, so it doesn't take the first check's first tap", () => {
    const verify = readFileSync(new URL("../verify.mjs", import.meta.url), "utf8");
    const flow = verify.slice(verify.indexOf("const iosFlow ="), verify.indexOf("const startFrameServer"));
    expect(flow.indexOf("...CLOSE_PEOPLE")).toBeGreaterThan(flow.indexOf("visit(\"admin\""));
    expect(readFileSync(new URL("../../src/world/People.tsx", import.meta.url), "utf8")).toContain('testID="world-people-x"');
    expect(CLOSE_PEOPLE.filter((line) => line.endsWith("id: world-people-x"))).toHaveLength(2);
  });
});

describe("relaunchFlow", () => {
  const flow = relaunchFlow({ bundleId: "au.org.sow.theshed", scheme: "theshedmobile", adminEmail: "admin+verify@example.org", secret: "verify-only-secret" });

  const lines = flow.split("\n");
  const signIn = '- openLink: "theshedmobile://e2e-auth?email=admin%2Bverify%40example.org&secret=verify-only-secret"';

  test("signs in as the admin, with the address encoded, only once the app has loaded", () => {
    expect(lines[0]).toBe("appId: au.org.sow.theshed");
    const loaded = lines.indexOf("    id: games-open-hop");
    expect(loaded).toBeGreaterThan(0);
    expect(lines.indexOf(signIn)).toBeGreaterThan(loaded);
  });

  test("turns the device sideways and back before it looks for anything, so a check that failed in landscape doesn't leave Maestro reading a 402-point-tall screen", () => {
    expect(lines.slice(2, 2 + UPRIGHT_STEPS.length)).toEqual(UPRIGHT_STEPS);
    expect(UPRIGHT_STEPS.indexOf("- setOrientation: LANDSCAPE_LEFT")).toBeLessThan(UPRIGHT_STEPS.indexOf("- setOrientation: PORTRAIT"));
    expect(lines.indexOf("    id: games-open-hop")).toBeGreaterThan(1 + UPRIGHT_STEPS.length);
  });

  test("waits on the Games list's first tile, not a fixed time", () => {
    expect(flow).toContain(`times: ${RELAUNCH_TRIES}`);
    expect(flow).toContain('- openLink: "theshedmobile://games"');
    expect(flow).toMatch(/- assertVisible:\n {4}id: games-open-hop/);
    expect(flow).not.toMatch(/sleep|wait: \d/i);
  });

  test("signs in again while the Org screen has no menu button, then fails", () => {
    expect(flow).toContain(`    while:\n      notVisible: "Open menu.*"\n    times: ${SIGN_IN_RETRIES}\n    commands:\n      ${signIn}`);
    const org = lines.indexOf('- openLink: "theshedmobile://org"');
    expect(org).toBeGreaterThan(lines.indexOf(signIn));
    expect(lines.indexOf('- assertVisible: "Open menu.*"')).toBeGreaterThan(org);
  });

  test("the Org screen's bar still has the menu button it looks for, signed in only", () => {
    const bar = readFileSync(new URL("../../src/components/nav/TopBar.tsx", import.meta.url), "utf8");
    expect(bar).toMatch(/accessibilityLabel=\{badge > 0 \? `Open menu, \$\{badge\} to action` : "Open menu"\}/);
  });

  test("ends on the Games list", () => {
    expect(lines.slice(-3)).toEqual(["- assertVisible:", "    id: games-open-hop", ""]);
  });
});

describe("relaunchTracker", () => {
  test("asks for nothing until a check fails", () => {
    expect(relaunchTracker().take()).toBeNull();
  });

  test("asks once, naming the check that failed", () => {
    const relaunch = relaunchTracker();
    relaunch.failed("backyard-chat");
    expect(relaunch.take()).toBe("backyard-chat");
    expect(relaunch.take()).toBeNull();
  });

  test("the latest failure is the one named", () => {
    const relaunch = relaunchTracker();
    relaunch.failed("outfits");
    relaunch.failed("eye-shapes");
    expect(relaunch.take()).toBe("eye-shapes");
  });
});

import { describe, expect, test } from "vitest";
import { RELAUNCH_TRIES, relaunchFlow, relaunchTracker } from "./iosRelaunch.mjs";

describe("relaunchFlow", () => {
  const flow = relaunchFlow({ bundleId: "au.org.sow.theshed", scheme: "theshedmobile", adminEmail: "admin+verify@example.org", secret: "verify-only-secret" });

  test("signs in as the admin first, with the address encoded", () => {
    const lines = flow.split("\n");
    expect(lines[0]).toBe("appId: au.org.sow.theshed");
    expect(lines[2]).toBe('- openLink: "theshedmobile://e2e-auth?email=admin%2Bverify%40example.org&secret=verify-only-secret"');
  });

  test("waits on the Games list's first tile, not a fixed time", () => {
    expect(flow).toContain(`times: ${RELAUNCH_TRIES}`);
    expect(flow).toContain('- openLink: "theshedmobile://games"');
    expect(flow).toMatch(/- assertVisible:\n {4}id: games-open-hop/);
    expect(flow).not.toMatch(/sleep|wait: \d/i);
  });

  test("fails when the app comes back signed out", () => {
    expect(flow).toContain('- assertNotVisible: "Sign in"');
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

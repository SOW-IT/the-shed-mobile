import { expect, test } from "vitest";
import { schemeApprovals } from "./iosSchemeApproval.mjs";

const commands = schemeApprovals({ udid: "UDID-1", bundleId: "au.org.sow.theshed", schemes: ["exp+the-shed-mobile", "theshedmobile"] });

test("approves each scheme, one command a scheme", () => {
  expect(commands).toHaveLength(2);
});

test("writes the key iOS itself writes when Open is tapped", () => {
  // As found in a simulator's com.apple.launchservices.schemeapproval.plist after tapping Open (11 Dec 2026).
  expect(commands[0]).toEqual([
    "simctl", "spawn", "UDID-1", "defaults", "write", "com.apple.launchservices.schemeapproval",
    "com.apple.CoreSimulator.CoreSimulatorBridge-->exp+the-shed-mobile", "-string", "au.org.sow.theshed",
  ]);
  expect(commands[1][6]).toBe("com.apple.CoreSimulator.CoreSimulatorBridge-->theshedmobile");
});

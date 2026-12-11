import { describe, expect, it } from "vitest";
import { offlineStatus } from "./offlineStatus";

describe("offlineStatus", () => {
  it("says you're offline while the connection is down", () => {
    expect(offlineStatus({ online: false, seenOffline: true })).toBe("offline");
  });

  it("says you're back online once the connection returns mid-game", () => {
    expect(offlineStatus({ online: true, seenOffline: true })).toBe("back-online");
  });

  it("says nothing when the games were opened online", () => {
    expect(offlineStatus({ online: true, seenOffline: false })).toBeNull();
  });
});

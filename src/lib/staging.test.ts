import { expect, test, vi } from "vitest";

const { config } = vi.hoisted(() => ({ config: { scheme: "theshedmobile", os: "ios" } }));
vi.mock("react-native", () => ({ Platform: { get OS() { return config.os; } } }));
vi.mock("@/hooks/useReportAppVersion", () => ({ appScheme: () => config.scheme }));
vi.mock("@/lib/otaUpdates", () => ({ otaUpdates: { createdAt: new Date(2026, 11, 23, 16, 5), updateId: "1a2b3c4d-5e6f" } }));

const load = async (scheme: string, os = "ios") => {
  Object.assign(config, { scheme, os });
  vi.resetModules();
  return import("./staging");
};

test("the production app is never staging and names no update", async () => {
  const { IS_STAGING, stagingUpdate } = await load("theshedmobile");
  expect(IS_STAGING).toBe(false);
  expect(stagingUpdate()).toBeNull();
});

test("the staging app names the update it runs", async () => {
  const { IS_STAGING, stagingUpdate, updateLabel } = await load("theshedmobilestaging");
  expect(IS_STAGING).toBe(true);
  expect(stagingUpdate()).toMatch(/23 Dec.*1a2b3c4d/);
  expect(updateLabel({ createdAt: null, updateId: null })).toBe("store build");
  expect(updateLabel({ createdAt: new Date(), updateId: "1a2b3c4d-5e6f", isEmbeddedLaunch: true })).toBe("store build");
});

test("the web is never staging, even built with its scheme", async () => {
  expect((await load("theshedmobilestaging", "web")).IS_STAGING).toBe(false);
});

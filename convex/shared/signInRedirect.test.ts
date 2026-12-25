import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { signInRedirect } from "./signInRedirect";

const SITE = "https://shed.example.org";
const APP = "https://app.example.org";

beforeEach(() => {
  vi.stubEnv("SITE_URL", SITE);
  vi.stubEnv("APP_URL", APP);
});

afterEach(() => vi.unstubAllEnvs());

describe("where signing in sends someone", () => {
  test.each([
    SITE,
    `${SITE}/`,
    `${SITE}?web=1`,
    `${SITE}/requests/new?a=b`,
    `${APP}/calendar`,
    "http://localhost:8081/calendar",
    "http://localhost",
    "theshedmobile://",
    "theshedmobilestaging://sign-in",
    "exp://192.168.1.20:8081",
    "exp://127.0.0.1:8081/--/",
  ])("accepts %s", (address) => {
    expect(signInRedirect(address)).toBe(address);
  });

  test("a page of the app opens on the hosted site", () => {
    expect(signInRedirect("/calendar")).toBe(`${SITE}/calendar`);
  });

  test("a site address saved with a slash on the end works the same", () => {
    vi.stubEnv("SITE_URL", `${SITE}/`);
    expect(signInRedirect(`${SITE}/calendar`)).toBe(`${SITE}/calendar`);
    expect(signInRedirect("/calendar")).toBe(`${SITE}/calendar`);
  });

  test.each([
    "https://example.com",
    "//example.com",
    `${SITE}.example.com`,
    `${SITE}@example.com`,
    `${SITE}:8443`,
    "https://my-project.vercel.app",
    "http://localhost.example.com",
    "exp://203.0.113.5:8081",
    "javascript:alert(1)",
    "",
  ])("refuses %s", (address) => {
    expect(() => signInRedirect(address)).toThrow(/Invalid redirectTo/);
  });

  test("a site address that is only a slash counts as none", () => {
    vi.stubEnv("SITE_URL", "/");
    expect(() => signInRedirect("//example.com")).toThrow(/Invalid redirectTo/);
    expect(signInRedirect("/calendar")).toBe(`${APP}/calendar`);
  });

  test("with no site set, only the app and a developer's machine are accepted", () => {
    vi.stubEnv("SITE_URL", undefined);
    vi.stubEnv("APP_URL", undefined);
    expect(() => signInRedirect(SITE)).toThrow(/Invalid redirectTo/);
    expect(signInRedirect("theshedmobile://")).toBe("theshedmobile://");
  });
});

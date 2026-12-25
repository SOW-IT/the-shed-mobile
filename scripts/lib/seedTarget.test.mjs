import { describe, expect, test } from "vitest";
import { parseEnv, seedTarget } from "./seedTarget.mjs";

describe("parseEnv", () => {
  test("reads keys, drops comments and quotes", () => {
    expect(parseEnv('# the dev deployment\nCONVEX_DEPLOYMENT=dev:successful-lynx-56 # team: sow\n\nA="b c"\n')).toEqual({
      CONVEX_DEPLOYMENT: "dev:successful-lynx-56",
      A: "b c",
    });
    expect(parseEnv(null)).toEqual({});
  });
});

describe("seedTarget", () => {
  test("verify's backend, from the env file the seed passes", () => {
    const target = seedTarget({ envFile: "CONVEX_SELF_HOSTED_URL=http://127.0.0.1:3270\nCONVEX_SELF_HOSTED_ADMIN_KEY=k\n" });
    expect(target).toMatchObject({ local: true, url: "http://127.0.0.1:3270", adminKey: "k" });
  });

  test("the backend it names is the one it checked, not the env file's", () => {
    const envFile = "CONVEX_SELF_HOSTED_URL=https://convex.example.org\nCONVEX_SELF_HOSTED_ADMIN_KEY=theirs\n";
    const env = { CONVEX_SELF_HOSTED_URL: "http://127.0.0.1:3270", CONVEX_SELF_HOSTED_ADMIN_KEY: "k" };
    expect(seedTarget({ env, envFile })).toMatchObject({ local: true, url: "http://127.0.0.1:3270", adminKey: "k" });
    expect(seedTarget({ env, envFile: "CONVEX_SELF_HOSTED_URL=http://127.0.0.1:1\n" }).url).toBe("http://127.0.0.1:3270");
    expect(seedTarget({ envLocal: "CONVEX_DEPLOYMENT=anonymous:a\n" }).url).toBeUndefined();
  });

  test("the CI sweep's anonymous backend, from .env.local", () => {
    expect(seedTarget({ envLocal: "CONVEX_DEPLOYMENT=anonymous:anonymous-the-shed-mobile\n" }).local).toBe(true);
    expect(seedTarget({ envLocal: "CONVEX_DEPLOYMENT=local:local-sow-the-shed\n" }).local).toBe(true);
  });

  test("refuses the shared dev deployment this Mac's .env.local names", () => {
    const target = seedTarget({ envLocal: "CONVEX_DEPLOYMENT=dev:successful-lynx-56 # team: sow, project: the-shed\n" });
    expect(target).toEqual({ local: false, why: "CONVEX_DEPLOYMENT is dev:successful-lynx-56, a cloud deployment" });
  });

  test("refuses a deploy key, a remote self-hosted backend, and nothing at all", () => {
    expect(seedTarget({ env: { CONVEX_DEPLOY_KEY: "prod:x|y" }, envLocal: "CONVEX_DEPLOYMENT=anonymous:a\n" }).local).toBe(false);
    expect(seedTarget({ envFile: "CONVEX_SELF_HOSTED_URL=https://convex.example.org\n" }).local).toBe(false);
    expect(seedTarget({ envFile: "CONVEX_SELF_HOSTED_URL=not a url\n" }).local).toBe(false);
    expect(seedTarget({}).local).toBe(false);
  });

  test("an env file hides .env.local, and the process environment beats both", () => {
    expect(seedTarget({ envFile: "CONVEX_SELF_HOSTED_URL=http://localhost:3270\n", envLocal: "CONVEX_DEPLOYMENT=dev:successful-lynx-56\n" }).local).toBe(true);
    expect(seedTarget({ env: { CONVEX_DEPLOYMENT: "dev:successful-lynx-56" }, envLocal: "CONVEX_DEPLOYMENT=anonymous:a\n" }).local).toBe(false);
    expect(seedTarget({ env: { CONVEX_SELF_HOSTED_URL: "https://convex.example.org" }, envFile: "CONVEX_SELF_HOSTED_URL=http://127.0.0.1:3270\n" }).local).toBe(false);
  });
});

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

  test("an environment that names another backend than the env file is refused: the CLI reads the file alone", () => {
    const env = { CONVEX_SELF_HOSTED_URL: "http://127.0.0.1:3270", CONVEX_SELF_HOSTED_ADMIN_KEY: "k" };
    const remote = "CONVEX_SELF_HOSTED_URL=https://convex.example.org\nCONVEX_SELF_HOSTED_ADMIN_KEY=theirs\n";
    expect(seedTarget({ env, envFile: remote }).local).toBe(false);
    expect(seedTarget({ env, envFile: "CONVEX_SELF_HOSTED_URL=http://127.0.0.1:3370\nCONVEX_SELF_HOSTED_ADMIN_KEY=k\n" }).local).toBe(false);
    expect(seedTarget({ env, envFile: "CONVEX_DEPLOYMENT=anonymous:anonymous-a\n" }).local).toBe(false);
    // The same backend, with the file's own key.
    expect(seedTarget({ env, envFile: "CONVEX_SELF_HOSTED_URL=http://127.0.0.1:3270\nCONVEX_SELF_HOSTED_ADMIN_KEY=file\n" })).toMatchObject({ local: true, adminKey: "file" });
  });

  test("refuses a deploy key however and wherever it's written", () => {
    const local = "CONVEX_SELF_HOSTED_URL=http://127.0.0.1:3270\nCONVEX_SELF_HOSTED_ADMIN_KEY=k\n";
    for (const line of ["CONVEX_DEPLOY_KEY=prod:x|y", "export CONVEX_DEPLOY_KEY=prod:x|y", "CONVEX_DEPLOY_KEY: prod:x|y", "CONVEX_DEPLOYMENT_TOKEN='prod:x|y'"]) {
      expect(seedTarget({ envFile: `${local}${line}\n` }).local, line).toBe(false);
      expect(seedTarget({ envLocal: "CONVEX_DEPLOYMENT=anonymous:anonymous-a\n", dotEnv: `${line}\n` }).local, line).toBe(false);
    }
    expect(seedTarget({ env: { CONVEX_DEPLOYMENT_TOKEN: "prod:x|y" }, envFile: local }).local).toBe(false);
  });

  test("reads a value on the next line, or over several, as the CLI does", () => {
    const local = "CONVEX_SELF_HOSTED_URL=http://127.0.0.1:3270\nCONVEX_SELF_HOSTED_ADMIN_KEY=k\n";
    for (const file of [
      "CONVEX_DEPLOYMENT=anonymous:anonymous-a\nCONVEX_DEPLOY_KEY\n=prod:x|k\n",
      'CONVEX_DEPLOYMENT=anonymous:anonymous-a\nCONVEX_DEPLOY_KEY=\n"prod:x|k"\n',
      "CONVEX_DEPLOYMENT=anonymous:anonymous-a\nCONVEX_DEPLOYMENT_TOKEN:\n'tok'\n",
      `CONVEX_DEPLOYMENT=dev:cloud-1\nNOTE="\n${local}"\n`,
      'CONVEX_SELF_HOSTED_URL="http://127.0.0.1\\n.example.org"\nCONVEX_SELF_HOSTED_ADMIN_KEY=k\n',
      "CONVEX_SELF_HOSTED_URL=http://127.0.0.1:3270\n",
    ]) {
      expect(seedTarget({ envFile: file }).local, file).toBe(false);
    }
    expect(seedTarget({ envFile: `${local}# a comment\nOTHER='a\nb'\n` }).local).toBe(true);
  });

  test("without an env file, .env counts after .env.local, and an empty setting hides the next", () => {
    expect(seedTarget({ dotEnv: "CONVEX_DEPLOYMENT=anonymous:anonymous-a\n" }).local).toBe(true);
    expect(seedTarget({ envLocal: "CONVEX_DEPLOYMENT=dev:x-1\n", dotEnv: "CONVEX_DEPLOYMENT=anonymous:anonymous-a\n" }).local).toBe(false);
    expect(seedTarget({ env: { CONVEX_SELF_HOSTED_URL: "" }, envLocal: "CONVEX_SELF_HOSTED_URL=http://127.0.0.1:1\nCONVEX_DEPLOYMENT=dev:x-1\n" }).local).toBe(false);
  });

  test("the CI sweep's anonymous backend, from .env.local", () => {
    expect(seedTarget({ envLocal: "CONVEX_DEPLOYMENT=anonymous:anonymous-the-shed-mobile\n" }).local).toBe(true);
    expect(seedTarget({ envLocal: "CONVEX_DEPLOYMENT=local:local-sow-the-shed\n" }).local).toBe(true);
    expect(seedTarget({ envLocal: "CONVEX_DEPLOYMENT=anonymous-shed\n" }).local).toBe(true);
  });

  test("a prefix alone doesn't make a deployment local: the CLI goes by the name after it", () => {
    for (const name of ["anonymous:happy-otter-123", "anonymous-x:happy-otter-123", "anonymous:", "local:"]) {
      expect(seedTarget({ envLocal: `CONVEX_DEPLOYMENT=${name}\n` }).local, name).toBe(false);
    }
  });

  test("refuses the shared dev deployment this Mac's .env.local names", () => {
    const target = seedTarget({ envLocal: "CONVEX_DEPLOYMENT=dev:successful-lynx-56 # team: sow, project: the-shed\n" });
    expect(target).toEqual({ local: false, why: "CONVEX_DEPLOYMENT is dev:successful-lynx-56, a cloud deployment" });
  });

  test("refuses a deploy key, a remote self-hosted backend, and nothing at all", () => {
    expect(seedTarget({ env: { CONVEX_DEPLOY_KEY: "prod:x|y" }, envLocal: "CONVEX_DEPLOYMENT=anonymous:anonymous-a\n" }).local).toBe(false);
    expect(seedTarget({ envFile: "CONVEX_SELF_HOSTED_URL=https://convex.example.org\nCONVEX_SELF_HOSTED_ADMIN_KEY=k\n" }).local).toBe(false);
    expect(seedTarget({ envFile: "CONVEX_SELF_HOSTED_URL=not a url\nCONVEX_SELF_HOSTED_ADMIN_KEY=k\n" }).local).toBe(false);
    expect(seedTarget({}).local).toBe(false);
  });

  test("an env file hides .env.local, and the process environment beats both", () => {
    expect(seedTarget({ envFile: "CONVEX_SELF_HOSTED_URL=http://localhost:3270\nCONVEX_SELF_HOSTED_ADMIN_KEY=k\n", envLocal: "CONVEX_DEPLOYMENT=dev:successful-lynx-56\n" }).local).toBe(true);
    expect(seedTarget({ env: { CONVEX_DEPLOYMENT: "dev:successful-lynx-56" }, envLocal: "CONVEX_DEPLOYMENT=anonymous:anonymous-a\n" }).local).toBe(false);
    expect(seedTarget({ env: { CONVEX_SELF_HOSTED_URL: "https://convex.example.org" }, envFile: "CONVEX_SELF_HOSTED_URL=http://127.0.0.1:3270\nCONVEX_SELF_HOSTED_ADMIN_KEY=k\n" }).local).toBe(false);
  });
});

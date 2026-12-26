// CI's builds of the app start from a cache: one that carried something old over would test the wrong app.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { forgetAppConfig, installedKey, packagesKey } from "./webBuildCache.mjs";

const cacheWith = (entries) => {
  const tmp = mkdtempSync(join(tmpdir(), "web-build-cache-"));
  for (const [name, content] of Object.entries(entries)) {
    mkdirSync(join(tmp, "metro-cache", name.slice(0, 2)), { recursive: true });
    writeFileSync(join(tmp, "metro-cache", name.slice(0, 2), name), content);
  }
  return tmp;
};

describe("installedKey", () => {
  const lock = JSON.stringify({ version: "2.0.0", packages: { "": { version: "2.0.0", dependencies: { globals: "^14.0.0" } } } });
  const manifest = (version, globals) => JSON.stringify({ version, dependencies: { globals } });

  test("a release keeps the installed packages", () => {
    expect(installedKey(lock, manifest("2.0.1", "^14.0.0"))).toBe(installedKey(lock, manifest("2.0.0", "^14.0.0")));
  });

  test("a package.json change without its lockfile change starts from nothing, so npm ci refuses it", () => {
    expect(installedKey(lock, manifest("2.0.0", "^16.0.0"))).not.toBe(installedKey(lock, manifest("2.0.0", "^14.0.0")));
  });
});

describe("which caches a commit may use", () => {
  const lock = (version, react) => JSON.stringify({ name: "app", version, packages: { "": { version, dependencies: { react } }, "node_modules/react": { version: react } } });

  test("a release's new version number keeps the key; another package or Babel config changes it", () => {
    expect(packagesKey(lock("2.0.1", "19.3.0"), "a")).toBe(packagesKey(lock("2.0.0", "19.3.0"), "a"));
    expect(packagesKey(lock("2.0.0", "19.3.1"), "a")).not.toBe(packagesKey(lock("2.0.0", "19.3.0"), "a"));
    expect(packagesKey(lock("2.0.0", "19.3.0"), "b")).not.toBe(packagesKey(lock("2.0.0", "19.3.0"), "a"));
  });

  test("the repo's own lockfile gives one", () => {
    expect(packagesKey(readFileSync("package-lock.json", "utf8"), readFileSync("babel.config.js", "utf8"))).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe("the app's config in the cache", () => {
  test("the entries that hold it go, and the rest stay", () => {
    const tmp = cacheWith({ aa1: Buffer.from([0, 255, ...Buffer.from('"slug":"the-app","version":"1.0.0"')]), bb1: "a module" });
    expect(forgetAppConfig(tmp, "the-app")).toBe(1);
    expect(readdirSync(join(tmp, "metro-cache/aa"))).toEqual([]);
    expect(readdirSync(join(tmp, "metro-cache/bb"))).toEqual(["bb1"]);
  });

  test("when none holds it, the whole cache goes", () => {
    const tmp = cacheWith({ aa1: "a module", bb1: "another" });
    expect(forgetAppConfig(tmp, "the-app")).toBe(2);
    expect(existsSync(join(tmp, "metro-cache"))).toBe(false);
  });

  test("no cache yet is fine", () => {
    expect(forgetAppConfig(mkdtempSync(join(tmpdir(), "web-build-cache-")), "the-app")).toBe(0);
  });
});

describe("ci.yml and the web build's cache", () => {
  const ci = readFileSync(new URL("../../.github/workflows/ci.yml", import.meta.url), "utf8");
  const step = (name) => ci.split(/^ {6}- /m).find((text) => text.startsWith(`name: ${name}\n`)) ?? "";

  test("only main names, fills and saves it, whatever started its sweep", () => {
    expect(step("Name today's web build cache")).toContain("if: ${{ !cancelled() && matrix.shard == 1 && github.ref == 'refs/heads/main' }}");
    expect(step("See whether it's saved already")).toContain("steps.web-build.outcome == 'success'");
    expect(step("Build the web app for its cache")).toContain("steps.web-build-cache.outputs.cache-hit != 'true'");
    expect(step("Save the web build's cache")).toContain("if: ${{ !cancelled() && steps.web-build-fill.outcome == 'success' }}");
    expect(ci.split("node scripts/ci-web-cache.mjs fill")).toHaveLength(2);
  });

  test("the check jobs read it from where main saved it, and build without one", () => {
    const paths = ["See whether it's saved already", "Save the web build's cache", "Restore the web build's cache"].map((name) => /path: (.+)/.exec(step(name))?.[1]);
    expect(paths).toEqual(Array(3).fill("/tmp/web-build/metro-cache"));
    expect(ci.split("WEB_BUILD_CACHE: /tmp/web-build\n")).toHaveLength(3);
    expect(step("Restore the web build's cache")).toContain("continue-on-error: true");
    expect(step("Restore the web build's cache")).toContain("restore-keys: ${{ steps.web-build.outputs.prefix }}");
  });
});

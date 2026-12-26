#!/usr/bin/env node
// The cache that CI's builds of the web app start from (scripts/lib/webBuildCache.mjs, .github/workflows/ci.yml).
//
//   node scripts/ci-web-cache.mjs key    writes the cache's key, and the prefix an older day's shares, for the workflow
//   node scripts/ci-web-cache.mjs fill   builds the app once, for the cache in $WEB_BUILD_CACHE
import { spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { installedKey, packagesKey } from "./lib/webBuildCache.mjs";

const mode = process.argv[2];
if (mode === "key") {
  const prefix = `web-build-${process.platform}-${packagesKey(readFileSync("package-lock.json", "utf8"), readFileSync("babel.config.js", "utf8"))}-`;
  const out = `prefix=${prefix}\nkey=${prefix}${new Date().toISOString().slice(0, 10)}\n`;
  console.log(out);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, out);
} else if (mode === "packages") {
  const key = `node-modules-v1-${process.platform}-${process.arch}-node${process.versions.modules}-${installedKey(readFileSync("package-lock.json", "utf8"), readFileSync("package.json", "utf8"))}`;
  console.log(key);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `key=${key}\n`);
} else if (mode === "fill") {
  const cache = process.env.WEB_BUILD_CACHE;
  if (!cache) throw new Error("WEB_BUILD_CACHE says where the cache goes");
  mkdirSync(cache, { recursive: true });
  const dir = mkdtempSync(join(tmpdir(), "web-build-"));
  // The backends' addresses are no part of the cache: Expo writes them in on each build.
  const env = { ...process.env, TMPDIR: cache, CI: "1", WEB_GRANULAR_CHUNKS: "1", EXPO_PUBLIC_E2E: "1", EXPO_PUBLIC_CONVEX_URL: "http://127.0.0.1:3270" };
  const { status } = spawnSync("npx", ["expo", "export", "--platform", "web", "--output-dir", dir], { stdio: "inherit", env });
  rmSync(dir, { recursive: true, force: true });
  process.exitCode = status ?? 1;
} else {
  throw new Error("ci-web-cache.mjs key | packages | fill");
}

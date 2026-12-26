// The Metro cache that Verify web's builds of the app start from (scripts/verify.mjs --built, .github/workflows/ci.yml).
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

/**
 * The part of the cache's name that says which packages it was built with: a cache is only reused by a commit with the
 * same ones. The app's own version, which every release changes in the lockfile, doesn't count.
 * @param {string} lockfile package-lock.json
 * @param {string} babelConfig babel.config.js
 */
export const packagesKey = (lockfile, babelConfig) => {
  const { version: _version, packages, ...rest } = JSON.parse(lockfile);
  const { version: _own, ...root } = packages[""];
  return createHash("sha256").update(JSON.stringify({ ...rest, packages: { ...packages, "": root } })).update(babelConfig).digest("hex").slice(0, 16);
};

export const installedKey = (lockfile, packageJson) => {
  const { version: _version, ...manifest } = JSON.parse(packageJson);
  return packagesKey(lockfile, JSON.stringify(manifest));
};

const filesIn = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name));

/**
 * Metro keys its cache by each file's content, but expo-constants also holds the app's config (its version, its links),
 * which the key leaves out: a cached build would show an older commit's. So before a build its entries go, and that file is
 * read again. When no entry holds the config, Metro stores it some other way now, so the whole cache goes.
 * @param {string} tmp the build's TMPDIR
 * @param {string} slug the app's slug, which the config holds
 * @returns {number} how many entries went
 */
export const forgetAppConfig = (tmp, slug) => {
  const cache = join(tmp, "metro-cache");
  if (!existsSync(cache)) return 0;
  const files = filesIn(cache);
  const holding = files.filter((file) => readFileSync(file).includes(slug));
  if (holding.length === 0) rmSync(cache, { recursive: true, force: true });
  for (const file of holding) rmSync(file);
  return holding.length === 0 ? files.length : holding.length;
};

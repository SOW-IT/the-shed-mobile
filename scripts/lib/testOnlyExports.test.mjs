import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const known = JSON.parse(readFileSync(new URL("../test-only-exports.json", import.meta.url), "utf8"));

const testOnlyExports = () => {
  const report = execFileSync(
    "node_modules/.bin/knip",
    ["--production", "-c", "scripts/knip-shipped.json", "--include", "exports", "--reporter", "json", "--no-exit-code", "--no-config-hints"],
    { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  return JSON.parse(report).issues.flatMap(({ file, exports }) => exports.map(({ name }) => ({ file, name })));
};

test("nothing new ships that only its own tests call", { timeout: 120_000 }, () => {
  const added = testOnlyExports()
    .filter(({ file, name }) => !known[file]?.includes(name))
    .map(({ file, name }) => `${file}: ${name}`);
  expect(added, "Only tests use these. Delete them with their tests, or test what the app calls.").toEqual([]);
});

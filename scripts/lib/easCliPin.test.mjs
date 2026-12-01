import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

// One eas-cli for CI and this Mac: eas.json's cli.version (which eas-cli
// itself enforces locally) and every workflow's eas-version name the same
// exact release. A Mac on 20.5.1 against CI's "latest" broke the local
// fingerprint check.
const root = new URL("../../", import.meta.url);
const pinned = JSON.parse(readFileSync(new URL("eas.json", root), "utf8")).cli.version;
const workflowDir = new URL(".github/workflows/", root);
const easVersions = readdirSync(workflowDir)
  .filter((name) => name.endsWith(".yml"))
  .flatMap((name) =>
    [...readFileSync(new URL(name, workflowDir), "utf8").matchAll(/^\s*eas-version:\s*(\S+)/gm)].map((match) => ({
      name,
      version: match[1],
    })),
  );

describe("eas-cli pin", () => {
  test("eas.json names one exact version", () => {
    expect(pinned).toMatch(/^\d+\.\d+\.\d+$/);
  });

  test("every EAS workflow sets up that version", () => {
    expect(easVersions.map(({ name }) => name).sort()).toEqual([
      "eas-production.yml",
      "eas-staging-auto.yml",
      "eas-staging.yml",
      // its plan and publish jobs each set up eas-cli
      "eas-update-legacy.yml",
      "eas-update-legacy.yml",
      // its bundle and publish jobs each set up eas-cli
      "eas-update.yml",
      "eas-update.yml",
    ]);
    for (const { name, version } of easVersions) expect(`${name}: ${version}`).toBe(`${name}: ${pinned}`);
  });
});

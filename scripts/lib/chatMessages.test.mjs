import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { convexDeployMessage, easProductionMessage, releaseMessage, usageMessage } from "./chatMessages.mjs";

const status = (post) => post.message.cardsV2[0].card.sections[0].widgets[0].decoratedText.text;

describe("releaseMessage", () => {
  test("says who merged it when that wasn't the author", () => {
    const post = releaseMessage({
      version: "2.14.20",
      prs: [{ number: 1, title: "t", url: "https://p", author: "a", mergedBy: "b" }],
    });
    const author = post.message.cardsV2[0].card.sections[0].widgets[2].decoratedText;
    expect(author).toMatchObject({ topLabel: "Author", text: "a", bottomLabel: "merged by b" });
  });
});

describe("convexDeployMessage", () => {
  test.each([
    ["cancelled", "Prod backend deploy cancelled", "release-2.14.20"],
    ["skipped", "a step before npx convex deploy failed", undefined],
  ])("reports a %s deploy", (outcome, wording, threadKey) => {
    const post = convexDeployMessage({ version: "2.14.20", outcome });
    expect(status(post)).toContain(wording);
    expect(post.threadKey).toBe(threadKey);
  });

  test("a failed release deploy says the update was held back, on its own", () => {
    const post = convexDeployMessage({ version: "2.14.20", outcome: "failure", heldUpdate: true });
    expect(status(post)).toContain("the over-the-air update was held back: this release is not on phones");
    expect(post.threadKey).toBeUndefined();
  });

  test.each([
    ["tests-failed", "main's checks (lint, typecheck or unit tests) failed"],
    ["tests-unknown", "main's checks never finished"],
    ["tests-held", "dev was held back for main's checks and hasn't been rerun"],
  ])("a release held for %s says so, on its own", (outcome, wording) => {
    const post = convexDeployMessage({ version: "2.14.20", outcome, heldUpdate: true });
    expect(status(post)).toContain("Release held back");
    expect(status(post)).toContain(`${wording}, so this run released nothing to prod or phones`);
    expect(post.threadKey).toBeUndefined();
  });
});

describe("easProductionMessage", () => {
  const base = { version: "2.14.20", actor: "x", buildsUrl: "https://b" };

  test.each([
    [{ built: "ios", updated: "android" }, "Sent to the stores and published over the air"],
    [{ built: "none", updated: "ios" }, "Published over the air"],
    [{ built: "none", updated: "none" }, "Nothing to build"],
  ])("names what %j shipped", (platforms, wording) => {
    expect(status(easProductionMessage({ ...base, ...platforms, jobStatus: "success" }))).toContain(wording);
  });

  test("names the branch it ran from and a cancelled run", () => {
    const post = easProductionMessage({ ...base, jobStatus: "cancelled", ref: "fix/x", builds: [{ platform: "IOS" }] });
    expect(status(post)).toContain("Store build cancelled");
    const rows = post.message.cardsV2[0].card.sections[0].widgets.map((widget) => widget.decoratedText);
    expect(rows[1]).toMatchObject({ topLabel: "iOS", text: "2.14.20 (build ?), unknown" });
    expect(rows[2]).toMatchObject({ topLabel: "Started by", bottomLabel: "from fix/x" });
  });

  test("blames setup for a failure before the EAS steps", () => {
    expect(status(easProductionMessage({ ...base, jobStatus: "failure" }))).toContain("Setting up failed");
  });
});

describe("usageMessage", () => {
  test("says when production files weren't measured", () => {
    const post = usageMessage({
      period: { start: "a", end: "b", day: 1, days: 30 },
      bandwidth: new Map(),
      bandwidthTotal: 0,
      projectedBandwidth: 0,
      planBandwidthGb: 1,
      storage: null,
      planStorageGb: 1,
      warnings: [],
    });
    const files = post.message.cardsV2[0].card.sections[0].widgets[2].decoratedText;
    expect(files).toEqual({ topLabel: "Prod files", text: "not measured (no CONVEX_DEPLOY_KEY)", wrapText: true });
  });
});

describe("chat-notify.mjs", () => {
  const dir = mkdtempSync(join(tmpdir(), "chat-notify-"));
  const cli = (args, env = {}) =>
    execFileSync("node", ["scripts/chat-notify.mjs", ...args, "--dry-run"], {
      encoding: "utf8",
      env: { PATH: process.env.PATH, ...env },
    });

  test("posts one release card for every pull request it took in", () => {
    const prs = join(dir, "prs.json");
    const pr = (number) => ({ pr: { number, title: `PR ${number}`, html_url: `https://p/${number}`, user: { login: "a" } }, sha: "abc" });
    writeFileSync(prs, JSON.stringify([pr(1), pr(2)]));
    const { threadKey, message } = JSON.parse(cli(["release", "2.14.20", prs]));
    expect(threadKey).toBe("release-2.14.20");
    expect(message.fallbackText).toBe("✅ The SHED 2.14.20 released: #1, #2");
  });

  test("posts nothing for a release with no pull requests", () => {
    expect(cli(["release", "2.14.20", join(dir, "missing.json")])).toBe("Nothing to post.\n");
  });

  test("reads the deploy and the store build from the environment", () => {
    const deploy = JSON.parse(cli(["convex-deploy"], { DEPLOY_OUTCOME: "failure", DEPLOYED_SHA: "abcdef1234" }));
    expect(deploy.threadKey).toBeNull();
    expect(deploy.message.fallbackText).toMatch(/^❌ The SHED \S+ Prod backend deploy failed/);
    const store = JSON.parse(
      cli(["eas-production"], {
        JOB_STATUS: "failure",
        STEPS: JSON.stringify({ fingerprint: { outcome: "success" }, build: { outcome: "failure" } }),
        BUILDS_FILE: join(dir, "missing.json"),
      })
    );
    expect(store.message.fallbackText).toContain("Building and submitting to the stores failed");
  });

  test("reads the nightly staging decision from its result file", () => {
    const result = join(dir, "staging-auto.json");
    writeFileSync(
      result,
      JSON.stringify({ outcome: "dry-run", message: "Dry run: would build and submit staging iOS.", cap: 12, count: { since: "2026-11-01", ios: 4, android: 1, total: 5 } })
    );
    const post = JSON.parse(cli(["eas-staging-auto"], { JOB_STATUS: "success", RESULT_FILE: result, BUILDS_FILE: join(dir, "missing.json") }));
    expect(post.message.fallbackText).toMatch(/^ℹ️ The SHED \S+ Dry run: staging iOS would build: Dry run: would build/);
    const broken = JSON.parse(cli(["eas-staging-auto"], { JOB_STATUS: "failure", RESULT_FILE: join(dir, "missing.json") }));
    expect(broken.message.fallbackText).toContain("the fingerprint check or the build count failed");
  });

  test("a nightly staging build counts as built only when eas build returned it FINISHED", () => {
    const result = join(dir, "staging-built.json");
    writeFileSync(result, JSON.stringify({ outcome: "build", message: "", cap: 12, count: null }));
    const card = (builds) => {
      const file = join(dir, "staging-builds.json");
      writeFileSync(file, JSON.stringify(builds));
      return JSON.parse(cli(["eas-staging-auto"], { JOB_STATUS: "success", RESULT_FILE: result, BUILDS_FILE: file })).message.fallbackText;
    };
    expect(card([{ platform: "IOS", status: "FINISHED" }])).toMatch(/^✅ .*Staging iOS built and sent to TestFlight/);
    expect(card([{ platform: "IOS", status: "PENDING_CANCEL" }])).toMatch(/^ℹ️ .*Staging build cancelled/);
    expect(card([{ platform: "IOS", status: "ERRORED" }])).toMatch(/^❌ .*Staging build failed: the build ended errored/);
    expect(card([])).toMatch(/^❌ .*no build record/);
  });

  test("prints every sample and refuses an unknown kind", () => {
    expect(cli(["samples"])).toContain("--- warehouse checks, problems");
    expect(cli(["nope"])).toContain("Usage: chat-notify.mjs release|convex-deploy|eas-production|eas-staging-auto|main-sweep|main-checks|web-release|samples");
  });
});

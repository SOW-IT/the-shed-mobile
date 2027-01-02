// One of each Google Chat post, for `node scripts/chat-notify.mjs samples`
// and the snapshot tests (chatSamples.test.mjs).
import { convexDeployMessage, easProductionMessage, easStagingAutoMessage, mainChecksMessage, mainSweepMessage, releaseMessage, usageMessage, warehouseMessage, webReleaseMessage } from "./chatMessages.mjs";
import { chatMessage, checkUpdate } from "./easUpdateReport.mjs";

const REPO = "https://github.com/SOW-IT/the-shed-mobile";
const RUN = `${REPO}/actions/runs/1234567890`;
const SHA = "c7e9a65f0d1b2c3d4e5f60718293a4b5c6d7e8f9";
const RELEASE_SHA = "e5ad3c9a11223344556677889900aabbccddeeff";
const PROJECT = { owner: "xtectras-team", slug: "the-shed-mobile" };
const BUILDS_URL = `https://expo.dev/accounts/${PROJECT.owner}/projects/${PROJECT.slug}/builds`;
const IOS_RUNTIME = "d1da5791a67cef4d58e462cffe8ce268bbbe7bc3";
const ANDROID_RUNTIME = "ff959e96ad34947a1d94fc4014d4d61227cb222b";

const pr = (number, title, author = "xtectra") => ({
  number,
  title,
  url: `${REPO}/pull/${number}`,
  author,
  mergedBy: "xtectra",
  sha: SHA,
  commitUrl: `${REPO}/commit/${SHA}`,
});

const releaseLinks = { actionsUrl: `${REPO}/actions?query=branch%3Amain`, changelogUrl: `${REPO}/blob/main/CHANGELOG.md` };

const update = (platform, runtimeVersion, group) => ({ platform, runtimeVersion, group });
const build = (runtime, appBuildVersion) => ({ appVersion: "2.14.12", appBuildVersion, runtime: { version: runtime } });
const otaDetails = {
  version: "2.14.20",
  channel: "production",
  commit: RELEASE_SHA,
  commitUrl: `${REPO}/commit/${RELEASE_SHA}`,
  runUrl: RUN,
  project: PROJECT,
};
const iosCheck = checkUpdate(update("ios", IOS_RUNTIME, "d9471418-d611-4542-bc94-0375fb5c8404"), build(IOS_RUNTIME, "70"));
const androidCheck = checkUpdate(
  update("android", ANDROID_RUNTIME, "8a4e35a9-3c5a-4633-936b-114c86946317"),
  build(ANDROID_RUNTIME, "71")
);
const raised = [
  { platform: "ios", action: "raised", previous: "2.14.19", latestOta: "2.14.20" },
  { platform: "android", action: "raised", previous: "2.14.19", latestOta: "2.14.20" },
];

const deploy = { version: "2.14.20", sha: RELEASE_SHA, commitUrl: `${REPO}/commit/${RELEASE_SHA}`, runUrl: RUN };

const storeBuild = {
  version: "2.14.20",
  actor: "xtectra",
  ref: "main",
  sha: RELEASE_SHA,
  commitUrl: `${REPO}/commit/${RELEASE_SHA}`,
  runUrl: RUN,
  buildsUrl: BUILDS_URL,
};

const usage = {
  period: { start: "2026-11-04", end: "2026-12-04", day: 25, days: 30 },
  bandwidth: new Map([
    ["giant-bloodhound-191", 0.31 * 1024 ** 3],
    ["successful-lynx-56", 0.11 * 1024 ** 3],
  ]),
  bandwidthTotal: 0.42 * 1024 ** 3,
  projectedBandwidth: 0.5 * 1024 ** 3,
  planBandwidthGb: 1,
  storage: { bytes: 0.38 * 1024 ** 3, files: 1820, truncated: false },
  planStorageGb: 1,
  usageUrl: "https://dashboard.convex.dev",
};

export const SAMPLES = {
  "main-sweep failed": () => mainSweepMessage({ failures: ["staff /world?sheet=character: not ready after 15s, opened twice: the World says \"Opening the Garden…\""], sha: RELEASE_SHA, commitUrl: `${REPO}/commit/${RELEASE_SHA}`, runUrl: RUN }),
  "main-checks failed": () => mainChecksMessage({ failures: ["plains-metro-2: ✘ the train's doors took the Warrior to The Metro 1", "beat: ✘ notes tapped on the line count at 0.5x"], sha: RELEASE_SHA, commitUrl: `${REPO}/commit/${RELEASE_SHA}`, runUrl: RUN }),
  "web-release failed": () => webReleaseMessage({ sha: RELEASE_SHA, commitUrl: `${REPO}/commit/${RELEASE_SHA}`, runUrl: RUN }),
  "release, one pull request": () =>
    releaseMessage({ version: "2.14.20", prs: [pr(632, "World menus: show, don't tell")], ...releaseLinks }),
  "release, several pull requests": () =>
    releaseMessage({
      version: "2.14.18",
      prs: [
        pr(631, "fix(ui): 44pt targets for small controls, emails break at the @, calendar bar stops covering the filters"),
        pr(633, "test(verify): small-targets waits for a settled screen", "grok-bot"),
        pr(627, "fix(verify): nightly sweep, backyard-chat and arcade-podium iOS checks steadier"),
        pr(622, "ci: the dev Convex deploy names an incomplete dev deploy key"),
        pr(621, "ci(verify): web and static runs stop waiting for the iOS simulator"),
      ],
      ...releaseLinks,
    }),
  "EAS Update, published": () => chatMessage({ ...otaDetails, checks: [iosCheck, androidCheck], recommendations: raised }),
  "EAS Update, stranded on iOS": () =>
    chatMessage({
      ...otaDetails,
      checks: [
        checkUpdate(update("ios", "318a7ba8aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", iosCheck.group), build(IOS_RUNTIME, "70")),
        androidCheck,
      ],
      recommendations: [{ platform: "ios", action: "stranded" }, raised[1]],
    }),
  "EAS Update, latest over-the-air version not raised": () =>
    chatMessage({
      ...otaDetails,
      checks: [iosCheck, androidCheck],
      recommendations: [{ platform: "ios", action: "failed", error: "Command failed: npx convex run" }, raised[1]],
    }),
  "EAS Update, failed to publish": () => chatMessage({ ...otaDetails, checks: [] }),
  "prod Convex, deployed": () => convexDeployMessage({ ...deploy, outcome: "success" }),
  "prod Convex, failed": () => convexDeployMessage({ ...deploy, outcome: "failure" }),
  "prod Convex, failed in the release (update held back)": () => convexDeployMessage({ ...deploy, outcome: "failure", heldUpdate: true }),
  "a release whose checks failed on main (held back)": () => convexDeployMessage({ ...deploy, outcome: "tests-failed", heldUpdate: true }),
  "EAS Production, built": () =>
    easProductionMessage({
      ...storeBuild,
      jobStatus: "success",
      built: "all",
      updated: "none",
      builds: [
        { id: "0a1b2c3d", platform: "IOS", appVersion: "2.14.20", appBuildVersion: "72", status: "FINISHED" },
        { id: "4e5f6a7b", platform: "ANDROID", appVersion: "2.14.20", appBuildVersion: "73", status: "FINISHED" },
      ],
    }),
  "EAS Production, nothing to build": () =>
    easProductionMessage({ ...storeBuild, jobStatus: "success", built: "none", updated: "all" }),
  "EAS Production, failed": () =>
    easProductionMessage({ ...storeBuild, jobStatus: "failure", built: "ios", updated: "none", failedStep: "build" }),
  "nightly staging build, built": () =>
    easStagingAutoMessage({
      ...storeBuild,
      jobStatus: "success",
      result: { outcome: "build", message: "", cap: 12, count: { since: "2026-11-01", ios: 6, android: 4, total: 10 } },
      builds: [{ id: "8c9d0e1f", platform: "IOS", appVersion: "2.14.20", appBuildVersion: "44", status: "FINISHED" }],
    }),
  "nightly staging build, held back": () =>
    easStagingAutoMessage({
      ...storeBuild,
      jobStatus: "success",
      result: {
        outcome: "over-cap",
        message:
          "main's iOS fingerprint 2385bd5 differs from 2.13.72 (build 43), 9f1c2e4, but 12 iOS builds have run since 2026-11-01, at the nightly cap of 12. Run EAS Staging by hand if it can't wait.",
        cap: 12,
        count: { since: "2026-11-01", ios: 12, android: 5, total: 17 },
      },
    }),
  "nightly staging build, cancelled on expo.dev": () =>
    easStagingAutoMessage({
      ...storeBuild,
      jobStatus: "success",
      result: { outcome: "build", message: "", cap: 12, count: { since: "2026-11-01", ios: 7, android: 4, total: 11 } },
      builds: [{ id: "8c9d0e1f", platform: "IOS", appVersion: "2.14.20", appBuildVersion: "44", status: "CANCELED" }],
    }),
  "nightly staging build, failed": () =>
    easStagingAutoMessage({ ...storeBuild, jobStatus: "failure", result: { outcome: "build", message: "", cap: 12, count: null } }),
  "Convex usage, warning": () =>
    usageMessage({ ...usage, warnings: ["database bandwidth projected over the plan"], projectedBandwidth: 1.2 * 1024 ** 3 }),
  "Convex usage, weekly": () => usageMessage({ ...usage, warnings: [] }),
  "warehouse checks, problems": () =>
    warehouseMessage({
      dataset: "convex_production",
      runUrl: RUN,
      problems: [
        { table: "attendance", text: "table attendance fell from 5120 to 2004 rows" },
        { table: "requests", text: "table requests has no rows" },
        { text: "report view attendance_by_week is missing from convex_warehouse" },
        { table: "rosterSlots", text: "table rosterSlots was in the last run's snapshot and is gone" },
      ],
      notes: [{ table: "appErrors", text: "table appErrors fell from 151 to 43 rows (allowed: cleared or pruned)" }],
    }),
  "warehouse checks, allowed changes only": () =>
    warehouseMessage({
      dataset: "convex_production",
      runUrl: RUN,
      problems: [],
      notes: [{ table: "appErrors", text: "table appErrors fell from 151 to 43 rows (allowed: cleared or pruned)" }],
    }),
};

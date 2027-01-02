#!/usr/bin/env node
// Posts a workflow's result to Google Chat (GOOGLE_CHAT_WEBHOOK_URL), with the
// cards in scripts/lib/chatCards.mjs. --dry-run prints the message instead.
//
//   chat-notify.mjs release <version> <prs.json>   pr-merged-chat.sh
//   chat-notify.mjs convex-deploy                  convex-deploy.yml
//   chat-notify.mjs eas-production                 eas-production.yml
//   chat-notify.mjs eas-staging-auto               eas-staging-auto.yml
//   chat-notify.mjs samples                        print one of each post
import { existsSync, readFileSync } from "node:fs";
import { brokenScreens, failedChecks } from "./lib/mainFailures.mjs";
import { postToChat } from "./lib/chatCards.mjs";
import { convexDeployMessage, easProductionMessage, easStagingAutoMessage, mainChecksMessage, mainSweepMessage, releaseMessage, webReleaseMessage } from "./lib/chatMessages.mjs";
import { SAMPLES } from "./lib/chatSamples.mjs";

const args = process.argv.slice(2).filter((arg) => arg !== "--dry-run");
const dryRun = process.argv.includes("--dry-run");
const env = process.env;
const expo = () => JSON.parse(readFileSync("app.json", "utf8")).expo;
const readJson = (path, fallback) => {
  try {
    return path && existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : fallback;
  } catch {
    return fallback;
  }
};

// prs.json: [{ pr: <GitHub pull request>, sha, commitUrl }]
const release = ([version, prsFile]) => {
  const prs = readJson(prsFile, []).map(({ pr, sha, commitUrl }) => ({
    number: pr.number,
    title: pr.title,
    url: pr.html_url,
    author: pr.user?.login ?? "?",
    mergedBy: pr.merged_by?.login,
    sha,
    commitUrl,
  }));
  if (prs.length === 0) return null;
  return {
    post: releaseMessage({ version, prs, actionsUrl: env.ACTIONS_URL, changelogUrl: env.CHANGELOG_URL }),
    what: `the release of ${version}`,
  };
};

const convexDeploy = () => ({
  post: convexDeployMessage({
    version: expo().version,
    outcome: env.DEPLOY_OUTCOME,
    sha: env.DEPLOYED_SHA,
    commitUrl: env.COMMIT_URL,
    runUrl: env.RUN_URL,
    heldUpdate: env.HELD_UPDATE === "true",
  }),
  what: "the prod Convex deploy",
});

// STEPS is the job's steps context; the first failed one with an id names
// what broke.
const parseSteps = (value) => {
  try {
    return JSON.parse(value || "{}");
  } catch {
    return {};
  }
};

const failedStep = (steps) =>
  Object.entries(steps ?? {}).find(([, step]) => step?.outcome === "failure")?.[0] ?? "setup";

const easProduction = () => {
  const { version, owner, slug } = expo();
  const builds = readJson(env.BUILDS_FILE, []);
  return {
    post: easProductionMessage({
      version,
      jobStatus: env.JOB_STATUS || "failure",
      built: env.EAS_PLATFORM || "none",
      updated: env.UPDATE_PLATFORM || "none",
      builds: Array.isArray(builds) ? builds : [],
      failedStep: failedStep(parseSteps(env.STEPS)),
      actor: env.ACTOR,
      ref: env.REF_NAME,
      sha: env.GITHUB_SHA,
      commitUrl: env.COMMIT_URL,
      runUrl: env.RUN_URL,
      buildsUrl: `https://expo.dev/accounts/${owner}/projects/${slug}/builds`,
    }),
    what: "the EAS Production result",
  };
};

const easStagingAuto = () => {
  const { version, owner, slug } = expo();
  const builds = readJson(env.BUILDS_FILE, []);
  return {
    post: easStagingAutoMessage({
      version,
      jobStatus: env.JOB_STATUS || "failure",
      result: readJson(env.RESULT_FILE, null),
      builds: Array.isArray(builds) ? builds : [],
      sha: env.GITHUB_SHA,
      commitUrl: env.COMMIT_URL,
      runUrl: env.RUN_URL,
      buildsUrl: `https://expo.dev/accounts/${owner}/projects/${slug}/builds`,
    }),
    what: "the nightly staging build",
  };
};

const mainSweep = ([dir = "sweep-shards"]) => ({
  post: mainSweepMessage({ failures: brokenScreens(dir), sha: env.GITHUB_SHA, commitUrl: env.COMMIT_URL, runUrl: env.RUN_URL }),
  what: "main's failed screen check",
});

const webRelease = () => ({
  post: webReleaseMessage({ sha: env.WEB_SHA, commitUrl: env.COMMIT_URL, runUrl: env.RUN_URL }),
  what: "the website's failed deploy",
});

const mainChecks = ([file = "verify-report/report.json"]) => ({
  post: mainChecksMessage({ failures: failedChecks(readJson(file, null)), sha: env.GITHUB_SHA, commitUrl: env.COMMIT_URL, runUrl: env.RUN_URL }),
  what: "main's failed web checks",
});

const run = async () => {
  const [kind, ...rest] = args;
  if (kind === "samples") {
    for (const [name, build] of Object.entries(SAMPLES)) {
      console.log(`--- ${name}`);
      await postToChat({ post: build(), dryRun: true });
    }
    return;
  }
  const kinds = { release, "convex-deploy": convexDeploy, "eas-production": easProduction, "eas-staging-auto": easStagingAuto, "main-sweep": mainSweep, "main-checks": mainChecks, "web-release": webRelease };
  if (!kinds[kind]) throw new Error(`Usage: chat-notify.mjs ${Object.keys(kinds).join("|")}|samples [--dry-run]`);
  const job = kinds[kind](rest);
  if (!job) {
    console.log("Nothing to post.");
    return;
  }
  await postToChat({ ...job, dryRun });
};

run().catch((error) => {
  console.log(`::warning::Couldn't build the Google Chat message: ${error instanceof Error ? error.message : String(error)}`);
});

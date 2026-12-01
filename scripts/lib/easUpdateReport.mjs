import { chatCard, link, releaseThreadKey, text } from "./chatCards.mjs";
import { buildFingerprint, platformName } from "./easFingerprintGate.mjs";

const PLATFORM_ORDER = ["ios", "android"];

const RESULTS = {
  match: "Reaches the store build",
  mismatch: "Reaches no store build",
  "no-build": "No finished store build to compare with",
};

export const publishedUpdates = (output) => {
  const text = (output ?? "").trim();
  if (!text) return [];
  const start = text.indexOf("[");
  const parsed = JSON.parse(start > 0 ? text.slice(start) : text);
  if (!Array.isArray(parsed)) throw new Error("eas update --json printed something other than a list of updates.");
  return parsed
    .filter((update) => typeof update?.platform === "string" && typeof update?.runtimeVersion === "string")
    .sort((a, b) => PLATFORM_ORDER.indexOf(a.platform) - PLATFORM_ORDER.indexOf(b.platform));
};

const buildLabel = (build) => `${build.appVersion ?? "?"} (build ${build.appBuildVersion ?? "?"})`;

export const checkUpdate = (update, lastBuild) => {
  const buildRuntime = lastBuild ? buildFingerprint(lastBuild) : null;
  let result;
  if (!buildRuntime) result = "no-build";
  else if (buildRuntime === update.runtimeVersion) result = "match";
  else result = "mismatch";
  return {
    platform: update.platform,
    runtime: update.runtimeVersion,
    group: update.group ?? null,
    buildLabel: lastBuild ? buildLabel(lastBuild) : null,
    buildRuntime,
    result,
  };
};

// The platforms whose older production build (a runtime in
// LEGACY_RUNTIME_VERSIONS with a store build, `hasBuild(platform, runtime)`)
// hasn't been sent this update. A listed runtime that is the one this update
// was just published for is main's own, not an older build: the older-build
// workflow skips it as current, so it must not hold anything here.
export const olderBuildsWaiting = ({ checks, runtimes, hasBuild }) =>
  checks
    .filter((check) => runtimes.some((runtime) => runtime !== check.runtime && hasBuild(check.platform, runtime)))
    .map((check) => check.platform);

export const stranded = (checks) => checks.filter((check) => check.result !== "match");

const PRODUCTION_DEPLOY_KEY_PREFIX = "prod:";

// waiting: platforms with an older production store build (named in
// LEGACY_RUNTIME_VERSIONS) that hasn't been sent this update yet. Raising the
// latest over-the-air version there would point those phones at a version
// they can't get over the air, so their "Update" button would open a store
// that has nothing newer. The older-build publish raises it once it has gone
// out (scripts/eas-update-legacy.mjs).
export const recommendationPlan = ({ checks, published, deployKey, waiting = [] }) => {
  if (!published) return [];
  const production = (deployKey ?? "").startsWith(PRODUCTION_DEPLOY_KEY_PREFIX);
  return checks.map((check) => ({
    platform: check.platform,
    action:
      check.result !== "match"
        ? "stranded"
        : waiting.includes(check.platform)
          ? "older-build"
          : production
            ? "raise"
            : "no-key",
  }));
};

export const raisedOutcome = (platform, output) => {
  const text = (output ?? "").trim();
  const start = text.indexOf("{");
  const result = JSON.parse(start > 0 ? text.slice(start) : text);
  if (typeof result?.raised !== "boolean" || typeof result?.latestOta !== "string") {
    throw new Error("appInstalls:raiseLatestOta returned something other than a latest over-the-air version.");
  }
  return {
    platform,
    action: result.raised ? "raised" : "kept",
    previous: typeof result.previous === "string" ? result.previous : null,
    latestOta: result.latestOta,
  };
};

export const recommendationFailed = (outcomes) => outcomes.filter((outcome) => outcome.action === "failed");

const recommendationText = (version, outcome) => {
  switch (outcome.action) {
    case "raised":
      return outcome.previous ? `raised from ${outcome.previous} to ${outcome.latestOta}` : `set to ${outcome.latestOta}`;
    case "kept":
      return `stays ${outcome.latestOta}, already at or past ${version}`;
    case "stranded":
      return "not changed, because this update reaches no store build";
    case "dry-run":
      return `would be raised to ${version} (dry run, not changed)`;
    case "older-build":
      return "not changed yet: phones on the older build get it once this update is published for them too";
    case "no-key":
      return "not changed, because the workflow has no production Convex deploy key";
    default:
      return `not changed: ${outcome.error ?? "appInstalls:raiseLatestOta failed"}`;
  }
};

const shortHash = (hash) => (hash ? `\`${hash.slice(0, 7)}\`` : "none");

// olderBuild: the runtime of an older store build this update was published
// for as well (scripts/eas-update-legacy.mjs), or null for main's own.
const olderPhones = (olderBuild) => (olderBuild ? ` on the older build (runtime ${olderBuild.slice(0, 7)})` : "");

const headline = (version, checks, olderBuild = null) => {
  if (checks.length === 0) return `The SHED ${version} over-the-air update${olderBuild ? ` for the older build (runtime ${olderBuild.slice(0, 7)})` : ""} failed to publish`;
  const missing = stranded(checks);
  if (missing.length === 0) return `The SHED ${version} is on its way to phones${olderPhones(olderBuild)}`;
  const names = missing.map((check) => platformName(check.platform)).join(" and ");
  return `The SHED ${version} over the air reaches no ${names} store build${olderPhones(olderBuild)}`;
};

const APPLY_NOTE =
  "Phones download it the next time the app opens and switch to it on the launch after that, or when someone comes back to the app after 10 minutes away.";

const strandedNote = (checks) =>
  `${stranded(checks)
    .map((check) => platformName(check.platform))
    .join(" and ")} phones won't get this update: its runtime isn't the newest store build's, so native code (or a fingerprint input such as \`.gitignore\` or \`package.json\` scripts) changed since that build. Start **EAS Production** to build and submit, or revert the change that moved the fingerprint.`;

export const dashboardLink = ({ owner, slug }, group) =>
  `https://expo.dev/accounts/${owner}/projects/${slug}/updates/${group}`;

const recommendationLines = (version, recommendations) =>
  recommendations.map((outcome) => `${platformName(outcome.platform)} ${recommendationText(version, outcome)}`);

export const summaryMarkdown = ({ version, channel, commit, project, checks, recommendations = [], olderBuild = null }) => {
  const lines = [`### Over the air: ${headline(version, checks, olderBuild)}`, ""];
  if (checks.length === 0) {
    lines.push(`Nothing was published to the ${channel} channel for \`${commit.slice(0, 7)}\`; the publish step's log says why.`);
    return lines.join("\n");
  }
  lines.push(
    `Channel \`${channel}\`, commit \`${commit.slice(0, 7)}\`.`,
    "",
    "| Platform | Update runtime | Newest finished store build | Result | Update |",
    "| --- | --- | --- | --- | --- |",
    ...checks.map(
      (check) =>
        `| ${platformName(check.platform)} | ${shortHash(check.runtime)} | ${
          check.buildLabel ? `${check.buildLabel}, ${shortHash(check.buildRuntime)}` : "none"
        } | ${RESULTS[check.result]} | ${check.group ? `[${check.group.slice(0, 8)}](${dashboardLink(project, check.group)})` : "?"} |`
    ),
    ""
  );
  lines.push(stranded(checks).length > 0 ? strandedNote(checks) : APPLY_NOTE);
  if (recommendations.length > 0) {
    lines.push(
      "",
      "**Latest over-the-air version** (phones below it fetch it and restart; the store prompt follows the recommended version set by hand):",
      "",
      ...recommendationLines(version, recommendations).map((line) => `- ${line}`)
    );
  }
  return lines.join("\n");
};

const OTA_RESULTS = {
  match: (check) => `Reaches store build ${check.buildLabel}`,
  mismatch: (check) => `Reaches no store build (newest is ${check.buildLabel}, runtime ${check.buildRuntime.slice(0, 7)})`,
  "no-build": () => "No finished store build to compare with",
};

const STRANDED_NOTE =
  "Start EAS Production to build and submit, or revert the change that moved the fingerprint (native code, .gitignore or package.json scripts).";

export const chatMessage = ({ version, channel, commit, commitUrl, runUrl, project, checks, recommendations = [], olderBuild = null }) => {
  const missing = stranded(checks);
  const unraised = recommendationFailed(recommendations);
  const names = missing.map((check) => platformName(check.platform)).join(" and ");
  const [status, label, detail] =
    checks.length === 0
      ? ["failure", "Over-the-air update failed", `nothing was published to the ${channel} channel`]
      : unraised.length > 0
        ? ["failure", "Published, latest over-the-air version not raised", "phones on older versions won't restart into it"]
        : missing.length > 0
          ? ["warning", `Reaches no ${names} store build`, `${names} phones won't get this update`]
          : ["success", `Published to phones${olderPhones(olderBuild)}`, `${channel} channel`];
  return chatCard({
    id: olderBuild ? "eas-update-older-build" : "eas-update",
    version,
    subtitle: olderBuild ? "Over the air to the older build (EAS Update)" : "Over the air (EAS Update)",
    status,
    label,
    detail,
    facts: [
      ...checks.map((check) => {
        const outcome = recommendations.find((step) => step.platform === check.platform);
        return {
          label: platformName(check.platform),
          value: text(OTA_RESULTS[check.result](check)),
          bottom: `runtime ${check.runtime.slice(0, 7)}${outcome ? ` · latest over the air ${recommendationText(version, outcome)}` : ""}`,
          url: check.group ? dashboardLink(project, check.group) : undefined,
        };
      }),
      // A success replies under the release card, which already names the commit.
      status === "success" ? null : { label: "Commit", value: link(commitUrl, commit.slice(0, 7)) },
    ],
    note: missing.length > 0 ? STRANDED_NOTE : checks.length === 0 ? "Open the run for the publish step's error." : undefined,
    buttons: [
      { text: "Open run", url: runUrl },
      ...checks
        .filter((check) => check.group)
        .map((check) => ({ text: `${platformName(check.platform)} update`, url: dashboardLink(project, check.group) })),
    ],
    fallback: `${label}${detail ? `: ${detail}` : ""}`,
    thread: releaseThreadKey(version),
  });
};

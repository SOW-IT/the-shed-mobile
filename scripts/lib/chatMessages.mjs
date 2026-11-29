// What each workflow posts to Google Chat, built with chatCards.mjs. The EAS
// Update report's card is in easUpdateReport.mjs, next to its checks.
import { chatCard, link, releaseThreadKey, shortSha, text } from "./chatCards.mjs";

const PLATFORM_NAMES = { IOS: "iOS", ANDROID: "Android", ios: "iOS", android: "Android" };
const platformName = (platform) => PLATFORM_NAMES[platform] ?? platform;

const commitFact = (sha, url) => (sha ? { label: "Commit", value: link(url, shortSha(sha)) } : null);

// prs: [{ number, title, url, author, mergedBy, sha, commitUrl }], from
// pr-merged-chat.sh. Starts the release's thread.
export const releaseMessage = ({ version, prs, actionsUrl, changelogUrl }) => {
  const [only] = prs;
  const single = prs.length === 1;
  return chatCard({
    id: "release",
    version,
    subtitle: single ? `Released #${only.number} ${only.title}` : `Released ${prs.length} pull requests`,
    status: "success",
    label: "Released",
    detail: "web and backend deploy now, phones get it over the air next",
    facts: single
      ? [
          { label: "Pull request", value: `${link(only.url, `#${only.number}`)} ${text(only.title)}` },
          { label: "Author", value: text(only.author), bottom: only.mergedBy && only.mergedBy !== only.author ? `merged by ${only.mergedBy}` : undefined },
          commitFact(only.sha, only.commitUrl),
        ]
      : [],
    list: single
      ? undefined
      : {
          label: "Pull requests",
          items: prs.map((pr) => ({
            label: `#${pr.number} by ${pr.author}`,
            value: text(pr.title),
            url: pr.url,
          })),
        },
    note: "Deploy results follow in this thread.",
    buttons: [
      ...(single ? [{ text: "Open PR", url: only.url }] : []),
      { text: "Changelog", url: changelogUrl },
      { text: "Deploys", url: actionsUrl },
    ],
    fallback: single ? `released: #${only.number} ${only.title}` : `released: ${prs.map((pr) => `#${pr.number}`).join(", ")}`,
    thread: releaseThreadKey(version),
  });
};

// outcome: the Deploy to Convex step's outcome (success, failure, cancelled,
// skipped when an earlier step failed).
export const convexDeployMessage = ({ version, outcome, sha, commitUrl, runUrl }) => {
  const status = outcome === "success" ? "success" : outcome === "cancelled" ? "info" : "failure";
  return chatCard({
    id: "convex-deploy",
    version,
    subtitle: "Prod backend (Convex)",
    status,
    label: { success: "Prod backend deployed", info: "Prod backend deploy cancelled", failure: "Prod backend deploy failed" }[status],
    detail:
      status === "failure"
        ? outcome === "failure"
          ? "npx convex deploy failed, so phones may call functions prod doesn't have"
          : "a step before npx convex deploy failed, so nothing was deployed"
        : undefined,
    // A success replies under the release card, which already names the commit.
    facts: [status === "success" ? null : commitFact(sha, commitUrl)],
    buttons: [{ text: "Open run", url: runUrl }],
    thread: releaseThreadKey(version),
  });
};

const EAS_STEPS = {
  fingerprint: "Checking native code against the last store build",
  ota: "Publishing over the air",
  build: "Building and submitting to the stores",
};

// builds: eas build --json output. failedStep: the id of the first failed
// step in EAS_STEPS, or "setup" for one before them.
export const easProductionMessage = ({
  version,
  jobStatus,
  built,
  updated,
  builds = [],
  failedStep,
  actor,
  ref,
  sha,
  commitUrl,
  runUrl,
  buildsUrl,
}) => {
  const ok = jobStatus === "success";
  const status = ok ? "success" : jobStatus === "cancelled" ? "info" : "failure";
  const isBuilt = built && built !== "none";
  const isUpdated = updated && updated !== "none";
  const shipped =
    isBuilt && isUpdated
      ? "Sent to the stores and published over the air"
      : isBuilt
        ? "Built and sent to the stores"
        : isUpdated
          ? "Published over the air"
          : "Nothing to build";
  const label = ok ? shipped : status === "info" ? "Store build cancelled" : "Store build failed";
  const detail = ok
    ? isBuilt || isUpdated
      ? undefined
      : "no native changes since the last store build"
    : status === "info"
      ? undefined
      : `${EAS_STEPS[failedStep] ?? "Setting up"} failed`;
  return chatCard({
    id: "eas-production",
    version,
    subtitle: "Store build (EAS Production)",
    status,
    label,
    detail,
    facts: [
      ...builds.map((build) => ({
        label: platformName(build.platform),
        value: text(`${build.appVersion ?? version} (build ${build.appBuildVersion ?? "?"}), ${(build.status ?? "unknown").toLowerCase()}`),
        url: build.id ? `${buildsUrl}/${build.id}` : undefined,
      })),
      isUpdated ? { label: "Over the air", value: text(updated === "all" ? "iOS and Android" : platformName(updated)) } : null,
      { label: "Started by", value: text(actor), bottom: ref && ref !== "main" ? `from ${ref}` : undefined },
      commitFact(sha, commitUrl),
    ],
    buttons: [
      { text: "Open run", url: runUrl },
      ...builds.filter((build) => build.id).map((build) => ({ text: `${platformName(build.platform)} build`, url: `${buildsUrl}/${build.id}` })),
    ],
    thread: releaseThreadKey(version),
  });
};

const gb = (bytes) => (bytes / 1024 ** 3).toFixed(2);

// From convex-usage-alert.mjs: bandwidth by deployment, prod file storage.
export const usageMessage = ({
  period,
  bandwidth,
  bandwidthTotal,
  projectedBandwidth,
  planBandwidthGb,
  storage,
  planStorageGb,
  warnings,
  usageUrl,
}) =>
  chatCard({
    id: "convex-usage",
    subtitle: "Convex usage",
    status: warnings.length > 0 ? "warning" : "info",
    label: warnings.length > 0 ? "Usage warning" : "Usage this period",
    detail: warnings.length > 0 ? warnings.join("; ") : `day ${period.day} of ${period.days}`,
    facts: [
      {
        label: "Database bandwidth",
        value: text(`${gb(bandwidthTotal)} of ${planBandwidthGb} GB, on track for ${gb(projectedBandwidth)} GB`),
        bottom: [...bandwidth.entries()].map(([deployment, bytes]) => `${deployment} ${gb(bytes)}`).join(", ") || undefined,
      },
      {
        label: "Prod files",
        value: text(
          storage === null
            ? "not measured (no CONVEX_DEPLOY_KEY)"
            : `${storage.truncated ? "at least " : ""}${gb(storage.bytes)} GB in ${storage.files} files`
        ),
        bottom: storage === null ? undefined : `of the team's ${planStorageGb} GB, which also counts dev and backups`,
      },
      { label: "Billing period", value: text(`${period.start} to ${period.end}`) },
    ],
    buttons: [{ text: "Convex dashboard", url: usageUrl }],
  });

export const warehouseMessage = ({ problems, dataset, runUrl }) =>
  chatCard({
    id: "warehouse-checks",
    subtitle: "Backup and BigQuery checks",
    status: "failure",
    label: "Warehouse checks failed",
    detail: `${problems.length} ${problems.length === 1 ? "problem" : "problems"} in ${dataset}`,
    list: { label: "Problems", items: problems.map((problem) => text(problem)) },
    buttons: [{ text: "Open run", url: runUrl }],
  });

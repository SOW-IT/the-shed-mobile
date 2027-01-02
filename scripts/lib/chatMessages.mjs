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
// heldUpdate: the release chain (eas-update.yml) publishes the update only
// after this deploy succeeds, so a failure there means phones didn't get it.
// It also reports here when it never deployed, because the commit's `ci` job
// failed (tests-failed), never answered (tests-unknown), or held dev back and
// dev hasn't been rerun (tests-held). It says what this run did, not what prod
// runs: an earlier run with skip_checks may have released the same commit.
export const convexDeployMessage = ({ version, outcome, sha, commitUrl, runUrl, heldUpdate = false }) => {
  const status = outcome === "success" ? "success" : outcome === "cancelled" ? "info" : "failure";
  const tests = { "tests-failed": "main's checks (lint, typecheck or unit tests) failed", "tests-unknown": "main's checks never finished", "tests-held": "dev was held back for main's checks and hasn't been rerun" }[outcome];
  return chatCard({
    id: "convex-deploy",
    version,
    subtitle: "Prod backend (Convex)",
    status,
    label: tests ? "Release held back" : { success: "Prod backend deployed", info: "Prod backend deploy cancelled", failure: "Prod backend deploy failed" }[status],
    detail:
      tests
        ? `${tests}, so this run released nothing to prod or phones`
        : status === "failure"
        ? heldUpdate
          ? `${outcome === "failure" ? "npx convex deploy failed" : "a step before npx convex deploy failed"}, so the over-the-air update was held back: this release is not on phones, which stay on the last one`
          : outcome === "failure"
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

// From eas-staging-auto.yml, when the nightly check found main's iOS native
// code changed since the last staging build. result: what
// eas-staging-auto.mjs decided (outcome, message, count, cap, dryRun).
// builds: eas build --json output, when it built.
export const easStagingAutoMessage = ({ version, jobStatus, result, builds = [], sha, commitUrl, runUrl, buildsUrl }) => {
  const outcome = result?.outcome;
  // eas build can exit 0 for a build cancelled on expo.dev, so a job that
  // succeeded only counts as built when every build it returned FINISHED.
  const buildStatuses = builds.map((build) => String(build?.status ?? "").toUpperCase());
  const cancelled = buildStatuses.some((status) => status === "CANCELED" || status === "PENDING_CANCEL");
  const built = buildStatuses.length > 0 && buildStatuses.every((status) => status === "FINISHED");
  const ok = jobStatus === "success" && (outcome !== "build" || built);
  const status = !ok
    ? jobStatus === "cancelled" || cancelled
      ? "info"
      : "failure"
    : outcome === "build"
      ? "success"
      : outcome === "dry-run"
        ? "info"
        : "warning";
  const label = !ok
    ? status === "info"
      ? "Staging build cancelled"
      : "Staging build failed"
    : {
        build: "Staging iOS built and sent to TestFlight",
        "dry-run": "Dry run: staging iOS would build",
        "over-cap": "Staging iOS needs a build, held back",
        "count-incomplete": "Staging iOS needs a build, held back",
      }[outcome] ?? "Staging iOS not built";
  const count = result?.count;
  return chatCard({
    id: "eas-staging-auto",
    version,
    subtitle: "Nightly staging build (EAS Staging, iOS)",
    status,
    label,
    detail: !ok
      ? status === "info"
        ? undefined
        : outcome === "build"
          ? jobStatus !== "success"
            ? "eas build or its submission failed, so the staging app still can't take main over the air"
            : buildStatuses.length > 0
              ? `the build ended ${buildStatuses.join(", ").toLowerCase().replace(/_/g, " ")}, so the staging app still can't take main over the air`
              : "eas build returned no build record, so whether it reached TestFlight is unknown: check expo.dev"
          : "the fingerprint check or the build count failed before anything was built"
      : outcome === "build"
        ? "native code changed, so over-the-air updates couldn't reach the old build"
        : result?.message,
    facts: [
      ...builds.map((build) => ({
        label: platformName(build.platform),
        value: text(`${build.appVersion ?? version} (build ${build.appBuildVersion ?? "?"}), ${(build.status ?? "unknown").toLowerCase()}`),
        url: build.id ? `${buildsUrl}/${build.id}` : undefined,
      })),
      count ? { label: "iOS builds this month", value: text(`${count.ios} of the nightly cap ${result.cap}`), bottom: `since ${count.since}, ${count.total} in all` } : null,
      commitFact(sha, commitUrl),
    ],
    buttons: [
      { text: "Open run", url: runUrl },
      ...builds.filter((build) => build.id).map((build) => ({ text: `${platformName(build.platform)} build`, url: `${buildsUrl}/${build.id}` })),
    ],
    thread: version ? releaseThreadKey(version) : undefined,
  });
};

const FIRST_CHARS = 150;
const LISTED_CHARS = 300;

const failureDetail = (failures) => {
  if (failures.length === 0) return "the run's log says why. Releases aren't held back";
  const first = failures[0].length > FIRST_CHARS ? `${failures[0].slice(0, FIRST_CHARS)}…` : failures[0];
  return failures.length > 1 ? `${first}, and ${failures.length - 1} more` : first;
};

const failureList = (failures) => ({ label: "All of them", items: failures.length > 1 ? failures.map((line) => text(line, LISTED_CHARS)) : [] });

export const mainSweepMessage = ({ sha, commitUrl, runUrl, failures = [] }) =>
  chatCard({
    id: "main-sweep",
    subtitle: "Twice-daily screen check of main",
    status: "failure",
    label: "Screen check failed",
    detail: failureDetail(failures),
    facts: [commitFact(sha, commitUrl)],
    list: failureList(failures),
    buttons: [{ text: "Open run", url: runUrl }],
  });

export const webReleaseMessage = ({ sha, commitUrl, runUrl }) =>
  chatCard({
    id: "web-release",
    subtitle: "theshed.sow.org.au",
    status: "failure",
    label: "Website update failed",
    detail: "the run says why, and whether the website changed. The next release tries again, or run Deploy web from main",
    facts: [sha ? commitFact(sha, commitUrl) : null],
    buttons: [{ text: "Open run", url: runUrl }],
  });

export const mainChecksMessage = ({ sha, commitUrl, runUrl, failures = [] }) =>
  chatCard({
    id: "main-checks",
    subtitle: "Twice-daily run of every web check on main",
    status: "failure",
    label: "Web checks failed",
    detail: failureDetail(failures),
    facts: [commitFact(sha, commitUrl)],
    list: failureList(failures),
    buttons: [{ text: "Open run", url: runUrl }],
  });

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

// problems fail the check; notes are changes that are allowed (a log that
// was cleared). Both are [{ table?, text }]. Runs after the backup job, so
// the database export is already in GCS whatever the check finds.
const tableNames = (rows) => [...new Set(rows.map((row) => row.table ?? "report views"))].join(", ");

export const warehouseMessage = ({ problems, notes = [], dataset, runUrl }) => {
  const trouble = problems.length > 0;
  return chatCard({
    id: "warehouse-checks",
    subtitle: "Backup and BigQuery checks",
    status: trouble ? "warning" : "info",
    label: trouble ? "Backup OK, warehouse check needs a look" : "Backup OK",
    detail: trouble ? `check ${tableNames(problems)} in ${dataset}` : `warehouse check passed; ${tableNames(notes)} shrank as allowed`,
    list: trouble
      ? { label: "Needs a look", items: problems.map((problem) => text(problem.text)) }
      : { label: "Allowed changes", items: notes.map((note) => text(note.text)) },
    note: trouble && notes.length > 0 ? `Also changed, as allowed: ${tableNames(notes)}.` : undefined,
    buttons: [{ text: "Open run", url: runUrl }],
  });
};

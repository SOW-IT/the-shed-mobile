// The deploy chain's decisions, kept here so they can be tested:
//   Release version → Convex Deploy (dev) → EAS Update (prod Convex, then the
//   publish) and Deploy web (dev). EAS Update (older builds) starts beside them
//   and waits for the publish.
//
// A workflow_run-triggered run's own head_sha (github.sha) is main's tip when
// it was created, not the commit of the run that triggered it
// (github.event.workflow_run.head_sha). Each merge finishes two Release
// version runs: the merge's, which pushes the `chore(release)` commit, and
// that commit's. Both used to start Convex Deploy (dev). The merge's skipped
// its deploy but still succeeded with main's new tip as its head_sha, so
// everything after it ran a second time for the release commit: two
// over-the-air publishes, two prod deploys, and both posted to Google Chat.

// Mirrors the deploy job's `if` in convex-deploy-dev.yml: only a pushed
// Release version run that succeeded, for the commit that is still main's
// tip. The merge's own run has been overtaken by its release commit, so it
// starts nothing (the run is skipped, and nothing follows a skipped run).
export const startsChain = ({ event, conclusion, upstreamSha, mainSha }) =>
  event === "push" && conclusion === "success" && upstreamSha === mainSha;

// The run of `step` (e.g. "Publish to the production channel") that already
// did it for `sha`, or null. `runs` are the workflow's runs for that commit
// and `jobsByRun` maps a run id to its jobs (every attempt). This attempt of
// this run never counts, but an earlier attempt of it does (a re-run keeps
// the run id), so re-running a run that published publishes nothing, and
// re-running a failed publish still publishes. A step that failed or was
// skipped never counts, so a run that stood aside for a newer commit never
// stops that commit's own run. Only main's runs count: a run by hand from a
// branch is a preview.
export const earlierDone = ({ runs, jobsByRun, sha, runId, runAttempt = 1, step, branch = "main" }) => {
  for (const run of runs) {
    if (run.head_sha !== sha || run.head_branch !== branch) continue;
    const current = String(run.id) === String(runId);
    const jobs = (jobsByRun[run.id] ?? []).filter((job) => !current || Number(job.run_attempt ?? 1) < Number(runAttempt));
    const steps = jobs.flatMap((job) => job.steps ?? []);
    if (steps.some((s) => s.name === step && s.conclusion === "success")) return run;
  }
  return null;
};

export const onceSummary = ({ workflow, sha, run }) =>
  `### Already done for ${sha.slice(0, 7)}\n\n` +
  `${workflow} already did this for ${sha.slice(0, 7)} in [run ${run.id}](${run.html_url}), ` +
  "so this run stops here and posts nothing. Run the workflow by hand to do it again.\n";

// Replays Release version runs (`{ upstreamSha, mainSha, event, conclusion }`,
// mainSha being main's tip when the run finished) through the old and new
// rules. Returns, per commit, how many chains each rule started for it. The
// old rule started one for every pushed run: even a skipped dev run started
// EAS Update, for main's tip.
export const replayChains = (releaseRuns) => {
  const counts = new Map();
  const bump = (sha, key) => {
    const row = counts.get(sha) ?? { before: 0, after: 0 };
    row[key] += 1;
    counts.set(sha, row);
  };
  for (const run of releaseRuns) {
    if (run.event !== "push") continue;
    bump(run.mainSha, "before");
    if (startsChain(run)) bump(run.mainSha, "after");
  }
  return counts;
};

// Whether the release of `sha` may reach prod: what the `ci` job (lint, knip,
// typecheck, unit tests) said about that commit on main.
//   passed      its newest attempt succeeded
//   failed      it ended any other way, so prod and phones stay as they are
//   superseded  main has moved on, and the newer commit's own release follows
//   waiting     it hasn't finished, or hasn't started
// `runs` are ci.yml's runs for that commit, newest first, each with its newest
// attempt's jobs. A run that handed over to its release commit (`ci` skipped)
// says nothing about this one.
export const testsVerdict = ({ runs, sha, mainSha }) => {
  if (mainSha !== sha) return "superseded";
  for (const run of runs) {
    if (run.head_sha !== sha || run.head_branch !== "main" || run.event !== "push") continue;
    const ci = run.jobs.find((job) => job.name === "ci");
    if (ci?.conclusion === "success") return "passed";
    if (ci?.conclusion === "skipped") continue;
    if (ci?.conclusion || run.status === "completed") return "failed";
    return "waiting";
  }
  return "waiting";
};

export const WAIT_STEP = "Wait for ci to pass on this commit";
export const HELD_STEP = "Fail when the tests didn't pass";

// Whether a run of Convex Deploy (dev) stopped at its wait for the tests, so
// dev never got the commit. What follows it must not go ahead then, even once
// ci has passed: the dev web app and the staging update would run ahead of
// dev's functions. A deploy that was tried and failed, or had no key, isn't
// this, and holds nothing back. `jobs` are its newest attempt's.
export const heldForTests = (jobs) => {
  const steps = jobs.flatMap((job) => job.steps ?? []);
  const step = (name) => steps.find((s) => s.name === name)?.conclusion;
  return step(HELD_STEP) === "failure" || ["failure", "cancelled", "timed_out"].includes(step(WAIT_STEP));
};

// What the dev run a deploy follows says of it: "held" as above, "waiting"
// while that run is being rerun (its new attempt's steps have no result yet,
// and dev isn't deployed), or null when it doesn't stand in the way.
export const upstreamVerdict = (run, jobs) => (run.status !== "completed" ? "waiting" : heldForTests(jobs) ? "held" : null);

export const updateVerdict = ({ runs, jobsByRun, sha, mainSha, step }) =>
  mainSha !== sha ? "superseded" : earlierDone({ runs, jobsByRun, sha, step }) ? "published" : "waiting";

const gotNoRunner = (job) => job.conclusion === "cancelled" && !job.runner_id && (job.steps ?? []).length === 0;

export const retriesUnstarted = ({ run, jobs, mainSha }) =>
  run.conclusion === "failure" &&
  run.run_attempt === 1 &&
  run.head_sha === mainSha &&
  jobs.some(gotNoRunner) &&
  jobs.every((job) => gotNoRunner(job) || ["success", "skipped"].includes(job.conclusion));

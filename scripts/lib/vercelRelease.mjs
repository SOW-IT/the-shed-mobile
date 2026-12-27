export const PUBLISH_STEP = "Publish to the production channel";

const publishedBy = (jobs) => jobs.some((job) => (job.steps ?? []).some((step) => step.name === PUBLISH_STEP && step.conclusion === "success"));

export const commitForTheWebsite = async ({ runs, jobsOf, upstream }) => {
  if (upstream && !publishedBy(await jobsOf(upstream))) return null;
  for await (const run of runs) if (publishedBy(await jobsOf(run.id))) return run.head_sha;
  throw new Error("No EAS Update run on main published to phones, so there is no release to deploy.");
};

const DONE = new Set(["ERROR", "CANCELED", "BLOCKED"]);

export const releaseRequest = ({ sha, repo, project }) => {
  const [org, name] = repo.split("/");
  return { name: "the-shed-web", project, target: "production", gitSource: { type: "github", org, repo: name, ref: "main", sha } };
};

const DAILY_LIMIT = /per-day|resource is limited/i;

export const refusal = (status, body) => {
  const error = body?.error ?? {};
  if (status === 401 || status === 403) return "VERCEL_TOKEN can't deploy the-shed-web. Give the token access to it, then run Deploy web again.";
  if (DAILY_LIMIT.test(`${error.code} ${error.message}`)) return "Vercel's limit on deployments a day is used up. The next release deploys the website, or run Deploy web again later.";
  return `Vercel answered ${status}: ${error.message ?? "no reason given"}.`;
};

const UNCHANGED = "theshed.sow.org.au stays on the release it had.";

export const deployRelease = async ({ request, call, wait, outOfTime }) => {
  const made = await call("POST", "/v13/deployments", request);
  if (made.status < 200 || made.status > 299) return { ok: false, why: `${refusal(made.status, made.body)} ${UNCHANGED}` };
  const { id, inspectorUrl = id } = made.body;
  while (!outOfTime()) {
    const { status, body } = await call("GET", `/v13/deployments/${id}`);
    if (status === 200 && body.readyState === "READY" && body.aliasAssigned) return { ok: true, id };
    if (status === 200 && DONE.has(body.readyState)) return { ok: false, why: `The website's build ended as ${body.readyState}: ${inspectorUrl}. ${UNCHANGED}` };
    await wait();
  }
  return { ok: false, why: `Vercel took the deployment but didn't say it was live in time. It may still finish: look at ${inspectorUrl} before trying again.` };
};

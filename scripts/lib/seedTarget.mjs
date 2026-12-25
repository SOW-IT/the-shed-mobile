// The seed starts by emptying the backend it runs against, so it only ever
// runs against a throwaway local one. This works out which backend the
// Convex CLI would use, the way the CLI does (1.51,
// cli/lib/deploymentSelection.ts): the --env-file alone when the seed passes
// one (verify's), else the process environment, then .env.local (the CI
// sweep's anonymous local backend), then .env. Where they could be read two
// ways it refuses.

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);

/** `KEY=value`, `KEY: value` and `export KEY=value` lines of a dotenv file, as the CLI's dotenv reads them, without comments or quotes. */
export const parseEnv = (text) =>
  Object.fromEntries(
    (text ?? "")
      .split(/\r\n?|\n/)
      .map((line) => /^\s*(?:export\s+)?([\w.-]+)(?:\s*=|:\s)(.*)$/.exec(line))
      .filter(Boolean)
      .map(([, key, raw]) => [key, raw.split(" #")[0].trim().replace(/^(["'`])(.*)\1$/, "$2")])
  );

const isLocalUrl = (url) => {
  try {
    return LOCAL_HOSTS.has(new URL(url).hostname);
  } catch {
    return false;
  }
};

const DEPLOY_KEYS = ["CONVEX_DEPLOY_KEY", "CONVEX_DEPLOYMENT_TOKEN"];

/**
 * Whether the seed may reset the backend these settings point at.
 * `env` is the process environment, `envFile` the text of the file passed as
 * --env-file (null when none is), `envLocal` and `dotEnv` the text of
 * .env.local and .env (null when there isn't one). A backend named by URL
 * comes with that URL and its admin key, so the seed calls the one this
 * checked.
 */
export const seedTarget = ({ env = {}, envFile = null, envLocal = null, dotEnv = null }) => {
  const sources = envFile === null ? [env, parseEnv(envLocal), parseEnv(dotEnv)] : [parseEnv(envFile)];
  // The first that has the setting, even empty, as the CLI loads them.
  const read = (key) => sources.find((source) => source[key] !== undefined)?.[key] ?? "";
  const deployKey = DEPLOY_KEYS.find((key) => [env, ...sources].some((source) => source[key]));
  if (deployKey) return { local: false, why: `${deployKey} is set, which names a cloud deployment` };
  if (envFile !== null && env.CONVEX_SELF_HOSTED_URL && env.CONVEX_SELF_HOSTED_URL !== read("CONVEX_SELF_HOSTED_URL")) {
    return { local: false, why: "CONVEX_SELF_HOSTED_URL in the environment isn't the one in the env file; unset it" };
  }
  const selfHosted = read("CONVEX_SELF_HOSTED_URL");
  if (selfHosted) {
    return isLocalUrl(selfHosted)
      ? { local: true, why: `the local backend at ${selfHosted}`, url: selfHosted, adminKey: read("CONVEX_SELF_HOSTED_ADMIN_KEY") }
      : { local: false, why: `CONVEX_SELF_HOSTED_URL is ${selfHosted}, not this machine` };
  }
  const deployment = read("CONVEX_DEPLOYMENT");
  if (/^(anonymous|local):|^anonymous-/.test(deployment)) return { local: true, why: `the local deployment ${deployment}` };
  if (deployment) return { local: false, why: `CONVEX_DEPLOYMENT is ${deployment}, a cloud deployment` };
  return { local: false, why: "no local backend is configured (no CONVEX_SELF_HOSTED_URL, no anonymous or local CONVEX_DEPLOYMENT)" };
};

// The seed starts by emptying the backend it runs against, so it only ever
// runs against a throwaway local one. This works out which backend the
// Convex CLI would use, the way the CLI does: the process environment first,
// then the --env-file the seed passes (verify's), then .env.local (the CI
// sweep's anonymous local backend).

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);

/** `KEY=value` lines of a dotenv file, without comments or quotes. */
export const parseEnv = (text) =>
  Object.fromEntries(
    (text ?? "")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#") && line.includes("="))
      .map((line) => {
        const at = line.indexOf("=");
        const value = line.slice(at + 1).split(" #")[0].trim();
        return [line.slice(0, at).trim(), value.replace(/^(["'])(.*)\1$/, "$2")];
      })
  );

const isLocalUrl = (url) => {
  try {
    return LOCAL_HOSTS.has(new URL(url).hostname);
  } catch {
    return false;
  }
};

/**
 * Whether the seed may reset the backend these settings point at.
 * `env` is the process environment, `envFile` the text of the file passed as
 * --env-file (null when none is), `envLocal` the text of .env.local (null
 * when there isn't one). A backend named by URL comes with that URL and its
 * admin key, so the seed calls the one this checked.
 */
export const seedTarget = ({ env = {}, envFile = null, envLocal = null }) => {
  const file = envFile === null ? parseEnv(envLocal) : parseEnv(envFile);
  const read = (key) => env[key] || file[key] || "";
  if (read("CONVEX_DEPLOY_KEY")) return { local: false, why: "CONVEX_DEPLOY_KEY is set, which names a cloud deployment" };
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

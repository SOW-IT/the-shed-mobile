const REQUIRED_CHECKS = [
  { label: "ci", test: (name) => name === "ci" },
  { label: "Web sweep", test: (name) => /^Web sweep\b/.test(name) },
];

export const requiredNotPassed = (checks, required = REQUIRED_CHECKS) =>
  required.filter((r) => !checks.some((c) => r.test(c.name) && c.state === "SUCCESS")).map((r) => r.label);

/**
 * CI's "Verify web (area checks, before and after)" check on the PR's head:
 * the web half of scripts/verify.mjs. main's ruleset doesn't require it, so
 * it's reported separately: when it passed, a web-only verify needn't run on
 * the Mac (docs/verification.md, "Verify web in CI").
 */
export const verifyWebCheck = (checks) => {
  const check = checks.find((c) => /^Verify web\b/.test(c.name));
  if (!check) return null;
  const runId = /\/actions\/runs\/(\d+)/.exec(check.url ?? "")?.[1] ?? null;
  return { state: check.state, url: check.url ?? null, runId };
};

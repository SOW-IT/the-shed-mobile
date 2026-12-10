/** The ci.yml step that prints the commands' output (named in the annotations). */
export const STEP = "Lint, Expo versions, knip and typecheck";

/**
 * The closing lines for scripts/ci-alongside.mjs: one per command, passed or
 * failed with its exit code and time, plus an ::error:: annotation for each
 * failure so it shows on the PR's checks page.
 */
export const summary = (results) => {
  const lines = results.map(({ command, status, seconds }) => `${status === 0 ? "✓" : "✘"} ${command}: ${status === 0 ? "passed" : `failed (exit ${status})`}, ${seconds} s`);
  for (const { command, status } of results) if (status !== 0) lines.push(`::error title=${command}::failed (exit ${status}); its output is in the "${STEP}" step's log.`);
  return { lines, failed: results.some(({ status }) => status !== 0) };
};

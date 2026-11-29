// Runs every check of a platform, even after one fails, so one broken check
// doesn't hide the rest (a failing iOS outfits check once left five World
// checks unrun). runOne(check) resolves to null when the check passes, or to
// why it failed. The result lists what passed; if any failed, it throws one
// error naming each failure.
export const runChecks = async (checks, runOne) => {
  const passed = [];
  const failed = [];
  for (const check of checks) {
    const why = await runOne(check);
    if (why === null) passed.push(check.name);
    else failed.push({ name: check.name, why });
  }
  if (failed.length > 0) {
    const ran = passed.length > 0 ? `checks passed: ${passed.join(", ")}; ` : "";
    throw new Error(`${ran}${failed.length} of ${checks.length} checks failed: ${failed.map(({ name }) => name).join(", ")}\n${failed.map(({ name, why }) => `${name}: ${why}`).join("\n")}`);
  }
  return passed;
};

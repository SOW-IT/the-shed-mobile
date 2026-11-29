/**
 * Whether a push to main is tested by this run, or by the run for the release
 * commit that follows it.
 *
 * Release version (.github/workflows/release-version.yml) pushes a
 * `chore(release): x.y.z` commit about fifteen seconds after each merge. It
 * changes only the version files and the changelog, so testing the merge and
 * then the release tested the same code twice, one run queued behind the
 * other. The merge's run now leaves it to the release commit's, which is the
 * commit that deploys and stays main's tip.
 *
 * `pending` is `node scripts/release-version.mjs pending HEAD`: "true" when
 * HEAD is a merge still waiting for its number. Anything this can't read as a
 * clear "a release commit follows" runs the tests, so a mistake here costs a
 * second run, never a missing one.
 */
export const mainCiGate = ({ event, ref, pending, releaseConfigured }) => {
  if (event !== "push" || ref !== "refs/heads/main") {
    return { run: true, reason: "not a push to main" };
  }
  if (releaseConfigured !== "true") {
    return { run: true, reason: "no release credential is set, so no release commit follows this push" };
  }
  if (pending === "true") {
    return {
      run: false,
      reason: "this merge is waiting for its version; the run for its chore(release) commit tests the same code",
    };
  }
  if (pending === "false") {
    return { run: true, reason: "this commit carries its own version (a release commit, or a merge that set one)" };
  }
  return { run: true, reason: "couldn't tell whether a release commit follows, so this run tests the commit" };
};

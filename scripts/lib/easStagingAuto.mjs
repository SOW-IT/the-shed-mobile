// The nightly staging build (eas-staging-auto.yml): given the fingerprint
// check's decision for iOS on the staging profile, start a store build only
// when main's native code no longer matches the last finished staging build.
// Everything else (over-the-air updates, Android, production) is left to the
// workflows that already own it.

// Reasons from easFingerprintGate.decidePlatform that mean phones on the
// staging build can't take main over the air.
const NATIVE_CHANGED = new Set(["changed", "no-earlier-build", "no-recorded-fingerprint"]);

// Expo's free plan allows 15 iOS builds a month across every profile. The
// nightly build stops a few short, so a production build can still go out.
export const DEFAULT_IOS_BUILD_CAP = 12;

// EAS statuses for a build that hasn't finished yet, as build:list --status
// spells them. eas-staging-auto.mjs asks for each one, so an old build still
// running can't hide behind newer finished ones.
export const IN_FLIGHT_STATUSES = ["new", "in-queue", "in-progress", "pending-cancel"];
const IN_FLIGHT = new Set(IN_FLIGHT_STATUSES.map((status) => status.toUpperCase().replace(/-/g, "_")));

export const inFlightBuilds = (builds) =>
  (Array.isArray(builds) ? builds : []).filter((build) => IN_FLIGHT.has(String(build?.status ?? "").toUpperCase()));

// The first moment of `now`'s calendar month, in UTC. Expo counts by billing
// cycle, which may start on another day, so this is an estimate.
export const monthStart = (now) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

// builds: eas build:list --platform all, newest first. Every build created
// this month counts, cancelled ones too: the CLI's JSON doesn't say whether a
// cancelled build had started (and so used up a build), so it's counted.
export const buildsThisMonth = (builds, now) => {
  const start = monthStart(now).getTime();
  const counted = (Array.isArray(builds) ? builds : []).filter((build) => {
    const created = Date.parse(build?.createdAt ?? "");
    return Number.isFinite(created) && created >= start;
  });
  const platform = (name) => counted.filter((build) => String(build?.platform ?? "").toUpperCase() === name).length;
  return { since: monthStart(now).toISOString().slice(0, 10), ios: platform("IOS"), android: platform("ANDROID"), total: counted.length };
};

// Whether the listing reaches back past the start of the month, so the count
// is complete.
export const reachesMonthStart = (builds, now) => {
  const last = Array.isArray(builds) ? builds.at(-1) : undefined;
  return Boolean(last) && Date.parse(last.createdAt ?? "") < monthStart(now).getTime();
};

const short = (hash) => (hash ? hash.slice(0, 7) : "none");

// decision: the iOS entry of eas-fingerprint-check.mjs's `decisions` output.
// Returns { build, needed, outcome, message }. `needed` says main's native
// code differs from the staging build, whether or not this run builds it.
export const autoDecision = ({ decision, inFlight = [], count, cap = DEFAULT_IOS_BUILD_CAP, dryRun = false, pretendChanged = false, onMain = true }) => {
  if (!decision?.reason) throw new Error("The fingerprint check returned no decision for iOS.");
  const reason = pretendChanged ? "changed" : decision.reason;
  const needed = NATIVE_CHANGED.has(reason);
  const against = decision.lastLabel ? `${decision.lastLabel}, ${short(decision.last)}` : "no finished staging build";
  const main = `main's iOS fingerprint ${short(decision.current)}`;
  const pretend = pretendChanged ? " (pretend_changed: treated as changed)" : "";
  const skip = (outcome, message) => ({ build: false, needed, outcome, message });

  if (!needed) {
    if (reason === "not-submitted") {
      return skip(
        "not-submitted",
        `${main} matches ${against}, but that build has no finished store submission. Not rebuilding every night for it: check the submission on expo.dev, or run EAS Staging by hand.`
      );
    }
    return skip("match", `${main} matches ${against}, so the staging app takes main over the air. Nothing to build.`);
  }
  if (inFlight.length > 0) {
    return skip("in-flight", `${main} differs from ${against}, but a staging iOS build is already ${inFlight[0].status.toLowerCase().replace(/_/g, " ")}. Not starting another.`);
  }
  if (count && count.complete === false) {
    return skip(
      "count-incomplete",
      `${main} differs from ${against}, but the EAS build listing stopped before ${count.since}, so this month's iOS build count (at least ${count.ios}) is unknown. Not building blind: run EAS Staging by hand.`
    );
  }
  if (count && count.ios >= cap) {
    return skip(
      "over-cap",
      `${main} differs from ${against}, but ${count.ios} iOS builds have run since ${count.since}, at the nightly cap of ${cap}. Run EAS Staging by hand if it can't wait.`
    );
  }
  const would = `${main} differs from ${against}${pretend}`;
  if (dryRun || !onMain) {
    return skip("dry-run", `${would}. Dry run${onMain ? "" : " (not on main)"}: would build and submit staging iOS.`);
  }
  return { build: true, needed, outcome: "build", message: `${would}. Building and submitting staging iOS.` };
};

export const summaryMarkdown = ({ result, count, cap }) =>
  [
    "### Nightly staging build (iOS)",
    "",
    result.message,
    "",
    count
      ? `EAS builds since ${count.since}: ${count.ios} iOS (nightly cap ${cap}), ${count.android} Android, ${count.total} in all${count.complete === false ? " (at least: the listing stopped before the start of the month)" : ""}.`
      : "EAS build count unavailable.",
  ].join("\n");

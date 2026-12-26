// The files a commit changes against a base, for CI's plan scripts
// (scripts/sweep-plan.mjs, scripts/verify-ci.mjs). Node built-ins only, so a
// plan job runs before `npm ci`.
import { execFileSync } from "node:child_process";
import { SCHEMA_FILE, schemaReach } from "./schemaDiff.mjs";
import { SEED_FILE, seedChangeBetween } from "./seedDiff.mjs";
import { classify, deletedUnmapped, isVersionOnlyDiff, VERSION_FILES } from "./verifyPlan.mjs";

const git = (...args) =>
  execFileSync("git", ["-c", "core.quotepath=false", ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();

const tryGit = (...args) => {
  try {
    return git(...args);
  } catch {
    return null;
  }
};

/** The commit to diff against: the merge base with `ref`, or `ref` itself; null when neither resolves. */
export const resolveDiffBase = (ref) => {
  const merged = tryGit("merge-base", ref, "HEAD");
  if (merged) return merged;
  return tryGit("rev-parse", "--verify", `${ref}^{commit}`);
};

/**
 * Same deleted-file rule as scripts/verify.mjs: a deleted file whose map
 * rule went with it is omitted (its callers decide the tier), unless it is
 * Convex's: `map` is returned with that one as core. --no-renames
 * keeps both the old and new paths so cross-area moves check both areas.
 * `bumped` are the version files that changed in their `"version"` line only.
 */
export const changedAgainst = (diffBase, map) => {
  const allDeleted = git("diff", "--name-only", "--no-renames", "--diff-filter=D", diffBase, "HEAD").split("\n").filter(Boolean);
  const { left: deleted, convex } = deletedUnmapped(allDeleted, map);
  const deletedCoreConvex = allDeleted.filter((file) => file.startsWith("convex/") && classify(file, map).kind === "core");
  const unique = [
    ...new Set(
      git("diff", "--name-only", "--no-renames", diffBase, "HEAD")
        .split("\n")
        .filter((file) => file && !deleted.includes(file)),
    ),
  ];
  const bumped = unique.filter(
    (file) => VERSION_FILES.includes(file) && isVersionOnlyDiff(git("diff", "-U0", diffBase, "HEAD", "--", file)),
  );
  return { files: unique.filter((file) => !bumped.includes(file)), bumped, map: { ...map, core: [...map.core, ...convex], everyCheck: [...convex, ...deletedCoreConvex] } };
};

/** Whether the seed changed against `diffBase` by added people alone (seedDiff.mjs), and says why not when it didn't. */
export const seedGrowth = async (diffBase, files) => {
  if (!files.includes(SEED_FILE)) return { seedOnlyAdds: false, why: null };
  const why = await seedChangeBetween(diffBase);
  return { seedOnlyAdds: why === null, why };
};

/**
 * The diff's files as the plans read them: a schema that only adds is replaced by the files that use the tables it adds
 * to (schemaDiff.mjs), and `note` says so. Any other schema change stays in the list, where the map calls it core.
 * @returns {{ files: string[], note: string | null }}
 */
export const planFiles = (diffBase, files, map, headRef = "HEAD") => {
  if (!files.includes(SCHEMA_FILE)) return { files, note: null };
  const others = files.filter((file) => file !== SCHEMA_FILE);
  const reach = schemaReach(diffBase, { headRef, changed: others, opensScreens: (file) => classify(file, map).kind !== "static" });
  if (reach.why) return { files, note: `${SCHEMA_FILE} runs everything: ${reach.why}` };
  if (reach.tables.length === 0) return { files, note: `${SCHEMA_FILE} runs everything: its text changed and its tables did not` };
  return {
    files: [...new Set([...others, ...reach.files])],
    note: `${SCHEMA_FILE} only adds to ${reach.tables.join(", ")}: planned by the files that use ${reach.tables.length === 1 ? "it" : "them"} (${reach.files.join(", ")})`,
  };
};

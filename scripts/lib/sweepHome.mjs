// Puts the admin's home back as the sweep seeds it (seededHome in
// sweepSeedData.mjs). The home-furniture check does this before each run.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { seededHome } from "./sweepSeedData.mjs";

/** Replaces every home on the backend with the seeded one. Only the seed and the home check write homes. */
export const restoreHome = (owner, { envFile, cwd }) => {
  const dir = mkdtempSync(join(tmpdir(), "sweep-home-"));
  const file = join(dir, "worldHomes.jsonl");
  writeFileSync(file, JSON.stringify(seededHome(owner, Date.now())));
  try {
    execFileSync("npx", ["convex", "import", "--table", "worldHomes", "--replace", "--yes", file, "--env-file", envFile], { cwd, stdio: ["ignore", "ignore", "inherit"] });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

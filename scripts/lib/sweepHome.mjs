// The admin's home as the sweep seeds it: one of each seat (the
// home-furniture check sits on each), with the decorate bucket full. The seed
// writes it, and the check writes it back before each run, so a run starts
// from this room whatever the last one moved or placed (a second chair and a
// sofa 130 px lower once failed every run after the first).
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const DAY = 24 * 60 * 60 * 1000;

export const seededHome = (owner, now) => ({
  owner,
  wallpaper: "plain",
  items: [
    { key: "seedsofa", item: "sofa", x: -1.6, z: -6.2, turn: 0 },
    { key: "seedchair", item: "chair", x: 2.4, z: -4.2, turn: 3 },
    { key: "seedbeanbag", item: "beanbag", x: -2.8, z: -2.6, turn: 1 },
    { key: "seedbed", item: "bed", x: 3, z: -0.4, turn: 0 },
  ],
  bucket: { tokens: 6, at: now - DAY },
});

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

import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "../check-deploy-order.mjs");
const WORKFLOW = join(dirname(fileURLToPath(import.meta.url)), "../../.github/workflows/deploy-order.yml");

let repo;
// The workflow test makes no repo, so it can run on its own (-t) too.
afterEach(() => {
  if (repo) rmSync(repo, { recursive: true, force: true });
  repo = undefined;
});

const git = (...args) =>
  execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", ...args], { cwd: repo, encoding: "utf8" }).trim();
const write = (path, text) => {
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  writeFileSync(join(repo, path), text);
};
const commit = (message) => {
  git("add", "-A");
  git("commit", "-q", "-m", message);
  return git("rev-parse", "HEAD");
};
const check = (base) => spawnSync("node", [SCRIPT, base], { cwd: repo, encoding: "utf8" });

/**
 * A PR opened on main, then a backend-first pair landed on main (the value,
 * then the app using it), then GitHub's checkout of the PR: the PR merged
 * into main as main is now. Returns the commit main was at when it opened.
 */
const prOpenedBeforeAPairLanded = (pr) => {
  repo = mkdtempSync(join(tmpdir(), "deploy-order-"));
  git("init", "-q", "-b", "main");
  write("convex/gameScoreData.ts", 'export const game = v.union(\n  v.literal("hop")\n);\n');
  write("convex/presence.ts", 'export const playing = v.union(\n  v.literal("hop")\n);\n');
  write("src/app/games/[game].tsx", "export default function Game() {}\n");
  const opened = commit("start");
  git("checkout", "-q", "-b", "pr");
  pr();
  commit("the PR");
  git("checkout", "-q", "main");
  write("convex/gameScoreData.ts", 'export const game = v.union(\n  v.literal("hop"),\n  v.literal("slicer")\n);\n');
  commit("backend first: slicer's score value");
  write("src/app/games/[game].tsx", 'export default function Game() {\n  if (game === "slicer") return <SlicerGame />;\n}\n');
  commit("then the app plays Slicer");
  git("checkout", "-q", "--detach", "main");
  git("merge", "-q", "--no-ff", "-m", "Merge pr into main", "pr");
  return opened;
};

describe("check-deploy-order.mjs on GitHub's merge commit", () => {
  it("passes a PR that adds nothing to Convex after main merged a backend-first pair (#672)", () => {
    const opened = prOpenedBeforeAPairLanded(() => write("scripts/tool.mjs", "console.log(1);\n"));
    // Against main as it was when the PR opened, main's own pair reads as the PR's: the false positive.
    const stale = check(opened);
    expect(stale.status).toBe(1);
    expect(stale.stdout).toContain('new value "slicer"');
    // Against main as it is (the merge's first parent): only what the PR adds.
    const now = check("HEAD^1");
    expect(now.stdout).toContain("nothing in HEAD^1...HEAD adds");
    expect(now.status).toBe(0);
  });

  it("still fails a PR that adds a value and uses it itself", () => {
    prOpenedBeforeAPairLanded(() => {
      write("convex/presence.ts", 'export const playing = v.union(\n  v.literal("hop"),\n  v.literal("snakes")\n);\n');
      write("src/components/games/SnakesGame.tsx", 'submit("snakes", score);\n');
    });
    const result = check("HEAD^1");
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('new value "snakes" (convex/presence.ts) is already used by src/components/games/SnakesGame.tsx');
    expect(result.stdout).not.toContain('"slicer"');
  });

  it("is run against the merge's first parent, not the base recorded when the PR opened", () => {
    const workflow = readFileSync(WORKFLOW, "utf8");
    expect(workflow).toContain("node scripts/check-deploy-order.mjs HEAD^1");
    expect(workflow).not.toContain("${{ github.event.pull_request.base.sha }}");
  });
});

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { STEP, summary } from "./ciAlongside.mjs";

const SCRIPT = new URL("../ci-alongside.mjs", import.meta.url).pathname;

describe("summary", () => {
  test("a line per command, and an annotation for each failure", () => {
    const { lines, failed } = summary([
      { command: "npx eslint .", status: 0, seconds: 140 },
      { command: "npx tsc --noEmit", status: 2, seconds: 38 },
    ]);
    expect(failed).toBe(true);
    expect(lines).toEqual([
      "✓ npx eslint .: passed, 140 s",
      "✘ npx tsc --noEmit: failed (exit 2), 38 s",
      `::error title=npx tsc --noEmit::failed (exit 2); its output is in the "${STEP}" step's log.`,
    ]);
  });

  test("all passed", () => {
    expect(summary([{ command: "true", status: 0, seconds: 0 }]).failed).toBe(false);
  });
});

describe("ci-alongside.mjs", () => {
  const run = (dir, ...args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8", env: { ...process.env, CI_ALONGSIDE_DIR: dir } });

  test("start returns at once; wait prints every command's output and fails when one did", () => {
    const dir = mkdtempSync(join(tmpdir(), "ci-alongside-"));
    const started = Date.now();
    const start = run(dir, "start", "sleep 1; echo lint-said-this", "exit 3", "echo types-said-this");
    expect(start.status).toBe(0);
    // The commands take over a second: start didn't wait for them.
    expect(Date.now() - started).toBeLessThan(1000);
    expect(existsSync(join(dir, "results.json"))).toBe(false);

    const wait = run(dir, "wait");
    expect(wait.status).toBe(1);
    // Every command ran, the one after the failure too.
    expect(wait.stdout).toContain("lint-said-this");
    expect(wait.stdout).toContain("types-said-this");
    expect(wait.stdout).toContain("✘ exit 3: failed (exit 3)");
    expect(wait.stdout).toMatch(/::group::✓ sleep 1; echo lint-said-this \(\d+ s\)/);
    const results = JSON.parse(readFileSync(join(dir, "results.json"), "utf8"));
    expect(results.map(({ status }) => status)).toEqual([0, 3, 0]);
  });

  test("what follows -- runs at the same time, and the output keeps the commands' order", () => {
    const dir = mkdtempSync(join(tmpdir(), "ci-alongside-"));
    // The first can only end once the last has run, and the last waits for the one before it.
    run(dir, "start", `until [ -f ${join(dir, "types")} ]; do sleep 0.05; done; echo lint`, "--", "echo knip", `echo types; touch ${join(dir, "types")}`);
    const wait = spawnSync(process.execPath, [SCRIPT, "wait"], { encoding: "utf8", env: { ...process.env, CI_ALONGSIDE_DIR: dir, CI_ALONGSIDE_WAIT_MINUTES: String(5 / 60) } });
    expect(wait.status).toBe(0);
    expect(wait.stdout.match(/^(lint|knip|types)$/gm)).toEqual(["lint", "knip", "types"]);
    expect(JSON.parse(readFileSync(join(dir, "results.json"), "utf8"))).toHaveLength(3);
  }, 10_000);

  test("wait passes when every command passed", () => {
    const dir = mkdtempSync(join(tmpdir(), "ci-alongside-"));
    execFileSync(process.execPath, [SCRIPT, "start", "true", "echo ok"], { env: { ...process.env, CI_ALONGSIDE_DIR: dir } });
    const wait = run(dir, "wait");
    expect(wait.status).toBe(0);
    expect(wait.stdout).toContain("✓ echo ok: passed");
  });

  test("a stalled command: wait still prints what finished, names the stalled one and shows its output so far", () => {
    const dir = mkdtempSync(join(tmpdir(), "ci-alongside-"));
    run(dir, "start", "echo lint-error-here; exit 1", "echo types-so-far; sleep 30");
    const wait = spawnSync(process.execPath, [SCRIPT, "wait"], { encoding: "utf8", env: { ...process.env, CI_ALONGSIDE_DIR: dir, CI_ALONGSIDE_WAIT_MINUTES: String(3 / 60) } });
    expect(wait.status).toBe(1);
    expect(wait.stdout).toContain("lint-error-here");
    expect(wait.stdout).toContain("✘ echo lint-error-here; exit 1: failed (exit 1)");
    expect(wait.stdout).toMatch(/::group::… echo types-so-far; sleep 30 \(still running after \d+ s\)\ntypes-so-far/);
    expect(wait.stdout).toContain("::error title=echo types-so-far; sleep 30::still running");
  }, 10_000);

  test("wait gives up when nothing was started", () => {
    const dir = mkdtempSync(join(tmpdir(), "ci-alongside-"));
    const wait = spawnSync(process.execPath, [SCRIPT, "wait"], { encoding: "utf8", env: { ...process.env, CI_ALONGSIDE_DIR: dir, CI_ALONGSIDE_WAIT_MINUTES: "0" } });
    expect(wait.status).toBe(1);
    expect(wait.stdout).toContain("::error::");
  });
});

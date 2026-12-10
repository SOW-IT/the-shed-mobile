// The Moves card check (plains-class-moves) pins the Archer's rank-1 numbers
// as literal patterns, and the numbers come from shared/plainsJobs.ts. Verify
// web isn't a required check, so a balance PR that leaves the patterns behind
// can merge, and then the check fails on every later PR: #824 changed the
// Archer's basic and merged 25 s after its own Verify web failed on this
// check, which then failed #823 and #804 (twice) until #825 fixed the pattern.
// This runs in `ci`, which is required, so the PR that moves a number fails
// until it moves the pattern too.
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { basicNumbers, jobSkillNumbers } from "../../shared/plainsJobs";

const CHECK = "scripts/verify/checks/plains-class-moves.web.mjs";
const source = readFileSync(new URL("../verify/checks/plains-class-moves.web.mjs", import.meta.url), "utf8");

const pinnedRows = (text) => {
  const block = text.match(/const RANK_ONE = \{\n([\s\S]*?)\n\};/)?.[1] ?? "";
  return block
    .split("\n")
    .map((line) => line.match(/^\s*(\w+): \/(.+)\/,$/))
    .map((match, i) => (match ? { move: match[1], pattern: new RegExp(match[2]) } : { move: `line ${i + 1}`, pattern: null }));
};
const movesOf = (text) => JSON.parse(text.match(/const MOVES = (\[[^\]]*\]);/)?.[1] ?? "[]");
const shownFor = (move) => (move === "basic" ? basicNumbers("archer") : jobSkillNumbers(move, 1));

describe("numbers the Moves card check pins", () => {
  const rows = pinnedRows(source);

  test("every row the check reads has a pattern this test could read", () => {
    expect(movesOf(source).length).toBeGreaterThan(0);
    expect(rows.filter((row) => !row.pattern).map((row) => row.move), `RANK_ONE in ${CHECK} has a line that isn't "<move>: /pattern/,"`).toEqual([]);
    expect(rows.map((row) => row.move)).toEqual(movesOf(source));
  });

  test.each(rows.filter((row) => row.pattern))("$move matches what shared/plainsJobs.ts shows at rank 1", ({ move, pattern }) => {
    const shown = shownFor(move);
    expect(shown.match(pattern)?.[0], `The Archer's ${move} row now reads "${shown}", and RANK_ONE.${move} in ${CHECK} is ${pattern}. Change the pattern in this PR: it has to describe the whole line.`).toBe(shown);
  });

  test("a stale pattern is caught", () => {
    const [stale] = pinnedRows("const RANK_ONE = {\n  basic: /999% damage, 5\\.5 units away, every 1\\.5 s/,\n};");
    expect(shownFor(stale.move).match(stale.pattern)).toBeNull();
    expect(pinnedRows("const RANK_ONE = {\n  basic: new RegExp(numbers),\n};")[0].pattern).toBeNull();
  });
});

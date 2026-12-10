// The plains-class-moves web check reads the Archer's Moves card and expects
// each row's rank-1 numbers as literal patterns (RANK_ONE). A PR that changes
// the numbers in shared/plainsJobs.ts and not the check used to pass `ci` and
// turn Verify web red on every later PR: #824 left 115% / 1.5 s behind, and
// seven Verify web runs on five other PRs failed on it on 7 Dec 2026 until
// #825 fixed the patterns. This test runs in `ci`, on the PR that changes the
// numbers, against the same functions the card shows.
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { basicNumbers, jobSkillNumbers } from "../../shared/plainsJobs";

const CHECK = "plains-class-moves.web.mjs";
const source = readFileSync(new URL(`../verify/checks/${CHECK}`, import.meta.url), "utf8");

/** The check's MOVES list and RANK_ONE patterns, read from its source. */
const movesOf = (text) => {
  const list = /^const MOVES = \[([^\]]*)\];$/m.exec(text);
  return list ? [...list[1].matchAll(/"([a-z]+)"/g)].map((match) => match[1]) : [];
};
const patternsOf = (text) => {
  const block = /^const RANK_ONE = \{\n([\s\S]*?)\n\};$/m.exec(text);
  if (!block) return {};
  return Object.fromEntries(
    block[1].split("\n").map((line) => {
      const row = /^\s+([a-z]+): \/(.+)\/,$/.exec(line);
      if (!row) throw new Error(`${CHECK}: can't read this RANK_ONE line: ${line}`);
      return [row[1], new RegExp(row[2])];
    }),
  );
};

/** What the card shows for each move at rank 1 (src/world/plains/MovesCard.tsx). */
const shown = (move) => (move === "basic" ? basicNumbers("archer") : jobSkillNumbers(move, 1));

const moves = movesOf(source);
const patterns = patternsOf(source);

describe(`${CHECK}'s rank-1 numbers`, () => {
  test("lists a pattern for every move it reads, and no other", () => {
    expect(moves.length).toBeGreaterThan(0);
    expect(Object.keys(patterns).sort()).toEqual([...moves].sort());
  });

  test.each(moves)("%s matches what the Moves card shows", (move) => {
    const text = shown(move);
    expect(
      patterns[move].test(text),
      `the card shows "${text}" for ${move}, which RANK_ONE.${move} in scripts/verify/checks/${CHECK} (${patterns[move]}) doesn't match: update the pattern in this PR`,
    ).toBe(true);
  });

  test("a stale pattern fails", () => {
    const stale = patternsOf(source.replace(/^(\s+basic: \/)\d+/m, "$1999"));
    expect(stale.basic.test(shown("basic"))).toBe(false);
  });
});

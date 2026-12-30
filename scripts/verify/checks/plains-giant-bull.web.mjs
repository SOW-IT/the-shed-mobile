#!/usr/bin/env node
// The Giant Bull in The Highlands 3 (docs/plains/DESIGN.md, "PR 6 as built"): it comes with its banner, and once it
// chases a Lv. 30 Warrior its two stomps in a row, its chain of charges and its rocks each draw their red marks.
import { meetBoss } from "../../lib/plainsBossCheck.mjs";
import { BOSS_BULL_FIGHTER } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};

const failures = await meetBoss({
  base: (arg("base") ?? "http://localhost:8082").replace(/\/+$/, ""),
  out: arg("out") ?? "check-plains-giant-bull",
  who: BOSS_BULL_FIGHTER,
  name: "giant-bull",
  map: "highlands3",
  title: "The Highlands 3",
  kind: "giant-bull",
  label: "Giant Bull Lv. 28",
  banner: "The ground shakes in The Highlands 3...",
  moves: ["stomp", "second-stomp", "charge", "second-charge", "rocks"],
});
for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains Giant Bull: it came to The Highlands 3 with its banner and drew the marks of its moves." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

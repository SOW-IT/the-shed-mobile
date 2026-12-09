#!/usr/bin/env node
// The Golem King in The Ruins 3 (docs/plains/DESIGN.md, "The Ruins 1 to 3 as built"): it comes with its banner, and
// once it chases a Lv. 35 Warrior its slam up close, then its boulders from 4 to 6.5 units off, each draw their red marks.
import { meetBoss } from "../../lib/plainsBossCheck.mjs";
import { BOSS_GOLEM_FIGHTER } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};

const failures = await meetBoss({
  base: (arg("base") ?? "http://localhost:8082").replace(/\/+$/, ""),
  out: arg("out") ?? "check-plains-golem-king",
  who: BOSS_GOLEM_FIGHTER,
  name: "golem-king",
  map: "ruins3",
  title: "The Ruins 3",
  kind: "golem-king",
  label: "Golem King Lv. 36",
  banner: "Stone grinds on stone in The Ruins 3...",
  moves: ["stomp", "barrage", "star"],
  farMoves: ["barrage", "star"],
  starMarks: 8,
});
for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains Golem King: it came to The Ruins 3 with its banner and drew the marks of its moves." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

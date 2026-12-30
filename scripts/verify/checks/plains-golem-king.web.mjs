#!/usr/bin/env node
// The Golem King in The Ruins 3 (docs/plains/DESIGN.md, "The Ruins 1 to 3 as built"): it comes with its banner, and
// once a Lv. 50 Warrior has hit it, it chases. The Warrior keeps 4 to 6.5 units off until one of its far moves
// (boulders or a star) draws its red marks, then closes in for its slam; each move seen is photographed. It passes on
// one far move: the Warrior falls on most runs and can fall before the slam comes round (the slam came in every run
// on 9 to 10 Dec), so the slam is photographed when it comes, not required (CodeRabbit on #874). Within its stomp range
// (3) when a move falls due it stomps or throws its star, by turns, so a step away walks on until it is 5.25 off
// (plainsBossCheck.mjs, HOLD_AT).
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

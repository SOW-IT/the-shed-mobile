#!/usr/bin/env node
// The Great Yeti in The Mountains 3 (docs/plains/DESIGN.md, "The Mountains 1 to 3 and the Great Yeti as built"): it
// comes with its banner, and once it chases a Lv. 50 Warrior it makes its moves: two stomps in a row, each with its red
// ring, up close, from further off its ice breath (a cone) or its avalanche (a warning lane for each boulder), and its
// leap (a ring) from either. It fails unless the breath or the avalanche comes; the others are photographed when they do.
// The Warrior holds off for them outside its stomp range (scripts/lib/plainsBossCheck.mjs, HOLD_AT): within it when a
// move falls due, the Yeti stomps or leaps.
// It chases only once hit: if it wanders off before the first hit lands, the Warrior walks up to it again.
import { meetBoss } from "../../lib/plainsBossCheck.mjs";
import { BOSS_YETI_FIGHTER } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};

const failures = await meetBoss({
  base: (arg("base") ?? "http://localhost:8082").replace(/\/+$/, ""),
  out: arg("out") ?? "check-plains-great-yeti",
  who: BOSS_YETI_FIGHTER,
  name: "great-yeti",
  map: "mountains3",
  title: "The Mountains 3",
  kind: "great-yeti",
  label: "Great Yeti Lv. 48",
  banner: "A roar shakes the snow in The Mountains 3...",
  moves: ["stomp", "second-stomp", "breath", "avalanche", "leap"],
  farMoves: ["breath", "avalanche"],
});
for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains Great Yeti: it came to The Mountains 3 with its banner and made its moves from up close and from further off." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

#!/usr/bin/env node
// The Crystal Spider in The Caverns 4 (docs/plains/plans/caverns.md, "The Crystal Spider"): it comes with its banner,
// and once it chases a Lv. 62 Warrior it makes its moves: its stomp's red ring up close, its web from further off,
// its charge (a lane) from either, and about every 25 s its lights out (the screech) and the drop from the roof (the ring
// where it will land). It fails unless the web comes; the others are photographed when they do.
// shared/plainsCaverns4.test.ts tests the rules. The Warrior holds off for the web outside its stomp range
// (scripts/lib/plainsBossCheck.mjs, HOLD_AT).
import { meetBoss } from "../../lib/plainsBossCheck.mjs";
import { CRYSTAL_SPIDER_FIGHTER } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};

const failures = await meetBoss({
  base: (arg("base") ?? "http://localhost:8082").replace(/\/+$/, ""),
  out: arg("out") ?? "check-plains-crystal-spider",
  who: CRYSTAL_SPIDER_FIGHTER,
  name: "crystal-spider",
  map: "caverns4",
  title: "The Caverns 4",
  kind: "crystal-spider",
  label: "Crystal Spider Lv. 66",
  banner: "Something skitters in the dark of The Caverns 4...",
  moves: ["stomp", "web", "charge", "lights-out", "drop"],
  farMoves: ["web"],
});
for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains Crystal Spider: it came to The Caverns 4 with its banner and made its moves from up close and from further off." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

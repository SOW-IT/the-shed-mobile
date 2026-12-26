#!/usr/bin/env node
// The Paper Dragon in The Terraces 4 (docs/plains/plans/new-area.md, the build, PR 3): it comes with its banner, and
// once it chases a Lv. 43 Warrior it makes its moves: the ribbon run (an S on the ground), the firecrackers (rings, one
// after another) and the coil (a ring of fire, safe in the middle). At least one has to be marked on the ground; each is
// photographed the first time it shows. The map isn't open yet, so the seed last saw each Warrior there.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { meetBoss } from "../../lib/plainsBossCheck.mjs";
import { TERRACES_DRAGON_PEOPLE } from "../../lib/sweepSeedData.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const OUT = arg("out") ?? "check-plains-paper-dragon";

mkdirSync(OUT, { recursive: true });
// A fresh Warrior each run: one that fell or left isn't in The Terraces 4 any more, and there is no way back in.
const RUNS = `${OUT}/.plains-paper-dragon-runs`;
const run = existsSync(RUNS) ? Number(readFileSync(RUNS, "utf8")) || 0 : 0;
writeFileSync(RUNS, String(run + 1));
if (run >= TERRACES_DRAGON_PEOPLE.length) {
  console.log(`✘ run ${run + 1}: the seed has ${TERRACES_DRAGON_PEOPLE.length} Warriors for the Paper Dragon, one a run. Seed again and delete ${RUNS} for more runs.`);
  process.exit(1);
}

const failures = await meetBoss({
  base: (arg("base") ?? "http://localhost:8082").replace(/\/+$/, ""),
  out: OUT,
  who: TERRACES_DRAGON_PEOPLE[run],
  name: "paper-dragon",
  map: "terraces4",
  title: "The Terraces 4",
  kind: "paper-dragon",
  label: "Paper Dragon Lv. 43",
  banner: "Paper wings rustle over The Terraces 4...",
  moves: ["ribbon", "barrage", "coil"],
  lastThere: true,
});
for (const failure of failures) console.log(`✘ ${failure}`);
console.log(failures.length === 0 ? "Plains Paper Dragon: it came to The Terraces 4 with its banner and marked its moves on the ground." : `${failures.length} check(s) failed.`);
process.exit(failures.length === 0 ? 0 : 1);

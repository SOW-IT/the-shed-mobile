#!/usr/bin/env node
// The Giant Monkey in The Forest 3 (docs/plains/DESIGN.md, "PR 6 as built"): it comes with its banner, and once it
// chases a Lv. 30 Warrior its barrage, its star of 16 coconuts, its charge and its stomp each draw their red marks.
// The Warrior walks up to it round the Great Tree's stump, and again if it wanders off before the first hit lands.
import { meetBoss } from "../../lib/plainsBossCheck.mjs";
import { BOSS_MONKEY_FIGHTER } from "../../lib/sweepSeedData.mjs";
import { arg, finish } from "../../lib/webCheck.mjs";

const failures = await meetBoss({
  base: (arg("base") ?? "http://localhost:8082").replace(/\/+$/, ""),
  out: arg("out") ?? "check-plains-giant-monkey",
  who: BOSS_MONKEY_FIGHTER,
  name: "giant-monkey",
  map: "forest3",
  title: "The Forest 3",
  kind: "giant-monkey",
  label: "Giant Monkey Lv. 19",
  banner: "Something big stirs in The Forest 3...",
  moves: ["barrage", "star", "charge", "stomp"],
});
finish(failures, "Plains Giant Monkey: it came to The Forest 3 with its banner and drew the marks of its moves.");

#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { normalize, SR, writeWav } from "./sounds/engine.mjs";
import { GOLF } from "./sounds/golf.mjs";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "../assets/games/golf");
const LOUDEST = 0.708;

mkdirSync(OUT, { recursive: true });
for (const [name, { render, peak }] of Object.entries(GOLF)) {
  if (!(peak > 0 && peak <= LOUDEST)) throw new Error(`${name}: peak ${peak} isn't above 0 and at most ${LOUDEST}`);
  const { L, R } = render();
  const mono = L.map((v, i) => (v + R[i]) / 2);
  writeWav(join(OUT, `${name}.wav`), normalize({ L: mono, R: mono }, peak), { channels: 1 });
  console.log(`golf/${name}.wav: ${(mono.length / SR).toFixed(2)} s`);
}

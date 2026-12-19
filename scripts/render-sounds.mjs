#!/usr/bin/env node
// Renders the World's music and effects from their scores (scripts/sounds/),
// every one an original work made in code: no samples, nothing downloaded.
//
//   node scripts/render-sounds.mjs            every track and effect
//   node scripts/render-sounds.mjs plains     just the ones named
//
// Music goes to assets/sounds/music/<name>.m4a: loudness-matched to -16 LUFS
// (two-pass loudnorm), AAC 96 kbps stereo. Effects go to
// assets/sounds/effects/<name>.wav: 16-bit mono, each peaking at its own
// level (`peak`, -3 dBFS at most), so they start without a decoder's delay;
// their lengths go to assets/sounds/effects/lengths.json, which the app's
// effects limit counts by. Needs ffmpeg on the PATH.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { normalize, SR, writeWav } from "./sounds/engine.mjs";
import { EFFECTS } from "./sounds/effects.mjs";
import { MUSIC } from "./sounds/music.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LOUDNESS = "I=-16:TP=-1.5:LRA=11";

const ffmpeg = (args) => {
  const run = spawnSync("ffmpeg", ["-hide_banner", "-nostdin", ...args], { encoding: "utf8" });
  if (run.error) throw new Error(`ffmpeg didn't run (is it installed?): ${run.error.message}`);
  if (run.status !== 0) throw new Error(`ffmpeg ${args.join(" ")} failed:\n${run.stderr}`);
  return run.stderr;
};

// The loudness of a file as loudnorm measures it (printed last, as JSON), for the second pass.
const measure = (wav) => {
  const log = ffmpeg(["-i", wav, "-af", `loudnorm=${LOUDNESS}:print_format=json`, "-f", "null", "-"]);
  const json = /\{[^{}]*"input_i"[^{}]*\}/.exec(log);
  if (!json) throw new Error(`ffmpeg's loudnorm printed no measurements for ${wav}`);
  return JSON.parse(json[0]);
};

const asked = process.argv.slice(2);
const unknown = asked.filter((name) => !Object.hasOwn(MUSIC, name) && !Object.hasOwn(EFFECTS, name));
if (unknown.length) {
  console.error(`No track or effect called ${unknown.join(", ")}. There are: ${[...Object.keys(MUSIC), ...Object.keys(EFFECTS)].join(", ")}`);
  process.exit(1);
}
const wanted = (name) => asked.length === 0 || asked.includes(name);

const work = mkdtempSync(join(tmpdir(), "render-sounds-"));
try {
  for (const [name, render] of Object.entries(MUSIC)) {
    if (!wanted(name)) continue;
    const wav = join(work, `${name}.wav`);
    const audio = render();
    writeWav(wav, audio);
    const m = measure(wav);
    const out = join(ROOT, "assets/sounds/music", `${name}.m4a`);
    const norm = `loudnorm=${LOUDNESS}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`;
    ffmpeg(["-y", "-loglevel", "error", "-i", wav, "-af", `${norm},aresample=${SR}`, "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", "-map_metadata", "-1", "-fflags", "+bitexact", out]);
    console.log(`music/${name}.m4a: ${(audio.L.length / SR).toFixed(1)} s`);
  }
  const lengthsFile = join(ROOT, "assets/sounds/effects/lengths.json");
  const lengths = JSON.parse(readFileSync(lengthsFile, "utf8"));
  for (const [name, { render, peak }] of Object.entries(EFFECTS)) {
    if (!wanted(name)) continue;
    if (!(peak > 0 && peak <= 0.708)) throw new Error(`effects/${name}: peak ${peak} isn't above 0 and at most 0.708 (-3 dBFS)`);
    const { L, R } = normalize(render(), 0.708);
    const mono = L.map((v, i) => (v + R[i]) / 2);
    const out = join(ROOT, "assets/sounds/effects", `${name}.wav`);
    writeWav(out, normalize({ L: mono, R: mono }, peak), { channels: 1 });
    lengths[name] = Math.round((L.length / SR) * 1000);
    console.log(`effects/${name}.wav: ${(L.length / SR).toFixed(2)} s`);
  }
  // Every effect there is, in the score's order: one taken out of the score leaves the table too.
  const sorted = Object.fromEntries(Object.keys(EFFECTS).filter((name) => lengths[name] !== undefined).map((name) => [name, lengths[name]]));
  writeFileSync(lengthsFile, `${JSON.stringify(sorted, null, 2)}\n`);
} finally {
  rmSync(work, { recursive: true, force: true });
}

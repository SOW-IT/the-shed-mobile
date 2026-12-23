#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { midi, SR, writeWav } from "./sounds/engine.mjs";
import { readScore } from "./sounds/kit.mjs";
import { MUSIC } from "./sounds/music.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CHARTS_FILE = join(ROOT, "src/lib/games/beatCharts.ts");
const CLICK_FILE = join(ROOT, "assets/games/beat/click.m4a");

const TAPE_DELAY = 0.012;
const LANES = 4;
const LISTEN_BEATS = 4;
const CLICK = { interval: 0.75, first: 0.75, count: 24 };

const SONGS = [
  { id: "garden", title: "Garden Stroll", track: "garden", level: "Easy", bpm: 96, beats: 96, melody: ["leadA", "leadB", "counter"], fill: ["brush"], accents: ["kick"] },
  { id: "metro", title: "Night Metro", track: "metro", level: "Medium", bpm: 138, beats: 128, melody: ["trumpet"], fill: ["brush"], accents: ["ride"] },
  { id: "beach", title: "Beach Day", track: "beach", level: "Hard", bpm: 116, beats: 96, melody: ["marimba", "pan"], fill: ["clave"], accents: ["kick"] },
];

const pitch = (note) => (typeof note === "number" ? note : midi(note));

const scoreOf = (song) => {
  const hits = [];
  readScore(MUSIC[song.track], (hit) => hits.push(hit));
  if (hits.some((hit) => hit.bpm !== song.bpm)) throw new Error(`${song.track} isn't at ${song.bpm} bpm`);
  const from = (buses) => {
    for (const bus of buses) if (!hits.some((hit) => hit.bus === bus)) throw new Error(`${song.track} has no ${bus}`);
    return hits.filter((hit) => buses.includes(hit.bus)).sort((a, b) => a.time - b.time);
  };
  return { melody: from(song.melody), fill: from(song.fill), accents: from(song.accents) };
};

const nearAny = (hits, time, within) => hits.some((hit) => Math.abs(hit.time - time) < within);

const lanesFor = (notes) => {
  let lane = 1;
  let last = null;
  return notes.map((note) => {
    if (last !== null && note.pitch !== null && last.pitch !== null) {
      const step = note.pitch - last.pitch;
      const move = step === 0 ? 0 : Math.sign(step) * (Math.abs(step) >= 7 ? 2 : 1);
      const next = lane + move;
      lane = next < 0 || next >= LANES ? lane - Math.sign(move) : next;
    } else if (last !== null) {
      lane = (lane + 2) % LANES;
    }
    last = note;
    return { ...note, lane };
  });
};

const chartOf = (song) => {
  const { melody, fill, accents } = scoreOf(song);
  const beat = 60 / song.bpm;
  const fills = fill.filter((hit) => !nearAny(melody, hit.time, beat * 0.45));
  const lead = [...melody.map((hit) => ({ time: hit.time, beat: hit.beat, pitch: pitch(hit.note) })), ...fills.map((hit) => ({ time: hit.time, beat: hit.beat, pitch: null }))]
    .sort((a, b) => a.time - b.time)
    .filter((note) => note.beat >= LISTEN_BEATS)
    .filter((note, i, all) => i === 0 || note.time - all[i - 1].time > 0.09);
  const placed = lanesFor(lead);
  const strongEvery = 8;
  const doubled = placed.flatMap((note) => {
    const strong = Math.abs(note.beat % strongEvery) < 1e-6 && note.beat >= song.beats / 4 && nearAny(accents, note.time, 0.02);
    return strong ? [note, { ...note, lane: (note.lane + 2) % LANES }] : [note];
  });
  const notes = doubled.map((note) => [Math.round((note.time + TAPE_DELAY) * 1000), note.lane]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return { id: song.id, title: song.title, level: song.level, bpm: song.bpm, durationMs: Math.round(song.beats * beat * 1000), notes };
};

const chartsSource = (charts) => {
  const rows = charts.map(({ id, title, level, bpm, durationMs, notes }) => {
    const pairs = notes.map(([at, lane]) => `[${at}, ${lane}]`);
    const lines = [];
    for (let i = 0; i < pairs.length; i += 10) lines.push(`      ${pairs.slice(i, i + 10).join(", ")},`);
    return `  {\n    id: "${id}",\n    title: "${title}",\n    level: "${level}",\n    bpm: ${bpm},\n    durationMs: ${durationMs},\n    notes: [\n${lines.join("\n")}\n    ],\n  },`;
  });
  return [
    `export const CLICK = { interval: ${CLICK.interval}, first: ${CLICK.first}, count: ${CLICK.count} } as const;`,
    "",
    "export const BEAT_SONGS = [",
    ...rows,
    "] as const satisfies readonly { id: string; title: string; level: string; bpm: number; durationMs: number; notes: readonly (readonly [number, number])[] }[];",
    "",
  ].join("\n");
};

const renderClick = () => {
  const length = Math.round((CLICK.first + CLICK.interval * CLICK.count) * SR);
  const L = new Float32Array(length);
  for (let k = 0; k < CLICK.count; k++) {
    const start = Math.round((CLICK.first + k * CLICK.interval) * SR);
    for (let i = 0; i < 0.06 * SR; i++) {
      const t = i / SR;
      L[start + i] += 0.6 * Math.sin(2 * Math.PI * 1320 * t) * Math.min(1, t / 0.001) * Math.exp(-t / 0.012);
    }
  }
  const work = mkdtempSync(join(tmpdir(), "beat-click-"));
  try {
    const wav = join(work, "click.wav");
    writeWav(wav, { L, R: L });
    const run = spawnSync("ffmpeg", ["-hide_banner", "-nostdin", "-y", "-loglevel", "error", "-i", wav, "-c:a", "aac", "-b:a", "48k", "-ac", "1", "-movflags", "+faststart", "-map_metadata", "-1", "-fflags", "+bitexact", CLICK_FILE], { encoding: "utf8" });
    if (run.error || run.status !== 0) throw new Error(`ffmpeg failed: ${run.error?.message ?? run.stderr}`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
};

export const renderCharts = () => chartsSource(SONGS.map(chartOf));

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  writeFileSync(CHARTS_FILE, renderCharts());
  if (process.argv.includes("--click")) renderClick();
}

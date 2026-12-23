// The music's style kit: sequencing helpers, the instruments of the chosen
// sound (soft orchestral, with warm pads, a soft electric piano, brushed drums
// and a little tape warmth), and the finishing touches every track shares.
import * as S from "./engine.mjs";

const { hz, midi, SR } = S;

/** Chord tones from "C4 E4 G4". */
const ch = (s) => s.split(" ");

/** Notes as midi numbers, whether written as names or numbers. */
export const fix = (notes) => notes.map((n) => ({ ...n, note: typeof n.note === "number" ? n.note : midi(n.note) }));

let scoreReader = null;

export const readScore = (render, reader) => {
  scoreReader = reader;
  try {
    render();
  } finally {
    scoreReader = null;
  }
};

/**
 * Plays notes ({ note, beat, len, vel?, pan? }, in beats) into a bus of `mix`.
 * `swing` pushes off-beat 8ths late; `humanize` (s) jitters time and velocity.
 */
export const play = (mix, bus, inst, notes, bpm, { gain = 1, pan = 0, vel = 0.8, r, humanize = 0, legato = 0.9, swing = 0 } = {}) => {
  const spb = 60 / bpm;
  if (scoreReader) mix.add(bus, 0, new Float32Array(1), {});
  for (const n of notes) {
    let beat = n.beat;
    if (swing && Math.abs((beat % 1) - 0.5) < 1e-6) beat += swing;
    if (scoreReader) {
      scoreReader({ bus, bpm, note: n.note, beat, time: beat * spb, len: n.len, vel: n.vel ?? vel });
      continue;
    }
    const t = beat * spb + (humanize ? (r() - 0.5) * humanize : 0);
    const v = (n.vel ?? vel) * (humanize ? 0.9 + r() * 0.2 : 1);
    mix.add(bus, Math.max(0, t), inst(hz(n.note), n.len * spb * legato, v, r), { gain, pan: n.pan ?? pan });
  }
};

/**
 * A drum pattern ("X" loud, "x" soft, "." rest; one character per 16th) repeated over `bars`.
 * Each hit has its own `vel` (1 or 0.6), which `play` takes over its `vel` option: scale a part with `gain`.
 */
export const drums = (pattern, bars, { steps = 16, beatsPerBar = 4 } = {}) => {
  const out = [];
  for (let b = 0; b < bars; b++)
    for (let i = 0; i < steps; i++) {
      const hit = pattern[i % pattern.length];
      if (hit !== ".") out.push({ note: "C4", beat: b * beatsPerBar + (i * beatsPerBar) / steps, len: 0.1, vel: hit === "X" ? 1 : 0.6 });
    }
  return out;
};

/** One chord per bar, arpeggiated: `idx` picks chord tones (past the top, an octave up) every `stepBeats`. */
export const arp = (chords, idx, stepBeats, beatsPerBar = 4, octaveUp = 0) =>
  chords.flatMap((c, b) => {
    const tones = ch(c);
    return Array.from({ length: beatsPerBar / stepBeats }, (_, s) => {
      const i = idx[s % idx.length];
      return { note: midi(tones[i % tones.length]) + 12 * (Math.floor(i / tones.length) + octaveUp), beat: b * beatsPerBar + s * stepBeats, len: stepBeats };
    });
  });

/** One chord per bar, held. */
export const pads = (chords, beatsPerBar = 4) => chords.flatMap((c, b) => ch(c).map((note) => ({ note, beat: b * beatsPerBar, len: beatsPerBar })));

/** A bass line from one root per bar and a rhythm of [beat, length, semitones above the root]. */
export const roots = (bass, pattern, beatsPerBar = 4) =>
  bass.flatMap((root, b) => pattern.map(([off, len, semis = 0]) => ({ note: midi(root) + semis, beat: b * beatsPerBar + off, len })));

/** The mix's buses summed, scaled to a peak. */
export const master = (mix, parts) => S.normalize(S.sum(mix.n, ...parts), 0.89);

/**
 * Tape: a gentle wobble, a low-pass, hiss and the odd crackle. When `loop`,
 * the wobble makes whole cycles over the loop and the filters warm up on its
 * end, so the seam where it repeats doesn't click.
 */
export const tape = ({ L, R }, r, { wow = 0.0012, cut = 6500, hiss = 0.0025, crackle = 0.0002, loop = true, drive = 1.3 } = {}) => {
  const n = L.length;
  const out = { L: new Float32Array(n), R: new Float32Array(n) };
  const base = 0.012 * SR;
  const lpl = S.biquad("lp", cut, 0.6), lpr = S.biquad("lp", cut, 0.6);
  const hp = S.onePoleLP(9000);
  const T = n / SR, fit = (f) => (loop ? Math.max(1, Math.round(f * T)) / T : f);
  const wowHz = fit(0.55), flutterHz = fit(6.8);
  const at = (a, k) => a[((k % n) + n) % n];
  for (let i = loop ? -SR : 0; i < n; i++) {
    const t = (i + n) / SR;
    const d = base * (1 + (wow / 0.012) * (Math.sin(2 * Math.PI * wowHz * t) + 0.3 * Math.sin(2 * Math.PI * flutterHz * t)));
    const pos = i - d, j = Math.floor(pos), fr = pos - j;
    const l = at(L, j) * (1 - fr) + at(L, j + 1) * fr;
    const rr = at(R, j) * (1 - fr) + at(R, j + 1) * fr;
    let nz = (r() * 2 - 1) * hiss;
    nz -= hp(nz) * 0.7;
    const c = r() < crackle ? (r() * 2 - 1) * 0.15 : 0;
    const ol = Math.tanh(lpl(l) * drive), or = Math.tanh(lpr(rr) * drive);
    if (i < 0) continue;
    out.L[i] = ol + nz + c;
    out.R[i] = or + nz + c * 0.7;
  }
  return out;
};

// ---- The instruments ----
export const flute = (o = {}) => S.flute({ breath: 0.11, e: { a: 0.12, d: 0.15, s: 0.8, r: 0.3 }, ...o });
export const harp = (o = {}) => S.pluck({ decay: 0.997, bright: 0.28, r: 0.9, ...o });
export const warmPad = (o = {}) => S.saws({ voices: 4, detune: 0.009, cut: 800, e: { a: 1.2, d: 0.6, s: 0.85, r: 1.6 }, vib: 0.002, ...o });
export const strings = (o = {}) => S.saws({ voices: 3, detune: 0.005, cut: 1100, e: { a: 0.7, d: 0.4, s: 0.85, r: 1 }, ...o });
export const epiano = S.fm({ ratio: 1, index: 1.1, idxDecay: 2.5, tine: 0.08, e: { a: 0.004, d: 2.5, s: 0.3, r: 0.5 } });
export const glock = S.fm({ ratio: 3.5, index: 0.9, idxDecay: 6, e: { a: 0.001, d: 1.5, s: 0, r: 0.5 } });
export const softKick = S.kick({ from: 95, to: 46, sweep: 0.04, len: 0.35, click: 0.05 });
export const brush = S.noiseHit({ len: 0.22, bp: 2600, q: 0.5, decay: 0.08 });
export const shaker = S.noiseHit({ len: 0.07, hp: 5000, lp: 9000, decay: 0.02 });

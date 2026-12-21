// The arranger every area theme and boss track shares: chords written as
// symbols, melodies written bar by bar, and one way of putting the band
// together, so each score is its key, tempo, tune and colours. The Plains
// theme (music.mjs) came first and is written out in full; the Crystal Spider
// is the draft Daniel chose, kept as it was.
import * as S from "./engine.mjs";
import { arp, brush, drums, fix, master, pads, play, roots, shaker, softKick, strings, tape, warmPad } from "./kit.mjs";

const { line, midi, Mix, SR } = S;

// ---------------------------------------------------------------- notation

const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const nameOf = (m) => `${NAMES[m % 12]}${Math.floor(m / 12) - 1}`;

/** Semitones above the root, by chord quality. */
const QUALITIES = {
  "": [0, 4, 7],
  m: [0, 3, 7],
  7: [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  m9: [0, 3, 7, 10, 14],
  maj9: [0, 4, 7, 11, 14],
  6: [0, 4, 7, 9],
  add9: [0, 4, 7, 14],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  "7sus4": [0, 5, 7, 10],
  m7b5: [0, 3, 6, 10],
  dim: [0, 3, 6],
  13: [0, 4, 7, 10, 14, 21],
  "7b9": [0, 4, 7, 10, 13],
  "7#9": [0, 4, 7, 10, 15],
  m11: [0, 3, 7, 10, 14, 17],
};

/** "Fmaj7" as its root's midi number in octave 3 and its tones above it. */
const parse = (symbol) => {
  const m = /^([A-G])(#|b)?(.*)$/.exec(symbol);
  const steps = m && QUALITIES[m[3]];
  if (!steps) throw new Error(`bad chord ${symbol}`);
  return { root: midi(`${m[1]}${m[2] ?? ""}3`), steps };
};

/** A chord symbol voiced from octave 3 up, as the kit writes chords ("F3 A3 C4 E4"). */
export const voicing = (symbol) => {
  const { root, steps } = parse(symbol);
  return steps.map((s) => nameOf(root + s)).join(" ");
};

/** A chord symbol's root in octave 2, for the bass. */
export const rootOf = (symbol) => nameOf(parse(symbol).root - 12);

export const tones = (symbol) => {
  const { root, steps } = parse(symbol);
  return steps.map((s) => root + s);
};

/**
 * A tune written a bar at a time ("E5:1 G5:1 C6:2 | ..."), each bar checked to
 * add up to `beatsPerBar`, so a miscounted bar fails the render, not the ear.
 */
export const tune = (text, startBeat = 0, beatsPerBar = 4) => {
  const notes = [];
  text
    .trim()
    .split("|")
    .forEach((bar, k) => {
      const { notes: in_, end } = line(bar, startBeat + k * beatsPerBar);
      if (Math.abs(end - (startBeat + (k + 1) * beatsPerBar)) > 1e-9) throw new Error(`bar ${k + 1} of "${text.trim().slice(0, 40)}..." has ${end - startBeat - k * beatsPerBar} beats`);
      notes.push(...in_);
    });
  return notes;
};

// ---------------------------------------------------------------- more instruments

export const clarinet = S.saws({ voices: 1, detune: 0, cut: 1300, q: 0.9, e: { a: 0.06, d: 0.2, s: 0.8, r: 0.25 }, vib: 0.004 });
export const fiddle = S.saws({ voices: 2, detune: 0.003, cut: 2300, q: 0.8, e: { a: 0.08, d: 0.2, s: 0.85, r: 0.3 }, vib: 0.006 });
export const horn = S.saws({ voices: 2, detune: 0.003, cut: 900, q: 0.9, e: { a: 0.09, d: 0.3, s: 0.85, r: 0.5 }, vib: 0.003, cutEnv: 400 });
export const organ = S.saws({ voices: 2, detune: 0.0015, cut: 1500, e: { a: 0.35, d: 0.3, s: 0.95, r: 1.2 }, vib: 0.0015 });
export const choir = S.saws({ voices: 4, detune: 0.007, cut: 950, e: { a: 0.6, d: 0.4, s: 0.9, r: 1.2 }, vib: 0.005 });
export const cello = S.saws({ voices: 2, detune: 0.004, cut: 600, e: { a: 1.4, d: 0.5, s: 0.9, r: 1.8 }, vib: 0.004 });
export const marimba = S.fm({ ratio: 4, index: 0.9, idxDecay: 12, e: { a: 0.002, d: 0.7, s: 0, r: 0.2 } });
export const musicBox = S.fm({ ratio: 5, index: 0.7, idxDecay: 7, e: { a: 0.001, d: 1.8, s: 0, r: 0.4 } });
export const vibes = S.fm({ ratio: 4, index: 0.35, idxDecay: 3, e: { a: 0.003, d: 2.2, s: 0.1, r: 0.6 } });
export const steelPan = S.fm({ ratio: 2.5, index: 0.8, idxDecay: 5, e: { a: 0.002, d: 1.1, s: 0.05, r: 0.3 } });
export const bell = S.fm({ ratio: 3.5, index: 1, idxDecay: 6, e: { a: 0.001, d: 1, s: 0, r: 0.3 } });
export const nylon = S.pluck({ decay: 0.995, bright: 0.38, body: 220, r: 0.5 });
export const uke = S.pluck({ decay: 0.992, bright: 0.5, body: 300, r: 0.25 });
export const oud = S.pluck({ decay: 0.994, bright: 0.45, body: 250, r: 0.3 });
export const dulcimer = S.pluck({ decay: 0.996, bright: 0.6, r: 0.6 });
export const pizz = S.pluck({ decay: 0.992, bright: 0.35, body: 300, r: 0.1 });
export const softBass = S.pluck({ decay: 0.993, bright: 0.12, body: 160, r: 0.15 });
const lowSaw = S.saws({ voices: 2, cut: 500, e: { a: 0.02, d: 0.25, s: 0.6, r: 0.3 } });
export const wood = S.noiseHit({ len: 0.06, bp: 1400, q: 4, decay: 0.012, tone: 0.4, toneDecay: 0.015 });
const tom = S.kick({ from: 130, to: 72, sweep: 0.05, len: 0.45, click: 0.05 });
const highTom = S.kick({ from: 170, to: 95, sweep: 0.04, len: 0.3, click: 0.05 });
export const thud = S.kick({ from: 75, to: 42, sweep: 0.05, len: 0.6, click: 0 });
export const timpani = (freq, dur, vel, r) => S.kick({ from: freq * 1.13, to: freq, sweep: 0.09, len: 1.3, click: 0.04 })(freq, dur, vel, r);

export const chanter = S.saws({ voices: 1, detune: 0, cut: 2600, q: 1.6, e: { a: 0.012, d: 0.08, s: 0.9, r: 0.05 }, vib: 0.0012 });
export const pipeDrone = S.saws({ voices: 3, detune: 0.0018, cut: 1100, q: 0.9, e: { a: 0.8, d: 0.3, s: 0.95, r: 0.9 }, vib: 0 });
export const mutedTrumpet = S.saws({ voices: 1, detune: 0, cut: 1500, q: 3, e: { a: 0.025, d: 0.2, s: 0.7, r: 0.1 }, vib: 0.004, cutEnv: 1300 });
export const bassoon = S.saws({ voices: 1, detune: 0, cut: 700, q: 1.2, e: { a: 0.035, d: 0.15, s: 0.8, r: 0.12 }, vib: 0.003 });
export const gimbri = S.pluck({ decay: 0.991, bright: 0.3, body: 120, r: 0.12 });
export const upright = S.pluck({ decay: 0.994, bright: 0.15, body: 150, r: 0.15 });
export const ride = S.noiseHit({ len: 0.6, hp: 5500, bp: 7800, q: 0.7, decay: 0.2 });
export const clave = S.noiseHit({ len: 0.09, bp: 2400, q: 10, decay: 0.03 });
export const doum = S.kick({ from: 125, to: 78, sweep: 0.025, len: 0.32, click: 0.12 });
export const tek = S.noiseHit({ len: 0.07, hp: 1800, bp: 3600, q: 1.5, decay: 0.012 });
export const bodhran = S.kick({ from: 140, to: 70, sweep: 0.02, len: 0.28, click: 0.25 });

/** Bowed fast, for tension. */
export const tremolo = (o = {}) => {
  const inner = strings({ e: { a: 0.15, d: 0.3, s: 0.85, r: 0.5 }, cut: 1600, ...o });
  return (freq, dur, vel, r) => {
    const x = inner(freq, dur, vel, r);
    for (let i = 0; i < x.length; i++) x[i] *= 0.65 + 0.35 * Math.sin((2 * Math.PI * 9 * i) / SR);
    return x;
  };
};

const voiceRng = S.rng(99);
const holdFor = (dur, rel) => new Float32Array(Math.ceil((dur + rel) * SR));
const adsr = (i, { a = 0.005, d = 0.1, s = 0.7, r = 0.1 }, gateSamples) => {
  const t = i / SR, g = gateSamples / SR;
  let v;
  if (t < a) v = t / a;
  else if (t < a + d) v = 1 - (1 - s) * ((t - a) / d);
  else v = s;
  if (t > g) {
    const atRelease = g < a ? g / a : g < a + d ? 1 - (1 - s) * ((g - a) / d) : s;
    v = atRelease * Math.max(0, 1 - (t - g) / r);
  }
  return v;
};
const polyBlep = (t, dt) => {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
};

const modal = ({ partials, a = 0.001, beat = 0, noise = 0, noiseBp = 2500, noiseQ = 1, noiseDecay = 0.006, gain = 0.45 } = {}) =>
  (freq, dur, vel, r = voiceRng) => {
    const longest = Math.max(...partials.map((p) => p[2]));
    const out = new Float32Array(Math.ceil(Math.min(8, longest * 6) * SR));
    const osc = [];
    partials.forEach(([k, amp, decay], j) => {
      const spread = beat * (j + 1) * 0.5;
      for (const f of beat ? [freq * k - spread, freq * k + spread] : [freq * k]) {
        if (f >= SR * 0.45 || f <= 0) continue;
        const w = (2 * Math.PI * f) / SR, ph = r() * 2 * Math.PI;
        osc.push({ c: Math.cos(w), s: Math.sin(w), x: Math.cos(ph), y: Math.sin(ph), g: beat ? amp / 2 : amp, k: Math.exp(-1 / (decay * SR)) });
      }
    });
    const bp = noise ? S.biquad("bp", noiseBp, noiseQ) : null;
    const nLen = noise ? Math.min(out.length, Math.ceil(noiseDecay * 8 * SR)) : 0;
    const att = Math.max(1, a * SR), tail = Math.ceil(0.02 * SR);
    for (let i = 0; i < out.length; i++) {
      let v = 0;
      for (const o of osc) {
        const x = o.x * o.c - o.y * o.s;
        o.y = o.x * o.s + o.y * o.c;
        o.x = x;
        v += o.y * o.g;
        o.g *= o.k;
      }
      const n = i < nLen ? bp(r() * 2 - 1) * noise * 3 * Math.exp(-i / (noiseDecay * SR)) : 0;
      const fade = Math.min(1, (out.length - i) / tail);
      out[i] = (v * Math.min(1, i / att) + n) * fade * vel * gain;
    }
    return out;
  };

const brass = ({ cut = 500, open = 2200, q = 0.9, scoop = 0.025, e = { a: 0.08, d: 0.2, s: 0.8, r: 0.25 }, vib = 0.004 } = {}) =>
  (freq, dur, vel, r = voiceRng) => {
    const out = holdFor(dur, e.r), gate = dur * SR;
    const lp = S.biquad("lp", cut, q), lp2 = S.biquad("lp", cut, q);
    let ph = r();
    for (let i = 0; i < out.length; i++) {
      const t = i / SR, en = adsr(i, e, gate);
      const v = t > 0.2 ? vib * Math.min(1, (t - 0.2) * 3) : 0;
      const dt = (freq * (1 - scoop * Math.exp(-t / 0.06)) * (1 + v * Math.sin(2 * Math.PI * 5.2 * t))) / SR;
      const saw = 2 * ph - 1 - polyBlep(ph, dt);
      ph = (ph + dt) % 1;
      if (i % 32 === 0) {
        const c = cut + open * en * en * vel;
        lp.set(c);
        lp2.set(c);
      }
      out[i] = lp2(lp(saw)) * 0.5 * vel * en;
    }
    return out;
  };

const rubbedGlass = ({ e = { a: 0.35, d: 0.3, s: 0.85, r: 0.9 }, beat = 0.7, rub = 0.04, second = 0.12 } = {}) =>
  (freq, dur, vel, r = voiceRng) => {
    const out = holdFor(dur, e.r), gate = dur * SR, bp = S.biquad("bp", freq * 2, 10);
    const p0 = r() * 2 * Math.PI, p1 = r() * 2 * Math.PI;
    for (let i = 0; i < out.length; i++) {
      const t = i / SR, w = 2 * Math.PI * freq * t;
      const v = (Math.sin(w + p0) + 0.7 * Math.sin(2 * Math.PI * (freq + beat) * t + p1)) / 1.7 + second * Math.sin(2 * w + p0) + bp(r() * 2 - 1) * rub * 6;
      out[i] = v * 0.4 * vel * adsr(i, e, gate);
    }
    return out;
  };

export const softEdges = (inst, { attack = 0.0006, release = 0.005 } = {}) => (freq, dur, vel, r) => {
  const x = inst(freq, dur, vel, r);
  const a = Math.max(1, Math.round(attack * SR)), z = Math.max(1, Math.round(release * SR));
  for (let i = 0; i < Math.min(a, x.length); i++) x[i] *= i / a;
  for (let i = 0; i < Math.min(z, x.length); i++) x[x.length - 1 - i] *= i / z;
  return x;
};

export const kalimba = modal({ partials: [[1, 1, 0.9], [5.95, 0.28, 0.12], [14.1, 0.1, 0.03]], noise: 0.25, noiseBp: 3200, noiseQ: 1.5, noiseDecay: 0.004, gain: 0.5 });
export const singingBowl = modal({ partials: [[1, 1, 7], [2.76, 0.45, 4.5], [5.4, 0.22, 2.6], [8.9, 0.08, 1.4]], beat: 1.4, a: 0.006, noise: 0.06, noiseBp: 1800, noiseDecay: 0.005, gain: 0.32 });
export const alphorn = brass({ cut: 500, open: 2200, scoop: 0.04, e: { a: 0.18, d: 0.3, s: 0.85, r: 0.6 }, vib: 0.003 });
export const bowedGlass = rubbedGlass({ rub: 0.012 });

export const waterDrop = (freq, dur, vel) => {
  const out = new Float32Array(Math.ceil(0.16 * SR));
  let ph = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    ph += (freq * (1 + 0.7 * (1 - Math.exp(-t / 0.018)))) / SR;
    out[i] = Math.sin(2 * Math.PI * ph) * Math.min(1, i / 40) * Math.exp(-t / 0.03) * vel * 0.6;
  }
  return out;
};

// ---------------------------------------------------------------- around the band
// Each writes into its own bus. Anything that drifts (a wave, the wind) makes
// whole cycles over the loop and warms its filters on a pre-roll, so the seam
// where the track repeats can't be heard.

/** Noise through a slowly swept band: cave air, mountain wind. */
export const air = (mix, r, { bus = "air", from = 420, swing = 250, level = 0.03, lp = 0, blend = 0 } = {}) => {
  const w = mix.bus(bus), bp = S.biquad("bp", from, 3), bp2 = S.biquad("bp", from, 3);
  const soft = lp ? [S.biquad("lp", lp), S.biquad("lp", lp)] : null;
  const T = mix.n / SR, B = Math.round(blend * SR), lead = { L: new Float32Array(B), R: new Float32Array(B) };
  for (let i = -SR; i < mix.n; i++) {
    const t = (i + mix.n) / SR;
    if (i % 128 === 0) {
      const f = from + swing * Math.sin((2 * Math.PI * t) / T);
      bp.set(f);
      bp2.set(f * 1.4);
    }
    const x = r() * 2 - 1, a = level * (0.6 + 0.4 * Math.sin((4 * Math.PI * t) / T));
    const l = soft ? soft[0](bp(x)) * a : bp(x) * a, rr = soft ? soft[1](bp2(x)) * a : bp2(x) * a;
    if (i >= 0) {
      w.L[i] = l;
      w.R[i] = rr;
    } else if (-i <= B) {
      lead.L[-i - 1] = l;
      lead.R[-i - 1] = rr;
    }
  }
  for (let k = 1; k <= B; k++) {
    const keep = Math.sqrt(k / B), take = Math.sqrt(1 - k / B), j = mix.n - k;
    w.L[j] = w.L[j] * keep + lead.L[k - 1] * take;
    w.R[j] = w.R[j] * keep + lead.R[k - 1] * take;
  }
};

/** Waves on sand: low noise swelling in and out a whole number of times a loop. */
export const waves = (mix, r, { bus = "waves", level = 0.05, every = 6.5 } = {}) => {
  const w = mix.bus(bus), lp = S.onePoleLP(900), lp2 = S.onePoleLP(1100);
  const T = mix.n / SR, cycles = Math.max(1, Math.round(T / every));
  for (let i = -SR; i < mix.n; i++) {
    const t = (i + mix.n) / SR;
    const ph = ((t / T) * cycles) % 1;
    const swell = Math.sin(Math.PI * ph) ** 3;
    const x = r() * 2 - 1, l = lp(x) * swell * level, rr = lp2(r() * 2 - 1) * swell * level;
    if (i >= 0) {
      w.L[i] = l;
      w.R[i] = rr;
    }
  }
};

/** A fire's crackle, or a record's: short clicks scattered over the loop. */
export const crackle = (mix, r, { bus = "crackle", rate = 6, level = 0.12 } = {}) => {
  const hits = [];
  const seconds = mix.n / SR;
  for (let t = 0; t < seconds; t += 1 / (rate * 4)) if (r() < 0.25) hits.push(t + r() * 0.2);
  const pop = S.noiseHit({ len: 0.03, hp: 1500, decay: 0.004 });
  for (const t of hits) mix.add(bus, t, pop(0, 0.03, level * (0.3 + r() * 0.7), r), { pan: r() * 1.2 - 0.6 });
};

/** Birds: a few bright two-note calls, here and there. */
export const birds = (mix, r, bpm, { bus = "birds", chance = 0.05, pool = ["G6", "B6", "D7", "E7"] } = {}) => {
  const calls = [];
  const beats = (mix.n / SR) * (bpm / 60);
  for (let beat = 0; beat < beats - 1; beat += 1) if (r() < chance) {
    const a = pool[Math.floor(r() * pool.length)], b = pool[Math.floor(r() * pool.length)];
    const pan = r() * 1.4 - 0.7;
    calls.push({ note: a, beat: beat + r() * 0.5, len: 0.12, pan }, { note: b, beat: beat + 0.7 + r() * 0.2, len: 0.12, pan });
  }
  play(mix, bus, S.fm({ ratio: 2, index: 0.4, idxDecay: 20, e: { a: 0.005, d: 0.12, s: 0, r: 0.05 } }), calls, bpm, { vel: 0.12, r });
};

export const mixdown = (mix, r, { sends = {}, reverb = {}, echo, tape: tapeOpts = {}, levels = {} } = {}) => {
  const b = mix.buses;
  const ech = echo ? S.delay(S.sum(mix.n, ...echo.from.filter((k) => b[k]).map((k) => [b[k]])), { time: echo.time, fb: echo.fb ?? 0.4, wet: echo.wet ?? 0.35, lp: echo.lp ?? 3000, pingpong: echo.pingpong ?? true }) : null;
  const send = S.sum(mix.n, ...Object.entries(sends).filter(([k]) => b[k]).map(([k, g]) => [b[k], g]), ...(ech ? [[ech]] : []));
  const rv = S.reverb(send, { room: 0.88, damp: 0.45, wet: 0.42, ...reverb });
  const dry = S.sum(mix.n, ...Object.keys(b).map((k) => [b[k], levels[k] ?? 1]));
  return S.normalize(tape(master(mix, [[dry], ...(ech ? [[ech]] : []), [rv]]), r, tapeOpts), 0.89);
};

// ---------------------------------------------------------------- the band

const DRUM_KIT = { kick: softKick, brush, shaker, wood, tom, thud };

/**
 * An area theme. `chords` and `tune` cover its sections; `interlude` adds bars
 * after them where the tune rests and a counter-melody (if any) takes over.
 * The lead plays the first half of the tune, `leadB` the second; every part
 * comes in at its usual level unless the score says otherwise.
 *
 *   lead / leadB      { inst, vel, pan?, octave? }
 *   arp               { inst, idx, step, octave?, vel, pan? } or null
 *   bass              { inst?, pattern, vel } or null
 *   pad, strings      levels (strings come in for the second half)
 *   drone             notes held under the whole loop, or null
 *   drums             { kick?, brush?, shaker?, wood?, tom?, thud? } patterns
 *   counter           { inst, tune, vel, pan? }: a second line, from beat 0
 *   ambience          (mix, r) => void, for the parts round the band
 */
export const theme = (c) => {
  const { seed, bpm, chords: syms, interlude = [], swing = 0, reverb = {}, tape: tapeOpts = {}, ambience } = c;
  const all = [...syms, ...interlude];
  const bars = all.length, r = S.rng(seed);
  const mix = new Mix((bars * 4 * 60) / bpm);
  const chords = all.map(voicing);
  const mel = tune(c.tune);
  const end = syms.length * 4;
  if (mel.length && mel.at(-1).beat + mel.at(-1).len > end + 1e-9) throw new Error("the tune runs past its chords");
  const half = end / 2;
  const up = (o) => (n) => ({ ...n, note: midi(n.note) + 12 * (o ?? 0) });
  const lead = (name, part, notes) =>
    play(mix, name, part.inst, notes.map(up(part.octave)), bpm, { vel: part.vel, r, humanize: 0.012, legato: part.legato ?? 0.95, swing, pan: part.pan ?? 0.08 });
  lead("leadA", c.lead, mel.filter((n) => n.beat < half));
  lead("leadB", c.leadB ?? c.lead, mel.filter((n) => n.beat >= half));
  if (c.answer) play(mix, "answer", c.answer.inst, mel.filter((n) => n.beat >= half + end / 4).map(up(c.answer.octave ?? 1)), bpm, { vel: c.answer.vel, r, pan: 0.4 });
  if (c.counter) play(mix, "counter", c.counter.inst, tune(c.counter.tune).map(up(c.counter.octave)), bpm, { vel: c.counter.vel, r, humanize: 0.012, swing, pan: c.counter.pan ?? -0.15 });
  if (c.arp) play(mix, "arp", c.arp.inst, fix(arp(chords, c.arp.idx, c.arp.step, 4, c.arp.octave ?? 0)), bpm, { vel: c.arp.vel, r, pan: c.arp.pan ?? -0.35, humanize: 0.01, swing });
  play(mix, "pad", c.padInst ?? warmPad(), fix(pads(chords).map((n) => ({ ...n, note: midi(n.note) + 12 * (c.padOctave ?? 1) }))), bpm, { vel: c.pad ?? 0.2, r, legato: 1 });
  if (c.strings) play(mix, "strings", strings(), fix(pads(chords).filter((n) => n.beat >= half)), bpm, { vel: c.strings, r, legato: 1 });
  if (c.bass) play(mix, "bass", c.bass.inst ?? softBass, fix(roots(all.map(rootOf), c.bass.pattern)), bpm, { vel: c.bass.vel, r, swing });
  if (c.drone) play(mix, "drone", cello, fix(c.drone.map((note) => ({ note, beat: 0, len: bars * 4 }))), bpm, { vel: 0.3, r, legato: 1 });
  for (const [part, pattern] of Object.entries(c.drums ?? {})) {
    const [hits, vel = 1] = Array.isArray(pattern) ? pattern : [pattern];
    play(mix, part, DRUM_KIT[part], drums(hits, bars).map((n) => ({ ...n, vel: n.vel * vel })), bpm, { r, humanize: 0.008, swing, pan: part === "shaker" ? 0.4 : part === "wood" ? -0.3 : 0 });
  }
  ambience?.(mix, r);
  const b = mix.buses;
  const music = ["leadA", "leadB", "answer", "counter", "arp", "pad", "strings"].filter((k) => b[k]);
  const echo = c.echo ? S.delay(S.sum(mix.n, ...c.echo.from.filter((k) => b[k]).map((k) => [b[k]])), { time: (60 / bpm) * (c.echo.beats ?? 0.75), fb: c.echo.fb ?? 0.4, wet: c.echo.wet ?? 0.35, lp: 3000 }) : null;
  const send = S.sum(mix.n, ...music.map((k) => [b[k]]), ...(b.drone ? [[b.drone, 0.5]] : []), ...(b.brush ? [[b.brush, 0.4]] : []), ...(echo ? [[echo]] : []), ...(b.drip ? [[b.drip]] : []));
  const rv = S.reverb(send, { room: 0.88, damp: 0.45, wet: 0.42, ...reverb });
  const dry = S.sum(mix.n, ...Object.keys(b).map((k) => [b[k], c.levels?.[k] ?? 1]));
  return S.normalize(tape(master(mix, [[dry], ...(echo ? [[echo]] : []), [rv]]), r, tapeOpts), 0.89);
};

/**
 * A boss fight's track: the area's key and colours made tense, as the Crystal
 * Spider's was in the draft Daniel chose. A restless plucked ostinato, low
 * bowed bass, tremolo strings from bar 5, the area's tune turned urgent from
 * bar 5 to 12, bells answering, and low soft drums: no harsh snare.
 */
export const boss = (c) => {
  const { seed, bpm, loop, turn, ambience } = c;
  const bars = 16, r = S.rng(seed);
  const mix = new Mix((bars * 4 * 60) / bpm);
  const syms = Array.from({ length: bars }, (_, k) => (k >= 12 ? turn[k - 12] : loop[k % loop.length]));
  const chords = syms.map(voicing);
  play(mix, "ost", pizz, fix(arp(chords, [0, 2, 1, 2, 3, 2, 1, 2], 0.5, 4, 1)), bpm, { vel: 0.42, r, pan: -0.25 });
  play(mix, "trem", tremolo(), fix(pads(chords).filter((n) => n.beat >= 16)), bpm, { vel: 0.2, r, legato: 1 });
  play(mix, "low", lowSaw, fix(roots(syms.map(rootOf), [[0, 0.75], [1.5, 0.5], [3, 0.75]])), bpm, { vel: 0.6, r });
  const mel = tune(c.tune, 16);
  play(mix, "lead", c.lead.inst, mel, bpm, { vel: c.lead.vel, r, humanize: 0.008, pan: 0.12, legato: c.lead.legato ?? 0.95 });
  if (c.double) play(mix, "double", c.double.inst, mel.map((n) => ({ ...n, note: midi(n.note) + 12 * (c.double.octave ?? 0) })), bpm, { vel: c.double.vel, r, pan: -0.12 });
  const bells = [];
  for (let k = 0; k < bars; k++) if (k % 2 === 1) c.bells.forEach((n, i) => bells.push({ note: n, beat: k * 4 + 2.5 + i * 0.25, len: 0.3, pan: i - 1 }));
  play(mix, "bell", c.bellInst ?? bell, bells, bpm, { vel: 0.18, r });
  // Drum hits carry their own levels (drums()), as in the draft.
  play(mix, "tom", tom, drums(c.toms ?? "X..x..X.X.....x.", bars), bpm, { r });
  play(mix, "tom2", highTom, drums("............x.x.", bars), bpm, { r, pan: 0.3 });
  play(mix, "brush", brush, drums("....x.......x...", bars), bpm, { r });
  if (c.shaker) play(mix, "shaker", shaker, drums(c.shaker, bars), bpm, { r, pan: 0.4 });
  ambience?.(mix, r);
  const b = mix.buses;
  const send = S.sum(mix.n, [b.ost, 0.6], [b.trem], [b.lead], ...(b.double ? [[b.double]] : []), [b.bell], [b.tom, 0.3]);
  const rv = S.reverb(send, { room: 0.88, damp: 0.45, wet: 0.45 });
  const dry = S.sum(mix.n, ...Object.keys(b).map((k) => [b[k]]));
  return S.normalize(tape(master(mix, [[dry], [rv]]), r, { cut: 7000 }), 0.89);
};


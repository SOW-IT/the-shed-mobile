// A small offline synth: oscillators, instruments, a mixer and a few effects.
// Every sound is generated from scratch: no samples, nothing downloaded.
import { writeFileSync } from "node:fs";

export const SR = 44100;

// Seeded random, so a draft renders the same every time.
export const rng = (seed = 1) => {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
};
// For an instrument played without one: seeded too, so a render is the same every time.
const fallback = rng(99);

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const midi = (name) => {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!m) throw new Error(`bad note ${name}`);
  return 12 * (Number(m[3]) + 1) + NOTE[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
};
export const hz = (n) => 440 * 2 ** (((typeof n === "string" ? midi(n) : n) - 69) / 12);

// polyBLEP for band-limited saw/pulse.
const blep = (t, dt) => {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
};

const env = (i, n, { a = 0.005, d = 0.1, s = 0.7, r = 0.1 }, gateSamples) => {
  const t = i / SR;
  const g = gateSamples / SR;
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

// One-pole and biquad filters, as stateful closures.
export const onePoleLP = (cut) => {
  const k = 1 - Math.exp((-2 * Math.PI * cut) / SR);
  let y = 0;
  return (x) => (y += k * (x - y));
};
export const biquad = (type, freq, q = 0.707) => {
  let b0, b1, b2, a1, a2;
  const set = (f) => {
    const w = (2 * Math.PI * Math.min(f, SR * 0.45)) / SR;
    const cs = Math.cos(w), al = Math.sin(w) / (2 * q);
    const a0 = 1 + al;
    if (type === "lp") { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; }
    else if (type === "hp") { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; }
    else { b0 = al; b1 = 0; b2 = -al; } // band-pass
    a1 = (-2 * cs) / a0; a2 = (1 - al) / a0; b0 /= a0; b1 /= a0; b2 /= a0;
  };
  set(freq);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const f = (x) => {
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    return y;
  };
  f.set = set;
  return f;
};

// ---- Instruments: each returns a mono Float32Array for one note. ----
// args: freq (Hz), dur (s, the gate), vel (0-1), r (rng)

const make = (dur, rel) => new Float32Array(Math.ceil((dur + rel) * SR));

// Detuned saws through a low-pass: strings and pads.
export const saws = ({ voices = 3, detune = 0.006, cut = 1800, q = 0.7, e = { a: 0.35, d: 0.3, s: 0.8, r: 0.6 }, vib = 0.003, cutEnv = 0 } = {}) =>
  (freq, dur, vel, r = fallback) => {
    const out = make(dur, e.r), gate = dur * SR;
    const ph = Array.from({ length: voices }, () => r());
    const det = Array.from({ length: voices }, (_, k) => 1 + detune * (k - (voices - 1) / 2));
    const lp = biquad("lp", cut, q), lp2 = biquad("lp", cut, q);
    const vr = 4.5 + r();
    for (let i = 0; i < out.length; i++) {
      const t = i / SR;
      const fm = 1 + vib * Math.sin(2 * Math.PI * vr * t);
      let v = 0;
      for (let k = 0; k < voices; k++) {
        const dt = (freq * det[k] * fm) / SR;
        v += 2 * ph[k] - 1 - blep(ph[k], dt);
        ph[k] = (ph[k] + dt) % 1;
      }
      const en = env(i, out.length, e, gate);
      if (cutEnv && i % 64 === 0) { lp.set(cut + cutEnv * en); lp2.set(cut + cutEnv * en); }
      out[i] = lp2(lp(v / voices)) * 0.6 * vel * en;
    }
    return out;
  };

// Karplus-Strong pluck: harp, pizzicato, guitar-ish.
export const pluck = ({ decay = 0.996, bright = 0.5, body = 0, r: rel = 0.3 } = {}) =>
  (freq, dur, vel, r = fallback) => {
    const total = dur + rel + 1.2;
    const out = new Float32Array(Math.ceil(total * SR));
    const N = Math.max(2, Math.round(SR / freq));
    const buf = new Float32Array(N);
    const lp = onePoleLP(2000 + bright * 8000);
    for (let k = 0; k < N; k++) buf[k] = lp(r() * 2 - 1);
    let idx = 0, prev = 0;
    const gate = dur * SR;
    for (let i = 0; i < out.length; i++) {
      const cur = buf[idx];
      const next = (cur + prev) * 0.5 * decay;
      prev = cur;
      buf[idx] = next;
      idx = (idx + 1) % N;
      let damp = 1;
      if (i > gate) damp = Math.max(0, 1 - (i - gate) / (rel * SR));
      out[i] = cur * vel * damp * 0.8;
    }
    if (body) {
      const bp = biquad("bp", body, 1.2);
      for (let i = 0; i < out.length; i++) out[i] += bp(out[i]) * 0.5;
    }
    return out;
  };

// Flute: sine with a little 2nd/3rd harmonic, breath noise, delayed vibrato.
export const flute = ({ e = { a: 0.08, d: 0.1, s: 0.85, r: 0.15 }, breath = 0.08 } = {}) =>
  (freq, dur, vel, r = fallback) => {
    const out = make(dur, e.r), gate = dur * SR;
    const bp = biquad("bp", freq * 2, 2);
    let ph = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / SR;
      const vibAmt = t > 0.25 ? 0.004 * Math.min(1, (t - 0.25) * 3) : 0;
      const f = freq * (1 + vibAmt * Math.sin(2 * Math.PI * 5 * t));
      ph += f / SR;
      const p = 2 * Math.PI * ph;
      const en = env(i, out.length, e, gate);
      const chiff = t < 0.06 ? (1 - t / 0.06) * 0.25 : 0;
      const v = Math.sin(p) + 0.12 * Math.sin(2 * p) + 0.05 * Math.sin(3 * p) + bp(r() * 2 - 1) * (breath + chiff);
      out[i] = v * 0.45 * vel * en * (1 + 0.04 * Math.sin(2 * Math.PI * 5 * t));
    }
    return out;
  };

// FM: electric piano, bells, glock.
export const fm = ({ ratio = 1, index = 2, idxDecay = 3, e = { a: 0.002, d: 1.2, s: 0, r: 0.3 }, tine = 0, tineRatio = 14 } = {}) =>
  (freq, dur, vel) => {
    const out = make(dur, e.r), gate = dur * SR;
    for (let i = 0; i < out.length; i++) {
      const t = i / SR;
      const I = index * Math.exp(-idxDecay * t) * (0.5 + vel * 0.5);
      let v = Math.sin(2 * Math.PI * freq * t + I * Math.sin(2 * Math.PI * freq * ratio * t));
      if (tine) v += tine * Math.exp(-30 * t) * Math.sin(2 * Math.PI * freq * tineRatio * t);
      out[i] = v * 0.45 * vel * env(i, out.length, e, gate);
    }
    return out;
  };

// ---- Drums (freq unused) ----
export const kick = ({ from = 150, to = 45, sweep = 0.05, len = 0.35, click = 0.3 } = {}) =>
  (_f, _d, vel) => {
    const out = new Float32Array(Math.ceil(len * SR));
    let ph = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / SR;
      const f = to + (from - to) * Math.exp(-t / sweep);
      ph += f / SR;
      const a = Math.exp(-t / (len * 0.35));
      out[i] = (Math.sin(2 * Math.PI * ph) + (t < 0.004 ? click * (1 - t / 0.004) : 0)) * a * vel;
    }
    return out;
  };
export const noiseHit = ({ len = 0.15, hp = 0, lp = 0, bp = 0, q = 1, tone = 0, toneDecay = 0.04, decay = 0.05, periodic = 0 } = {}) =>
  (_f, _d, vel, r = fallback) => {
    const out = new Float32Array(Math.ceil(len * SR));
    const fh = hp ? biquad("hp", hp) : null, fl = lp ? biquad("lp", lp) : null, fb = bp ? biquad("bp", bp, q) : null;
    let held = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / SR;
      let n;
      if (periodic) { if (i % periodic === 0) held = r() < 0.5 ? -1 : 1; n = held; } else n = r() * 2 - 1;
      if (fh) n = fh(n);
      if (fl) n = fl(n);
      if (fb) n = fb(n) * 2;
      let v = n * Math.exp(-t / decay);
      if (tone) v += Math.sin(2 * Math.PI * tone * t) * Math.exp(-t / toneDecay) * 0.7;
      out[i] = v * vel * Math.min(1, (out.length - i) / 200);
    }
    return out;
  };

// ---- Mixer ----
export class Mix {
  constructor(seconds, { loop = true } = {}) {
    this.n = Math.ceil(seconds * SR);
    this.loop = loop;
    this.buses = {};
  }
  bus(name) {
    return (this.buses[name] ??= { L: new Float32Array(this.n), R: new Float32Array(this.n) });
  }
  // Adds a mono note at time t (s); notes past the end wrap to the start when looping.
  add(name, t, mono, { gain = 1, pan = 0 } = {}) {
    const b = this.bus(name);
    const gl = gain * Math.cos(((pan + 1) * Math.PI) / 4), gr = gain * Math.sin(((pan + 1) * Math.PI) / 4);
    let j = Math.round(t * SR);
    for (let i = 0; i < mono.length; i++, j++) {
      let k = j;
      if (k >= this.n) { if (!this.loop) break; k %= this.n; }
      if (k < 0) continue;
      b.L[k] += mono[i] * gl;
      b.R[k] += mono[i] * gr;
    }
  }
}

// Effects run over the loop twice and keep the second pass, so tails wrap seamlessly.
const twice = (x, loop) => {
  if (!loop) return x;
  const y = new Float32Array(x.length * 2);
  y.set(x); y.set(x, x.length);
  return y;
};
const secondHalf = (y, n, loop) => (loop ? y.subarray(n, 2 * n) : y);

export const reverb = ({ L, R }, { room = 0.84, damp = 0.3, wet = 1, loop = true } = {}) => {
  const n = L.length;
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
  const aps = [556, 441, 341, 225];
  const run = (x, spread) => {
    const xin = twice(x, loop);
    const out = new Float32Array(xin.length);
    for (const c of combs) {
      const len = Math.round(((c + spread) * SR) / 44100);
      const buf = new Float32Array(len);
      let idx = 0, store = 0;
      for (let i = 0; i < xin.length; i++) {
        const o = buf[idx];
        store = o * (1 - damp) + store * damp;
        buf[idx] = xin[i] * 0.015 + store * room;
        idx = (idx + 1) % len;
        out[i] += o;
      }
    }
    for (const a of aps) {
      const len = Math.round(((a + spread) * SR) / 44100);
      const buf = new Float32Array(len);
      let idx = 0;
      for (let i = 0; i < out.length; i++) {
        const b = buf[idx];
        buf[idx] = out[i] + b * 0.5;
        out[i] = b - out[i];
        idx = (idx + 1) % len;
      }
    }
    return secondHalf(out, n, loop).map((v) => v * wet);
  };
  return { L: run(L, 0), R: run(R, 23) };
};

/**
 * An echo, each repeat duller (`lp`), and by default bouncing left and right.
 * Run over the loop twice, like the reverb, so echoes wrap round the seam.
 */
export const delay = ({ L, R }, { time = 0.375, fb = 0.4, wet = 0.5, pingpong = true, lp = 3500, loop = true } = {}) => {
  const n = L.length;
  const xl = twice(L, loop), xr = twice(R, loop);
  const d = Math.round(time * SR);
  const ol = new Float32Array(xl.length), or = new Float32Array(xr.length);
  const fl = onePoleLP(lp), fr = onePoleLP(lp);
  for (let i = 0; i < xl.length; i++) {
    const dl = i >= d ? ol[i - d] : 0, dr = i >= d ? or[i - d] : 0;
    if (pingpong) {
      ol[i] = fl((xl[i] + xr[i]) * 0.5 + dr * fb);
      or[i] = fr(dl * fb);
    } else {
      ol[i] = fl(xl[i] + dl * fb);
      or[i] = fr(xr[i] + dr * fb);
    }
  }
  return { L: secondHalf(ol, n, loop).map((v) => v * wet), R: secondHalf(or, n, loop).map((v) => v * wet) };
};

export const sum = (n, ...parts) => {
  const L = new Float32Array(n), R = new Float32Array(n);
  for (const [p, g = 1] of parts) for (let i = 0; i < n; i++) { L[i] += p.L[i] * g; R[i] += p.R[i] * g; }
  return { L, R };
};

export const normalize = ({ L, R }, peak = 0.9) => {
  let m = 1e-9;
  for (let i = 0; i < L.length; i++) m = Math.max(m, Math.abs(L[i]), Math.abs(R[i]));
  const g = peak / m;
  return { L: L.map((v) => v * g), R: R.map((v) => v * g) };
};

/** Writes 16-bit PCM: stereo, or mono (`channels: 1`, from L). */
export const writeWav = (path, { L, R }, { channels = 2 } = {}) => {
  const n = L.length, block = 2 * channels;
  const buf = Buffer.alloc(44 + n * block);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * block, 4); buf.write("WAVE", 8);
  buf.write("fmt ", 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(channels, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * block, 28); buf.writeUInt16LE(block, 32); buf.writeUInt16LE(16, 34);
  buf.write("data", 36); buf.writeUInt32LE(n * block, 40);
  const sample = (v) => Math.max(-32767, Math.min(32767, Math.round(v * 32767)));
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(sample(L[i]), 44 + i * block);
    if (channels === 2) buf.writeInt16LE(sample(R[i]), 46 + i * block);
  }
  writeFileSync(path, buf);
};

// ---- Sequencing helpers ----
// A melody line: "E5:1 G5:.5 r:1 ..." (beats). Returns [{note, beat, len}].
export const line = (text, startBeat = 0) => {
  const out = [];
  let b = startBeat;
  for (const tok of text.trim().split(/\s+/)) {
    const [n, l] = tok.split(":");
    const len = Number(l);
    if (n !== "r") out.push({ note: n, beat: b, len });
    b += len;
  }
  return { notes: out, end: b };
};

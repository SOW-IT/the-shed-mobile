import * as S from "./engine.mjs";
import { epiano, glock, harp } from "./kit.mjs";

const { hz, Mix, SR } = S;

const fadeEnd = (i, n, seconds = 0.02) => Math.min(1, (n - 1 - i) / (seconds * SR));

const modes = (parts, { len = 0.3, attack = 0.0008 } = {}) => {
  const n = Math.ceil(len * SR), out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let v = 0;
    for (const [freq, level, decay] of parts) v += Math.sin(2 * Math.PI * freq * t) * level * Math.exp(-t / decay);
    out[i] = v * Math.min(1, t / attack) * fadeEnd(i, n);
  }
  return out;
};

const glide = ({ from, to, len, decay, attack = 0.004 }) => {
  const n = Math.ceil(len * SR), out = new Float32Array(n);
  let turn = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    turn += (from * (to / from) ** (t / len)) / SR;
    out[i] = Math.sin(2 * Math.PI * turn) * Math.min(1, t / attack) * Math.exp(-t / decay) * fadeEnd(i, n, 0.006);
  }
  return out;
};

const wash = (r, { len, from, to, q = 0.8, attack, decay }) => {
  const n = Math.ceil(len * SR), out = new Float32Array(n), band = S.biquad("bp", from, q), soft = S.biquad("lp", 5200, 0.7);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    if (i % 32 === 0) band.set(from * (to / from) ** (t / len));
    out[i] = soft(band(r() * 2 - 1)) * Math.min(1, t / attack) * Math.exp(-t / decay) * fadeEnd(i, n);
  }
  return out;
};

const made = (seed, seconds, peak, wet, build) => ({
  peak,
  render: () => {
    const r = S.rng(seed), mix = new Mix(seconds, { loop: false });
    build(mix, r);
    const dry = mix.bus("x");
    const room = S.reverb(dry, { room: 0.62, damp: 0.6, wet, loop: false });
    const { L, R } = S.sum(mix.n, [dry], [room]);
    const settle = (side) => side.map(S.biquad("hp", 45, 0.7)).map((v, i) => v * fadeEnd(i, side.length));
    return { L: settle(L), R: settle(R) };
  },
});

const knockOf = (size) => modes([[430 / size, 0.9, 0.03], [905 / size, 0.55, 0.018], [1610 / size, 0.28, 0.01], [205 / size, 0.4, 0.045]], { len: 0.26 });

export const GOLF = {
  putt: made(1, 0.32, 0.6, 0.12, (m, r) => {
    m.add("x", 0, modes([[1180, 0.7, 0.016], [2260, 0.3, 0.008], [520, 0.55, 0.026], [180, 0.35, 0.04]], { len: 0.22 }));
    m.add("x", 0, wash(r, { len: 0.03, from: 2600, to: 1400, attack: 0.001, decay: 0.006 }), { gain: 0.35 });
  }),
  rail: made(2, 0.36, 0.62, 0.16, (m) => m.add("x", 0, knockOf(1))),
  post: made(3, 0.42, 0.55, 0.14, (m) => {
    m.add("x", 0, glide({ from: 620, to: 330, len: 0.3, decay: 0.07, attack: 0.002 }), { gain: 0.8 });
    m.add("x", 0, modes([[1240, 0.25, 0.05], [310, 0.5, 0.05]], { len: 0.28 }));
  }),
  land: made(4, 0.3, 0.45, 0.06, (m) => m.add("x", 0, glide({ from: 190, to: 85, len: 0.22, decay: 0.05 }))),
  sand: made(5, 0.42, 0.34, 0.03, (m, r) => m.add("x", 0, wash(r, { len: 0.38, from: 2300, to: 1100, q: 0.6, attack: 0.018, decay: 0.09 }))),
  splash: made(6, 1.05, 0.55, 0.2, (m, r) => {
    m.add("x", 0, glide({ from: 330, to: 120, len: 0.16, decay: 0.05 }), { gain: 0.7 });
    m.add("x", 0.01, wash(r, { len: 0.7, from: 1700, to: 520, q: 0.7, attack: 0.012, decay: 0.15 }), { gain: 1.1 });
    for (const [at, from] of [[0.16, 480], [0.25, 640], [0.33, 540], [0.45, 820]]) m.add("x", at, glide({ from, to: from * 1.9, len: 0.07, decay: 0.03, attack: 0.008 }), { gain: 0.32 });
  }),
  cup: made(7, 0.85, 0.62, 0.2, (m) => {
    let at = 0;
    for (const [level, size] of [[1, 1.25], [0.62, 1.12], [0.42, 1.2], [0.28, 1.1], [0.16, 1.16]]) {
      m.add("x", at, modes([[610 / size, 0.8, 0.05], [1330 / size, 0.35, 0.025], [265 / size, 0.6, 0.07]], { len: 0.3 }), { gain: level });
      at += 0.055 + level * 0.075;
    }
  }),
  ace: made(8, 2.6, 0.66, 0.42, (m, r) => {
    ["G4", "B4", "D5", "G5", "B5", "D6"].forEach((name, i) => m.add("x", 0.3 + i * 0.085, harp({ r: 0.9 })(hz(name), 0.7, 0.5, r)));
    ["D6", "G6"].forEach((name, i) => m.add("x", 0.86 + i * 0.12, glock(hz(name), 0.7, 0.2)));
    for (const name of ["G4", "D5", "B5"]) m.add("x", 0.86, epiano(hz(name), 0.8, 0.26));
  }),
  round: made(9, 2.4, 0.6, 0.4, (m, r) => {
    for (const [at, names] of [[0.3, ["C5", "E5", "G5"]], [0.55, ["D5", "F#5", "A5"]], [0.86, ["G4", "D5", "G5", "B5"]]]) {
      names.forEach((name, i) => m.add("x", at + i * 0.018, harp({ r: 0.8 })(hz(name), 0.6, 0.42, r)));
      m.add("x", at, epiano(hz(names[0]), 0.5, 0.2));
    }
    m.add("x", 0.92, glock(hz("D6"), 0.7, 0.14));
  }),
};

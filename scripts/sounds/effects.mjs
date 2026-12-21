// The effects, each an original sound rendered by the synth: soft and round,
// so they sit under the music (the style Daniel chose in the second drafts).
// Each is { render, peak }: `peak` sets how loud it is beside the others, so
// a button's tap sits well under a level-up.
import * as S from "./engine.mjs";
import { epiano, flute, glock, harp, strings, tape, warmPad } from "./kit.mjs";

const { hz, Mix, SR } = S;

// A short sound with a little room and tape warmth.
const finish = (mix, r, wet = 0.3) => {
  const room = S.reverb(mix.bus("x"), { room: 0.82, damp: 0.5, wet, loop: false });
  return tape(S.sum(mix.n, [mix.bus("x")], [room]), r, { loop: false, wow: 0.0003, cut: 7000, hiss: 0.001, crackle: 0 });
};

/** The last 20 ms faded out, so a tail still ringing at the end can't click. */
const tailOut = ({ L, R }) => {
  const k = Math.round(0.02 * SR), n = L.length;
  for (let i = 0; i < k; i++) {
    const g = i / k;
    L[n - 1 - i] *= g;
    R[n - 1 - i] *= g;
  }
  return { L, R };
};

/** Noise through a band that sweeps from `from` to `to` Hz, swelling in and out over `len` s: a swish through the air. */
const whoosh = (r, { len = 0.18, from = 900, to = 3700, q = 1.2, level = 1 } = {}) => {
  const n = Math.ceil(len * SR), out = new Float32Array(n), bp = S.biquad("bp", from, q);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    if (i % 32 === 0) bp.set(from + (to - from) * (t / len));
    out[i] = bp(r() * 2 - 1) * Math.sin((Math.PI * t) / len) * level;
  }
  return out;
};

/** A soft voiced "oof", its pitch falling: a monster hurt. `pitch` sets its size (low for big). */
const oof = (r, { pitch = 200, len = 0.3, formant = 550 } = {}) => {
  const n = Math.ceil(len * SR), out = new Float32Array(n), bp = S.biquad("bp", formant, 3), lp = S.biquad("lp", 1200, 0.7);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    ph = (ph + (pitch * Math.exp(-t * 2.5)) / SR) % 1;
    out[i] = lp(bp(2 * ph - 1)) * Math.min(1, t / 0.01) * Math.exp(-t / (len / 3)) * 2;
  }
  return out;
};

/** A pitch that glides from `from` to `to` Hz under a soft envelope: a chirp, a zap, a rising shimmer. */
const glide = ({ from, to, len, shape = "sine", decay = len / 2, attack = 0.005 }) => {
  const n = Math.ceil(len * SR), out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR, f = from * (to / from) ** (t / len);
    ph = (ph + f / SR) % 1;
    const wave = shape === "tri" ? 1 - 4 * Math.abs(ph - 0.5) : Math.sin(2 * Math.PI * ph);
    out[i] = wave * Math.min(1, t / attack) * Math.exp(-t / decay) * fadeEnd(i, n);
  }
  return out;
};

const bell = S.fm({ ratio: 2.76, index: 1.5, idxDecay: 10, e: { a: 0.001, d: 0.3, s: 0, r: 0.1 } });
const wood = S.noiseHit({ len: 0.06, bp: 1400, q: 4, decay: 0.012, tone: 0.4, toneDecay: 0.015 });
const patter = (_f, _d, vel, r) => {
  const x = S.noiseHit({ len: 0.05, lp: 900, decay: 0.012 })(0, 0, vel * 1.6, r), a = Math.round(0.008 * SR);
  for (let i = 0; i < a; i++) x[i] *= i / a;
  return x;
};
const smack = S.noiseHit({ len: 0.09, bp: 1600, q: 0.9, decay: 0.016 });
const thud = (from = 130, to = 60, len = 0.22, click = 0.15) => S.kick({ from, to, sweep: 0.03, len, click });
const clink = S.fm({ ratio: 3.17, index: 1.3, idxDecay: 25, e: { a: 0.001, d: 0.16, s: 0, r: 0.05 } });
const brass = S.saws({ voices: 3, detune: 0.004, cut: 1100, q: 1, e: { a: 0.04, d: 0.5, s: 0.7, r: 0.7 }, vib: 0.003, cutEnv: 2000 });
const hornCall = S.saws({ voices: 2, detune: 0.003, cut: 1300, q: 0.9, e: { a: 0.05, d: 0.25, s: 0.8, r: 0.35 }, vib: 0.003, cutEnv: 700 });
const aah = S.saws({ voices: 4, detune: 0.007, cut: 1000, e: { a: 0.14, d: 0.3, s: 0.85, r: 0.7 }, vib: 0.005, cutEnv: 500 });

const fadeEnd = (i, n) => Math.min(1, (n - i) / (0.006 * SR));

const gather = (r, { len = 0.45, from = 300, to = 2200, level = 1 } = {}) => {
  const n = Math.ceil(len * SR), out = new Float32Array(n), bp = S.biquad("bp", from, 1.8), lp = S.biquad("lp", from * 2, 0.7);
  const release = Math.round(0.04 * SR);
  for (let i = 0; i < n; i++) {
    const p = i / n, f = from * (to / from) ** p;
    if (i % 32 === 0) { bp.set(f); lp.set(f * 1.6); }
    out[i] = lp(bp(r() * 2 - 1)) * p ** 2.2 * level * 2.2 * Math.min(1, (n - i) / release) ** 2;
  }
  return out;
};

const fmZap = ({ from, to, len, ratio = 1.41, index = 2, wobble = 9 }) => {
  const n = Math.ceil(len * SR), out = new Float32Array(n);
  let pc = 0, pm = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR, f = from * (to / from) ** (t / len) * (1 + 0.03 * Math.sin(2 * Math.PI * wobble * t));
    pc += f / SR;
    pm += (f * ratio) / SR;
    out[i] = Math.sin(2 * Math.PI * pc + index * Math.exp(-t / (len / 2)) * Math.sin(2 * Math.PI * pm)) * Math.min(1, t / 0.004) * Math.exp(-t / (len / 2.5)) * fadeEnd(i, n);
  }
  return out;
};

const charge = ({ len = 0.45, from = 170, to = 640, ratio = 1.41, index = 5 } = {}) => {
  const n = Math.ceil(len * SR), out = new Float32Array(n);
  let pc = 0, pm = 0;
  for (let i = 0; i < n; i++) {
    const p = i / n, f = from * (to / from) ** (p * p);
    pc += f / SR;
    pm += (f * ratio) / SR;
    out[i] = Math.sin(2 * Math.PI * pc + index * p * p * Math.sin(2 * Math.PI * pm)) * p ** 1.6 * fadeEnd(i, n);
  }
  return out;
};

const shimmerFall = (r, { len = 0.75, base = 880, fall = 0.5, ratios = [1, 1.37, 2.13, 2.71, 3.58] } = {}) => {
  const n = Math.ceil(len * SR), out = new Float32Array(n), ph = ratios.map(() => r());
  for (let i = 0; i < n; i++) {
    const t = i / SR, drop = fall ** (t / len);
    let v = 0;
    ratios.forEach((k, j) => {
      ph[j] = (ph[j] + (base * k * drop * (1 + 0.003 * (j - 2))) / SR) % 1;
      v += (Math.sin(2 * Math.PI * ph[j]) * Math.exp(-t / (0.35 / (1 + j * 0.35)))) / (1 + j * 0.6);
    });
    out[i] = v * Math.min(1, t / 0.03) * (0.75 + 0.25 * Math.sin(2 * Math.PI * 13 * t)) * 0.6 * fadeEnd(i, n);
  }
  return out;
};

const rustle = (r, len = 0.25) => {
  const n = Math.ceil(len * SR), out = new Float32Array(n), hp = S.biquad("hp", 2500, 0.7), smooth = S.onePoleLP(25);
  let g = 0;
  for (let i = 0; i < n; i++) {
    if (i % 220 === 0) g = r() ** 2;
    out[i] = hp(r() * 2 - 1) * smooth(g) * Math.sin((Math.PI * i) / n) * 1.2;
  }
  return out;
};

const sizzle = (r, len) => {
  const n = Math.ceil(len * SR), out = new Float32Array(n), hp = S.biquad("hp", 5000, 0.7);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    out[i] = hp(r() * 2 - 1) * Math.min(1, t / 0.05) * Math.exp(-t / 0.45) * fadeEnd(i, n);
  }
  return out;
};

/** Builds an effect `len` seconds long from `draw(mix, r)`, with `wet` room, at `peak`. */
const fx = (seed, len, wet, peak, draw) => ({
  peak,
  render: () => {
    const r = S.rng(seed);
    const mix = new Mix(len, { loop: false });
    draw(mix, r);
    return tailOut(finish(mix, r, wet));
  },
});

// ---------------------------------------------------------------- basic attacks, one per class

/** A sword's swing (the Warrior, and anyone before they choose a class): the draft's swoosh. */
const swingSword = fx(101, 0.45, 0.15, 0.5, (m, r) => m.add("x", 0, whoosh(r), { pan: -0.15 }));
/** A Mage's staff: a soft rising tone and a short rising FM zap. */
const swingStaff = fx(102, 0.9, 0.3, 0.45, (m) => {
  m.add("x", 0, glide({ from: 500, to: 1400, len: 0.18, shape: "tri", decay: 0.12 }));
  m.add("x", 0.05, fmZap({ from: 700, to: 1700, len: 0.3, index: 2.5 }), { gain: 0.5, pan: 0.15 });
});
/** An Archer's bow: a low string twang and the arrow's short hiss. */
const swingBow = fx(103, 0.55, 0.15, 0.5, (m, r) => {
  m.add("x", 0, S.pluck({ decay: 0.985, bright: 0.7, body: 180, r: 0.1 })(hz("E3"), 0.15, 0.6, r));
  m.add("x", 0.02, whoosh(r, { len: 0.12, from: 2500, to: 5000, q: 1.5, level: 0.6 }), { pan: 0.2 });
});
/** A Rogue's dagger: a quick, light, high flick. */
const swingDagger = fx(104, 0.35, 0.12, 0.45, (m, r) => m.add("x", 0, whoosh(r, { len: 0.1, from: 1800, to: 5200, q: 1.6 }), { pan: 0.15 }));

// ---------------------------------------------------------------- skills, by family

/** A heavy strike (Heavy attack, Stagger Blow, the claws, the stabs): a deeper swoosh with weight. */
const skillStrike = fx(111, 0.6, 0.2, 0.6, (m, r) => {
  m.add("x", 0, whoosh(r, { len: 0.24, from: 500, to: 2600, q: 1 }));
  m.add("x", 0.16, thud(110, 50, 0.3, 0.1)(0, 0, 0.6));
});
/** A spin (Tempest, Cyclone, Blade Storm): three swooshes going round. */
const skillSpin = fx(112, 0.8, 0.2, 0.55, (m, r) => {
  for (let k = 0; k < 3; k++) m.add("x", k * 0.13, whoosh(r, { len: 0.16, from: 900 + k * 300, to: 3300, level: 1 - k * 0.15 }), { pan: [-0.6, 0.6, 0][k] });
});
/** A rush (Dash, Pierce, Juggernaut, Battering Ram): a low push of air. */
const skillRush = fx(113, 0.6, 0.15, 0.55, (m, r) => {
  m.add("x", 0, whoosh(r, { len: 0.32, from: 300, to: 1400, q: 0.8 }));
  m.add("x", 0, thud(80, 45, 0.25, 0)(0, 0, 0.4));
});
/** A blink or a dodge (Warp, Blink, Shadow Step, Smoke Bomb, Backstab): a quick "fwip" of air in and back out on the other side, with a faint rising pitch and a tiny flick. */
const skillBlink = fx(114, 0.7, 0.35, 0.45, (m, r) => {
  m.add("x", 0, whoosh(r, { len: 0.1, from: 1500, to: 6500, q: 1.4, level: 1 }), { pan: -0.4 });
  m.add("x", 0.1, whoosh(r, { len: 0.12, from: 6500, to: 2000, q: 1.4, level: 0.8 }), { pan: 0.4 });
  m.add("x", 0, glide({ from: 700, to: 2400, len: 0.18, decay: 0.08 }), { pan: -0.3, gain: 0.35 });
  m.add("x", 0.16, glide({ from: 2800, to: 5200, len: 0.08, decay: 0.03 }), { pan: 0.4, gain: 0.35 });
});
/** Fire (Fireball, Pyroblast, the meteors): a soft whoomph with warmth. */
const skillFire = fx(115, 0.9, 0.3, 0.6, (m, r) => {
  const n = Math.ceil(0.5 * SR), out = new Float32Array(n), lp = S.biquad("lp", 300, 0.8);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    if (i % 32 === 0) lp.set(300 + 1500 * Math.min(1, t / 0.12) * Math.exp(-t / 0.4));
    out[i] = lp(r() * 2 - 1) * Math.min(1, t / 0.04) * Math.exp(-t / 0.18) * 1.6;
  }
  m.add("x", 0, out);
  m.add("x", 0, thud(90, 40, 0.35, 0)(0, 0, 0.5));
});
/** Arcane Orb's cast: energy drawn inward (rising filtered noise and an FM tone), let go as a soft thump with an inharmonic shimmer falling away. */
const skillArcane = fx(116, 1.5, 0.4, 0.5, (m, r) => {
  m.add("x", 0, gather(r, { level: 0.5 }));
  m.add("x", 0, charge(), { gain: 0.35 });
  m.add("x", 0.45, thud(85, 38, 0.35, 0)(0, 0, 0.7));
  m.add("x", 0.45, shimmerFall(r), { pan: 0.15, gain: 0.5 });
});
const skillArcaneBurst = fx(123, 1.3, 0.45, 0.6, (m, r) => {
  m.add("x", 0, charge({ len: 0.08, from: 300, to: 1000, index: 3 }), { gain: 0.3 });
  m.add("x", 0.06, thud(70, 32, 0.5, 0)(0, 0, 0.65));
  m.add("x", 0.06, S.noiseHit({ len: 0.35, lp: 1000, decay: 0.1 })(0, 0, 0.6, r));
  m.add("x", 0.06, shimmerFall(r, { len: 1, base: 1150, fall: 0.35 }), { gain: 0.9 });
});
const skillArcaneChain = fx(124, 1.2, 0.4, 0.55, (m, r) => {
  [[0, 1250], [0.16, 990], [0.32, 780]].forEach(([at, base], i) => {
    m.add("x", at, charge({ len: 0.06, from: 300, to: 900, index: 3 }), { gain: 0.2 });
    m.add("x", at + 0.06, thud(95 - i * 10, 45, 0.22, 0)(0, 0, 0.55 - i * 0.08));
    m.add("x", at + 0.06, shimmerFall(r, { len: 0.55, base, fall: 0.6 }), { pan: (i - 1) * 0.5, gain: 0.4 });
  });
});
/** Healing (Guardian Light, Group Heal, Sanctuary, Hallowed Ground, Lifeward): a soft sung "aah" swelling with a breath of air, and drifting motes of light. */
const skillHeal = fx(117, 1.6, 0.5, 0.55, (m, r) => {
  for (const n of ["C4", "G4", "E5"]) m.add("x", 0, aah(hz(n), 0.6, 0.3, r));
  m.add("x", 0, whoosh(r, { len: 0.9, from: 600, to: 2400, q: 0.7, level: 0.25 }));
  [["E6", 0.1], ["A6", 0.22], ["D6", 0.3], ["G6", 0.42], ["C7", 0.55], ["E7", 0.68]].forEach(([n, at]) =>
    m.add("x", at + r() * 0.03, glide({ from: hz(n), to: hz(n) * 1.03, len: 0.35, decay: 0.1, attack: 0.02 }), { pan: r() * 1.4 - 0.7, gain: 0.18 }));
});
/** Arrows loosed together (the shots and volleys): quick twangs, one after another. */
const skillVolley = fx(118, 0.7, 0.15, 0.55, (m, r) => {
  for (let k = 0; k < 3; k++) {
    m.add("x", k * 0.08, S.pluck({ decay: 0.985, bright: 0.7, body: 180, r: 0.1 })(hz(["E3", "G3", "A3"][k]), 0.12, 0.5, r), { pan: (k - 1) * 0.4 });
    m.add("x", k * 0.08 + 0.02, whoosh(r, { len: 0.1, from: 2600, to: 5000, q: 1.5, level: 0.5 }), { pan: (k - 1) * 0.4 });
  }
});
/** Arrows from the sky (Arrow Rain, Arrow Storm, Storm Wall, the stars): a falling hiss and soft patter. */
const skillRain = fx(119, 1.1, 0.3, 0.5, (m, r) => {
  m.add("x", 0, whoosh(r, { len: 0.5, from: 5000, to: 1500, q: 1, level: 0.8 }));
  for (let k = 0; k < 7; k++) m.add("x", 0.45 + k * 0.06 + r() * 0.03, patter(0, 0, 0.35 + r() * 0.2, r), { pan: r() * 1.4 - 0.7 });
});
/** A shout or a brace (Rallying Cry, Thornwall): a low horn-like swell. */
const skillShout = fx(120, 1.2, 0.35, 0.55, (m, r) => {
  const horn = S.saws({ voices: 2, detune: 0.003, cut: 900, q: 0.9, e: { a: 0.06, d: 0.3, s: 0.8, r: 0.4 }, vib: 0.003, cutEnv: 400 });
  for (const n of ["A2", "E3", "A3"]) m.add("x", 0, horn(hz(n), 0.45, 0.4, r));
  m.add("x", 0, thud(100, 45, 0.3, 0)(0, 0, 0.5));
});
/** The hawk (Hawk Companion and its upgrades): two bright falling chirps. */
const skillHawk = fx(121, 0.7, 0.3, 0.3, (m) => {
  m.add("x", 0, glide({ from: 3200, to: 2200, len: 0.14, decay: 0.08 }), { pan: 0.3 });
  m.add("x", 0.18, glide({ from: 3000, to: 1800, len: 0.2, decay: 0.12 }), { pan: 0.4 });
});
/** An ultimate (Arcane Beam, Gale Arrow, Rage, Shadow Veil): a rising swell and a climbing tone that break into a low boom, a brass chord and a bright sizzle. */
const ultimate = fx(122, 2.2, 0.5, 0.708, (m, r) => {
  m.add("x", 0, whoosh(r, { len: 0.5, from: 300, to: 3000, q: 0.8, level: 0.7 }));
  m.add("x", 0, glide({ from: 110, to: 440, len: 0.45, decay: 0.5, attack: 0.3 }), { gain: 0.25 });
  ["D3", "A3", "D4", "F#4"].forEach((n, i) => m.add("x", 0.42, brass(hz(n), 0.9, 0.45, r), { pan: (i - 1.5) / 4 }));
  m.add("x", 0.4, thud(70, 30, 0.7, 0.1)(0, 0, 0.9));
  m.add("x", 0.42, sizzle(r, 1.4), { gain: 0.3 });
});

// ---------------------------------------------------------------- hits and monsters

/** A hit landing: a noise smack over a thud. */
const hit = fx(131, 0.45, 0.15, 0.55, (m, r) => {
  m.add("x", 0, smack(0, 0, 1, r));
  m.add("x", 0, thud()(0, 0, 0.45));
});
/** A critical hit: a harder thump with a crack, a low metal clang and a steely shing falling away. */
const crit = fx(132, 0.6, 0.2, 0.65, (m, r) => {
  m.add("x", 0, thud(170, 45, 0.32, 0.35)(0, 0, 0.7));
  m.add("x", 0, S.noiseHit({ len: 0.12, hp: 1800, decay: 0.025 })(0, 0, 0.7, r), { pan: 0.15 });
  m.add("x", 0.005, bell(hz("D#4"), 0.2, 0.45));
  m.add("x", 0.012, bell(hz("A4"), 0.2, 0.3), { pan: -0.2 });
  m.add("x", 0.02, glide({ from: 2600, to: 900, len: 0.16, shape: "tri", decay: 0.06 }), { pan: 0.25, gain: 0.4 });
});
/** A small monster hurt (snails, slimes, bats): a high little "oof". */
const hurtSmall = fx(133, 0.4, 0.15, 0.4, (m, r) => {
  m.add("x", 0, oof(r, { pitch: 340, len: 0.2, formant: 800 }));
});
/** A middling one (pigs, wolves, skeletons): the draft's "oof". */
const hurtMid = fx(134, 0.55, 0.18, 0.45, (m, r) => {
  m.add("x", 0, oof(r));
  m.add("x", 0, S.noiseHit({ len: 0.08, lp: 600, decay: 0.03 })(0, 0, 0.5, r));
});
/** A big one (bulls, golems, yetis, every boss): low and heavy. */
const hurtBig = fx(135, 0.8, 0.2, 0.55, (m, r) => {
  m.add("x", 0, oof(r, { pitch: 110, len: 0.45, formant: 380 }));
  m.add("x", 0, thud(80, 38, 0.35, 0)(0, 0, 0.5));
});
/** A monster beaten: a soft puff, a falling glide and a longer, lower puff. */
const defeated = fx(136, 0.9, 0.35, 0.5, (m, r) => {
  m.add("x", 0, S.noiseHit({ len: 0.25, lp: 1600, decay: 0.08 })(0, 0, 0.5, r));
  m.add("x", 0.05, glide({ from: 520, to: 140, len: 0.3, shape: "tri", decay: 0.15 }), { gain: 0.4 });
  m.add("x", 0.1, S.noiseHit({ len: 0.6, lp: 800, decay: 0.2 })(0, 0, 0.25, r));
});
/** A boss waking: a low growl swelling under a drum. */
const bossRoar = fx(137, 1.8, 0.45, 0.708, (m, r) => {
  const n = Math.ceil(1.1 * SR), out = new Float32Array(n), bp = S.biquad("bp", 260, 2.5), lp = S.biquad("lp", 700, 0.7);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR, f = 70 + 25 * Math.sin(Math.PI * Math.min(1, t / 1.1)) + 4 * Math.sin(2 * Math.PI * 23 * t);
    ph = (ph + f / SR) % 1;
    const env = Math.min(1, t / 0.25) * Math.exp(-Math.max(0, t - 0.5) / 0.25);
    out[i] = lp(bp(2 * ph - 1 + (r() * 2 - 1) * 0.35)) * env * 2.4;
  }
  m.add("x", 0, out);
  m.add("x", 0, thud(70, 35, 0.6, 0)(0, 0, 0.6));
  m.add("x", 0.3, thud(70, 35, 0.6, 0)(0, 0, 0.5));
});
/** You hit: a soft thump with a dull, muffled smack. */
const youHurt = fx(138, 0.45, 0.15, 0.55, (m, r) => {
  m.add("x", 0, thud(120, 50, 0.25, 0.1)(0, 0, 0.6));
  m.add("x", 0, S.noiseHit({ len: 0.14, lp: 1100, decay: 0.055 })(0, 0, 1.3, r));
});
/** You fall: a slow harp run down to a low chord. */
const youDown = fx(139, 3, 0.45, 0.55, (m, r) => {
  ["A5", "F5", "D5", "A4", "F4", "D4"].forEach((n, i) => m.add("x", i * 0.08, harp({ r: 0.8 })(hz(n), 0.6, 0.32, r), { pan: (2.5 - i) / 4 }));
  for (const n of ["D3", "A3", "F4"]) m.add("x", 0.5, warmPad({ e: { a: 0.2, d: 0.4, s: 0.7, r: 1 }, cutEnv: 700 })(hz(n), 0.8, 0.22, r));
});

// ---------------------------------------------------------------- progress

/** A level up: the draft's harp roll and flute, over a swelling string chord, with shimmers climbing away. */
const levelUp = fx(141, 3.2, 0.45, 0.708, (m, r) => {
  ["F3", "A3", "C4", "F4", "A4", "C5", "F5"].forEach((n, i) => m.add("x", i * 0.06, harp({ r: 1 })(hz(n), 1.5, 0.4, r), { pan: (i - 3) / 5 }));
  for (const n of ["F3", "C4", "A4", "E5"]) m.add("x", 0.3, strings({ e: { a: 0.25, d: 0.4, s: 0.8, r: 1.2 }, cut: 1600 })(hz(n), 1.4, 0.32, r));
  m.add("x", 0.36, flute({ e: { a: 0.05, d: 0.1, s: 0.9, r: 0.5 } })(hz("A5"), 0.25, 0.45, r));
  m.add("x", 0.6, flute({ e: { a: 0.04, d: 0.1, s: 0.9, r: 0.7 } })(hz("C6"), 1.0, 0.45, r));
  [0, 0.12, 0.24].forEach((at, i) => m.add("x", 0.6 + at, glide({ from: 1400 + i * 350, to: 4200 + i * 700, len: 0.5, decay: 0.2, attack: 0.05 }), { pan: i - 1, gain: 0.12 }));
});
/** A quest taken: a page's rustle, a low harp note and a short horn call up a fourth. */
const questAccept = fx(142, 1.5, 0.35, 0.55, (m, r) => {
  m.add("x", 0, rustle(r));
  m.add("x", 0.08, harp({ r: 0.8 })(hz("D3"), 0.6, 0.4, r));
  m.add("x", 0.08, hornCall(hz("A3"), 0.18, 0.4, r), { pan: -0.1 });
  m.add("x", 0.3, hornCall(hz("D4"), 0.5, 0.45, r), { pan: 0.1 });
});
/** A quest done: a bright four-note fanfare on electric piano and bells. */
const questDone = fx(143, 1.8, 0.4, 0.56, (m) => {
  ["C5", "E5", "G5"].forEach((n, i) => m.add("x", i * 0.09, epiano(hz(n), 0.25, 0.45), { pan: (i - 1) * 0.3 }));
  for (const n of ["C5", "E5", "G5", "C6"]) m.add("x", 0.3, epiano(hz(n), 0.9, 0.38));
  ["E6", "G6", "C7"].forEach((n, i) => m.add("x", 0.32 + i * 0.07, glock(hz(n), 0.7, 0.16), { pan: i - 1 }));
});
/** Something picked up (a spoil, a piece of gear): a soft pop and a single low pluck. */
const pickup = fx(144, 0.7, 0.25, 0.62, (m, r) => {
  m.add("x", 0, S.noiseHit({ len: 0.03, bp: 1500, q: 2, decay: 0.006 })(0, 0, 0.3, r));
  m.add("x", 0, harp({ r: 0.3 })(hz("D5"), 0.12, 0.45, r));
});
/** A potion drunk: a soft gulp and a few bubbles rising. */
const potion = fx(146, 1.1, 0.3, 0.5, (m, r) => {
  m.add("x", 0, glide({ from: 260, to: 420, len: 0.12, decay: 0.05 }));
  m.add("x", 0.14, glide({ from: 300, to: 480, len: 0.1, decay: 0.04 }));
  for (let k = 0; k < 6; k++) {
    const f = 500 + r() * 900;
    m.add("x", 0.26 + k * 0.07 + r() * 0.03, glide({ from: f, to: f * 1.8, len: 0.04, decay: 0.025 }), { pan: r() * 1.2 - 0.6, gain: 0.5 });
  }
});
/** A gate's countdown, each second you stand on it: a short, soft high tick. */
const tick = S.fm({ ratio: 3.5, index: 0.6, idxDecay: 20, e: { a: 0.001, d: 0.12, s: 0, r: 0.05 } });
const gateTick = fx(147, 0.5, 0.15, 0.35, (m) => {
  m.add("x", 0, tick(hz("A5"), 0.05, 0.3));
});
/** Through a gate: a whoosh and a chord opening on the far side. */
const arrive = fx(148, 1.6, 0.45, 0.55, (m, r) => {
  m.add("x", 0, whoosh(r, { len: 0.45, from: 400, to: 2200, q: 0.9, level: 0.45 }));
  ["G4", "D5", "G5", "B5"].forEach((n, i) => m.add("x", 0.3 + i * 0.03, harp({ r: 0.8 })(hz(n), 0.6, 0.3, r), { pan: (i - 1.5) / 3 }));
});

// ---------------------------------------------------------------- the World's buttons and shops

/** A tap on one of the World's main buttons: a soft wooden knock. */
const uiTap = fx(151, 0.2, 0.08, 0.3, (m, r) => {
  m.add("x", 0, wood(0, 0, 0.6, r));
});
/** Something bought: a handful of coins clinking down on the counter, then a small, short chord. */
const buy = fx(152, 1.4, 0.3, 0.55, (m, r) => {
  for (let k = 0; k < 5; k++) m.add("x", k * 0.035 + r() * 0.015, clink(2300 + r() * 1700, 0.06, 0.3 + r() * 0.15), { pan: r() - 0.5 });
  for (const n of ["G5", "B5", "D6"]) m.add("x", 0.2, epiano(hz(n), 0.2, 0.15));
});
/** Something sold: coins bouncing, quicker and lower, into a soft pouch. */
const sell = fx(153, 0.9, 0.25, 0.35, (m, r) => {
  let at = 0;
  for (let k = 0; k < 6; k++) {
    m.add("x", at, clink(3600 - k * 250 + r() * 300, 0.05, 0.38 - k * 0.04), { pan: r() * 0.8 - 0.4 });
    at += 0.09 * 0.78 ** k;
  }
  m.add("x", at + 0.03, S.noiseHit({ len: 0.12, lp: 500, decay: 0.04 })(0, 0, 0.6, r));
});

/** The Settings panel's sample, played when the Effects slider is let go: a soft two-note chime. */
const sample = {
  peak: 0.708,
  render: () => {
    const r = S.rng(51);
    const mix = new Mix(1.2, { loop: false });
    mix.add("x", 0, harp({ r: 0.5 })(hz("A5"), 0.4, 0.5, r), { pan: -0.2 });
    mix.add("x", 0, glock(hz("A6"), 0.5, 0.25));
    mix.add("x", 0.12, harp({ r: 0.5 })(hz("E6"), 0.4, 0.45, r), { pan: 0.2 });
    mix.add("x", 0.12, glock(hz("E7"), 0.5, 0.2));
    return finish(mix, r, 0.35);
  },
};

/** Each effect by its file name under assets/sounds/effects/. */
export const EFFECTS = {
  sample,
  "swing-sword": swingSword, "swing-staff": swingStaff, "swing-bow": swingBow, "swing-dagger": swingDagger,
  "skill-strike": skillStrike, "skill-spin": skillSpin, "skill-rush": skillRush, "skill-blink": skillBlink, "skill-fire": skillFire, "skill-arcane": skillArcane,
  "skill-arcane-burst": skillArcaneBurst, "skill-arcane-chain": skillArcaneChain,
  "skill-heal": skillHeal, "skill-volley": skillVolley, "skill-rain": skillRain, "skill-shout": skillShout, "skill-hawk": skillHawk, ultimate,
  hit, crit, "hurt-small": hurtSmall, "hurt-mid": hurtMid, "hurt-big": hurtBig, defeated, "boss-roar": bossRoar, "you-hurt": youHurt, "you-down": youDown,
  "level-up": levelUp, "quest-accept": questAccept, "quest-done": questDone, pickup, potion, "gate-tick": gateTick, arrive,
  "ui-tap": uiTap, buy, sell,
};

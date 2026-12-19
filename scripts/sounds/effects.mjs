// The effects, each an original sound rendered by the synth: soft and round,
// so they sit under the music (the style Daniel chose in the second drafts).
// Each is { render, peak }: `peak` sets how loud it is beside the others, so
// a button's tap sits well under a level-up.
import * as S from "./engine.mjs";
import { epiano, flute, glock, harp, tape, warmPad } from "./kit.mjs";

const { hz, Mix, SR } = S;

// A short sound with a little room and tape warmth.
const finish = (mix, r, wet = 0.3) => {
  const room = S.reverb(mix.bus("x"), { room: 0.82, damp: 0.5, wet, loop: false });
  return tape(S.sum(mix.n, [mix.bus("x")], [room]), r, { loop: false, wow: 0.0005, cut: 7000, hiss: 0.001, crackle: 0 });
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
    out[i] = wave * Math.min(1, t / attack) * Math.exp(-t / decay);
  }
  return out;
};

const bell = S.fm({ ratio: 2.76, index: 1.5, idxDecay: 10, e: { a: 0.001, d: 0.3, s: 0, r: 0.1 } });
const chime = S.fm({ ratio: 3.5, index: 0.8, idxDecay: 8, e: { a: 0.001, d: 0.9, s: 0, r: 0.3 } });
const wood = S.noiseHit({ len: 0.06, bp: 1400, q: 4, decay: 0.012, tone: 0.4, toneDecay: 0.015 });
const thud = (from = 130, to = 60, len = 0.22, click = 0.15) => S.kick({ from, to, sweep: 0.03, len, click });
const coin = S.fm({ ratio: 2, index: 0.6, idxDecay: 14, e: { a: 0.001, d: 0.35, s: 0, r: 0.1 } });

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
/** A Mage's staff: a soft rising zap with a sparkle. */
const swingStaff = fx(102, 0.9, 0.3, 0.45, (m) => {
  m.add("x", 0, glide({ from: 500, to: 1400, len: 0.18, shape: "tri", decay: 0.12 }));
  m.add("x", 0.08, glock(hz("E6"), 0.2, 0.18));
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
/** A blink or a dodge (Warp, Blink, Shadow Step, Smoke Bomb, Backstab): a shimmer up and gone. */
const skillBlink = fx(114, 0.8, 0.4, 0.45, (m) => {
  m.add("x", 0, glide({ from: 700, to: 2400, len: 0.22, decay: 0.12 }), { pan: -0.3 });
  ["B5", "E6", "G#6"].forEach((n, i) => m.add("x", 0.05 + i * 0.04, chime(hz(n), 0.3, 0.2), { pan: i * 0.3 }));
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
/** Arcane (Arcane Orb, Orb Explosion, Chain Reaction): a humming swell and a bell. */
const skillArcane = fx(116, 1.2, 0.45, 0.5, (m, r) => {
  for (const n of ["E4", "B4"]) m.add("x", 0, warmPad({ e: { a: 0.12, d: 0.2, s: 0.7, r: 0.5 }, cutEnv: 900 })(hz(n), 0.3, 0.3, r));
  m.add("x", 0.12, chime(hz("E6"), 0.6, 0.3));
  m.add("x", 0.2, chime(hz("B6"), 0.6, 0.2), { pan: 0.3 });
});
/** Healing (Guardian Light, Group Heal, Sanctuary, Hallowed Ground, Lifeward): the draft's spell, shorter: a harp run up and bells. */
const skillHeal = fx(117, 1.6, 0.45, 0.55, (m, r) => {
  ["C5", "E5", "G5", "C6", "E6"].forEach((n, i) => m.add("x", i * 0.04, harp({ r: 0.6 })(hz(n), 0.5, 0.32), { pan: (i - 2) / 4 }));
  ["G6", "C7"].forEach((n, i) => m.add("x", 0.25 + i * 0.08, glock(hz(n), 0.8, 0.18), { pan: i - 0.5 }));
  for (const n of ["C4", "G4"]) m.add("x", 0.05, warmPad({ e: { a: 0.3, d: 0.3, s: 0.7, r: 0.7 }, cutEnv: 1000 })(hz(n), 0.4, 0.2, r));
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
  for (let k = 0; k < 7; k++) m.add("x", 0.45 + k * 0.06 + r() * 0.03, wood(0, 0, 0.35 + r() * 0.2, r), { pan: r() * 1.4 - 0.7 });
});
/** A shout or a brace (Rallying Cry, Thornwall): a low horn-like swell. */
const skillShout = fx(120, 1.2, 0.35, 0.55, (m, r) => {
  const horn = S.saws({ voices: 2, detune: 0.003, cut: 900, q: 0.9, e: { a: 0.06, d: 0.3, s: 0.8, r: 0.4 }, vib: 0.003, cutEnv: 400 });
  for (const n of ["A2", "E3", "A3"]) m.add("x", 0, horn(hz(n), 0.45, 0.4, r));
  m.add("x", 0, thud(100, 45, 0.3, 0)(0, 0, 0.5));
});
/** The hawk (Hawk Companion and its upgrades): two bright falling chirps. */
const skillHawk = fx(121, 0.7, 0.3, 0.45, (m) => {
  m.add("x", 0, glide({ from: 3200, to: 2200, len: 0.14, decay: 0.08 }), { pan: 0.3 });
  m.add("x", 0.18, glide({ from: 3000, to: 1800, len: 0.2, decay: 0.12 }), { pan: 0.4 });
});
/** An ultimate (Arcane Beam, Gale Arrow, Rage, Shadow Veil): a rising swell that opens into a chord and bells. */
const ultimate = fx(122, 2.2, 0.5, 0.708, (m, r) => {
  m.add("x", 0, whoosh(r, { len: 0.5, from: 300, to: 3000, q: 0.8, level: 0.7 }));
  ["D4", "A4", "D5", "F#5"].forEach((n, i) => m.add("x", 0.4 + i * 0.015, epiano(hz(n), 1, 0.4), { pan: (i - 1.5) / 3 }));
  for (const n of ["D3", "A3"]) m.add("x", 0.4, warmPad({ e: { a: 0.05, d: 0.4, s: 0.7, r: 0.8 }, cutEnv: 1400 })(hz(n), 0.6, 0.3, r));
  ["A6", "D7", "F#7"].forEach((n, i) => m.add("x", 0.5 + i * 0.07, glock(hz(n), 0.8, 0.16), { pan: i - 1 }));
  m.add("x", 0.4, thud(90, 40, 0.4, 0)(0, 0, 0.6));
});

// ---------------------------------------------------------------- hits and monsters

/** A hit landing: the draft's muted ring and thud. */
const hit = fx(131, 0.45, 0.15, 0.55, (m) => {
  m.add("x", 0, bell(hz("B5"), 0.2, 0.3));
  m.add("x", 0, thud()(0, 0, 0.6));
});
/** A critical hit: brighter, with a second ring a fifth up. */
const crit = fx(132, 0.6, 0.2, 0.65, (m) => {
  m.add("x", 0, bell(hz("E6"), 0.2, 0.35));
  m.add("x", 0.03, bell(hz("B6"), 0.2, 0.3), { pan: 0.2 });
  m.add("x", 0, thud(150, 55, 0.25, 0.2)(0, 0, 0.7));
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
/** A monster beaten: a soft puff and a little falling chime. */
const defeated = fx(136, 0.9, 0.35, 0.5, (m, r) => {
  m.add("x", 0, S.noiseHit({ len: 0.25, lp: 1600, decay: 0.08 })(0, 0, 0.5, r));
  ["E6", "B5", "G5"].forEach((n, i) => m.add("x", 0.06 + i * 0.07, chime(hz(n), 0.25, 0.2), { pan: (i - 1) * 0.3 }));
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
/** You hit: a soft thump with a short low knock. */
const youHurt = fx(138, 0.45, 0.15, 0.55, (m, r) => {
  m.add("x", 0, thud(120, 50, 0.25, 0.1)(0, 0, 0.7));
  m.add("x", 0, S.noiseHit({ len: 0.1, lp: 900, decay: 0.035 })(0, 0, 0.5, r));
});
/** You fall: a slow harp run down to a low chord. */
const youDown = fx(139, 3, 0.45, 0.55, (m, r) => {
  ["A5", "F5", "D5", "A4", "F4", "D4"].forEach((n, i) => m.add("x", i * 0.08, harp({ r: 0.8 })(hz(n), 0.6, 0.32), { pan: (2.5 - i) / 4 }));
  for (const n of ["D3", "A3", "F4"]) m.add("x", 0.5, warmPad({ e: { a: 0.2, d: 0.4, s: 0.7, r: 1 }, cutEnv: 700 })(hz(n), 0.8, 0.22, r));
});

// ---------------------------------------------------------------- progress

/** A level up: the draft's harp roll, electric piano chord, flute and bell sparkle. */
const levelUp = fx(141, 3.2, 0.45, 0.708, (m, r) => {
  ["F3", "A3", "C4", "F4", "A4", "C5", "F5"].forEach((n, i) => m.add("x", i * 0.06, harp({ r: 1 })(hz(n), 1.5, 0.4), { pan: (i - 3) / 5 }));
  ["F4", "A4", "C5", "E5"].forEach((n, i) => m.add("x", 0.36 + i * 0.02, epiano(hz(n), 1.4, 0.4)));
  m.add("x", 0.36, flute({ e: { a: 0.05, d: 0.1, s: 0.9, r: 0.5 } })(hz("A5"), 0.25, 0.45, r));
  m.add("x", 0.6, flute({ e: { a: 0.04, d: 0.1, s: 0.9, r: 0.7 } })(hz("C6"), 1.0, 0.45, r));
  ["A6", "C7", "F7"].forEach((n, i) => m.add("x", 0.6 + i * 0.08, glock(hz(n), 0.8, 0.16), { pan: i - 1 }));
});
/** A quest taken: two rising harp notes. */
const questAccept = fx(142, 1.1, 0.35, 0.55, (m, r) => {
  m.add("x", 0, harp({ r: 0.6 })(hz("D5"), 0.4, 0.45, r), { pan: -0.2 });
  m.add("x", 0.12, harp({ r: 0.6 })(hz("A5"), 0.5, 0.45, r), { pan: 0.2 });
  m.add("x", 0.12, glock(hz("A6"), 0.5, 0.15));
});
/** A quest done: a bright four-note fanfare on electric piano and bells. */
const questDone = fx(143, 1.8, 0.4, 0.7, (m) => {
  ["C5", "E5", "G5"].forEach((n, i) => m.add("x", i * 0.09, epiano(hz(n), 0.25, 0.45), { pan: (i - 1) * 0.3 }));
  for (const n of ["C5", "E5", "G5", "C6"]) m.add("x", 0.3, epiano(hz(n), 0.9, 0.38));
  ["E6", "G6", "C7"].forEach((n, i) => m.add("x", 0.32 + i * 0.07, glock(hz(n), 0.7, 0.16), { pan: i - 1 }));
});
/** Something picked up (a spoil, a piece of gear): a quick upward pluck. */
const pickup = fx(144, 0.55, 0.25, 0.45, (m, r) => {
  m.add("x", 0, harp({ r: 0.4 })(hz("G5"), 0.15, 0.4, r));
  m.add("x", 0.06, harp({ r: 0.4 })(hz("D6"), 0.2, 0.4, r));
});
/** Coins: two small metallic tings. */
const coins = fx(145, 0.6, 0.25, 0.45, (m) => {
  m.add("x", 0, coin(hz("E6"), 0.15, 0.4), { pan: -0.2 });
  m.add("x", 0.07, coin(hz("B6"), 0.2, 0.35), { pan: 0.2 });
});
/** A potion drunk: a soft gulp and a rising sparkle. */
const potion = fx(146, 1.3, 0.3, 0.5, (m) => {
  m.add("x", 0, glide({ from: 260, to: 420, len: 0.12, decay: 0.05 }));
  m.add("x", 0.14, glide({ from: 300, to: 480, len: 0.1, decay: 0.04 }));
  ["C6", "E6", "G6"].forEach((n, i) => m.add("x", 0.25 + i * 0.05, glock(hz(n), 0.3, 0.14), { pan: (i - 1) * 0.4 }));
});
/** A gate's countdown, each second you stand on it: a short, soft high tick. */
const tick = S.fm({ ratio: 3.5, index: 0.6, idxDecay: 20, e: { a: 0.001, d: 0.12, s: 0, r: 0.05 } });
const gateTick = fx(147, 0.5, 0.15, 0.35, (m) => {
  m.add("x", 0, tick(hz("A5"), 0.05, 0.3));
});
/** Through a gate: a whoosh and a chord opening on the far side. */
const arrive = fx(148, 1.4, 0.45, 0.55, (m, r) => {
  m.add("x", 0, whoosh(r, { len: 0.45, from: 400, to: 2200, q: 0.9, level: 0.7 }));
  ["G4", "D5", "G5", "B5"].forEach((n, i) => m.add("x", 0.3 + i * 0.03, harp({ r: 0.8 })(hz(n), 0.6, 0.3, r), { pan: (i - 1.5) / 3 }));
});

// ---------------------------------------------------------------- the World's buttons and shops

/** A tap on one of the World's main buttons: a soft wooden knock. */
const uiTap = fx(151, 0.2, 0.08, 0.3, (m, r) => {
  m.add("x", 0, wood(0, 0, 0.6, r));
});
/** Something bought: coins, then a pleased little chord. */
const buy = fx(152, 1.6, 0.3, 0.55, (m) => {
  m.add("x", 0, coin(hz("E6"), 0.15, 0.35), { pan: -0.2 });
  m.add("x", 0.06, coin(hz("B6"), 0.15, 0.3), { pan: 0.2 });
  for (const n of ["G5", "B5", "D6"]) m.add("x", 0.16, epiano(hz(n), 0.4, 0.3));
});
/** Something sold: coins falling into a pocket. */
const sell = fx(153, 0.9, 0.25, 0.5, (m) => {
  ["B6", "G6", "E6", "B5"].forEach((n, i) => m.add("x", i * 0.06, coin(hz(n), 0.15, 0.35), { pan: (i - 1.5) * 0.25 }));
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
  "skill-heal": skillHeal, "skill-volley": skillVolley, "skill-rain": skillRain, "skill-shout": skillShout, "skill-hawk": skillHawk, ultimate,
  hit, crit, "hurt-small": hurtSmall, "hurt-mid": hurtMid, "hurt-big": hurtBig, defeated, "boss-roar": bossRoar, "you-hurt": youHurt, "you-down": youDown,
  "level-up": levelUp, "quest-accept": questAccept, "quest-done": questDone, pickup, coins, potion, "gate-tick": gateTick, arrive,
  "ui-tap": uiTap, buy, sell,
};

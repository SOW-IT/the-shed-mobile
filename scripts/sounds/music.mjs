// The area themes, each an original score rendered by the synth. Every track
// loops: the mix wraps note tails and effects round to its start.
import * as S from "./engine.mjs";
import { air, bell, birds, boss, cello, choir, clarinet, crackle, drips, dulcimer, fiddle, horn, marimba, musicBox, nylon, organ, oud, pizz, steelPan, theme, tremolo, uke, vibes, waves } from "./arrange.mjs";
import { arp, brush, drums, epiano, fix, flute, glock, harp, master, pads, play, roots, shaker, softKick, strings, tape, warmPad } from "./kit.mjs";

const { line, midi, Mix } = S;

/** The Plains: F major, 84 bpm. The electric piano has the tune first, then the flute, with the glockenspiel answering. */
const plains = () => {
  const bpm = 84, bars = 16, r = S.rng(41);
  const mix = new Mix((bars * 4 * 60) / bpm);
  const chords = ["F3 A3 C4 E4", "E3 G3 C4 D4", "D3 F3 A3 C4", "D3 F3 Bb3 D4", "F3 A3 C4 E4", "D3 F3 Bb3 D4", "E3 G3 C4 D4", "E3 G3 Bb3 D4", "D3 F3 A3 C4", "D3 F3 Bb3 D4", "F3 A3 C4 E4", "E3 G3 C4 D4", "D3 F3 Bb3 D4", "E3 G3 C4 D4", "F3 A3 C4 E4", "F3 A3 C4 E4"];
  const bass = ["F2", "C2", "D2", "Bb1", "F2", "Bb1", "C2", "C2", "D2", "Bb1", "F2", "C2", "Bb1", "C2", "F2", "F2"];
  const mel = line(`
    A4:1 C5:1 F5:2   E5:1.5 D5:.5 C5:2   D5:1 F5:1 A5:1 G5:.5 F5:.5   F5:2 D5:2
    C5:1 F5:1 A5:1.5 G5:.5   F5:1 D5:1 Bb4:1 D5:1   C5:1 E5:1 G5:2   G5:3 r:1
    A5:1.5 G5:.5 F5:1 D5:1   F5:1.5 E5:.5 D5:2   C5:1 A4:1 C5:1 F5:1   E5:2 G5:2
    F5:1.5 G5:.5 A5:1 Bb5:1   A5:1 G5:1 E5:1 C5:1   F5:1 C5:1 A4:1 C5:1   F5:4`).notes;
  play(mix, "ep", epiano, mel.filter((n) => n.beat < 32), bpm, { vel: 0.5, r, humanize: 0.012, swing: 0.05, pan: -0.1 });
  play(mix, "flute", flute(), mel.filter((n) => n.beat >= 32), bpm, { vel: 0.62, r, humanize: 0.012, legato: 0.97, pan: 0.12 });
  play(mix, "glock", glock, mel.filter((n) => n.beat >= 48).map((n) => ({ ...n, note: midi(n.note) + 12 })), bpm, { vel: 0.14, r, pan: 0.4 });
  play(mix, "harp", harp(), fix(arp(chords, [0, 1, 2, 3, 2, 1, 2, 3], 0.5, 4, 0)), bpm, { vel: 0.36, r, pan: -0.35, humanize: 0.01, swing: 0.05 });
  play(mix, "pad", warmPad(), fix(pads(chords).map((n) => ({ ...n, note: midi(n.note) + 12 }))), bpm, { vel: 0.2, r, legato: 1 });
  play(mix, "strings", strings(), fix(pads(chords).filter((n) => n.beat >= 32)), bpm, { vel: 0.16, r, legato: 1 });
  play(mix, "bass", S.pluck({ decay: 0.993, bright: 0.12, body: 160, r: 0.15 }), fix(roots(bass, [[0, 1.5], [2.5, 1, 7]])), bpm, { vel: 0.8, r, swing: 0.05 });
  // Each hit carries its own level (drums()), the levels of the draft Daniel chose; to make a part quieter, give it a `gain`.
  play(mix, "kick", softKick, drums("X.........x.....", bars), bpm, { r });
  play(mix, "brush", brush, drums("....x.......x...", bars), bpm, { r, humanize: 0.01 });
  play(mix, "shaker", shaker, drums("..x...x...x...x.", bars), bpm, { r, pan: 0.45, humanize: 0.012, swing: 0.05 });
  const b = mix.buses;
  const send = S.sum(mix.n, [b.ep], [b.flute], [b.glock], [b.harp], [b.pad], [b.strings], [b.brush, 0.4]);
  const rv = S.reverb(send, { room: 0.88, damp: 0.45, wet: 0.42 });
  const dry = S.sum(mix.n, [b.ep], [b.flute], [b.glock], [b.harp], [b.pad], [b.strings], [b.bass], [b.kick], [b.brush], [b.shaker]);
  return S.normalize(tape(master(mix, [[dry], [rv]]), r), 0.89);
};

const ch = (c) => c.split(" ");
const BASS = [[0, 1.5], [2.5, 1, 7]];
const WALK = [[0, 1], [1, 1, 7], [2, 1, 12], [3, 1, 7]];
const HALVES = [[0, 2], [2, 2, 7]];

// ---------------------------------------------------------------- the field

/** The Forest: G major, 76 bpm. A flute over fingerpicked guitar, the clarinet takes the second half; wood knocks and birds. */
const forest = () =>
  theme({
    seed: 51, bpm: 76, swing: 0.04,
    chords: ["G", "Em7", "Cmaj7", "D", "G", "Bm7", "Cadd9", "D", "Em7", "Cmaj7", "G", "D", "Am7", "Bm7", "C", "D"],
    tune: `D5:1.5 B4:.5 G4:1 B4:1 | D5:2 E5:1 D5:1 | E5:1.5 D5:.5 C5:1 B4:1 | A4:3 r:1 |
           D5:1.5 B4:.5 G4:1 B4:1 | D5:1 F#5:1 A5:1 F#5:1 | G5:1.5 E5:.5 D5:1 C5:1 | D5:4 |
           B5:2 A5:1 G5:1 | E5:2 G5:1 E5:1 | D5:1.5 E5:.5 D5:1 B4:1 | A4:2 F#4:2 |
           C5:1 E5:1 A5:1.5 G5:.5 | F#5:2 D5:2 | E5:1 D5:1 C5:1 A4:1 | A4:3 r:1`,
    lead: { inst: flute(), vel: 0.6 },
    leadB: { inst: clarinet, vel: 0.5 },
    arp: { inst: nylon, idx: [0, 2, 1, 3, 2, 1, 3, 2], step: 0.5, vel: 0.34 },
    bass: { pattern: BASS, vel: 0.7 },
    pad: 0.16, strings: 0.12,
    drums: { kick: "X.......x.......", brush: "....x.......x...", wood: ["..x...x...x..x..", 0.5] },
    ambience: (mix, r) => birds(mix, r, 76),
  });

/** The Beach (The Beach 1 and 2): C major, 92 bpm. Marimba, then flute, over a ukulele; waves under it all. */
const beach = () =>
  theme({
    levels: { bass: 0.6, kick: 0.75 },
    seed: 52, bpm: 92,
    chords: ["C", "Am7", "Fmaj7", "G", "C", "Em7", "Fmaj7", "G", "Am", "Em", "F", "C", "Dm7", "G", "Fmaj7", "Gsus4"],
    interlude: ["Fmaj7", "G", "Em7", "Am7", "Fmaj7", "G", "C", "Gsus4"],
    tune: `E5:1 G5:1 C6:1.5 B5:.5 | A5:2 G5:1 E5:1 | F5:1 A5:1 C6:1 A5:1 | G5:3 r:1 |
           E5:1 G5:1 C6:1.5 D6:.5 | B5:2 G5:2 | A5:1 G5:1 F5:1 E5:1 | D5:3 r:1 |
           C5:1.5 E5:.5 A5:2 | G5:1.5 B5:.5 E5:2 | F5:1 A5:1 C6:1 A5:1 | G5:4 |
           F5:1 E5:1 D5:1 F5:1 | B5:1.5 A5:.5 G5:2 | A5:1 C6:1 B5:1 A5:1 | G5:3 r:1`,
    lead: { inst: marimba, vel: 0.55, octave: -1 },
    leadB: { inst: flute(), vel: 0.55, octave: -1 },
    counter: { inst: vibes, vel: 0.3, octave: -1, tune: `${"r:4 | ".repeat(16)}E5:2 G5:2 | F5:2 D5:2 | E5:2 B4:2 | C5:2 E5:2 | A4:2 C5:2 | D5:2 B4:2 | C5:4 | D5:4` },
    arp: { inst: uke, idx: [0, 1, 2, 1, 0, 2, 1, 2], step: 0.5, vel: 0.3, octave: 1 },
    bass: { pattern: [[0, 1.5], [1.5, 0.5, 7], [2, 1.5], [3.5, 0.5, 7]], vel: 0.7 },
    pad: 0.16,
    drums: { kick: "X.....x...X.....", brush: "....x.......x...", shaker: ["x.x.x.x.x.x.x.x.", 0.7] },
    ambience: (mix, r) => waves(mix, r),
  });

/** The Highlands: G mixolydian, 88 bpm. A folk tune on the flute, the fiddle answering, over a held drone; wind across the hills. */
const highlands = () =>
  theme({
    levels: { drone: 0.25, kick: 0.5 },
    seed: 53, bpm: 88,
    chords: ["G", "F", "C", "G", "G", "F", "Em", "D", "C", "G", "F", "G", "Am", "F", "C", "D"],
    interlude: ["G", "F", "G", "F", "C", "G", "F", "D"],
    tune: `D5:1 G5:1 G5:.5 A5:.5 B5:1 | C6:1 A5:1 F5:2 | G5:1 E5:1 C5:1 E5:1 | D5:3 r:1 |
           D5:1 G5:1 B5:1 D6:1 | C6:1.5 A5:.5 F5:2 | G5:1 E5:1 B4:1 E5:1 | D5:3 r:1 |
           E5:1 G5:1 C6:2 | B5:1 A5:1 G5:2 | A5:1 C6:1 F5:1 A5:1 | G5:3 r:1 |
           A5:1.5 B5:.5 C6:1 A5:1 | F5:2 A5:1 G5:1 | E5:1 D5:1 C5:1 E5:1 | D5:3 r:1`,
    lead: { inst: flute(), vel: 0.6 },
    leadB: { inst: fiddle, vel: 0.42 },
    counter: { inst: harp(), vel: 0.4, tune: `r:4 | r:4 | r:4 | r:4 | r:4 | r:4 | r:4 | r:4 | r:4 | r:4 | r:4 | r:4 | r:4 | r:4 | r:4 | r:4 |
           G4:1 B4:1 D5:1 G5:1 | F5:1 C5:1 A4:2 | G4:1 B4:1 D5:1 B4:1 | A4:1 F4:1 C5:2 | E5:1 C5:1 G4:2 | B4:1 D5:1 G5:2 | A5:1 F5:1 C5:1 A4:1 | F#4:4` },
    arp: { inst: harp(), idx: [0, 1, 2, 1, 2, 1, 0, 1], step: 0.5, vel: 0.28 },
    drone: ["G2", "D3"],
    bass: null,
    pad: 0.14,
    drums: { kick: "X.....X.X.......", brush: "....x.......x..x" },
    ambience: (mix, r) => air(mix, r, { from: 900, swing: 400, level: 0.02 }),
  });

/** The Ruins: E phrygian, 70 bpm. A dulcimer with an echo, then a breathy low flute; cello roots, soft stone thuds. */
const ruins = () =>
  theme({
    levels: { bass: 0.5, thud: 0.45, pad: 0.8 },
    seed: 54, bpm: 70,
    chords: ["Em", "F", "Em", "Dm", "Em", "F", "Am", "B7", "Am", "G", "F", "Em", "Dm", "Am", "Em", "F"],
    tune: `B4:1.5 C5:.5 B4:2 | A4:1 G4:1 F4:2 | E4:1 G4:1 B4:1 E5:1 | D5:3 r:1 |
           B4:1.5 C5:.5 B4:1 G4:1 | A4:1 C5:1 F5:2 | E5:1 D5:1 C5:1 A4:1 | B4:3 r:1 |
           C5:2 E5:2 | D5:1.5 B4:.5 G4:2 | A4:1 C5:1 F5:1.5 E5:.5 | E5:4 |
           F5:1.5 E5:.5 D5:2 | C5:1 B4:1 A4:2 | G4:1 B4:1 E5:1 D5:1 | C5:3 r:1`,
    lead: { inst: dulcimer, vel: 0.5 },
    leadB: { inst: flute({ breath: 0.16, e: { a: 0.2, d: 0.2, s: 0.8, r: 0.45 } }), vel: 0.55 },
    echo: { from: ["leadA"], beats: 0.75, fb: 0.45, wet: 0.4 },
    arp: { inst: harp({ bright: 0.22, r: 1.2 }), idx: [0, 2, 1, 2], step: 1, vel: 0.26 },
    bass: { inst: cello, pattern: [[0, 4]], vel: 0.42 },
    pad: 0.2, padOctave: 0,
    drums: { thud: "X.......X......." },
    reverb: { room: 0.92, wet: 0.55 },
    tape: { cut: 5800 },
    ambience: (mix, r) => air(mix, r, { from: 380, swing: 200, level: 0.022 }),
  });

/** The Mountains: B flat major, 72 bpm. A horn's wide tune, strings and glockenspiel on top in the second half; high wind. */
const mountains = () =>
  theme({
    levels: { bass: 0.5, thud: 0.45, leadA: 0.85 },
    seed: 55, bpm: 72,
    chords: ["Bb", "F", "Gm7", "Ebmaj7", "Bb", "Dm7", "Ebmaj7", "F", "Gm7", "Ebmaj7", "Bb", "F", "Cm7", "Ebmaj7", "Bb", "Fsus4"],
    tune: `F4:1 Bb4:1 D5:2 | C5:1.5 D5:.5 C5:1 A4:1 | Bb4:1 D5:1 G5:2 | F5:1.5 Eb5:.5 D5:1 C5:1 |
           D5:1 F5:1 Bb5:2 | A5:1.5 F5:.5 D5:2 | G5:1 F5:1 Eb5:1 D5:1 | C5:3 r:1 |
           D5:1 G5:1 Bb5:1.5 A5:.5 | G5:2 Eb5:2 | F5:1 D5:1 Bb4:1 D5:1 | C5:3 r:1 |
           Eb5:1 G5:1 C6:1.5 Bb5:.5 | Bb5:1 G5:1 Eb5:2 | D5:1.5 C5:.5 Bb4:1 D5:1 | C5:3 r:1`,
    lead: { inst: horn, vel: 0.5, octave: -1 },
    leadB: { inst: strings({ cut: 2000, e: { a: 0.15, d: 0.3, s: 0.85, r: 0.6 } }), vel: 0.38 },
    answer: { inst: glock, vel: 0.12, octave: 1 },
    arp: { inst: harp(), idx: [0, 1, 2, 3, 2, 1, 2, 3], step: 0.5, vel: 0.26 },
    bass: { pattern: HALVES, vel: 0.7 },
    pad: 0.2, strings: 0.14,
    drums: { thud: "X.......X......." },
    reverb: { room: 0.92, wet: 0.5 },
    ambience: (mix, r) => air(mix, r, { from: 1400, swing: 600, level: 0.018 }),
  });

/** The Desert: D phrygian dominant, 80 bpm. An oud, then a breathy ney-like flute, over a drone and a frame-drum groove. */
const desert = () =>
  theme({
    levels: { drone: 0.25, bass: 0.6, kick: 0.5 },
    seed: 56, bpm: 80,
    chords: ["D", "Eb", "D", "Cm", "D", "Eb", "Gm", "D", "Gm", "Cm", "Bb", "Eb", "Gm", "Cm", "Eb", "D"],
    tune: `D5:1 Eb5:.5 D5:.5 C5:1 A4:1 | Bb4:1.5 A4:.5 G4:2 | F#4:1 A4:1 D5:1 F#5:1 | Eb5:3 r:1 |
           D5:1 Eb5:.5 F#5:.5 G5:1 A5:1 | Bb5:1.5 A5:.5 G5:2 | G5:1 F#5:1 Eb5:1 D5:1 | D5:3 r:1 |
           Bb4:1 D5:1 G5:2 | Eb5:1.5 D5:.5 C5:2 | D5:1 F5:1 Bb5:1 A5:1 | G5:3 r:1 |
           Bb5:1 A5:1 G5:1 F#5:1 | G5:1.5 Eb5:.5 C5:2 | Bb4:1 C5:1 D5:1 Eb5:1 | D5:3 r:1`,
    lead: { inst: oud, vel: 0.6 },
    leadB: { inst: flute({ breath: 0.2, e: { a: 0.1, d: 0.15, s: 0.8, r: 0.35 } }), vel: 0.55 },
    arp: { inst: oud, idx: [0, 2, 1, 2], step: 1, vel: 0.22, octave: -1 },
    drone: ["D2", "A2"],
    bass: { pattern: [[0, 1], [1.5, 0.5], [2, 1, 7]], vel: 0.6 },
    pad: 0.14, padOctave: 0,
    drums: { kick: "X..x..X.X.......", brush: "....x..x....x...", shaker: ["..x...x...x...x.", 0.7] },
    tape: { cut: 6000 },
  });

/** The Outpost, a calm town: A major, 90 bpm. Electric piano, then marimba with the glockenspiel; a brushed groove. */
const outpost = () =>
  theme({
    seed: 57, bpm: 90, swing: 0.05,
    chords: ["A", "F#m7", "Dmaj7", "E", "A", "C#m7", "Dmaj7", "E7", "Dmaj7", "E", "C#m7", "F#m7", "Bm7", "E", "Dmaj7", "Esus4"],
    interlude: ["Amaj7", "Dmaj7", "Amaj7", "Dmaj7", "F#m7", "Bm7", "Dmaj7", "E"],
    tune: `C#5:1 E5:1 A5:1.5 G#5:.5 | F#5:2 E5:1 C#5:1 | D5:1 F#5:1 A5:1 F#5:1 | E5:3 r:1 |
           C#5:1 E5:1 A5:1 B5:1 | G#5:1.5 E5:.5 C#5:2 | F#5:1 E5:1 D5:1 C#5:1 | B4:3 r:1 |
           A5:1.5 F#5:.5 D5:2 | G#5:1.5 E5:.5 B4:2 | E5:1 G#5:1 B5:1 G#5:1 | A5:3 r:1 |
           D5:1 F#5:1 A5:1 F#5:1 | G#5:1 E5:1 B4:2 | C#5:1 D5:1 E5:1 F#5:1 | E5:3 r:1`,
    lead: { inst: epiano, vel: 0.5 },
    leadB: { inst: marimba, vel: 0.5 },
    answer: { inst: glock, vel: 0.12, octave: 1 },
    counter: { inst: flute(), vel: 0.45, tune: `${"r:4 | ".repeat(16)}E5:2 C#5:2 | F#5:2 D5:2 | E5:2 C#5:2 | F#5:2 A5:2 | A5:2 F#5:2 | D5:2 F#5:2 | E5:4 | E5:2 G#4:2` },
    arp: { inst: nylon, idx: [0, 2, 1, 3, 2, 1, 3, 2], step: 0.5, vel: 0.3 },
    bass: { pattern: BASS, vel: 0.75 },
    pad: 0.16, strings: 0.1,
    drums: { kick: "X.......X.x.....", brush: "....x.......x...", shaker: ["..x...x...x...x.", 0.8] },
  });

/** The Caverns: A minor, 66 bpm. The draft Daniel chose, as it was: a breathy low flute, harp, a cello drone, bell drips with an echo, cave air. */
const caverns = () => {
  const bpm = 66, bars = 12, r = S.rng(42);
  const mix = new Mix((bars * 4 * 60) / bpm);
  const chords = ["A2 E3 A3 B3 C4", "A2 E3 A3 B3 C4", "F2 C3 F3 A3 E4", "E2 B2 E3 G#3 D4", "A2 E3 A3 C4 E4", "D3 F3 A3 C4 E4", "E2 B2 E3 G#3 D4", "A2 E3 A3 B3 C4", "F2 C3 F3 A3 E4", "G2 D3 G3 B3 D4", "A2 E3 A3 B3 C4", "E2 B2 E3 G#3 D4"];
  const mel = line(`
    r:2 E4:1 A4:1   C5:3 B4:1   A4:3 r:1   G#4:2 B4:2
    r:1 A4:1 C5:1 E5:1   D5:1.5 C5:.5 A4:2   B4:3 G#4:1   A4:4
    r:1 C5:1 F5:1 E5:1   D5:3 B4:1   C5:1 B4:1 A4:2   E4:4`).notes;
  play(mix, "flute", flute({ breath: 0.15, e: { a: 0.25, d: 0.2, s: 0.8, r: 0.5 } }), mel, bpm, { vel: 0.52, r, humanize: 0.015, legato: 0.98 });
  play(mix, "harp", harp({ bright: 0.22, r: 1.2 }), fix(arp(chords, [0, 1, 2, 3, 2, 1, 2, 3], 0.5, 4, 1)), bpm, { vel: 0.3, r, pan: -0.3, humanize: 0.012 });
  play(mix, "cello", cello, fix(chords.map((c, k) => ({ note: ch(c)[0], beat: k * 4, len: 4 }))), bpm, { vel: 0.42, r, legato: 1 });
  play(mix, "pad", warmPad({ cut: 650, cutEnv: 300, e: { a: 2, d: 1, s: 0.8, r: 2.5 } }), fix(chords.flatMap((c, k) => ch(c).slice(1).map((note) => ({ note, beat: k * 4, len: 4 })))), bpm, { vel: 0.22, r, legato: 1 });
  drips(mix, r, bpm);
  // The pulse's hits carry their own level (drums()), as in the draft.
  play(mix, "pulse", S.kick({ from: 75, to: 42, sweep: 0.05, len: 0.6, click: 0 }), drums("X...............", bars), bpm, { r });
  air(mix, r, { bus: "wind" });
  const b = mix.buses;
  const echo = S.delay(b.drip, { time: (60 / bpm) * 0.75, fb: 0.5, wet: 0.5, lp: 3000 });
  const send = S.sum(mix.n, [b.flute], [b.harp], [b.cello, 0.5], [b.pad], [b.drip], [echo]);
  const rv = S.reverb(send, { room: 0.93, damp: 0.5, wet: 0.7 });
  const dry = S.sum(mix.n, [b.flute], [b.harp], [b.cello], [b.pad], [b.drip], [b.pulse], [b.wind]);
  return S.normalize(tape(master(mix, [[dry], [echo], [rv]]), r, { cut: 5500 }), 0.89);
};

/** The Cave Camp, a calm rest: E flat major, 60 bpm, no drums. A music box over harp and a warm pad, by the fire. */
const cavecamp = () =>
  theme({
    seed: 58, bpm: 60,
    chords: ["Eb", "Cm7", "Abmaj7", "Bb", "Eb", "Gm7", "Abmaj7", "Bbsus4", "Cm7", "Abmaj7", "Eb", "Bb"],
    tune: `G5:2 Bb5:2 | C6:1.5 Bb5:.5 G5:2 | Ab5:1 C6:1 Eb6:2 | D6:3 r:1 |
           Eb6:1.5 D6:.5 Bb5:2 | Bb5:2 G5:2 | C6:1 Bb5:1 Ab5:1 G5:1 | F5:3 r:1 |
           G5:1 C6:1 Eb6:2 | C6:2 Ab5:2 | Bb5:1 G5:1 Eb5:2 | F5:2 D5:2`,
    lead: { inst: musicBox, vel: 0.42, octave: -1 },
    leadB: { inst: musicBox, vel: 0.42, octave: -1 },
    arp: { inst: harp({ bright: 0.2, r: 1.2 }), idx: [0, 1, 2, 3, 2, 1, 2, 3], step: 0.5, vel: 0.26 },
    bass: { inst: cello, pattern: [[0, 4]], vel: 0.5 },
    pad: 0.24,
    reverb: { room: 0.92, wet: 0.55 },
    tape: { cut: 5600 },
    ambience: (mix, r) => crackle(mix, r, { rate: 5, level: 0.1 }),
  });

/** The Metro: C minor, 86 bpm. Lo-fi: electric piano over a swung beat with the rails' chug, a soft sub bass, vinyl. */
const metro = () =>
  theme({
    levels: { bass: 0.65, kick: 0.8 },
    seed: 59, bpm: 86, swing: 0.07,
    chords: ["Cm9", "Abmaj7", "Fm9", "G7", "Cm9", "Ebmaj7", "Abmaj7", "G7", "Fm7", "Bb7", "Ebmaj7", "Abmaj7", "Dm7b5", "G7", "Cm9", "G7"],
    interlude: ["Cm9", "Abmaj7", "Cm9", "Abmaj7", "Fm9", "G7", "Cm9", "G7"],
    tune: `G4:1 Bb4:1 D5:1.5 Eb5:.5 | C5:2 Eb5:1 C5:1 | Ab4:1 C5:1 G5:1.5 F5:.5 | D5:2 B4:2 |
           G4:1 Bb4:1 D5:1 Eb5:1 | G5:1.5 F5:.5 D5:2 | Eb5:1 C5:1 Ab4:1 G4:1 | B4:3 r:1 |
           Ab5:1.5 G5:.5 F5:1 C5:1 | D5:1 F5:1 Ab5:2 | G5:1 Bb5:1 D6:1.5 Bb5:.5 | C6:2 G5:2 |
           F5:1 Ab5:1 C6:1 Ab5:1 | G5:1.5 F5:.5 D5:1 B4:1 | C5:1 Eb5:1 G5:1 D5:1 | B4:3 r:1`,
    lead: { inst: epiano, vel: 0.55 },
    leadB: { inst: epiano, vel: 0.55 },
    counter: { inst: vibes, vel: 0.32, tune: `${"r:4 | ".repeat(16)}Eb5:2 D5:2 | C5:2 Eb5:2 | G5:2 F5:2 | Eb5:4 | Ab5:2 G5:2 | F5:2 D5:2 | Eb5:2 C5:2 | D5:4` },
    arp: null,
    bass: { inst: S.pluck({ decay: 0.995, bright: 0.08, body: 120, r: 0.2 }), pattern: [[0, 1.5], [1.75, 0.25, 12], [2.5, 1, 7]], vel: 0.8 },
    pad: 0.2, padOctave: 0,
    drums: { kick: "X......X..X.....", brush: "....x.......x...", shaker: ["x.xx.x.xx.x.xx.x", 0.6] },
    tape: { cut: 5200, hiss: 0.004 },
    ambience: (mix, r) => crackle(mix, r, { rate: 4, level: 0.07 }),
  });

// ---------------------------------------------------------------- the World

/** The Garden, the brightest: G major, 96 bpm. Flute over harp, the glockenspiel joining; birds. */
const garden = () =>
  theme({
    seed: 61, bpm: 96,
    chords: ["G", "D", "Em", "C", "G", "Bm", "C", "D", "C", "D", "Bm7", "Em7", "Am7", "D", "G", "D7"],
    interlude: ["Cmaj7", "D", "Bm7", "Em7", "Cmaj7", "D", "G", "D"],
    tune: `B4:.5 D5:.5 G5:1 G5:1 A5:1 | F#5:1 A5:1 D5:2 | E5:1 G5:1 B5:1.5 A5:.5 | G5:1 E5:1 C5:2 |
           B5:1 D6:1 B5:1 G5:1 | F#5:1.5 G5:.5 A5:2 | G5:1 E5:1 C5:1 E5:1 | D5:3 r:1 |
           E5:1 G5:1 C6:2 | A5:1 F#5:1 D5:2 | D5:1 F#5:1 B5:1.5 A5:.5 | G5:3 r:1 |
           C6:1 B5:1 A5:1 E5:1 | F#5:1.5 A5:.5 D6:2 | B5:1 A5:1 G5:1 D5:1 | A5:3 r:1`,
    lead: { inst: flute(), vel: 0.6 },
    leadB: { inst: flute(), vel: 0.6 },
    answer: { inst: glock, vel: 0.15, octave: 1 },
    counter: { inst: marimba, vel: 0.42, tune: `${"r:4 | ".repeat(16)}G5:1 E5:1 C5:2 | A5:1 F#5:1 D5:2 | B5:1 F#5:1 D5:2 | G5:1 E5:1 B4:2 | E5:1 G5:1 C6:2 | D6:1 A5:1 F#5:2 | G5:2 B5:2 | A5:4` },
    arp: { inst: harp(), idx: [0, 1, 2, 3, 2, 1, 2, 3], step: 0.5, vel: 0.3 },
    bass: { pattern: BASS, vel: 0.7 },
    pad: 0.16, strings: 0.12,
    drums: { kick: "X.......X.......", brush: "....x.......x...", shaker: ["..x...x...x...x.", 0.8] },
    ambience: (mix, r) => birds(mix, r, 96, { chance: 0.07 }),
  });

/** The Café: F major, 78 bpm. Lo-fi jazz: electric piano and vibes, a walking bass, a lazy brushed beat, vinyl. */
const cafe = () =>
  theme({
    seed: 62, bpm: 78, swing: 0.08,
    chords: ["Fmaj9", "Em7", "A7", "Dm9", "Gm7", "C7", "Fmaj7", "C7sus4", "Bbmaj7", "Am7", "Gm7", "C7", "Fmaj7", "D7", "Gm7", "C7"],
    interlude: ["Fmaj9", "Em7", "Dm9", "C7"],
    tune: `A4:1 C5:1 E5:1.5 G5:.5 | G5:2 D5:1 B4:1 | C#5:1 E5:1 G5:1 E5:1 | F5:2 E5:1 D5:1 |
           Bb4:1 D5:1 F5:1.5 E5:.5 | E5:1 G5:1 Bb5:2 | A5:1.5 G5:.5 F5:1 E5:1 | F5:3 r:1 |
           D5:1 F5:1 A5:2 | G5:1.5 E5:.5 C5:2 | Bb4:1 D5:1 F5:1 A5:1 | G5:3 r:1 |
           E5:1 F5:1 A5:1 C6:1 | C6:1.5 A5:.5 F#5:2 | F5:1 D5:1 Bb4:1 G4:1 | E5:3 r:1`,
    lead: { inst: epiano, vel: 0.55 },
    leadB: { inst: vibes, vel: 0.45 },
    arp: null,
    bass: { inst: S.pluck({ decay: 0.994, bright: 0.15, body: 150, r: 0.15 }), pattern: WALK, vel: 0.7 },
    pad: 0.18, padOctave: 0,
    drums: { kick: "X.......x.x.....", brush: "....x.......x...", shaker: ["x.x.x.x.x.x.x.x.", 0.5] },
    tape: { cut: 5200, hiss: 0.004 },
    ambience: (mix, r) => crackle(mix, r, { rate: 4, level: 0.07 }),
  });

/** The Library, quieter: D minor, 70 bpm. Soft electric piano over a pad, brushes and a hush of vinyl. */
const library = () =>
  theme({
    seed: 63, bpm: 70, swing: 0.06,
    chords: ["Dm9", "Bbmaj7", "Gm9", "A7", "Dm9", "Fmaj7", "Bbmaj7", "A7sus4", "Gm7", "C7", "Fmaj7", "Bbmaj7", "Em7b5", "A7", "Dm9", "A7"],
    tune: `F4:1 A4:1 E5:2 | D5:1.5 C5:.5 A4:2 | Bb4:1 D5:1 A5:1.5 G5:.5 | E5:3 r:1 |
           F5:1 E5:1 D5:1 A4:1 | C5:1 E5:1 A5:2 | G5:1 F5:1 D5:1 C5:1 | D5:3 r:1 |
           D5:1 F5:1 Bb5:2 | G5:1.5 E5:.5 C5:2 | A4:1 C5:1 E5:1 G5:1 | F5:3 r:1 |
           G5:1 Bb5:1 D5:1 E5:1 | C#5:1.5 E5:.5 G5:2 | F5:1 E5:1 D5:1 A4:1 | C#5:3 r:1`,
    lead: { inst: epiano, vel: 0.45 },
    leadB: { inst: epiano, vel: 0.45 },
    answer: { inst: vibes, vel: 0.2, octave: 0 },
    arp: { inst: harp({ bright: 0.18 }), idx: [0, 2, 1, 3], step: 1, vel: 0.2 },
    bass: { pattern: HALVES, vel: 0.6 },
    pad: 0.22, padOctave: 0,
    drums: { kick: ["X.........x.....", 0.7], brush: "....x.......x..." },
    tape: { cut: 4800, hiss: 0.004 },
    ambience: (mix, r) => crackle(mix, r, { rate: 3, level: 0.06 }),
  });

/** The Chapel: C major, 60 bpm, no drums. A hymn for a soft choir, then the flute, over an organ and harp. */
const chapel = () =>
  theme({
    seed: 64, bpm: 60,
    chords: ["C", "F", "C", "G", "Am", "F", "C", "G", "F", "C", "Dm7", "G", "Am", "Em", "F", "G"],
    tune: `E5:2 G5:2 | A5:2 F5:2 | G5:2 E5:1 C5:1 | D5:4 |
           E5:2 A5:2 | C6:1.5 A5:.5 F5:2 | G5:1 F5:1 E5:1 C5:1 | D5:4 |
           F5:2 A5:2 | G5:2 E5:2 | F5:1 E5:1 D5:1 F5:1 | G5:4 |
           A5:2 C6:2 | B5:1.5 A5:.5 G5:2 | A5:1 G5:1 F5:1 D5:1 | D5:4`,
    lead: { inst: choir, vel: 0.32, legato: 1 },
    leadB: { inst: flute({ breath: 0.08 }), vel: 0.55 },
    arp: { inst: harp({ bright: 0.22 }), idx: [0, 1, 2, 1], step: 1, vel: 0.26 },
    padInst: organ, pad: 0.16, padOctave: 0, strings: 0.14,
    bass: { inst: cello, pattern: [[0, 4]], vel: 0.38 },
    reverb: { room: 0.95, damp: 0.4, wet: 0.65 },
  });

/** The Campfire: A minor, 68 bpm, no drums. Fingerpicked guitar and a flute, the ocarina-like second half; the fire. */
const campfire = () =>
  theme({
    seed: 65, bpm: 68,
    chords: ["Am", "F", "C", "G", "Am", "F", "Dm", "E", "F", "G", "Em", "Am", "Dm", "G", "C", "E7"],
    tune: `E5:1.5 D5:.5 C5:1 A4:1 | A4:2 C5:1 F5:1 | E5:1.5 D5:.5 C5:2 | D5:2 B4:2 |
           E5:1 A5:1 G5:1 E5:1 | F5:1.5 E5:.5 C5:2 | D5:1 F5:1 A5:1 F5:1 | E5:3 r:1 |
           A5:1.5 G5:.5 F5:2 | G5:1 D5:1 B4:2 | E5:1 G5:1 B5:1.5 A5:.5 | A5:3 r:1 |
           F5:1.5 E5:.5 D5:1 A4:1 | B4:1 D5:1 G5:2 | E5:1 D5:1 C5:1 B4:1 | B4:3 r:1`,
    lead: { inst: flute({ breath: 0.12 }), vel: 0.55 },
    leadB: { inst: flute({ breath: 0.05, e: { a: 0.05, d: 0.1, s: 0.75, r: 0.25 } }), vel: 0.5, octave: 1 },
    arp: { inst: nylon, idx: [0, 2, 1, 2, 3, 2, 1, 2], step: 0.5, vel: 0.36 },
    bass: { inst: cello, pattern: [[0, 4]], vel: 0.45 },
    pad: 0.16,
    ambience: (mix, r) => crackle(mix, r, { rate: 7, level: 0.13 }),
  });

/** The World's Beach: E major, 84 bpm. Steel pan, then marimba, over a gentle shuffle and the waves. */
const worldBeach = () =>
  theme({
    levels: { bass: 0.6, kick: 0.75 },
    seed: 66, bpm: 84, swing: 0.05,
    chords: ["E", "C#m7", "Amaj7", "B", "E", "G#m7", "Amaj7", "B7", "Amaj7", "B", "G#m7", "C#m7", "F#m7", "B", "Amaj7", "Bsus4"],
    interlude: ["Amaj7", "B", "E", "Bsus4"],
    tune: `G#5:1 B5:1 E6:1.5 D#6:.5 | C#6:2 B5:1 G#5:1 | A5:1 C#6:1 E6:1 C#6:1 | B5:3 r:1 |
           G#5:1 B5:1 E6:1 D#6:1 | B5:1.5 G#5:.5 D#5:2 | E5:1 F#5:1 G#5:1 A5:1 | F#5:3 r:1 |
           C#6:1.5 B5:.5 A5:2 | D#6:1.5 B5:.5 F#5:2 | G#5:1 B5:1 D#6:1 B5:1 | E6:3 r:1 |
           A5:1 C#6:1 E6:1 C#6:1 | D#6:1.5 C#6:.5 B5:2 | C#6:1 B5:1 A5:1 G#5:1 | E5:3 r:1`,
    lead: { inst: steelPan, vel: 0.5, octave: -1 },
    leadB: { inst: marimba, vel: 0.5, octave: -1 },
    arp: { inst: uke, idx: [0, 1, 2, 1], step: 1, vel: 0.28, octave: 1 },
    bass: { pattern: [[0, 1.5], [1.5, 0.5, 7], [2, 2]], vel: 0.7 },
    pad: 0.16,
    drums: { kick: "X.....x...X.....", brush: "....x.......x...", shaker: ["x.xxx.xxx.xxx.xx", 0.5] },
    ambience: (mix, r) => waves(mix, r, { every: 7.5, level: 0.045 }),
  });

/** Home and the Backyard: B flat major, 74 bpm. Cosy: a music box, then electric piano, soft brushes. */
const home = () =>
  theme({
    seed: 67, bpm: 74, swing: 0.05,
    chords: ["Bbmaj7", "Gm7", "Cm7", "F7", "Bbmaj7", "Dm7", "Ebmaj7", "F", "Ebmaj7", "F", "Dm7", "Gm7", "Cm7", "F7", "Bbmaj7", "Fsus4"],
    tune: `D5:1 F5:1 A5:1.5 F5:.5 | Bb5:2 G5:1 D5:1 | Eb5:1 G5:1 C6:1.5 Bb5:.5 | A5:3 r:1 |
           D5:1 F5:1 Bb5:1 A5:1 | F5:1.5 C5:.5 A4:2 | G5:1 F5:1 Eb5:1 D5:1 | C5:3 r:1 |
           G5:1.5 Bb5:.5 D6:2 | C6:1.5 A5:.5 F5:2 | A5:1 F5:1 D5:1 F5:1 | G5:3 r:1 |
           Eb5:1 G5:1 Bb5:1 G5:1 | A5:1.5 G5:.5 Eb5:2 | D5:1 C5:1 Bb4:1 D5:1 | C5:3 r:1`,
    lead: { inst: musicBox, vel: 0.45 },
    leadB: { inst: epiano, vel: 0.5 },
    arp: { inst: harp({ bright: 0.22 }), idx: [0, 1, 2, 3, 2, 1, 2, 3], step: 0.5, vel: 0.24 },
    bass: { pattern: BASS, vel: 0.65 },
    pad: 0.2,
    drums: { kick: ["X.......x.......", 0.8], brush: "....x.......x..." },
    tape: { cut: 5600 },
    ambience: (mix, r) => crackle(mix, r, { rate: 2, level: 0.05 }),
  });

// ---------------------------------------------------------------- bosses: each area's tune, made tense

/** The Giant Snail (The Plains 3): the Plains theme in F minor. */
const bossPlains = () =>
  boss({
    seed: 71, bpm: 108, loop: ["Fm", "Fm", "Db", "C"], turn: ["Bbm", "Bbm", "C", "C"],
    tune: `C5:1 Eb5:1 Ab5:2 | G5:1.5 F5:.5 Eb5:2 | F5:1 Ab5:1 C6:1 Bb5:.5 Ab5:.5 | G5:4 |
           C5:1 Eb5:1 Ab5:2 | G5:1 Bb5:1 Db6:2 | C6:1.5 Bb5:.5 Ab5:1 F5:1 | G5:4`,
    lead: { inst: flute({ breath: 0.09, e: { a: 0.05, d: 0.1, s: 0.85, r: 0.15 } }), vel: 0.6 },
    double: { inst: epiano, vel: 0.3, octave: -1 },
    bells: ["C6", "F6", "Ab6"],
  });

/** The Giant Monkey (The Forest 3): the Forest theme in G minor, wood knocking. */
const bossForest = () =>
  boss({
    seed: 72, bpm: 112, loop: ["Gm", "Gm", "Eb", "D"], turn: ["Cm", "Cm", "D", "D"],
    tune: `D5:1.5 Bb4:.5 G4:1 Bb4:1 | D5:2 Eb5:1 D5:1 | C5:1.5 Bb4:.5 A4:1 G4:1 | F#4:4 |
           D5:1.5 Bb4:.5 G4:1 Bb4:1 | D5:1 F5:1 A5:2 | G5:1.5 F5:.5 Eb5:1 C5:1 | D5:4`,
    lead: { inst: clarinet, vel: 0.55 },
    double: { inst: flute({ breath: 0.09, e: { a: 0.05, d: 0.1, s: 0.85, r: 0.15 } }), vel: 0.35, octave: 1 },
    bells: ["D6", "G6", "Bb6"],
    shaker: "..x...x...x..x..",
  });

/** The Giant Bull (The Highlands 3): the Highlands tune in G minor, charging. */
const bossHighlands = () =>
  boss({
    seed: 73, bpm: 120, loop: ["Gm", "Gm", "F", "D"], turn: ["Eb", "Eb", "D", "D"],
    tune: `D5:1 G5:1 G5:.5 A5:.5 Bb5:1 | C6:1 A5:1 F5:2 | G5:1 D5:1 Bb4:1 D5:1 | D5:4 |
           D5:1 G5:1 Bb5:1 D6:1 | C6:1.5 A5:.5 F5:2 | Eb5:1 D5:1 C5:1 A4:1 | D5:4`,
    lead: { inst: fiddle, vel: 0.45 },
    double: { inst: flute({ breath: 0.09 }), vel: 0.3 },
    bells: ["D6", "G6", "A6"],
    toms: "X..x..X.X..x..x.",
  });

/** The Golem King (The Ruins 3): the Ruins tune, heavy, in E phrygian. */
const bossRuins = () =>
  boss({
    seed: 74, bpm: 100, loop: ["Em", "F", "Em", "F"], turn: ["Am", "F", "Em", "F"],
    tune: `B4:1.5 C5:.5 B4:2 | A4:1 G4:1 F4:2 | E4:1 G4:1 B4:1 E5:1 | D5:4 |
           B4:1.5 C5:.5 B4:1 G4:1 | A4:1 C5:1 F5:2 | E5:1 D5:1 C5:1 A4:1 | B4:4`,
    lead: { inst: dulcimer, vel: 0.55 },
    double: { inst: horn, vel: 0.4, octave: -1 },
    bells: ["E6", "F6", "B6"],
    toms: "X.....X.X.......",
  });

/** The Great Yeti (The Mountains 3): the Mountains theme in G minor, icy bells. */
const bossMountains = () =>
  boss({
    seed: 75, bpm: 108, loop: ["Gm", "Gm", "Eb", "F"], turn: ["Cm", "Cm", "D", "D"],
    tune: `D5:1 G5:1 Bb5:2 | A5:1.5 G5:.5 F5:1 D5:1 | Eb5:1 G5:1 C6:2 | Bb5:1.5 A5:.5 G5:2 |
           D5:1 G5:1 Bb5:2 | C6:1.5 Bb5:.5 A5:2 | G5:1 F5:1 Eb5:1 D5:1 | D5:4`,
    lead: { inst: horn, vel: 0.5 },
    double: { inst: strings({ cut: 2000, e: { a: 0.1, d: 0.3, s: 0.85, r: 0.4 } }), vel: 0.3, octave: 1 },
    bells: ["G6", "Bb6", "D7"],
    bellInst: glock,
    ambience: (mix, r) => air(mix, r, { from: 1400, swing: 600, level: 0.02 }),
  });

/** The Sand Wyrm (The Desert 3): the Desert tune, faster, over the frame drums. */
const bossDesert = () =>
  boss({
    seed: 76, bpm: 116, loop: ["D", "Eb", "D", "Eb"], turn: ["Cm", "Cm", "D", "D"],
    tune: `D5:1 Eb5:.5 D5:.5 C5:1 A4:1 | Bb4:1.5 A4:.5 G4:2 | F#4:1 A4:1 D5:1 F#5:1 | Eb5:4 |
           D5:1 Eb5:.5 F#5:.5 G5:1 A5:1 | Bb5:1.5 A5:.5 G5:2 | G5:1 F#5:1 Eb5:1 C5:1 | D5:4`,
    lead: { inst: oud, vel: 0.62 },
    double: { inst: flute({ breath: 0.2, e: { a: 0.06, d: 0.15, s: 0.8, r: 0.25 } }), vel: 0.4 },
    bells: ["D6", "Eb6", "A6"],
    toms: "X..x..X.X..x....",
    shaker: "..x...x...x...x.",
  });

/** The Crystal Spider (The Caverns 4): the draft Daniel chose, as it was. */
const bossCaverns = () => {
  const bpm = 112, bars = 16, r = S.rng(43);
  const mix = new Mix((bars * 4 * 60) / bpm);
  const prog = ["A2 E3 A3 C4", "A2 E3 A3 C4", "F2 C3 F3 A3", "E2 B2 E3 G#3"];
  const chords = Array.from({ length: bars }, (_, k) => (k >= 12 ? ["D3 F3 A3 D4", "D3 F3 A3 D4", "E2 B2 E3 G#3", "E2 B2 E3 G#3"][k - 12] : prog[k % 4]));
  const bass = chords.map((c) => ch(c)[0]);
  play(mix, "ost", pizz, fix(arp(chords, [0, 2, 1, 2, 3, 2, 1, 2], 0.5, 4, 1)), bpm, { vel: 0.42, r, pan: -0.25 });
  play(mix, "trem", tremolo(), fix(pads(chords).filter((n) => n.beat >= 16)), bpm, { vel: 0.2, r, legato: 1 });
  play(mix, "low", S.saws({ voices: 2, cut: 500, e: { a: 0.02, d: 0.25, s: 0.6, r: 0.3 } }), fix(roots(bass, [[0, 0.75], [1.5, 0.5], [3, 0.75]])), bpm, { vel: 0.6, r });
  const mel = line(`
    r:16
    E5:1.5 F5:.5 E5:1 C5:1   B4:2 G#4:2   A4:1 C5:1 F5:1.5 E5:.5   E5:4
    E5:1.5 F5:.5 E5:1 C5:1   B4:1 D5:1 F5:2   A5:1.5 G#5:.5 F5:1 D5:1   E5:4`).notes;
  play(mix, "flute", flute({ breath: 0.09, e: { a: 0.05, d: 0.1, s: 0.85, r: 0.15 } }), mel, bpm, { vel: 0.6, r, humanize: 0.008, pan: 0.12 });
  const bells = [];
  for (let k = 0; k < bars; k++) if (k % 2 === 1) ["E6", "A6", "B6"].forEach((n, i) => bells.push({ note: n, beat: k * 4 + 2.5 + i * 0.25, len: 0.3, pan: i - 1 }));
  play(mix, "bell", bell, bells, bpm, { vel: 0.18, r });
  // Drum hits carry their own levels (drums()), as in the draft.
  play(mix, "tom", S.kick({ from: 130, to: 72, sweep: 0.05, len: 0.45, click: 0.05 }), drums("X..x..X.X.....x.", bars), bpm, { r });
  play(mix, "tom2", S.kick({ from: 170, to: 95, sweep: 0.04, len: 0.3, click: 0.05 }), drums("............x.x.", bars), bpm, { r, pan: 0.3 });
  play(mix, "brush", brush, drums("....x.......x...", bars), bpm, { r });
  const b = mix.buses;
  const send = S.sum(mix.n, [b.ost, 0.6], [b.trem], [b.flute], [b.bell], [b.tom, 0.3]);
  const rv = S.reverb(send, { room: 0.88, damp: 0.45, wet: 0.45 });
  const dry = S.sum(mix.n, [b.ost], [b.trem], [b.low], [b.flute], [b.bell], [b.tom], [b.tom2], [b.brush]);
  return S.normalize(tape(master(mix, [[dry], [rv]]), r, { cut: 7000 }), 0.89);
};

/** The Runaway Engine (The Metro 4): the Metro tune in C minor, the rails' chug driving it. */
const bossMetro = () =>
  boss({
    seed: 78, bpm: 120, loop: ["Cm", "Cm", "Ab", "G"], turn: ["Fm", "Fm", "G", "G"],
    tune: `G4:1 Bb4:1 D5:1.5 Eb5:.5 | C5:2 Eb5:1 C5:1 | Ab4:1 C5:1 G5:1.5 F5:.5 | D5:2 B4:2 |
           G4:1 Bb4:1 D5:1 Eb5:1 | G5:1.5 F5:.5 D5:2 | Eb5:1 C5:1 Ab4:1 G4:1 | B4:4`,
    lead: { inst: epiano, vel: 0.6 },
    double: { inst: vibes, vel: 0.3, octave: 1 },
    bells: ["C6", "Eb6", "G6"],
    shaker: "x.xx.x.xx.x.xx.x",
  });

/** Each track by its file name under assets/sounds/music/. */
export const MUSIC = {
  plains, forest, beach, highlands, ruins, mountains, desert, outpost, caverns, cavecamp, metro,
  garden, cafe, library, chapel, campfire, "world-beach": worldBeach, home,
  "boss-plains": bossPlains, "boss-forest": bossForest, "boss-highlands": bossHighlands, "boss-ruins": bossRuins,
  "boss-mountains": bossMountains, "boss-desert": bossDesert, "boss-caverns": bossCaverns, "boss-metro": bossMetro,
};


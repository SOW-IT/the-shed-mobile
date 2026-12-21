// The area themes, each an original score rendered by the synth. Every track
// loops: the mix wraps note tails and effects round to its start.
import * as S from "./engine.mjs";
import { air, alphorn, bassoon, bell, birds, bodhran, boss, bowedGlass, cello, chanter, choir, clarinet, clave, crackle, doum, dulcimer, fiddle, gimbri, horn, kalimba, marimba, mixdown, musicBox, mutedTrumpet, nylon, organ, oud, pipeDrone, pizz, ride, rootOf, singingBowl, softBass, softEdges, steelPan, tek, theme, thud, timpani, tones, tremolo, tune, uke, upright, vibes, voicing, waterDrop, waves, wood } from "./arrange.mjs";
import { arp, brush, drums, epiano, fix, flute, glock, harp, master, pads, play, roots, softKick, strings, tape } from "./kit.mjs";

const { line, midi, Mix } = S;

/** The Plains: F major, 3/4 at 108 bpm. A rocking kalimba alone for four bars, then the flute with the tune and the bass from bar 5, a soft kick at 9, glockenspiel and brushes from 13, all thinning to the turn; birds, a small bright room. */
const plains = () => {
  const bpm = 108, bpb = 3, bars = 24, r = S.rng(41);
  const mix = room(bpm, bars, bpb);
  const syms = ["F", "Am", "Bb", "C", "F", "Am", "Bb", "F", "Dm", "Bb", "Gm7", "C", "F", "Am", "Bb", "F", "Dm", "Bb", "Gm7", "C", "Bb", "F", "Gm7", "C"];
  const chords = syms.map(voicing);
  const mel = tune(`
    A4:1 C5:1 F5:1 | E5:1.5 D5:.5 C5:1 | D5:1 F5:1 A5:1 | G5:1 F5:2 |
    F5:1 A5:1 D6:1 | C6:1.5 Bb5:.5 A5:1 | Bb5:1 G5:1 D5:1 | E5:2 r:1 |
    A4:1 C5:1 F5:1 | E5:1.5 D5:.5 C5:1 | D5:1 F5:1 Bb5:1 | A5:3 |
    D6:1.5 C6:.5 A5:1 | Bb5:1 F5:1 D5:1 | G5:1 A5:1 Bb5:1 | C6:1.5 Bb5:.5 G5:1 |
    F5:2 D5:1 | A4:1 C5:1 F5:1 | D5:1.5 C5:.5 Bb4:1 | C5:2 r:1`, 4 * bpb, bpb);
  play(mix, "flute", flute(), mel, bpm, { vel: 0.6, r, humanize: 0.012, legato: 0.97, pan: 0.12 });
  play(mix, "kalimba", softEdges(kalimba), lift(arp(chords, [0, 1, 2, 3, 2, 1], 0.5, bpb), 12).map((n, i) => ({ ...n, vel: i % 6 === 0 ? 0.28 : 0.2 })), bpm, { r, pan: -0.12, humanize: 0.008 });
  play(mix, "bass", softEdges(softBass), span(fix(roots(syms.map(rootOf), [[0, 2], [2, 1, 7]], bpb)), 4, bars, bpb), bpm, { vel: 0.6, r });
  const glockLine = syms.flatMap((s, k) => [{ note: tones(s)[2] + 24, beat: k * bpb + 1, len: 0.5 }, { note: tones(s)[1] + 24, beat: k * bpb + 1.5, len: 1 }]);
  play(mix, "glock", glock, span(glockLine, 12, 20, bpb), bpm, { vel: 0.08, r, pan: 0.4 });
  play(mix, "kick", softEdges(softKick), span(hits("X.....", bars, bpb, 0.35), 8, 20, bpb), bpm, { r });
  play(mix, "brush", softEdges(brush), span(hits("..x.x.", bars, bpb, 0.7), 12, 20, bpb), bpm, { r, humanize: 0.01 });
  birds(mix, r, bpm, { chance: 0.03 });
  return mixdown(mix, r, {
    sends: { flute: 0.8, kalimba: 0.6, glock: 0.6, brush: 0.3 },
    echo: { from: ["kalimba"], time: 0.085, fb: 0.12, wet: 0.25, lp: 6000, pingpong: false },
    reverb: { room: 0.6, damp: 0.6, wet: 0.2 }, tape: CLEAN,
  });
};

const span = (notes, from, to, bpb) => notes.filter((n) => n.beat >= from * bpb - 1e-9 && n.beat < to * bpb - 1e-9);
const lift = (notes, semis) => fix(notes).map((n) => ({ ...n, note: n.note + semis }));
const room = (bpm, bars, bpb) => new Mix((bars * bpb * 60) / bpm);
const hits = (pattern, bars, bpb, vel = 1) => drums(pattern, bars, { steps: pattern.length, beatsPerBar: bpb }).map((n) => ({ ...n, vel: n.vel * vel }));

const CLEAN = { crackle: 0, hiss: 0.0001, wow: 0.0003 };

const ch = (c) => c.split(" ");
const BASS = [[0, 1.5], [2.5, 1, 7]];
const WALK = [[0, 1], [1, 1, 7], [2, 1, 12], [3, 1, 7]];
const HALVES = [[0, 2], [2, 2, 7]];

// ---------------------------------------------------------------- the field

/** The Forest: G major with a borrowed F major seventh, 6/8 at 60 bpm (dotted crotchets). A three-part round: clarinet, then marimba, then bassoon, over a guitar plucking the bass on one and a two-note chord on four; wood knocks, a close dark room, no birds. */
const forest = () => {
  const bpm = 180, bpb = 6, bars = 24, r = S.rng(51);
  const mix = room(bpm, bars, bpb);
  const syms = Array.from({ length: bars }, (_, k) => ["G", "Em7", "Fmaj7", "D"][k % 4]);
  const phrase = {
    A: "D5:2 B4:1 G4:2 B4:1 | D5:3 E5:2 D5:1 | E5:2 D5:1 C5:2 B4:1 | A4:6",
    B: "B5:3 A5:2 G5:1 | G5:3 B5:3 | C6:2 B5:1 A5:2 G5:1 | F#5:6",
    C: "G4:1 A4:1 B4:1 D5:3 | E4:2 G4:1 B4:3 | C5:3 G4:3 | D5:3 A4:3",
  };
  const voice = (order) => order.split("").flatMap((p, k) => (p === "-" ? [] : tune(phrase[p], k * 4 * bpb, bpb)));
  play(mix, "clarinet", clarinet, voice("ABCABC"), bpm, { vel: 0.5, r, humanize: 0.01, legato: 0.93, pan: -0.15 });
  play(mix, "marimba", marimba, lift(voice("-ABCAB"), 12), bpm, { vel: 0.33, r, pan: 0.35 });
  play(mix, "bassoon", bassoon, lift(voice("--ABC-"), -12), bpm, { vel: 0.42, r, humanize: 0.01, legato: 0.9, pan: 0.05 });
  const picked = syms.flatMap((s, k) => { const [root, ...rest] = tones(s); return [{ note: root, beat: k * bpb, len: 3, vel: 0.24 }, ...rest.slice(0, 2).map((note, i) => ({ note, beat: k * bpb + 3 + i * 0.04, len: 2, vel: 0.17 }))]; });
  play(mix, "guitar", softEdges(nylon), picked, bpm, { r, pan: -0.4, humanize: 0.008 });
  play(mix, "wood", softEdges(wood), span(hits("x..x..", bars, bpb, 0.4), 8, 20, bpb), bpm, { r, pan: -0.3 });
  return mixdown(mix, r, { sends: { clarinet: 0.8, marimba: 0.8, bassoon: 0.5, guitar: 0.5, wood: 0.3 }, reverb: { room: 0.5, damp: 0.85, wet: 0.26 }, tape: { cut: 5000, ...CLEAN } });
};

/** The Beach (The Beach 1 and 2): C major, 116 bpm. Call and response: the marimba calls, the steel pan answers at the same height, trading bar by bar at the end; offbeat ukulele, clave, waves, a bright open room. */
const beach = () => {
  const bpm = 116, bpb = 4, bars = 24, r = S.rng(52);
  const mix = room(bpm, bars, bpb);
  const syms = [..."C Am7 Dm7 G7 ".repeat(4).trim().split(" "), "F", "G", "Em7", "Am7", "Dm7", "G7", "C", "G7"];
  const call = tune(`
    E5:1 G5:1 C6:1.5 B5:.5 | A5:2 G5:1 E5:1 | r:4 | r:4 |
    E5:1 G5:1 C6:1.5 D6:.5 | E6:1 C6:1 A5:2 | r:4 | r:4 |
    G5:1 E5:1 C5:1.5 E5:.5 | A5:2 G5:1 E5:1 | r:4 | r:4 |
    E5:1 G5:1 C6:1.5 B5:.5 | A5:2 C6:1 E6:1 | r:4 | r:4 |
    A5:1 C6:1 F5:1.5 A5:.5 | r:4 | G5:1 B5:1 E5:1.5 G5:.5 | r:4 |
    F5:.5 A5:.5 C6:1 A5:1 F5:1 | r:4 | E5:1 G5:1 C6:2 | B5:1 G5:1 D5:1 r:1`);
  const answer = tune(`
    r:4 | r:4 | r:.5 F5:.5 A5:.5 F5:.5 D5:1 F5:1 | B4:.5 D5:.5 r:.5 G5:1.5 r:1 |
    r:4 | r:4 | r:.5 D5:.5 F5:.5 A5:.5 C6:1 A5:1 | G5:.5 F5:.5 D5:1 B4:2 |
    r:4 | r:4 | F5:1 E5:.5 D5:.5 C5:1 A4:1 | B4:1 D5:1 F5:1.5 G5:.5 |
    r:4 | r:4 | D6:1 C6:.5 A5:.5 F5:1 D5:1 | G5:3 r:1 |
    r:4 | B5:1 D6:1 G5:2 | r:4 | C6:1 E6:1 A5:2 |
    r:4 | D5:.5 F5:.5 B5:1 G5:1 F5:1 | C5:1 E5:1 G5:2 | G4:1 B4:1 F5:1 r:1`);
  play(mix, "marimba", marimba, call, bpm, { vel: 0.7, r, humanize: 0.008, pan: -0.2 });
  play(mix, "pan", softEdges(steelPan), fix(answer), bpm, { vel: 0.55, r, humanize: 0.008, pan: 0.3 });
  const strum = syms.flatMap((s, k) => [0.5, 1.5, 2.5, 3.5].flatMap((b) => tones(s).slice(0, 3).map((m, i) => ({ note: m + 12, beat: k * bpb + b + i * 0.03, len: 0.3 }))));
  play(mix, "uke", softEdges(uke), strum, bpm, { vel: 0.24, r, pan: 0.1 });
  play(mix, "bass", softEdges(softBass), fix(roots(syms.map(rootOf), [[0, 1], [1.5, 0.5, 7], [2, 1, 12], [3, 1, 7]])), bpm, { vel: 0.7, r });
  play(mix, "clave", softEdges(clave), hits("X..X..X...X.X...", bars, bpb, 0.9), bpm, { r, pan: -0.35 });
  play(mix, "kick", softEdges(softKick), hits("X.......X.......", bars, bpb, 0.4), bpm, { r });
  waves(mix, r, { level: 0.035 });
  return mixdown(mix, r, {
    sends: { marimba: 0.5, pan: 0.5, uke: 0.3 },
    echo: { from: ["marimba", "pan"], time: (60 / bpm) * 0.75, fb: 0.35, wet: 0.28, lp: 4000 },
    reverb: { room: 0.8, damp: 0.3, wet: 0.2 }, tape: { cut: 9000, ...CLEAN }, levels: { bass: 0.6 },
  });
};

/** The Highlands: A mixolydian, 9/8 slip jig at 72 bpm (dotted crotchets). A chanter with grace notes over a pipe drone that never changes chord: a slow air, the jig with fiddle and bodhran, then broad again; a low wind rising and falling, open air. */
const highlands = () => {
  const bpm = 216, bpb = 9, bars = 20, r = S.rng(53);
  const mix = room(bpm, bars, bpb);
  const total = bars * bpb;
  const pipe = tune(`
    D5:2 G5:1 G5:1 A5:1 B5:1 C6:2 A5:1 | F5:3 G5:2 E5:1 C5:2 E5:1 | D5:6 r:3 |
    D5:2 G5:1 B5:2 D6:1 C6:2 A5:1 | F5:3 G5:2 E5:1 B4:2 E5:1 | D5:9 |
    E5:2 G5:1 C6:3 B5:2 A5:1 | G5:6 r:3 |
    D5:1 G5:1 G5:1 A5:1 G5:1 B5:1 C6:1 B5:1 A5:1 | F5:1 A5:1 F5:1 G5:1 E5:1 C5:1 E5:1 D5:1 C5:1 |
    D5:2 G5:1 B5:2 G5:1 D5:2 B4:1 | C5:1 E5:1 G5:1 F5:2 E5:1 D5:3 |
    G5:1 A5:1 B5:1 C6:2 B5:1 A5:2 G5:1 | F5:2 G5:1 A5:2 F5:1 D5:2 F5:1 |
    G5:1 F5:1 E5:1 D5:2 C5:1 B4:2 C5:1 | D5:6 G4:3 |
    D5:3 G5:3 B5:3 | C6:3 A5:3 F5:3 | G5:6 E5:3 | D5:9`, 0, bpb);
  const graced = lift(pipe, 2).flatMap((n) => (n.len >= 2 ? [{ note: midi("A6"), beat: (n.beat - 0.22 + total) % total, len: 0.2, vel: 0.3 }, n] : [n]));
  play(mix, "chanter", chanter, graced, bpm, { vel: 0.42, r, legato: 0.94, pan: 0.05 });
  const fiddleLine = `${"r:9 | ".repeat(8)}B4:3 D5:3 E5:3 | C5:3 G4:3 A4:3 | B4:9 | A4:3 C5:3 B4:3 | E5:3 E5:3 D5:3 | C5:3 C5:3 A4:3 | B4:3 A4:3 G4:3 | A4:6 B4:3${" | r:9".repeat(4)}`;
  play(mix, "fiddle", fiddle, lift(tune(fiddleLine, 0, bpb), 2), bpm, { vel: 0.3, r, humanize: 0.01, legato: 0.97, pan: -0.3 });
  play(mix, "drone", pipeDrone, fix(["A2", "E3", "A3"].map((note) => ({ note, beat: 0, len: total }))), bpm, { vel: 0.22, r, legato: 1 });
  play(mix, "bodhran", softEdges(bodhran), [...span(hits("X.xX.xX.x", bars, bpb, 0.6), 8, 16, bpb), ...span(hits("X........", bars, bpb, 0.5), 16, bars, bpb)], bpm, { r, humanize: 0.006 });
  air(mix, r, { bus: "wind", from: 520, swing: 220, level: 0.18, lp: 900, blend: 0.5 });
  return mixdown(mix, r, {
    sends: { chanter: 1, fiddle: 0.8, drone: 0.5, bodhran: 0.3 },
    echo: { from: ["chanter"], time: 0.34, fb: 0.25, wet: 0.2, lp: 2500, pingpong: false },
    reverb: { room: 0.9, damp: 0.2, wet: 0.16 }, tape: CLEAN, levels: { drone: 0.7 },
  });
};

/** The Ruins: E phrygian, 5/4 at 58 bpm. A sparse dulcimer tune; singing bowls rocking between E minor and F over a low E, both falling silent when the tune rests; stone thuds, a far bell twice, a big dark room with no echo. */
const ruins = () => {
  const bpm = 58, bpb = 5, bars = 12, r = S.rng(54);
  const mix = room(bpm, bars, bpb);
  const syms = ["Em", "Em", "F", "F", "Em", "Em", "Dm", "F", "Em", "Em", "F", "Em"];
  const silent = [1, 3, 6, 9];
  const mel = tune(`
    B4:1.5 C5:.5 B4:3 | r:5 | A4:1 G4:1 F4:3 | r:5 |
    E4:1 G4:1 B4:1 E5:2 | F5:2 E5:3 | r:5 | C5:1.5 D5:.5 C5:1 A4:2 |
    B4:5 | r:5 | F4:1 G4:1 A4:1 F4:2 | E4:3 r:2`, 0, bpb);
  play(mix, "dulcimer", softEdges(S.pluck({ decay: 0.996, bright: 0.25, r: 0.6 }), { attack: 0.004 }), mel, bpm, { vel: 0.85, r, humanize: 0.01, pan: 0.1 });
  const struck = syms.flatMap((s, k) => {
    if (silent.includes(k)) return [];
    const fresh = k === 0 || s !== syms[k - 1];
    return [0, 2].map((i, j) => ({ note: tones(s)[i] + 12, beat: k * bpb + j * 0.5, len: 1, vel: (fresh ? 0.5 : 0.32) * (j ? 0.8 : 1), pan: j ? 0.35 : -0.35 }));
  });
  play(mix, "bowls", softEdges(singingBowl), struck, bpm, { r, humanize: 0.02 });
  const held = [[0, 1], [2, 1], [4, 2], [7, 2], [10, 2]].map(([k, n]) => ({ note: "E1", beat: k * bpb, len: n * bpb - 2.5 }));
  play(mix, "pedal", cello, fix(held), bpm, { vel: 0.3, r, legato: 1 });
  play(mix, "toll", bell, [[3, "E5"], [9, "F5"]].map(([k, note]) => ({ note, beat: k * bpb + 1, len: 2 })), bpm, { vel: 0.1, r, pan: -0.5 });
  play(mix, "thud", softEdges(thud), hits("X.....x...", bars, bpb, 0.5).filter((n) => !silent.includes(Math.floor(n.beat / bpb))), bpm, { r });
  air(mix, r, { from: 380, swing: 200, level: 0.01 });
  return mixdown(mix, r, {
    sends: { dulcimer: 0.9, bowls: 0.7, toll: 1, thud: 0.3 },
    reverb: { room: 0.95, damp: 0.85, wet: 0.5 }, tape: { cut: 4500, ...CLEAN, drive: 1.6 }, levels: { thud: 0.18, pedal: 0.45 },
  });
};

/** The Mountains: B flat major, 64 bpm. A theme and three variations for a bright alphorn: alone over a held low B flat and F, then the strings with the horn's counter-line over a harp, G minor with timpani on the root and fifth, then the full theme again; a wide hall, the horn's echo bouncing left and right on the beat. */
const mountains = () => {
  const bpm = 64, bpb = 4, bars = 16, r = S.rng(55);
  const mix = room(bpm, bars, bpb);
  const T = "F4:1 Bb4:1 D5:2 | C5:1.5 D5:.5 C5:1 A4:1 | Bb4:1 D5:1 G5:2 | F5:1.5 Eb5:.5 D5:1 C5:1";
  const Tm = "D4:1 G4:1 Bb4:2 | A4:1.5 Bb4:.5 A4:1 F#4:1 | G4:1 Bb4:1 Eb5:2 | D5:1.5 C5:.5 Bb4:1 A4:1";
  const syms = ["Bb", "Bb", "Bb", "Bb", "Bb", "F", "Gm7", "Ebmaj7", "Gm", "D", "Cm", "D7", "Bb", "Dm7", "Ebmaj7", "F7sus4"];
  const chords = syms.map(voicing);
  const sections = (notes, ...ranges) => ranges.flatMap(([a, b]) => span(notes, a, b, bpb));
  play(mix, "horn", alphorn, [...fix(tune(T, 0)), ...fix(tune(Tm, 32)), ...fix(tune(T, 48))], bpm, { vel: 0.8, r, humanize: 0.01, legato: 0.96, pan: 0.12 });
  play(mix, "hornCounter", alphorn, tune("D4:4 | C4:2 A3:2 | Bb3:2 D4:2 | Eb4:2 C4:2", 16), bpm, { vel: 0.5, r, legato: 0.98, pan: -0.25 });
  play(mix, "lead", strings({ cut: 2000, e: { a: 0.15, d: 0.3, s: 0.85, r: 0.6 } }), tune(T, 16), bpm, { vel: 0.4, r, legato: 0.97, pan: 0.15 });
  play(mix, "low", cello, fix([{ note: "Bb1", beat: 0, len: 16 }, { note: "F2", beat: 0, len: 16 }]), bpm, { vel: 0.4, r, legato: 1 });
  play(mix, "roots", cello, span(fix(syms.map((s, k) => ({ note: rootOf(s), beat: k * bpb, len: bpb }))), 4, bars, bpb), bpm, { vel: 0.36, r, legato: 1 });
  play(mix, "harp", softEdges(harp()), sections(fix(arp(chords, [0, 1, 2, 3, 2, 1, 2, 3], 0.5)), [4, 8], [12, 16]), bpm, { vel: 0.22, r, pan: -0.35, humanize: 0.01 });
  const kettle = (s, fifth) => { const m = tones(s)[fifth ? 2 : 0] - 12; return m < 41 ? m + 12 : m; };
  const timp = [...span(hits("X.......X.......", bars, bpb, 0.35), 8, 12, bpb), ...span(hits("X...............", bars, bpb, 0.35), 12, 16, bpb)];
  play(mix, "timp", softEdges(timpani), timp.map((n) => ({ ...n, note: kettle(syms[Math.floor(n.beat / bpb)], n.beat % bpb > 0) })), bpm, { r });
  return mixdown(mix, r, {
    sends: { horn: 0.7, hornCounter: 0.7, lead: 0.7, harp: 0.6, timp: 0.3, low: 0.3, roots: 0.3 },
    echo: { from: ["horn"], time: 60 / bpm, fb: 0.45, wet: 0.3, lp: 3500 },
    reverb: { room: 0.92, damp: 0.15, wet: 0.3 }, tape: CLEAN, levels: { low: 0.5, roots: 0.5 },
  });
};

/** The Desert: D phrygian dominant, 7/8 at 224 quavers a minute. The tune over a plucked ostinato that never stops: the oud with tremolo on its long notes, then a high fiddle; doum and tek, a low drone, a dry room. */
const desert = () => {
  const bpm = 224, bpb = 7, bars = 28, r = S.rng(56);
  const mix = room(bpm, bars, bpb);
  const syms = "D D D D D D D D Gm Gm Eb D D D Eb D Gm Cm Eb D D D Eb Eb Gm Gm Eb D".split(" ");
  const figure = { D: "D2:2 Eb2:2 D2:1 A1:1 C2:1", Gm: "G1:2 D2:2 G1:1 Bb1:1 A1:1", Cm: "C2:2 G1:2 C2:1 Eb2:1 D2:1", Eb: "Eb2:2 Bb1:2 Eb2:1 D2:1 C2:1" };
  play(mix, "gimbri", softEdges(gimbri), syms.flatMap((s, k) => tune(figure[s], k * bpb, bpb)), bpm, { vel: 0.55, r, humanize: 0.006 });
  const oudLine = tune(`${"r:7 | ".repeat(4)}
    D5:2 Eb5:1 D5:1 C5:1 A4:2 | Bb4:3 A4:1 G4:3 | F#4:2 A4:2 D5:1 F#5:2 | Eb5:4 D5:3 |
    D5:2 Eb5:1 F#5:1 G5:1 A5:2 | Bb5:3 A5:1 G5:3 | G5:2 F#5:2 Eb5:3 | D5:7 |
    A4:1 Bb4:1 A4:1 G4:1 F#4:1 G4:2 | A4:2 D5:2 C5:1 Bb4:2 | Bb4:2 G4:2 Eb5:3 | D5:5 r:2 |
    Bb4:2 D5:2 G5:3 | Eb5:3 D5:1 C5:3 | D5:1 Eb5:1 F#5:1 G5:1 F#5:1 Eb5:2 | D5:7${" | r:7".repeat(8)}`, 0, bpb);
  const tremolando = (notes) => notes.flatMap((n) => (n.len >= 3 ? Array.from({ length: Math.floor(n.len * 2) }, (_, i) => ({ note: n.note, beat: n.beat + i * 0.5, len: 0.5, vel: i === 0 ? 0.95 : 0.55 })) : [n]));
  play(mix, "oud", softEdges(oud), tremolando(oudLine), bpm, { vel: 0.95, r, humanize: 0.006, pan: 0.1 });
  const fiddleLine = tune(`${"r:7 | ".repeat(20)}
    A5:2 Bb5:1 A5:1 G5:1 F#5:2 | G5:2 F#5:2 Eb5:1 D5:2 | Eb5:2 G5:2 Bb5:3 | C6:3 Bb5:1 G5:3 |
    D6:4 C6:1 Bb5:2 | A5:2 Bb5:1 A5:1 G5:3 | G5:2 F#5:2 Eb5:3 | D5:7`, 0, bpb);
  play(mix, "fiddle", fiddle, fiddleLine, bpm, { vel: 0.4, r, humanize: 0.01, legato: 0.97, pan: -0.2 });
  play(mix, "drone", cello, fix(["D2", "A2"].map((note) => ({ note, beat: 0, len: bars * bpb }))), bpm, { vel: 0.22, r, legato: 1 });
  play(mix, "doum", softEdges(doum), hits("X...X..", bars, bpb, 0.4), bpm, { r });
  play(mix, "tek", softEdges(tek), [...span(hits("..x..xx", bars, bpb, 0.5), 0, 12, bpb), ...span(hits("..xx.xx", bars, bpb, 0.55), 12, bars, bpb)], bpm, { r, pan: 0.3, humanize: 0.004 });
  air(mix, r, { from: 700, swing: 300, level: 0.006 });
  return mixdown(mix, r, { sends: { oud: 0.6, fiddle: 0.7, gimbri: 0.2, drone: 0.3, tek: 0.3 }, reverb: { room: 0.45, damp: 0.7, wet: 0.12 }, tape: { cut: 7000, ...CLEAN }, levels: { drone: 0.8 } });
};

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

/** The Caverns: A minor, 50 bpm, almost no harmony. One glass-like line, its long echo answering, over a low A; water dripping in a loose figure through the same echo, a deep wet cave. */
const caverns = () => {
  const bpm = 50, bpb = 4, bars = 14, r = S.rng(42);
  const mix = room(bpm, bars, bpb);
  const mel = tune(`
    r:2 E4:1 A4:1 | C5:3 B4:1 | A4:3 r:1 | G#4:2 B4:2 | r:4 |
    r:1 A4:1 C5:1 E5:1 | D5:1.5 C5:.5 A4:2 | B4:4 | r:4 | r:4 |
    r:1 C5:1 F5:1 E5:1 | D5:3 B4:1 | A4:4 | r:4`);
  play(mix, "glass", bowedGlass, mel, bpm, { vel: 0.6, r, humanize: 0.015, legato: 0.98, pan: 0.12 });
  play(mix, "pedal", cello, fix([{ note: "A1", beat: 0, len: bars * bpb }]), bpm, { vel: 0.26, r, legato: 1 });
  const figure = [[0, "E7", -0.4], [2.5, "C7", 0.3], [3.25, "A6", 0.5]];
  const dripping = Array.from({ length: bars }, (_, k) => figure.filter((_, i) => i < 2 || k % 2 === 1).map(([at, note, pan]) => ({ note, beat: k * bpb + at, len: 0.1, pan })));
  play(mix, "drip", softEdges(waterDrop), fix(dripping.flat()), bpm, { vel: 0.3, r, humanize: 0.1 });
  return mixdown(mix, r, {
    sends: { glass: 0.8, drip: 1, pedal: 0.3 },
    echo: { from: ["glass", "drip"], time: (60 / bpm) * 1.5, fb: 0.5, wet: 0.36, lp: 2200 },
    reverb: { room: 0.93, damp: 0.6, wet: 0.48 }, tape: { cut: 6000, ...CLEAN },
  });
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

/** The Metro: C minor, 138 bpm swung. A jazz head in AABA for a muted trumpet over electric piano comping two extended chords a bar, a walking bass, ride and brushes; the rails' low rumble under it, a small club room. */
const metro = () => {
  const bpm = 138, bpb = 4, bars = 32, r = S.rng(59), swing = 0.16;
  const mix = room(bpm, bars, bpb);
  const A = [["Cm9", "Ebmaj7"], ["Abmaj7", "Dbmaj7"], ["Fm9", "Bb13"], ["Dm7b5", "G7b9"], ["Cm9", "F13"], ["Ebmaj9", "Bb13"], ["Abmaj7", "Dm7b5"], ["G7b9", "Db7"]];
  const A2 = [...A.slice(0, 7), ["Cm9", "C7#9"]];
  const B = [["Fm9", "Bb13"], ["Ebmaj9", "Abmaj7"], ["Dm7b5", "G7b9"], ["Cm9", "C7#9"], ["Fm9", "Bb13"], ["Ebmaj9", "Cm9"], ["Abmaj7", "Db7"], ["Dm7b5", "G7#9"]];
  const changes = [...A, ...A2, ...B, ...A];
  const a1 = "G4:1 Bb4:1 D5:1.5 Eb5:.5 | C5:2 Eb5:1 C5:1 | Ab4:1 C5:1 G5:1.5 F5:.5 | D5:2 B4:2 | G4:1 Bb4:1 D5:1 Eb5:1 | G5:1.5 F5:.5 D5:2 | Eb5:1 C5:1 Ab4:1 G4:1 | B4:3 r:1";
  const a2 = "G4:1 Bb4:1 D5:1.5 Eb5:.5 | C5:2 Eb5:1 C5:1 | Ab4:1 C5:1 G5:1.5 F5:.5 | D5:2 B4:2 | G4:1 Bb4:1 D5:1 F5:1 | Eb5:1.5 D5:.5 C5:2 | Ab4:1 C5:1 Eb5:1 D5:1 | C5:3 r:1";
  const b = "Ab5:2 G5:1 F5:1 | G5:1.5 F5:.5 Eb5:2 | F5:1 Ab5:1 G5:1 F5:1 | Eb5:3 r:1 | C6:1 Bb5:1 Ab5:1 G5:1 | G5:1.5 F5:.5 D5:1 Eb5:1 | C5:1 Eb5:1 F5:1 Ab5:1 | G5:2 F5:1 D5:1";
  play(mix, "trumpet", mutedTrumpet, tune(`${a1} | ${a2} | ${b} | ${a1}`), bpm, { vel: 0.36, r, humanize: 0.01, legato: 0.88, swing, pan: 0.1 });
  const shell = (s) => tones(s).slice(1).map((m) => (m < 52 ? m + 12 : m));
  const comp = changes.flatMap(([c1, c2], k) =>
    (k % 2 === 0 ? [[c1, 0, 1.4], [c2, 2, 1.4]] : [[c1, 0, 0.6], [c2, 1.5, 2.2]]).flatMap(([s, at, len]) => shell(s).map((note) => ({ note, beat: k * bpb + at, len }))));
  play(mix, "rhodes", epiano, comp, bpm, { vel: 0.24, r, humanize: 0.008, swing, pan: -0.2, legato: 1 });
  const fold = (m) => (m > 43 ? fold(m - 12) : m < 31 ? fold(m + 12) : m);
  const halves = changes.flat();
  const walk = halves.flatMap((s, h) => {
    const root = fold(tones(s)[0]), next = fold(tones(halves[(h + 1) % halves.length])[0]);
    return [{ note: root, beat: h * 2, len: 1 }, { note: next === root ? root + 7 : next + (h % 2 === 0 ? -1 : 1), beat: h * 2 + 1, len: 1 }];
  });
  play(mix, "bass", softEdges(upright), walk, bpm, { vel: 0.75, r, humanize: 0.006 });
  play(mix, "ride", softEdges(ride), hits("X...x.x.X...x.x.", bars, bpb, 0.32), bpm, { r, swing, pan: 0.35, humanize: 0.004 });
  play(mix, "brush", softEdges(brush), hits("....x.......x...", bars, bpb, 0.5), bpm, { r, humanize: 0.006 });
  air(mix, r, { bus: "rumble", from: 120, swing: 40, level: 0.35, lp: 300, blend: 0.5 });
  return mixdown(mix, r, { sends: { trumpet: 0.7, rhodes: 0.5, ride: 0.2, brush: 0.3 }, reverb: { room: 0.6, damp: 0.5, wet: 0.16 }, tape: { cut: 5600, ...CLEAN }, levels: { bass: 0.75 } });
};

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


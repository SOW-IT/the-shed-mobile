// The area themes, each an original score rendered by the synth. Every track
// loops: the mix wraps note tails and effects round to its start.
import * as S from "./engine.mjs";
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

/** Each track by its file name under assets/sounds/music/. */
export const MUSIC = { plains };

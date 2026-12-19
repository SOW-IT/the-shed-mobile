// The effects, each an original sound rendered by the synth: soft and round,
// so they sit under the music.
import * as S from "./engine.mjs";
import { glock, harp, tape } from "./kit.mjs";

const { hz, Mix } = S;

// A short sound with a little room and tape warmth.
const finish = (mix, r, wet = 0.3) => {
  const room = S.reverb(mix.bus("x"), { room: 0.82, damp: 0.5, wet, loop: false });
  return tape(S.sum(mix.n, [mix.bus("x")], [room]), r, { loop: false, wow: 0.0005, cut: 7000, hiss: 0.001, crackle: 0 });
};

/** The Settings panel's sample, played when the Effects slider is let go: a soft two-note chime. */
const sample = () => {
  const r = S.rng(51);
  const mix = new Mix(1.2, { loop: false });
  mix.add("x", 0, harp({ r: 0.5 })(hz("A5"), 0.4, 0.5, r), { pan: -0.2 });
  mix.add("x", 0, glock(hz("A6"), 0.5, 0.25));
  mix.add("x", 0.12, harp({ r: 0.5 })(hz("E6"), 0.4, 0.45, r), { pan: 0.2 });
  mix.add("x", 0.12, glock(hz("E7"), 0.5, 0.2));
  return finish(mix, r, 0.35);
};

/** Each effect by its file name under assets/sounds/effects/. */
export const EFFECTS = { sample };

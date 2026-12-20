import { describe, expect, test } from "vitest";
import {
  admitEffect,
  EFFECT_LIMIT,
  fadeGain,
  fadeToward,
  groupGain,
  openGate,
  percent,
  REPEAT_GAP_MS,
  restoreSoundSettings,
  RESUME_MS,
  resumeFrom,
  settled,
  SOUND_DEFAULTS,
  stepLayers,
  wantTrack,
  type Layer,
} from "./soundMix";

describe("Sound settings", () => {
  test("defaults: on, Master 100%, Music 60%, Effects 80%", () => {
    expect(SOUND_DEFAULTS).toEqual({ on: true, master: 1, music: 0.6, effects: 0.8 });
  });

  test("restores what was saved, and keeps sliders between 0 and 1", () => {
    expect(restoreSoundSettings(JSON.stringify({ on: false, master: 0.5, music: 0, effects: 1 }))).toEqual({ on: false, master: 0.5, music: 0, effects: 1 });
    expect(restoreSoundSettings(JSON.stringify({ on: true, master: 3, music: -1, effects: 0.2 }))).toEqual({ on: true, master: 1, music: 0, effects: 0.2 });
  });

  test("a missing or broken field takes its default; a broken save is ignored", () => {
    expect(restoreSoundSettings(JSON.stringify({ music: 0.3 }))).toEqual({ ...SOUND_DEFAULTS, music: 0.3 });
    expect(restoreSoundSettings(JSON.stringify({ on: "yes", master: "loud", music: null }))).toEqual(SOUND_DEFAULTS);
    expect(restoreSoundSettings("not json")).toBeNull();
    expect(restoreSoundSettings("null")).toBeNull();
    expect(restoreSoundSettings("42")).toBeNull();
  });

  test("percent rounds", () => {
    expect(percent(0.6)).toBe(60);
    expect(percent(0.333)).toBe(33);
  });
});

describe("groupGain", () => {
  test("off is silent for every group", () => {
    const off = { ...SOUND_DEFAULTS, on: false };
    expect([groupGain(off, "music"), groupGain(off, "effects"), groupGain(off, "game")]).toEqual([0, 0, 0]);
  });

  test("music and effects follow Master and their own slider; the party games follow Master only", () => {
    const s = { on: true, master: 0.5, music: 0.5, effects: 1 };
    expect(groupGain(s, "music")).toBeCloseTo(0.0625);
    expect(groupGain(s, "effects")).toBeCloseTo(0.25);
    expect(groupGain(s, "game")).toBeCloseTo(0.25);
    expect(groupGain({ ...s, master: 0 }, "game")).toBe(0);
  });

  test("full sliders play at full gain", () => {
    expect(groupGain({ on: true, master: 1, music: 1, effects: 1 }, "music")).toBe(1);
  });
});

describe("music crossfade", () => {
  test("a wanted track fades in from silence and others fade out", () => {
    const start: Layer<string>[] = [{ track: "garden", level: 1, target: 1 }];
    const mix = wantTrack(start, "plains");
    expect(mix).toEqual([
      { track: "garden", level: 1, target: 0 },
      { track: "plains", level: 0, target: 1 },
    ]);
    const half = stepLayers(mix, 0.75);
    expect(half.map((l) => l.level)).toEqual([0.5, 0.5]);
    const done = stepLayers(half, 0.75);
    expect(done).toEqual([{ track: "plains", level: 1, target: 1 }]);
    expect(settled(done)).toBe(true);
    expect(settled(half)).toBe(false);
  });

  test("wanting a track that is fading out brings it back from where it is, without a second copy", () => {
    const mix = stepLayers(wantTrack([{ track: "a", level: 1, target: 1 }], "b"), 0.3);
    const back = wantTrack(mix, "a");
    expect(back.filter((l) => l.track === "a")).toEqual([{ track: "a", level: 0.8, target: 1 }]);
  });

  test("wanting the track already playing changes nothing", () => {
    const mix: Layer<string>[] = [{ track: "a", level: 1, target: 1 }];
    expect(wantTrack(mix, "a")).toEqual(mix);
  });

  test("null fades everything out", () => {
    const gone = stepLayers(wantTrack([{ track: "a", level: 1, target: 1 }], null), 2);
    expect(gone).toEqual([]);
  });

  test("fadeToward never overshoots, and a zero-length fade jumps", () => {
    expect(fadeToward(0.9, 1, 1)).toBe(1);
    expect(fadeToward(0.1, 0, 1)).toBe(0);
    expect(fadeToward(0, 1, 0.01, 0)).toBe(1);
  });

  test("equal-power gain: silent, full, and not dipping in the middle", () => {
    expect(fadeGain(0)).toBe(0);
    expect(fadeGain(1)).toBe(1);
    expect(fadeGain(0.5) ** 2 * 2).toBeCloseTo(1);
    expect(fadeGain(2)).toBe(1);
    expect(fadeGain(-1)).toBe(0);
  });

  test("waits for the new track to be ready, so the old one doesn't fade out into a gap", () => {
    const mix = wantTrack([{ track: "a", level: 1, target: 1 }], "b");
    const waiting = stepLayers(mix, 1, 1.5, (t) => t !== "b");
    expect(waiting).toEqual(mix);
    const going = stepLayers(waiting, 0.75, 1.5, () => true);
    expect(going.find((l) => l.track === "a")?.level).toBeCloseTo(0.5);
    expect(going.find((l) => l.track === "b")?.level).toBeCloseTo(0.5);
  });

  test("fades the music out on leaving, with nothing to wait for", () => {
    expect(stepLayers(wantTrack([{ track: "a", level: 1, target: 1 }], null), 2, 1.5, () => false)).toEqual([]);
  });

  test("a track wanted back soon carries on from where it stopped; later, from its beginning", () => {
    expect(resumeFrom({ at: 21.5, when: 1000 }, 1000 + 30_000)).toBe(21.5);
    expect(resumeFrom({ at: 21.5, when: 1000 }, 1000 + RESUME_MS)).toBe(0);
    expect(resumeFrom(undefined, 5000)).toBe(0);
  });
});

describe("effect limits", () => {
  test("the same effect again within REPEAT_GAP_MS is left out, and plays after it", () => {
    let gate = openGate<string>();
    ({ gate } = admitEffect(gate, "hit", 1000));
    expect(admitEffect(gate, "hit", 1000 + REPEAT_GAP_MS - 1).play).toBe(false);
    expect(admitEffect(gate, "hit", 1000 + REPEAT_GAP_MS).play).toBe(true);
    expect(admitEffect(gate, "spell", 1001).play).toBe(true);
  });

  test("no more than EFFECT_LIMIT at once, and room again once one ends", () => {
    let gate = openGate<number>();
    for (let i = 0; i < EFFECT_LIMIT; i++) {
      const next = admitEffect(gate, i, 0, 500);
      expect(next.play).toBe(true);
      gate = next.gate;
    }
    expect(admitEffect(gate, 99, 100, 500).play).toBe(false);
    expect(admitEffect(gate, 99, 500, 500).play).toBe(true);
  });

  test("a left-out effect doesn't count as played", () => {
    let gate = openGate<string>();
    ({ gate } = admitEffect(gate, "hit", 0));
    const refused = admitEffect(gate, "hit", 30);
    expect(refused.play).toBe(false);
    expect(admitEffect(refused.gate, "hit", REPEAT_GAP_MS).play).toBe(true);
  });

  test("a priority effect plays over a full limit, and the rest are left out first", () => {
    let gate = openGate<string>();
    // A Fireball kills three monsters and you level: six effects are already playing when the level up comes.
    for (const fx of ["skill-fire", "hit", "hurt-small", "hurt-mid", "hurt-big", "defeated"]) ({ gate } = admitEffect(gate, fx, 0, 1000));
    expect(admitEffect(gate, "pickup", 5, 500).play).toBe(false);
    const level = admitEffect(gate, "level-up", 5, 3000, true);
    expect(level.play).toBe(true);
    expect(admitEffect(level.gate, "pickup", 10, 500).play).toBe(false);
  });

  test("an effect playing again takes one slot, as its one player restarts", () => {
    let gate = openGate<string>();
    for (let t = 0; t < 1000; t += 100) ({ gate } = admitEffect(gate, "swing-staff", t, 900));
    for (const fx of ["a", "b", "c", "d", "e"]) ({ gate } = admitEffect(gate, fx, 1000, 500));
    expect(gate.playing).toHaveLength(6);
  });
});

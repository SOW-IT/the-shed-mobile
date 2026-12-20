/**
 * The arithmetic of the app's sound, kept apart from the audio module so it
 * can be tested: the Sound settings and the gain each kind of sound plays at,
 * the crossfade between music tracks, and the limits on effects.
 */

/** What a sound is, for its volume: area music, a game effect, or the party games' sounds (Master only). */
export type SoundGroup = "music" | "effects" | "game";

/** The World's Sound settings: the on/off switch and three sliders, each 0 to 1. */
export type SoundSettings = { on: boolean; master: number; music: number; effects: number };

export const SOUND_DEFAULTS: SoundSettings = { on: true, master: 1, music: 0.6, effects: 0.8 };

const unit = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : null);

/** Settings saved on the phone; anything missing or broken in them falls back to its default. */
export const restoreSoundSettings = (saved: string): SoundSettings | null => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(saved);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null) return null;
  const raw = parsed as Partial<Record<keyof SoundSettings, unknown>>; // a JSON object from storage: each field is checked below
  return {
    on: typeof raw.on === "boolean" ? raw.on : SOUND_DEFAULTS.on,
    master: unit(raw.master) ?? SOUND_DEFAULTS.master,
    music: unit(raw.music) ?? SOUND_DEFAULTS.music,
    effects: unit(raw.effects) ?? SOUND_DEFAULTS.effects,
  };
};

/**
 * A slider's place as a gain. Loudness follows the square of the slider far
 * better than the slider itself: halfway sounds about half as loud.
 */
const loudness = (slider: number) => slider * slider;

/** The gain a sound of this group plays at: nothing while sound is off. */
export const groupGain = (settings: SoundSettings, group: SoundGroup) => {
  if (!settings.on) return 0;
  const own = group === "music" ? settings.music : group === "effects" ? settings.effects : 1;
  return loudness(settings.master) * loudness(own);
};

/** A slider's place as the percentage it shows. */
export const percent = (slider: number) => Math.round(slider * 100);

// ---------------------------------------------------------------- music

/** Seconds a track takes to fade in or out when the music changes. */
const FADE_SECONDS = 1.5;

/** One track in the mix: how far it has faded in (0-1) and where it's heading. */
export type Layer<T> = { track: T; level: number; target: number };

/**
 * The mix once `track` is wanted (null for silence): it fades in, from where
 * it is if it was fading out, and every other track fades out.
 */
export const wantTrack = <T>(layers: readonly Layer<T>[], track: T | null): Layer<T>[] => {
  const next = layers.map((layer) => ({ ...layer, target: layer.track === track ? 1 : 0 }));
  if (track !== null && !next.some((layer) => layer.track === track)) next.push({ track, level: 0, target: 1 });
  return next;
};

/** Moves a level towards its target over `seconds` for the whole way. */
export const fadeToward = (level: number, target: number, dt: number, seconds = FADE_SECONDS) => {
  const step = seconds <= 0 ? 1 : dt / seconds;
  return level < target ? Math.min(target, level + step) : Math.max(target, level - step);
};

/**
 * The mix `dt` seconds later; a track that has faded right out leaves it.
 * While a track fading in isn't `ready` to play yet (a browser still
 * decoding it), nothing moves: the old track plays on at its level until the
 * new one can take over, instead of fading out into a gap.
 */
export const stepLayers = <T>(layers: readonly Layer<T>[], dt: number, seconds = FADE_SECONDS, ready: (track: T) => boolean = () => true): Layer<T>[] => {
  if (layers.some((layer) => layer.target > layer.level && !ready(layer.track))) return [...layers];
  return layers.map((layer) => ({ ...layer, level: fadeToward(layer.level, layer.target, dt, seconds) })).filter((layer) => layer.level > 0 || layer.target > 0);
};

/** How long a track that stopped keeps its place: wanted again sooner (back from a fight, or a map away and back), it carries on from there. */
export const RESUME_MS = 3 * 60 * 1000;

/** Where a track wanted again starts: where it stopped, if that was less than `RESUME_MS` ago, else its beginning. */
export const resumeFrom = (kept: { at: number; when: number } | undefined, now: number) => (kept && now - kept.when < RESUME_MS ? kept.at : 0);

export const settled = <T>(layers: readonly Layer<T>[]) => layers.every((layer) => layer.level === layer.target);

/** A fade level as a gain: equal power, so a crossfade doesn't dip in the middle. */
export const fadeGain = (level: number) => Math.sin((Math.min(1, Math.max(0, level)) * Math.PI) / 2);

// ---------------------------------------------------------------- effects

/** At most this many effects at once; another waits for none and is left out. */
export const EFFECT_LIMIT = 6;
/** The same effect again sooner than this is left out (a flurry of hits plays as one). */
export const REPEAT_GAP_MS = 60;
/** How long an effect counts as playing when its length isn't known yet. */
const EFFECT_GUESS_MS = 700;

type EffectGate<T> = { playing: readonly { source: T; until: number }[]; last: ReadonlyMap<T, number> };

export const openGate = <T>(): EffectGate<T> => ({ playing: [], last: new Map() });

/**
 * Whether an effect may play now, and the gate after it does. It's left out
 * when the same effect played under REPEAT_GAP_MS ago, or when EFFECT_LIMIT
 * are already playing, unless it's a `priority` one (a level up, a quest
 * done, your own swing): those always play, and the limit leaves out the
 * rest first. An effect counts once however often it's playing, as its one
 * player restarts.
 */
export const admitEffect = <T>(gate: EffectGate<T>, source: T, now: number, lengthMs = EFFECT_GUESS_MS, priority = false): { play: boolean; gate: EffectGate<T> } => {
  const playing = gate.playing.filter((effect) => effect.until > now);
  const last = gate.last.get(source);
  const others = playing.filter((effect) => effect.source !== source);
  if ((last !== undefined && now - last < REPEAT_GAP_MS) || (!priority && others.length >= EFFECT_LIMIT)) return { play: false, gate: { playing, last: gate.last } };
  const nextLast = new Map(gate.last);
  nextLast.set(source, now);
  return { play: true, gate: { playing: [...others, { source, until: now + lengthMs }], last: nextLast } };
};

import { HIT_AT_MS, MONSTERS, PLAINS, SWING_MS, TRAIN_PASS_MS, TRAIN_WARN_MS, type PlainsMap } from "../../../shared/plains";
import { darkTestView } from "./darkTest";
import type { Effect, FieldView } from "./usePlainsRoom";

// Two 6s laps after warmup, 15 swings. No room randomness, network stalls or deaths.
const LAP_MS = 6000;
const WARMUP_MS = 3000;
const SAMPLE_MS = 2 * LAP_MS;
const EPOCH = 10_000_000;
// One train per lap. Its nose reaches the tunnel after the warning, then the lane clears.
const trainAt = (elapsed: number) => {
  const phase = elapsed % LAP_MS;
  return phase < TRAIN_WARN_MS + TRAIN_PASS_MS ? { "0": EPOCH + elapsed - phase + TRAIN_WARN_MS } : undefined;
};

/** Four spells over and over: two Fireballs, an Arcane Orb and a Sanctuary. */
const spellsAt = (elapsed: number, me: { x: number; z: number }): Effect[] => {
  const at = (every: number, start: number) => EPOCH + elapsed - ((elapsed - start + 10 * every) % every);
  const from = { x: me.x, z: me.z };
  return [
    { id: 1, kind: "shot", shot: "fireball", from, to: { x: me.x + 3.2, z: me.z - 0.6 }, at: at(1100, 0), by: "me", burst: 1.4 },
    { id: 2, kind: "shot", shot: "fireball", from, to: { x: me.x - 2.6, z: me.z + 1.7 }, at: at(1100, 550), by: "me", burst: 1.4, heavy: true },
    { id: 3, kind: "zone", skill: "arcaneorb", ...from, heading: -Math.PI / 2 - 0.3, size: 0.9, lasts: 1500, at: at(2400, 300) },
    { id: 4, kind: "zone", skill: "sanctuary", x: me.x + 3.6, z: me.z + 2.4, heading: 0, size: 1.8, lasts: 2600, at: at(4000, 900) },
  ];
};

/** `spells`: the fight with the map's own monsters, its boss among them, and spells. */
export const crowdView = (elapsed: number, fight: boolean, map: PlainsMap = "ruins3", spells = false): FieldView => {
  const now = EPOCH + elapsed;
  const view = darkTestView("alone", now, false);
  const turn = elapsed * 2 * Math.PI / LAP_MS;
  const x = 1 + 2 * Math.sin(turn);
  const z = Math.cos(turn);
  const swing = now - elapsed % SWING_MS;
  const hit = swing + HIT_AT_MS - (now < swing + HIT_AT_MS ? SWING_MS : 0);
  const target = 1 + Math.floor(elapsed / 2400) % 4;
  const heading = fight ? target * Math.PI / 2 : Math.atan2(2 * Math.cos(turn), -Math.sin(turn));
  return {
    ...view,
    effects: spells ? spellsAt(elapsed, { x, z }) : view.effects,
    ...(map === "metro1" ? { trains: trainAt(elapsed) } : {}),
    me: { ...view.me, walking: true, x, z, heading, swingAt: fight ? swing : null, lockedOn: fight ? target : null },
    monsters: fight ? Array.from({ length: 16 }, (_, i) => {
      const kinds = PLAINS[map].monsters;
      const kind = (i === 12 ? PLAINS[map].boss?.kind : undefined) ?? kinds[i % kinds.length];
      const base = spells && kind ? { ...view.monsters[i % 4], kind } : view.monsters[i % 4];
      const angle = i < 4 ? (i + 1) * Math.PI / 2 : turn + (i - 4) * Math.PI / 6;
      const radius = i < 4 ? 1.2 : 3.2;
      const hp = MONSTERS[base.kind].hp;
      return {
        ...base, id: i + 1, moving: true, heading: angle + Math.PI,
        x: x + Math.sin(angle) * radius, z: z + Math.cos(angle) * radius,
        hp: i + 1 === target ? Math.ceil(hp / 2) : hp,
        hitAt: i + 1 === target ? hit : 0,
      };
    }) : [],
  };
};

const SAMPLED = { from: WARMUP_MS, to: WARMUP_MS + SAMPLE_MS };

/** The UI thread's own sample, timed by its own frames: a hitch in JS neither cuts it short nor hides one of its gaps. */
type UiSample = { first: number | null; last: number; gaps: number[]; done: boolean };
export const uiSample = (): UiSample => ({ first: null, last: 0, gaps: [], done: false });
/** One more UI frame, at `at` ms. */
export const uiFrame = (sample: UiSample, at: number) => {
  "worklet";
  if (sample.done) return;
  if (sample.first === null) sample.first = at;
  else if (sample.last - sample.first >= SAMPLED.from) sample.gaps.push(at - sample.last);
  sample.last = at;
  sample.done = at - sample.first >= SAMPLED.to;
};
/** How long to wait for a UI thread that is still sampling once JS is done, before calling its reading missing. */
const UI_WAIT_MS = 2000;
/** The UI thread's reading of its finished `gaps`, undefined while there's still one to wait for, or null if it never finished. */
export const uiRead = (gaps: readonly number[] | null, elapsed: number) => {
  if (gaps) return gapsRead(gaps);
  return elapsed > SAMPLED.to + UI_WAIT_MS ? null : undefined;
};

// JS animation callbacks, not GPU presents. Record only after the field is laid out.
/** How smooth these gaps between frames are, in ms: the average, the 95th in 100 and the worst. Null if there are none. */
const gapsRead = (gaps: readonly number[]) => {
  if (gaps.length === 0) return null;
  const sorted = [...gaps].sort((a, b) => a - b);
  const ms = sorted.reduce((sum, gap) => sum + gap, 0);
  return { fps: +((1000 * sorted.length) / ms).toFixed(1), meanMs: +(ms / sorted.length).toFixed(2), p95Ms: +sorted[Math.ceil(sorted.length * 0.95) - 1].toFixed(2), worstMs: +sorted[sorted.length - 1].toFixed(2), over33: sorted.filter((gap) => gap > 33.4).length };
};

export const frameSample = () => {
  const gaps: number[] = [];
  let first: number | null = null;
  let last = 0;
  return (elapsed: number) => {
    if (elapsed < WARMUP_MS) return null;
    if (first === null) first = elapsed;
    else gaps.push(elapsed - last);
    last = elapsed;
    const ms = elapsed - first;
    if (ms < SAMPLE_MS) return null;
    return gapsRead(gaps);
  };
};

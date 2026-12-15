import { HIT_AT_MS, MONSTERS, SWING_MS, TRAIN_PASS_MS, TRAIN_WARN_MS, type PlainsMap } from "../../../shared/plains";
import { darkTestView } from "./darkTest";
import type { FieldView } from "./usePlainsRoom";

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

export const crowdView = (elapsed: number, fight: boolean, map: PlainsMap = "ruins3"): FieldView => {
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
    ...(map === "metro1" ? { trains: trainAt(elapsed) } : {}),
    me: { ...view.me, walking: true, x, z, heading, swingAt: fight ? swing : null, lockedOn: fight ? target : null },
    monsters: fight ? Array.from({ length: 16 }, (_, i) => {
      const base = view.monsters[i % 4];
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

// JS animation callbacks, not GPU presents. Record only after the field is laid out.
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
    gaps.sort((a, b) => a - b);
    return { fps: +(1000 * gaps.length / ms).toFixed(1), meanMs: +(ms / gaps.length).toFixed(2), p95Ms: +gaps[Math.ceil(gaps.length * 0.95) - 1].toFixed(2), over33: gaps.filter((gap) => gap > 33.4).length };
  };
};

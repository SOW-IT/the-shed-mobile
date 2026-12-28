import { BEAT } from "./beatTuning";

const OLDEST_TAP_MS = BEAT.grace * 1000;
const SAME_CLOCK_MS = 5000;

export const laneAt = (x: number, width: number): number | null => {
  "worklet";
  const lane = Math.floor((x / width) * BEAT.lanes);
  return lane >= 0 && lane < BEAT.lanes ? lane : null;
};

export const tappedAt = (stamp: number, now: number): number | null => {
  const age = now - stamp;
  if (age < 0 || age > SAME_CLOCK_MS) return now;
  return age <= OLDEST_TAP_MS ? stamp : null;
};

export type HeldLanes = Readonly<Record<string, number>>;

type Held = { held: HeldLanes; fade: number | null };

export const holdLane = (held: HeldLanes, finger: string, lane: number): Held => {
  "worklet";
  const was = held[finger];
  const next = { ...held, [finger]: lane };
  return { held: next, fade: was !== undefined && was !== lane && !Object.values(next).includes(was) ? was : null };
};

export const liftFinger = (held: HeldLanes, finger: string): Held => {
  "worklet";
  const lane = held[finger];
  if (lane === undefined) return { held, fade: null };
  const next: Record<string, number> = {};
  for (const key of Object.keys(held)) if (key !== finger) next[key] = held[key];
  return { held: next, fade: Object.values(next).includes(lane) ? null : lane };
};

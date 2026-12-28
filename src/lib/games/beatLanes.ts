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

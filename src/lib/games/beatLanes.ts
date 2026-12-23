import { BEAT } from "./beatTuning";

const OLDEST_TAP_MS = (BEAT.good + BEAT.grace) * 1000;

export const laneAt = (x: number, width: number): number | null => {
  const lane = Math.floor((x / width) * BEAT.lanes);
  return lane >= 0 && lane < BEAT.lanes ? lane : null;
};

export const tappedAt = (stamp: number, now: number): number => {
  const age = now - stamp;
  return age >= 0 && age < OLDEST_TAP_MS ? stamp : now;
};

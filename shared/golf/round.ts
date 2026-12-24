import { MOST_HITS } from "./backNine";
import { MAX_HITS, type Course } from "./course";
import { isShot, playShot, teeBall, type Ball, type Hole, type Shot } from "./physics";

export type Round = readonly (readonly Shot[])[];
export type HolePlay = { ball: Ball; hits: number; done: boolean; holed: boolean; clock: number };

export const mostHitsOn = (hole: Hole): number => hole.limit ?? MAX_HITS;

const playOn = (course: Course, index: number, play: HolePlay, shot: Shot): HolePlay => {
  const { ball, outcome, ticks } = playShot(course.holes[index], play.ball, shot);
  const hits = play.hits + 1;
  const holed = outcome === "holed";
  return { ball, hits, holed, done: holed || hits >= mostHitsOn(course.holes[index]), clock: shot[3] + ticks };
};

export const playHole = (course: Course, index: number, shots: readonly Shot[]): HolePlay => {
  let play: HolePlay = { ball: teeBall(course.holes[index]), hits: 0, done: false, holed: false, clock: 0 };
  for (const shot of shots) {
    if (play.done) return { ...play, hits: shots.length, done: false };
    play = playOn(course, index, play, shot);
  }
  return play;
};

const readShot = (shot: readonly number[]): Shot[] => (isShot(shot) ? [[shot[0], shot[1], shot[2], shot[3]]] : []);

export const readShots = (shots: readonly (readonly number[])[]): Shot[] | null => {
  if (shots.length > MOST_HITS) return null;
  const read = shots.flatMap(readShot);
  return read.length === shots.length ? read : null;
};

export const readRound = (course: Course, shots: readonly (readonly (readonly number[])[])[]): Round | null => {
  if (shots.length !== course.holes.length) return null;
  const read = shots.map(readShots);
  return read.every((hole) => hole !== null && hole.length > 0) ? read.flatMap((hole) => (hole ? [hole] : [])) : null;
};

export const scoreRound = (course: Course, shots: Round): number[] | null =>
  shots.every((played, index) => playHole(course, index, played).done) ? shots.map((played) => played.length) : null;

export const totalHits = (hits: readonly number[]): number => hits.reduce((sum, n) => sum + n, 0);

export const toPar = (hits: number, par: number): string => (hits === par ? "Even par" : hits < par ? `${par - hits} under par` : `${hits - par} over par`);

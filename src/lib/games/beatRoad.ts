import type { BeatState } from "./beat";
import { BEAT } from "./beatTuning";

export const NOTE_LENGTH = 50;
const NOTE_SEEN_AT_LEAST = 5;
const TILT = 60;
const LINE_PACE = 1.5625;
const FAR_SCALE = 1 / (LINE_PACE * BEAT.fall);
const SIN = Math.sin((TILT * Math.PI) / 180);
const COS = Math.cos((TILT * Math.PI) / 180);

export type Road = { length: number; near: number; perspective: number; tilt: string };

export const roadFor = (rise: number, below: number): Road => {
  const length = rise / (FAR_SCALE * COS);
  const perspective = (length * SIN) / (1 / FAR_SCALE - 1);
  return { length, near: (below * perspective) / (perspective * COS + below * SIN), perspective, tilt: `${TILT}deg` };
};

export const seenAt = (road: Road, along: number): { rise: number; scale: number } => {
  const up = road.length * (1 - along);
  const scale = road.perspective / (road.perspective + up * SIN);
  return { rise: up * COS * scale, scale };
};

export const noteLengthAt = (road: Road, along: number): number => Math.max(NOTE_LENGTH, NOTE_SEEN_AT_LEAST / (COS * seenAt(road, along).scale ** 2));

export const clampSpeed = (speed: number): number =>
  Number.isFinite(speed) && speed > 0 ? Math.max(BEAT.slowest, Math.min(BEAT.fastest, Math.round(speed / BEAT.speedStep) * BEAT.speedStep)) : 1;

export const parseSpeed = (saved: string): number => clampSpeed(Number(saved));

export const speedLabel = (speed: number): string => `${speed}x`;

export const fallAt = (speed: number): number => BEAT.fall / speed;

export const barsInView = (time: number, bpm: number, fall: number): { beat: number; along: number; strong: boolean }[] => {
  const every = 60 / bpm;
  const first = Math.ceil(time / every);
  const count = Math.floor((time + fall) / every) - first + 1;
  return Array.from({ length: Math.max(0, count) }, (_, i) => {
    const beat = first + i;
    return { beat, along: 1 - (beat * every - time) / fall, strong: beat % 4 === 0 };
  });
};

export const progressOf = (time: number, from: number, seconds: number): number | null => {
  const through = (time - from) / seconds;
  return through >= 1 || through < -0.5 ? null : Math.max(0, through);
};

export const easeOut = (through: number): number => 1 - (1 - through) ** 3;

type Spark = { id: number; x: number; y: number; turn: number; scale: number };

export const sparksAt = (count: number, seed: number, through: number, reach: number): Spark[] =>
  Array.from({ length: count }, (_, i) => {
    const angle = ((i + ((seed * 0.37) % 1)) / count) * Math.PI * 2;
    const far = reach * (0.7 + 0.3 * ((i * 7 + seed) % 3)) * easeOut(through);
    return {
      id: i,
      x: Math.cos(angle) * far,
      y: Math.sin(angle) * far * 0.8 + 46 * through * through,
      turn: (angle * 180) / Math.PI,
      scale: 1 - through,
    };
  });

const COMBO_STEP = 25;

export const comboTier = (combo: number): 0 | 1 | 2 | 3 => (combo >= COMBO_STEP * 4 ? 3 : combo >= COMBO_STEP * 2 ? 2 : combo >= COMBO_STEP ? 1 : 0);

export const milestoneOf = ({ combo, last }: Pick<BeatState, "combo" | "last">): { combo: number; at: number } | null =>
  last && combo > 0 && combo % COMBO_STEP === 0 ? { combo, at: last.at } : null;

type Star = { id: number; x: number; y: number; size: number; shine: number };

export const starsAt = (count: number, time: number, width: number, height: number): Star[] =>
  Array.from({ length: count }, (_, i) => {
    const out = (((i * 0.618 + time * 0.09) % 1) + 1) % 1;
    const angle = i * 2.4;
    const far = 0.08 + out * out;
    return {
      id: i,
      x: width / 2 + Math.cos(angle) * far * width,
      y: height * 0.16 + Math.sin(angle) * far * height * 0.85,
      size: 1.5 + out * 3,
      shine: Math.min(1, out * 2) * 0.7,
    };
  });

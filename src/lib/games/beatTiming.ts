import { CLICK } from "./beatCharts";

export const OFFSET_LIMIT_MS = 350;
export const OFFSET_STEP_MS = 5;
export const TAPS_NEEDED = 8;
export const TAPS_ASKED = 12;
const OUTLIER_FLOOR_MS = 40;
const STEADY_MS = 45;

const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

export const clampOffset = (ms: number): number =>
  Number.isFinite(ms) ? Math.max(-OFFSET_LIMIT_MS, Math.min(OFFSET_LIMIT_MS, Math.round(ms))) + 0 : 0;

export const heardAt = (audioTime: number, offsetMs: number): number => audioTime - offsetMs / 1000;
export const audioAt = (heardTime: number, offsetMs: number): number => heardTime + offsetMs / 1000;

export const lateBy = (tap: number): number | null => {
  const beat = Math.round((tap - CLICK.first) / CLICK.interval);
  if (beat < 0 || beat >= CLICK.count) return null;
  return (tap - CLICK.first - beat * CLICK.interval) * 1000;
};

type Measured = { offsetMs: number; steady: boolean };

export const measure = (late: readonly number[]): Measured | null => {
  if (late.length < TAPS_NEEDED) return null;
  const middle = median(late);
  const spread = median(late.map((ms) => Math.abs(ms - middle)));
  const kept = late.filter((ms) => Math.abs(ms - middle) <= Math.max(OUTLIER_FLOOR_MS, spread * 3));
  return { offsetMs: clampOffset(median(kept)), steady: spread <= STEADY_MS };
};

export const offsetLabel = (ms: number): string => (ms > 0 ? `+${ms} ms` : `${ms} ms`);

export const parseOffset = (saved: string): number => clampOffset(Number(saved));

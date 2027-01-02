import { DASH_DISTANCE, DASH_MS, PIERCE_DISTANCE, PIERCE_MS } from "../../../shared/plains";
import { jobDistance, jobSkillRow, type JobSkillId } from "../../../shared/plainsJobs";
import type { TrailSkill } from "./usePlainsRoom";

export type MovingTrail = Exclude<TrailSkill, "blink">;

const moveOf = (skill: JobSkillId) => ({ distance: jobDistance(skill, 1), ms: jobSkillRow(skill).moveMs ?? 1 });

const TRAIL_PACE: Record<MovingTrail, { distance: number; ms: number }> = {
  dash: { distance: DASH_DISTANCE, ms: DASH_MS },
  pierce: { distance: PIERCE_DISTANCE, ms: PIERCE_MS },
  twinstab: moveOf("twinstab"),
  rush: moveOf("rush"),
  dodge: moveOf("dodge"),
  rollshot: moveOf("rollshot"),
};

const TRAIL_LONGEST: Partial<Record<MovingTrail, number>> = { pierce: 1.4 };

const TRAIL_FADE_MS = 240;
const TRAIL_GAP = 0.22;

type Wake = { head: number; tail: number; ghosts: { nth: number; share: number; fade: number }[] };

const BLINK_MS = 380;

export const blinkOf = (age: number) => (age < 0 || age > BLINK_MS ? null : { out: Math.min(1, age / 260), inn: Math.min(1, age / BLINK_MS) });

export const trailMoveMs = (skill: MovingTrail, length: number) => Math.max(1, (length / TRAIL_PACE[skill].distance) * TRAIL_PACE[skill].ms);

export const wakeOf = (skill: MovingTrail, length: number, age: number, ghosts: number): Wake | null => {
  const moveMs = trailMoveMs(skill, length);
  if (length < 1e-3 || age < 0 || age > moveMs + TRAIL_FADE_MS) return null;
  const gap = Math.min(1, TRAIL_GAP / length);
  const head = Math.max(0, Math.min(1, age / moveMs) - gap);
  const longest = TRAIL_LONGEST[skill];
  const shortest = longest === undefined ? 0 : head - longest / length;
  const tail = Math.min(head, Math.max(0, (age - TRAIL_FADE_MS) / moveMs, shortest));
  const shown = Array.from({ length: ghosts }, (_, n) => (n / Math.max(1, ghosts - 1)) * (1 - gap)).flatMap((share, nth) => {
    const bornAt = (share + gap) * moveMs;
    if (age < bornAt || share < shortest) return [];
    return [{ nth, share, fade: Math.max(0, 1 - (age - bornAt) / TRAIL_FADE_MS) }];
  });
  return { head, tail, ghosts: shown };
};

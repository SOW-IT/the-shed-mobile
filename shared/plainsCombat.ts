import { isCastSkill, type CastSkill } from "./plainsJobs";

export type ReadyAt = Partial<Record<CastSkill, number>>;
export type Combat = { readyAt?: ReadyAt };

export const COOLDOWN_KEEP_MS = 10 * 60_000;

export const runningCooldowns = (readyAt: unknown, now: number): ReadyAt => {
  if (typeof readyAt !== "object" || readyAt === null) return {};
  const running: ReadyAt = {};
  for (const [skill, at] of Object.entries(readyAt)) {
    if (!isCastSkill(skill) || typeof at !== "number" || !Number.isFinite(at) || at <= now) continue;
    running[skill] = Math.min(at, now + COOLDOWN_KEEP_MS);
  }
  return running;
};

export const combatOf = (raw: unknown, now: number): Combat => {
  const readyAt = runningCooldowns(typeof raw === "object" && raw !== null ? (raw as { readyAt?: unknown }).readyAt : undefined, now);
  return Object.keys(readyAt).length > 0 ? { readyAt } : {};
};

export const cooldownsMoved = (running: ReadyAt, saved: ReadyAt) => Object.entries(running).some(([skill, at]) => saved[skill as CastSkill] !== at);

export const laterCooldowns = (...maps: ReadyAt[]): ReadyAt => {
  const later: ReadyAt = {};
  for (const map of maps) {
    for (const [skill, at] of Object.entries(map) as [CastSkill, number][]) later[skill] = Math.max(later[skill] ?? at, at);
  }
  return later;
};

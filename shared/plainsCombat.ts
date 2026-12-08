import { isCastSkill, type CastSkill } from "./plainsJobs";
import { keptMeter } from "./plainsUltimates";

export type ReadyAt = Partial<Record<CastSkill, number>>;
export type Combat = { readyAt?: ReadyAt; ult?: number };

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
  const sent = typeof raw === "object" && raw !== null ? (raw as { readyAt?: unknown; ult?: unknown }) : {};
  const readyAt = runningCooldowns(sent.readyAt, now);
  const ult = keptMeter(sent.ult);
  return { ...(Object.keys(readyAt).length > 0 ? { readyAt } : {}), ...(ult === undefined ? {} : { ult }) };
};

export const withoutMeter = (combat: Combat | undefined): Combat | undefined => {
  if (!combat || combat.ult === undefined) return combat;
  const rest: Combat = { ...combat };
  delete rest.ult;
  return rest;
};

export const cooldownsMoved = (running: ReadyAt, saved: ReadyAt) => Object.entries(running).some(([skill, at]) => saved[skill as CastSkill] !== at);

export const laterCooldowns = (...maps: ReadyAt[]): ReadyAt => {
  const later: ReadyAt = {};
  for (const map of maps) {
    for (const [skill, at] of Object.entries(map) as [CastSkill, number][]) later[skill] = Math.max(later[skill] ?? at, at);
  }
  return later;
};

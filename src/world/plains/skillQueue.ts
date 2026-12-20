import { CAST_WAIT_MS } from "../../../shared/plains";
import { isChargeSkill, type CastSkill } from "../../../shared/plainsJobs";

/** `aim`: an orb's press keeps the aim its lane showed as it was let go, so a steering key let go or a turn a moment later can't move it (CodeRabbit on #1033). */
export type SkillAsk = { skill: CastSkill; phase: "press" | "release" | "drop"; at: number; aim?: { x: number; z: number } };

export const freshAsks = (asks: readonly SkillAsk[], now: number, waitMs = CAST_WAIT_MS): SkillAsk[] => asks.filter((ask) => ask.phase !== "press" || now - ask.at < waitMs);

export const pausedAsks = (asks: readonly SkillAsk[], now: number, charging: CastSkill = "pierce"): SkillAsk[] => [...asks.filter((ask) => ask.phase !== "press"), { skill: charging, phase: "drop", at: now }];

export const offButton = (touch: { x: number; y: number }, size: number) => touch.x < 0 || touch.y < 0 || touch.x > size || touch.y > size;

export const touchAsk = (skill: CastSkill, finger: "down" | "up", off: boolean): SkillAsk["phase"] | null => {
  if (finger === "down") return isChargeSkill(skill) ? "press" : null;
  if (isChargeSkill(skill)) return off ? "drop" : "release";
  return off ? null : "press";
};

export const withOff = (keys: ReadonlySet<string>, key: string, off: boolean): ReadonlySet<string> => {
  if (keys.has(key) === off) return keys;
  const next = new Set(keys);
  if (off) next.add(key);
  else next.delete(key);
  return next;
};

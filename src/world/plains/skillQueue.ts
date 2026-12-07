import { CAST_WAIT_MS } from "../../../shared/plains";
import { isChargeSkill, type CastSkill } from "../../../shared/plainsJobs";

export type SkillAsk = { skill: CastSkill; phase: "press" | "release" | "drop"; at: number };

export const freshAsks = (asks: readonly SkillAsk[], now: number, waitMs = CAST_WAIT_MS): SkillAsk[] => asks.filter((ask) => ask.phase !== "press" || now - ask.at < waitMs);

export const pausedAsks = (asks: readonly SkillAsk[], now: number, charging: CastSkill = "pierce"): SkillAsk[] => [...asks.filter((ask) => ask.phase !== "press"), { skill: charging, phase: "drop", at: now }];

export const offButton = (touch: { x: number; y: number }, size: number) => touch.x < 0 || touch.y < 0 || touch.x > size || touch.y > size;

export const touchAsk = (skill: CastSkill, finger: "down" | "up", off: boolean): SkillAsk["phase"] | null => {
  if (finger === "down") return isChargeSkill(skill) ? "press" : null;
  if (isChargeSkill(skill)) return off ? "drop" : "release";
  return off ? null : "press";
};

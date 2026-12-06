import { CAST_WAIT_MS } from "../../../shared/plains";
import type { CastSkill } from "../../../shared/plainsJobs";

export type SkillAsk = { skill: CastSkill; phase: "press" | "release" | "drop"; at: number };

export const freshAsks = (asks: readonly SkillAsk[], now: number, waitMs = CAST_WAIT_MS): SkillAsk[] => asks.filter((ask) => ask.phase !== "press" || now - ask.at < waitMs);

export const pausedAsks = (asks: readonly SkillAsk[], now: number, charging: CastSkill = "pierce"): SkillAsk[] => [...asks.filter((ask) => ask.phase !== "press"), { skill: charging, phase: "drop", at: now }];

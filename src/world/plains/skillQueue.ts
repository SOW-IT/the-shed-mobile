import { CAST_WAIT_MS } from "../../../shared/plains";
import type { SkillId } from "../../../shared/plainsSkills";

export type SkillAsk = { skill: SkillId; phase: "press" | "release" | "drop"; at: number };

export const freshAsks = (asks: readonly SkillAsk[], now: number): SkillAsk[] => asks.filter((ask) => ask.phase !== "press" || now - ask.at < CAST_WAIT_MS);

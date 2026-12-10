import { v } from "convex/values";

export const plainsCombatValidator = v.object({ readyAt: v.optional(v.record(v.string(), v.number())), ult: v.optional(v.number()) });

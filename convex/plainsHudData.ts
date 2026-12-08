import { v } from "convex/values";

const hudSpot = v.object({ right: v.number(), bottom: v.number() });

export const hudSpotsValidator = v.object({ skills: v.array(hudSpot), potion: hudSpot, attack: v.optional(hudSpot), ultimate: v.optional(hudSpot) });

export const plainsHudValidator = v.object({ slots: v.array(v.union(v.string(), v.null())), spots: v.optional(hudSpotsValidator) });

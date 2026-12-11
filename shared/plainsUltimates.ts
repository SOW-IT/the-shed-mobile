import type { Job } from "./plainsJobs";

export const ULTIMATE_IDS = ["arcanebeam", "galearrow", "rage", "shadowveil"] as const;
export type UltimateId = (typeof ULTIMATE_IDS)[number];
export const isUltimateId = (id: unknown): id is UltimateId => typeof id === "string" && (ULTIMATE_IDS as readonly string[]).includes(id);

export const ULTIMATE_OF: Record<Job, UltimateId> = { mage: "arcanebeam", archer: "galearrow", warrior: "rage", rogue: "shadowveil" };
export const ultimateOf = (job: Job | undefined): UltimateId | null => (job ? ULTIMATE_OF[job] : null);

export const METER_FILL_SECONDS = 90;
const METER_FULL = 1;

export const BEAM = { lastsMs: 8000, everyMs: 250, reach: 4.5, halfWidth: 0.6, timesBasicDps: 3, walk: 0.7, knockback: 0, stunMs: 150 } as const;
export const GALE = { gatherMs: 800, followMs: 250, width: 2.4, timesBasic: 8, knockback: 3, stunMs: 900, speed: 28, aimReach: 6 } as const;
export const RAGE = { lastsMs: 12000, swing: 1.5, walk: 1.3, cut: 0.35, castMs: 450 } as const;
export const VEIL = { lastsMs: 10000, crit: 0.5, castMs: 350 } as const;
export const DAMAGE_CUT_CAP = 0.7;

type UltimateSpec = { job: Job; name: string; blurb: string; charge: boolean; castMs: number };

export const ULTIMATES: Record<UltimateId, UltimateSpec> = {
  arcanebeam: { job: "mage", name: "Arcane Beam", blurb: "A beam of arcane light at your locked monster, or straight ahead, burning every monster along it. You can walk slowly while it lasts, but nothing else.", charge: false, castMs: BEAM.lastsMs },
  galearrow: { job: "archer", name: "Gale Arrow", blurb: "Hold to aim, let go to gather the wind and loose a huge arrow that flies to the edge of the map, hurling back every monster in its path.", charge: true, castMs: GALE.gatherMs + GALE.followMs },
  rage: { job: "warrior", name: "Rage", blurb: "Swing faster, walk faster and take less damage for a while, and nothing knocks you back.", charge: false, castMs: RAGE.castMs },
  shadowveil: { job: "rogue", name: "Shadow Veil", blurb: "Melt into the shadows: monsters lose you, nothing can hurt you, and at least half your hits are critical hits.", charge: false, castMs: VEIL.castMs },
};

export const meterAfter = (meter: number, dealt: number, full: number) => (full > 0 && dealt > 0 ? Math.min(METER_FULL, meter + dealt / full) : meter);
export const meterFull = (meter: number) => meter >= METER_FULL - 1e-9;

export const keptMeter = (raw: unknown): number | undefined => (typeof raw === "number" && Number.isFinite(raw) ? Math.round(Math.min(METER_FULL, Math.max(0, raw)) * 1000) / 1000 : undefined);

export const damageCut = (wallCut: number, raging: boolean) => Math.min(DAMAGE_CUT_CAP, Math.max(0, wallCut) + (raging ? RAGE.cut : 0));

export const beamShare = (basicShare: number, basicMs: number) => Math.round(((basicShare * 1000) / basicMs) * BEAM.timesBasicDps * (BEAM.everyMs / 1000) * 10000) / 10000;
export const BEAM_TICKS = Math.floor(BEAM.lastsMs / BEAM.everyMs);
export const galeShare = (basicShare: number) => Math.round(basicShare * GALE.timesBasic * 10000) / 10000;

export const ultimateLastsMs = (id: UltimateId) => (id === "arcanebeam" ? BEAM.lastsMs : id === "rage" ? RAGE.lastsMs : id === "shadowveil" ? VEIL.lastsMs : GALE.gatherMs);

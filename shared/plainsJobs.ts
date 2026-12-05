type WeaponKind = "bow" | "dagger" | "greatsword" | "staff";

type JobSpec = {
  name: string;
  npc: string;
  weapon: WeaponKind;
  hpMultiplier: number;
  critChance: number;
  critMultiplier: number;
  swingSpeed: number;
  walkMultiplier: number;
};

export const JOB_MIN_LEVEL = 10;
export const JOB_RESET_COINS = 200;

export const JOBS = {
  mage: { name: "Mage", npc: "npc:sijin", weapon: "staff", hpMultiplier: 0.8, critChance: 0, critMultiplier: 1, swingSpeed: 1, walkMultiplier: 1 },
  archer: { name: "Archer", npc: "npc:josh", weapon: "bow", hpMultiplier: 0.85, critChance: 0, critMultiplier: 1, swingSpeed: 1, walkMultiplier: 1 },
  rogue: { name: "Rogue", npc: "npc:wilfred", weapon: "dagger", hpMultiplier: 0.85, critChance: 0.15, critMultiplier: 1.5, swingSpeed: 1.3, walkMultiplier: 1.15 },
  warrior: { name: "Warrior", npc: "npc:joshq", weapon: "greatsword", hpMultiplier: 1.25, critChance: 0, critMultiplier: 1, swingSpeed: 1, walkMultiplier: 1 },
} as const satisfies Record<string, JobSpec>;

export type Job = keyof typeof JOBS;
export const JOB_IDS = Object.keys(JOBS) as Job[];
export const isJob = (id: unknown): id is Job => typeof id === "string" && Object.hasOwn(JOBS, id);
export const jobOf = (raw: unknown): Job | undefined => (isJob(raw) ? raw : undefined);

export const hpMultiplier = (job?: Job) => (job ? JOBS[job].hpMultiplier : 1);
export const critChanceOf = (job?: Job) => (job ? JOBS[job].critChance : 0);
export const critMultiplierOf = (job?: Job) => (job ? JOBS[job].critMultiplier : 1);
export const swingSpeedOf = (job?: Job) => (job ? JOBS[job].swingSpeed : 1);
export const walkMultiplier = (job?: Job) => (job ? JOBS[job].walkMultiplier : 1);

export const jobPoints = (level: number) => {
  const at = Math.floor(level);
  return at >= JOB_MIN_LEVEL ? 3 + (at - JOB_MIN_LEVEL) : 0;
};

export type JobSkillSpec = { job: Job; maxLevel: number };
const JOB_SKILLS: Readonly<Record<string, JobSkillSpec>> = {};
export type LearnedJobSkills = { id: string; level: number }[];

export const learnedJobSkillsOf = (
  raw: unknown,
  job: Job | undefined,
  catalogue: Readonly<Record<string, JobSkillSpec>> = JOB_SKILLS,
): LearnedJobSkills => {
  if (!job || !Array.isArray(raw)) return [];
  const out: LearnedJobSkills = [];
  for (const entry of raw as unknown[]) {
    if (typeof entry !== "object" || entry === null) continue;
    const { id, level } = entry as { id?: unknown; level?: unknown };
    if (typeof id !== "string" || !Object.hasOwn(catalogue, id) || catalogue[id].job !== job) continue;
    if (typeof level !== "number" || !Number.isFinite(level) || out.some((s) => s.id === id)) continue;
    const kept = Math.min(catalogue[id].maxLevel, Math.floor(level));
    if (kept >= 1) out.push({ id, level: kept });
  }
  return out;
};

export const jobPointsSpent = (learned: LearnedJobSkills) => learned.reduce((sum, s) => sum + s.level, 0);
export const jobPointsLeft = (level: number, learned: LearnedJobSkills) => Math.max(0, jobPoints(level) - jobPointsSpent(learned));

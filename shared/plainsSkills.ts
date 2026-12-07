export const SKILL_MAX = 3;
export const SKILL_SLOTS = 4;
export const SLOT_KEYS = ["q", "e", "r", "f"] as const;

type Levels = readonly [number, number, number];
type SkillSpec = { name: string; blurb: string; cooldownMs: Levels; damage?: Levels };

export const SKILLS = {
  heavy: { name: "Heavy attack", blurb: "A bigger, slower swing that hits every monster in its wide arc and knocks them back further.", cooldownMs: [8000, 7000, 6000], damage: [1.2, 1.3, 1.4] },
  dash: { name: "Dash", blurb: "A quick burst of 3 units the way you're moving, or the way you face.", cooldownMs: [10000, 8000, 6000] },
  pierce: { name: "Pierce", blurb: "Hold to charge, let go to lunge up to 4 units into the first monster in your way and knock it back hard. A shorter hold lunges less far and hits softer, and nothing can hurt you mid-lunge.", cooldownMs: [12000, 11000, 10000], damage: [1.4, 1.6, 1.8] },
} as const satisfies Record<string, SkillSpec>;

export type SkillId = keyof typeof SKILLS;
export const SKILL_IDS = Object.keys(SKILLS) as SkillId[];
export const isSkillId = (id: unknown): id is SkillId => typeof id === "string" && Object.hasOwn(SKILLS, id);

export type Learned = { id: SkillId; level: number }[];

export const learnedOf = (raw: unknown): Learned => {
  if (!Array.isArray(raw)) return [];
  const out: Learned = [];
  for (const entry of raw as unknown[]) {
    if (typeof entry !== "object" || entry === null) continue;
    const { id, level } = entry as { id?: unknown; level?: unknown };
    if (!isSkillId(id) || typeof level !== "number" || !Number.isFinite(level) || out.some((s) => s.id === id)) continue;
    const kept = Math.min(SKILL_MAX, Math.floor(level));
    if (kept >= 1) out.push({ id, level: kept });
  }
  return out;
};

const BEGINNER_POINT_CAP = 10;
export const skillLevel = (learned: Learned, id: SkillId) => learned.find((s) => s.id === id)?.level ?? 0;
export const beginnerPoints = (level: number) => Math.min(BEGINNER_POINT_CAP, Math.max(1, Math.floor(level)));
export const pointsSpent = (learned: Learned) => learned.reduce((sum, s) => sum + s.level, 0);
export const pointsLeft = (level: number, learned: Learned) => Math.max(0, beginnerPoints(level) - pointsSpent(learned));
export const canRaise = (level: number, learned: Learned, id: SkillId) => pointsLeft(level, learned) > 0 && skillLevel(learned, id) < SKILL_MAX;
export const allMaxed = (learned: Learned) => SKILL_IDS.every((id) => skillLevel(learned, id) >= SKILL_MAX);

export const raised = (learned: Learned, id: SkillId): Learned =>
  learned.some((s) => s.id === id) ? learned.map((s) => (s.id === id ? { id, level: Math.min(SKILL_MAX, s.level + 1) } : s)) : [...learned, { id, level: 1 }];

export const slotsOf = (learned: Learned): SkillId[] => learned.slice(0, SKILL_SLOTS).map((s) => s.id);

const atLevel = (levels: Levels, level: number) => levels[Math.min(SKILL_MAX, Math.max(1, Math.floor(level))) - 1];
export const COOLDOWN_SCALE = 1.3;
export const longerCooldown = (ms: number) => Math.round((ms * COOLDOWN_SCALE) / 100) * 100;
export const cooldownOf = (id: SkillId, level: number) => longerCooldown(atLevel(SKILLS[id].cooldownMs, level));
const damagesOf = (id: SkillId): Levels | undefined => (SKILLS[id] as SkillSpec).damage;
export const damageShare = (id: SkillId, level: number) => {
  const damage = damagesOf(id);
  return damage ? atLevel(damage, level) : 0;
};

export const skillNumbers = (id: SkillId, level: number) => {
  const cooldown = `${cooldownOf(id, level) / 1000} s cooldown`;
  if (id === "dash") return `3 units, ${cooldown}`;
  return `${Math.round(damageShare(id, level) * 100)}% damage, ${cooldown}`;
};

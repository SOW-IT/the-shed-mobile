import { isSkillId, SKILL_SLOTS, slotsOf, type Learned, type SkillId } from "./plainsSkills";

export type Slots = (SkillId | null)[];
export type HudSpot = { right: number; bottom: number };
export type HudSpots = { skills: HudSpot[]; potion: HudSpot; attack?: HudSpot; ultimate?: HudSpot };
type Hud = { slots: Slots; spots?: HudSpots };
type SentHud = { slots: (string | null)[]; spots?: HudSpots };

export const HUD_SPOT_MAX = 4096;

const savedSlotsOf = (hud: unknown): unknown[] | null => {
  if (typeof hud !== "object" || hud === null) return null;
  const slots = (hud as { slots?: unknown }).slots;
  return Array.isArray(slots) ? slots : null;
};

const keptSlots = (wanted: readonly unknown[], learned: Learned): Slots => {
  const seen = new Set<SkillId>();
  return Array.from({ length: SKILL_SLOTS }, (_, slot) => {
    const id = wanted[slot];
    if (!isSkillId(id) || seen.has(id) || !learned.some((s) => s.id === id)) return null;
    seen.add(id);
    return id;
  });
};

export const slotsFor = (learned: Learned, hud: unknown): Slots => keptSlots(savedSlotsOf(hud) ?? slotsOf(learned), learned);

export const assignSlot = (slots: Slots, slot: number, skill: SkillId | null): Slots => {
  if (slot < 0 || slot >= SKILL_SLOTS) return slots;
  const next = Array.from({ length: SKILL_SLOTS }, (_, i) => slots[i] ?? null);
  const from = skill ? next.indexOf(skill) : -1;
  if (from === slot) return next;
  if (from >= 0) next[from] = next[slot];
  next[slot] = skill;
  return next;
};

export const slotsAfterLearning = (hud: unknown, skill: SkillId): Slots | null => {
  const saved = savedSlotsOf(hud);
  if (!saved) return null;
  const slots = Array.from({ length: SKILL_SLOTS }, (_, i) => (isSkillId(saved[i]) ? saved[i] : null));
  if (slots.includes(skill)) return null;
  const empty = slots.indexOf(null);
  if (empty < 0) return null;
  slots[empty] = skill;
  return slots;
};

const spotOk = (spot: HudSpot) => Number.isFinite(spot.right) && Number.isFinite(spot.bottom);
const clampedSpot = (spot: HudSpot): HudSpot => ({ right: Math.min(HUD_SPOT_MAX, Math.max(0, Math.round(spot.right))), bottom: Math.min(HUD_SPOT_MAX, Math.max(0, Math.round(spot.bottom))) });

export const cleanHud = (sent: SentHud, learned: Learned): Hud | string => {
  if (sent.slots.length > SKILL_SLOTS) return `A HUD has at most ${SKILL_SLOTS} skill slots.`;
  const slots = keptSlots(sent.slots, learned);
  if (!sent.spots) return { slots };
  const { skills, potion, attack, ultimate } = sent.spots;
  if (skills.length !== SKILL_SLOTS || ![...skills, potion, ...(attack ? [attack] : []), ...(ultimate ? [ultimate] : [])].every(spotOk)) return "That HUD couldn't be saved. Open Edit HUD and try again.";
  return { slots, spots: { skills: skills.map(clampedSpot), potion: clampedSpot(potion), ...(attack ? { attack: clampedSpot(attack) } : {}), ...(ultimate ? { ultimate: clampedSpot(ultimate) } : {}) } };
};

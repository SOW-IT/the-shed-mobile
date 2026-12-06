export const POTIONS = {
  "red-potion": { name: "Red potion", restores: "hp", amount: 30, pack: 10, onSale: true },
  "greater-potion": { name: "Greater potion", restores: "hp", amount: 75, pack: 4, onSale: true },
  "mega-potion": { name: "Mega potion", restores: "hp", amount: 150, pack: 2, onSale: true },
  "blue-potion": { name: "Blue potion", restores: "mp", amount: 30, pack: 5, onSale: false },
} as const satisfies Record<string, { name: string; restores: "hp" | "mp"; amount: number; pack: number; onSale: boolean }>;

export type PotionId = keyof typeof POTIONS;
export const POTION_IDS = Object.keys(POTIONS) as PotionId[];
export const isPotionId = (id: unknown): id is PotionId => typeof id === "string" && Object.hasOwn(POTIONS, id);
export const RED_POTION = "red-potion" satisfies PotionId;

export const PACK_PRICE = 1;
export const POTION_CARRY_MAX = 100;
export const DRINK_GAP_MS = 500;

export type Potions = Partial<Record<PotionId, number>>;

export const potionsOf = (raw: unknown): Potions => {
  const out: Potions = {};
  if (typeof raw !== "object" || raw === null) return out;
  for (const [id, count] of Object.entries(raw as Record<string, unknown>)) {
    if (!isPotionId(id) || typeof count !== "number" || !Number.isFinite(count)) continue;
    const held = Math.min(POTION_CARRY_MAX, Math.max(0, Math.floor(count)));
    if (held > 0) out[id] = held;
  }
  return out;
};

export const roomFor = (held: Potions, id: PotionId) => POTION_CARRY_MAX - (held[id] ?? 0);
export const packsThatFit = (held: Potions, id: PotionId) => Math.floor(roomFor(held, id) / POTIONS[id].pack);

export const slotPotionOf = (raw: unknown): PotionId => (isPotionId(raw) && POTIONS[raw].restores === "hp" ? raw : RED_POTION);

export const afterDrinking = (held: Potions, used: Potions): Potions => {
  const next: Potions = { ...held };
  for (const id of POTION_IDS) {
    const left = (held[id] ?? 0) - Math.max(0, Math.floor(used[id] ?? 0));
    if (left > 0) next[id] = left;
    else delete next[id];
  }
  return next;
};

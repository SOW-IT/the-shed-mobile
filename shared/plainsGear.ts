export type GearSlot = "sword" | "helmet" | "body";
export const GEAR_SLOTS: readonly GearSlot[] = ["sword", "helmet", "body"];

type Range = { min: number; max: number };
type GearSpec = { slot: GearSlot; name: string; level: number; price: number; tier: 0 | 1 | 2 | 3; damage?: Range; defence?: number };

export const GEAR = {
  "starter-sword": { slot: "sword", name: "Starter sword", level: 1, price: 0, tier: 0, damage: { min: 6, max: 9 } },
  "bronze-sword": { slot: "sword", name: "Bronze sword", level: 3, price: 20, tier: 1, damage: { min: 9, max: 12 } },
  "iron-sword": { slot: "sword", name: "Iron sword", level: 6, price: 40, tier: 2, damage: { min: 13, max: 17 } },
  "steel-sword": { slot: "sword", name: "Steel sword", level: 9, price: 60, tier: 3, damage: { min: 18, max: 23 } },
  "leather-cap": { slot: "helmet", name: "Leather cap", level: 1, price: 10, tier: 0, defence: 1 },
  "bronze-helmet": { slot: "helmet", name: "Bronze helmet", level: 3, price: 15, tier: 1, defence: 2 },
  "iron-helmet": { slot: "helmet", name: "Iron helmet", level: 6, price: 25, tier: 2, defence: 3 },
  "steel-helmet": { slot: "helmet", name: "Steel helmet", level: 9, price: 35, tier: 3, defence: 4 },
  "padded-tunic": { slot: "body", name: "Padded tunic", level: 1, price: 15, tier: 0, defence: 1 },
  "bronze-mail": { slot: "body", name: "Bronze mail", level: 3, price: 20, tier: 1, defence: 2 },
  "iron-mail": { slot: "body", name: "Iron mail", level: 6, price: 30, tier: 2, defence: 4 },
  "steel-plate": { slot: "body", name: "Steel plate", level: 9, price: 45, tier: 3, defence: 6 },
} as const satisfies Record<string, GearSpec>;

export type GearId = keyof typeof GEAR;
export const GEAR_IDS = Object.keys(GEAR) as GearId[];
export const isGearId = (id: unknown): id is GearId => typeof id === "string" && Object.hasOwn(GEAR, id);
export const STARTER_SWORD = "starter-sword" satisfies GearId;

export const gearOfSlot = (slot: GearSlot) => GEAR_IDS.filter((id) => GEAR[id].slot === slot);

export type Equipped = { sword: GearId; helmet: GearId | null; body: GearId | null };
export const BARE: Equipped = { sword: STARTER_SWORD, helmet: null, body: null };

export const sellPrice = (id: GearId) => Math.floor(GEAR[id].price / 2);

/**
 * Buying anything from 10 coins asks first (Daniel, 4 Dec: "for buying sword,
 * and any bigger item, confirmation dialog before buying"): every sword, helmet
 * and piece of armour (the cheapest is 10), and 50 potions for 10 coins, but not
 * a single 5-pack for 1 coin.
 */
const CONFIRM_FROM_COINS = 10;
export const needsConfirm = (price: number) => price >= CONFIRM_FROM_COINS;
export const canEquip = (id: GearId, level: number) => level >= GEAR[id].level;

export const ownedCount = (owned: Partial<Record<string, number>>, id: GearId) => (id === STARTER_SWORD ? Math.max(1, owned[id] ?? 0) : (owned[id] ?? 0));

const pick = (slot: GearSlot, id: unknown, level: number, owned?: Partial<Record<string, number>>): GearId | null => {
  if (!isGearId(id) || GEAR[id].slot !== slot || !canEquip(id, level)) return null;
  if (owned && ownedCount(owned, id) < 1) return null;
  return id;
};

export const equippedFor = (raw: unknown, level: number, owned?: Partial<Record<string, number>>): Equipped => {
  const worn = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  return {
    sword: pick("sword", worn.sword, level, owned) ?? STARTER_SWORD,
    helmet: pick("helmet", worn.helmet, level, owned),
    body: pick("body", worn.body, level, owned),
  };
};

const specOf = (id: GearId): GearSpec => GEAR[id];

export const gearSeen = (raw: unknown): Equipped => equippedFor(raw, Infinity);

export const swordDamage = (level: number, sword: GearId = STARTER_SWORD) => {
  const { min, max } = specOf(sword).damage ?? GEAR[STARTER_SWORD].damage;
  return { min: min + (level - 1), max: max + (level - 1) };
};

const defenceOfPiece = (id: GearId | null) => (id === null ? 0 : (specOf(id).defence ?? 0));
export const defenceOf = (worn: Pick<Equipped, "helmet" | "body">) => defenceOfPiece(worn.helmet) + defenceOfPiece(worn.body);

export const hitTaken = (roll: number, multiplier: number, defence: number) => Math.max(1, Math.round(roll * multiplier) - defence);

export const statOf = (id: GearId) => {
  const spec = specOf(id);
  return spec.damage ? `Damage ${spec.damage.min}-${spec.damage.max}` : `Defence ${spec.defence ?? 0}`;
};

const strength = (id: GearId | null) => {
  if (id === null) return 0;
  const spec = specOf(id);
  return spec.damage ? (spec.damage.min + spec.damage.max) / 2 : (spec.defence ?? 0);
};

export const compareToWorn = (id: GearId, worn: Equipped): "up" | "down" | "same" => {
  const diff = strength(id) - strength(worn[GEAR[id].slot]);
  return diff > 0 ? "up" : diff < 0 ? "down" : "same";
};

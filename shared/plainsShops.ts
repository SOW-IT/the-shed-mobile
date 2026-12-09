import { GEAR, GEAR_IDS, STARTER_SWORD, type GearId, type GearSlot } from "./plainsGear";
import { POTION_IDS, POTIONS, type PotionId } from "./plainsPotions";
import { DANIEL_KIM, PLACE_TITLES, WILFRED } from "./world";

export const GEAR_KEEPERS = ["wilfred", "danielkim"] as const;
export type GearKeeper = (typeof GEAR_KEEPERS)[number];
export const isGearKeeper = (keeper: unknown): keeper is GearKeeper => (GEAR_KEEPERS as readonly unknown[]).includes(keeper);

export const GEAR_KEEPER_NPCS = { wilfred: WILFRED, danielkim: DANIEL_KIM } as const;

/** Daniel, 8 Dec (Q11): Daniel Kim sells every piece from Lv. 30, Wilfred Teh only the gear below it. */
export const HIGH_GEAR_LEVEL = 30;

export const gearSellerOf = (id: GearId): GearKeeper => (GEAR[id].level >= HIGH_GEAR_LEVEL ? "danielkim" : "wilfred");

export const sellsGear = (keeper: GearKeeper, id: GearId) => id !== STARTER_SWORD && gearSellerOf(id) === keeper;

export const sellsPotion = (keeper: GearKeeper, id: PotionId) => {
  const { onSale, seller } = POTIONS[id];
  return onSale && (seller === "everyone" || seller === keeper);
};

export const gearSoldBy = (keeper: GearKeeper, slot: GearSlot) => GEAR_IDS.filter((id) => GEAR[id].slot === slot && gearSellerOf(id) === keeper);

export const potionsSoldBy = (keeper: GearKeeper) => POTION_IDS.filter((id) => sellsPotion(keeper, id));

export const keeperFirstName = (keeper: GearKeeper) => GEAR_KEEPER_NPCS[keeper].name.split(" ")[0];

export const soldElsewhere = (keeper: GearKeeper) => {
  const other = GEAR_KEEPERS.find((k) => k !== keeper) ?? keeper;
  return `${GEAR_KEEPER_NPCS[other].name} sells that in ${PLACE_TITLES[GEAR_KEEPER_NPCS[other].place]}.`;
};

export const fieldKeeperIn = (map: string) => GEAR_KEEPERS.map((keeper) => GEAR_KEEPER_NPCS[keeper]).find((npc) => npc.place === map) ?? null;

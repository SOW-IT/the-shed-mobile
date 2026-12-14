import { GEAR, GEAR_IDS, STARTER_SWORD, type GearId, type GearSlot, type GearSpec } from "./plainsGear";
import { POTION_IDS, POTIONS, type PotionId } from "./plainsPotions";
import { DANIEL_KIM, FIELD_PLACES, PLACE_TITLES, WILFRED, WILFRED_CAMP } from "./world";

/** `wilfredcamp`: Wilfred Teh at his stall in The Lantern Camp, a keeper of his own beside the Garden's Wilfred. */
export const GEAR_KEEPERS = ["wilfred", "danielkim", "wilfredcamp"] as const;
export type GearKeeper = (typeof GEAR_KEEPERS)[number];

export const GEAR_KEEPER_NPCS = { wilfred: WILFRED, danielkim: DANIEL_KIM, wilfredcamp: WILFRED_CAMP } as const;

/** Daniel, 8 Dec (Q11): Daniel Kim sells every piece from Lv. 30, Wilfred Teh only the gear below it. */
const HIGH_GEAR_LEVEL = 30;
/** Daniel, 14 Dec 2026: Wilfred in The Lantern Camp sells the weapons and armour from Lv. 60. Daniel Kim still does too. */
const CAMP_GEAR_LEVEL = 60;

/** Who sells a piece in the first place: Wilfred in the Garden below Lv. 30, Daniel Kim from it. */
export const gearSellerOf = (id: GearId): GearKeeper => (GEAR[id].level >= HIGH_GEAR_LEVEL ? "danielkim" : "wilfred");
/** Gear a shop has: all but the starter sword and what only a boss gives (`unsold`). */
const onSale = (id: GearId) => id !== STARTER_SWORD && (GEAR[id] as GearSpec).unsold !== true;
const stocks = (keeper: GearKeeper, id: GearId) => (keeper === "wilfredcamp" ? GEAR[id].level >= CAMP_GEAR_LEVEL : gearSellerOf(id) === keeper);

export const sellsGear = (keeper: GearKeeper, id: GearId) => onSale(id) && stocks(keeper, id);

export const sellsPotion = (keeper: GearKeeper, id: PotionId) => {
  const { onSale, seller } = POTIONS[id];
  return onSale && (seller === "everyone" || seller === keeper);
};

export const gearSoldBy = (keeper: GearKeeper, slot: GearSlot) => GEAR_IDS.filter((id) => GEAR[id].slot === slot && (GEAR[id] as GearSpec).unsold !== true && stocks(keeper, id));

export const potionsSoldBy = (keeper: GearKeeper) => POTION_IDS.filter((id) => sellsPotion(keeper, id));

export const keeperFirstName = (keeper: GearKeeper) => GEAR_KEEPER_NPCS[keeper].name.split(" ")[0];

/** Where to buy what `keeper` doesn't sell: the first other keeper who does (`sells`), or none. */
export const soldElsewhere = (keeper: GearKeeper, sells: (other: GearKeeper) => boolean) => {
  const other = GEAR_KEEPERS.find((k) => k !== keeper && sells(k));
  return other ? `${GEAR_KEEPER_NPCS[other].name} sells that in ${PLACE_TITLES[GEAR_KEEPER_NPCS[other].place]}.` : `${keeperFirstName(keeper)} doesn't sell that.`;
};

/** The keeper standing in a map (Daniel Kim in The Outpost, Wilfred in The Lantern Camp), if any. */
export const fieldKeeperIdIn = (map: string): GearKeeper | null => ((FIELD_PLACES as readonly string[]).includes(map) ? (GEAR_KEEPERS.find((keeper) => GEAR_KEEPER_NPCS[keeper].place === map) ?? null) : null);
export const fieldKeeperIn = (map: string) => {
  const keeper = fieldKeeperIdIn(map);
  return keeper === null ? null : GEAR_KEEPER_NPCS[keeper];
};

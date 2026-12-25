import { DANIEL_KIM, FARMER, JOSH_QUEK, NPC, WILFRED, WILFRED_CAMP } from "../../shared/world";
import type { DungeonPlace } from "../../shared/world";
import type { Job } from "../../shared/plainsJobs";

export type Tab = "furniture" | "wallpaper" | "seeds" | "animals" | "sell" | "swords" | "armour" | "potions" | "class" | DungeonPlace;
export type Keeper = "sijin" | "josh" | "wilfred" | "joshq" | "danielkim" | "wilfredcamp";

export const SHOP_TABS: Record<Keeper, readonly { id: Tab; icon: string; label: string }[]> = {
  sijin: [
    { id: "furniture", icon: "🛋️", label: "Furniture" },
    { id: "wallpaper", icon: "🖼️", label: "Wallpaper" },
    { id: "class", icon: "🏅", label: "Class" },
  ],
  josh: [
    { id: "seeds", icon: "🌱", label: "Seeds" },
    { id: "animals", icon: "🐔", label: "Animals and feed" },
    { id: "sell", icon: "🧺", label: "Sell" },
    { id: "class", icon: "🏅", label: "Class" },
  ],
  wilfred: [
    { id: "swords", icon: "⚔️", label: "Weapons" },
    { id: "armour", icon: "🛡️", label: "Armour" },
    { id: "potions", icon: "🧪", label: "Potions" },
    { id: "sell", icon: "🧺", label: "Sell" },
    { id: "class", icon: "🏅", label: "Class" },
  ],
  joshq: [
    { id: "class", icon: "🏅", label: "Class" },
    { id: "cellar", icon: "🫖", label: "Cellar" },
  ],
  danielkim: [
    { id: "swords", icon: "⚔️", label: "Weapons" },
    { id: "armour", icon: "🛡️", label: "Armour" },
    { id: "potions", icon: "🧪", label: "Potions" },
    { id: "sell", icon: "🧺", label: "Sell" },
    { id: "temple", icon: "🏛️", label: "Temple" },
  ],
  // Wilfred's stall in The Lantern Camp: no Class tab, as a class is reset in the Garden.
  wilfredcamp: [
    { id: "swords", icon: "⚔️", label: "Weapons" },
    { id: "armour", icon: "🛡️", label: "Armour" },
    { id: "potions", icon: "🧪", label: "Potions" },
    { id: "sell", icon: "🧺", label: "Sell" },
    { id: "quarry", icon: "🏮", label: "Quarry" },
  ],
};

export const KEEPERS = { sijin: NPC, josh: FARMER, wilfred: WILFRED, joshq: JOSH_QUEK, danielkim: DANIEL_KIM, wilfredcamp: WILFRED_CAMP } as const;

export const KEEPER_JOB: Record<Keeper, Job> = {
  sijin: "mage",
  josh: "archer",
  wilfred: "rogue",
  joshq: "warrior",
  danielkim: "warrior",
  wilfredcamp: "rogue",
};

export const FARM_OFFERS_FROM = FARMER;

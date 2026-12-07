import { FARMER, JOSH_QUEK, NPC, WILFRED } from "../../shared/world";
import type { Job } from "../../shared/plainsJobs";

export type Tab = "furniture" | "wallpaper" | "seeds" | "animals" | "sell" | "swords" | "armour" | "potions" | "class";
export type Keeper = "sijin" | "josh" | "wilfred" | "joshq";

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
  joshq: [{ id: "class", icon: "🏅", label: "Class" }],
};

export const KEEPERS = { sijin: NPC, josh: FARMER, wilfred: WILFRED, joshq: JOSH_QUEK } as const;

export const KEEPER_JOB: Record<Keeper, Job> = {
  sijin: "mage",
  josh: "archer",
  wilfred: "rogue",
  joshq: "warrior",
};

export const FARM_OFFERS_FROM = FARMER;

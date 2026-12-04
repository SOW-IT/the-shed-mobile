import { FARMER, NPC, WILFRED } from "../../shared/world";

export type Tab = "furniture" | "wallpaper" | "seeds" | "animals" | "sell" | "swords" | "armour" | "potions";
export type Keeper = "sijin" | "josh" | "wilfred";

export const SHOP_TABS: Record<Keeper, readonly { id: Tab; icon: string; label: string }[]> = {
  sijin: [
    { id: "furniture", icon: "🛋️", label: "Furniture" },
    { id: "wallpaper", icon: "🖼️", label: "Wallpaper" },
  ],
  josh: [
    { id: "seeds", icon: "🌱", label: "Seeds" },
    { id: "animals", icon: "🐔", label: "Animals and feed" },
    { id: "sell", icon: "🧺", label: "Sell" },
  ],
  wilfred: [
    { id: "swords", icon: "⚔️", label: "Swords" },
    { id: "armour", icon: "🛡️", label: "Armour" },
    { id: "potions", icon: "🧪", label: "Potions" },
    { id: "sell", icon: "🧺", label: "Sell" },
  ],
};

export const KEEPERS = { sijin: NPC, josh: FARMER, wilfred: WILFRED } as const;

export const FARM_OFFERS_FROM = FARMER;

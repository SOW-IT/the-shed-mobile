import { expect, test } from "vitest";
import { FARMER, JOSH_QUEK, NPC, WILFRED } from "../../shared/world";
import { FARM_OFFERS_FROM, KEEPER_JOB, KEEPERS, SHOP_TABS } from "./shopTabs";

test("Sijin sells furniture and wallpaper only, and Josh everything for the farm, animals too", () => {
  expect(SHOP_TABS.sijin.map((tab) => tab.id)).toEqual(["furniture", "wallpaper", "class"]);
  expect(SHOP_TABS.josh.map((tab) => tab.id)).toEqual(["seeds", "animals", "sell", "class"]);
  expect(SHOP_TABS.wilfred.map((tab) => tab.id)).toEqual(["swords", "armour", "potions", "sell", "class"]);
  expect(SHOP_TABS.joshq.map((tab) => tab.id)).toEqual(["class"]);
  // Buying animals and buying their feed (and name tags) sit together on one tab.
  expect(SHOP_TABS.josh.find((tab) => tab.id === "animals")?.label).toBe("Animals and feed");
  expect(SHOP_TABS.josh.find((tab) => tab.id === "seeds")?.label).toBe("Seeds");
  expect(KEEPERS.sijin).toBe(NPC);
  expect(KEEPERS.josh.name).toBe("Josh Kim");
  expect(KEEPERS.wilfred).toBe(WILFRED);
  expect(KEEPERS.joshq).toBe(JOSH_QUEK);
  expect(KEEPER_JOB).toEqual({ sijin: "mage", josh: "archer", wilfred: "rogue", joshq: "warrior" });
});

test("plot, coop and barn offers come from Josh, in the Garden", () => {
  expect(FARM_OFFERS_FROM).toBe(FARMER);
  expect(FARMER.place).toBe("garden");
});

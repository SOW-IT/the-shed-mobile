import { expect, test } from "vitest";
import { DANIEL_KIM, FARMER, JOSH_QUEK, NPC, WILFRED, WILFRED_CAMP } from "../../shared/world";
import { FARM_OFFERS_FROM, KEEPER_JOB, KEEPERS, SHOP_TABS } from "./shopTabs";

test("Sijin sells furniture and wallpaper only, and Josh everything for the farm, animals too", () => {
  expect(SHOP_TABS.sijin.map((tab) => tab.id)).toEqual(["furniture", "wallpaper", "class"]);
  expect(SHOP_TABS.josh.map((tab) => tab.id)).toEqual(["seeds", "animals", "sell", "class"]);
  expect(SHOP_TABS.wilfred.map((tab) => tab.id)).toEqual(["swords", "armour", "potions", "sell", "class"]);
  expect(SHOP_TABS.joshq.map((tab) => tab.id)).toEqual(["class", "cellar"]);
  expect(SHOP_TABS.danielkim.map((tab) => tab.id)).toEqual(["swords", "armour", "potions", "sell", "temple"]);
  // Buying animals and buying their feed (and name tags) sit together on one tab.
  expect(SHOP_TABS.josh.find((tab) => tab.id === "animals")?.label).toBe("Animals and feed");
  expect(SHOP_TABS.josh.find((tab) => tab.id === "seeds")?.label).toBe("Seeds");
  expect(KEEPERS.sijin).toBe(NPC);
  expect(KEEPERS.josh.name).toBe("Josh Kim");
  expect(KEEPERS.wilfred).toBe(WILFRED);
  expect(KEEPERS.joshq).toBe(JOSH_QUEK);
  expect(KEEPERS.danielkim).toBe(DANIEL_KIM);
  expect(DANIEL_KIM.place).toBe("outpost");
  expect(SHOP_TABS.wilfredcamp.map((tab) => tab.id)).toEqual(["swords", "armour", "potions", "sell", "quarry"]);
  expect(KEEPERS.wilfredcamp).toBe(WILFRED_CAMP);
  expect(WILFRED_CAMP).toMatchObject({ name: WILFRED.name, place: "cavecamp", look: WILFRED.look });
  expect(KEEPER_JOB).toEqual({ sijin: "mage", josh: "archer", wilfred: "rogue", joshq: "warrior", danielkim: "warrior", wilfredcamp: "rogue" });
});

test("plot, coop and barn offers come from Josh, in the Garden", () => {
  expect(FARM_OFFERS_FROM).toBe(FARMER);
  expect(FARMER.place).toBe("garden");
});

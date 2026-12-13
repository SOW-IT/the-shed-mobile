import { describe, expect, test } from "vitest";
import { GEAR, GEAR_IDS, STARTER_SWORD } from "./plainsGear";
import { POTION_IDS } from "./plainsPotions";
import { fieldKeeperIn, gearSellerOf, gearSoldBy, GEAR_KEEPERS, keeperFirstName, potionsSoldBy, sellsGear, sellsPotion, soldElsewhere } from "./plainsShops";
import { DANIEL_KIM } from "./world";

describe("who sells what (Daniel, 8 Dec, Q11 and Q15)", () => {
  test("Daniel Kim sells every piece from Lv. 30 and Wilfred Teh every piece below it, and nobody sells the Starter sword, nor the Crystal helmet only the Crystal Spider gives", () => {
    for (const id of GEAR_IDS) {
      const high = GEAR[id].level >= 30;
      expect(gearSellerOf(id), id).toBe(high ? "danielkim" : "wilfred");
      expect(sellsGear("danielkim", id), id).toBe(high && id !== "crystal-helmet");
      expect(sellsGear("wilfred", id), id).toBe(!high && id !== STARTER_SWORD);
    }
  });

  test("nobody lists the Crystal helmet", () => {
    for (const keeper of GEAR_KEEPERS) expect(gearSoldBy(keeper, "helmet"), keeper).not.toContain("crystal-helmet");
  });

  test("Wilfred sells nothing at Lv. 30 or above", () => {
    for (const slot of ["sword", "helmet", "body"] as const) for (const id of gearSoldBy("wilfred", slot)) expect(GEAR[id].level, id).toBeLessThan(30);
  });

  test("Daniel Kim's list: the Runed, Obsidian, Dragonscale and Sunforged helmets and plates, and every class's Lv. 30, 40, 50 and 60 weapons (#876, #878)", () => {
    expect(gearSoldBy("danielkim", "sword")).toEqual(["ranger-bow", "phantom-dagger", "champion-greatsword", "archmage-staff", "storm-bow", "nightfang-dagger", "warlord-greatsword", "elder-staff", "dragonbone-bow", "dragonfang-dagger", "dragonslayer-greatsword", "dragonheart-staff", "sunstrike-bow", "sunfang-dagger", "sunforged-greatsword", "sunfire-staff"]);
    expect(gearSoldBy("danielkim", "helmet")).toEqual(["runed-helmet", "obsidian-helmet", "dragonscale-helmet", "sunforged-helmet"]);
    expect(gearSoldBy("danielkim", "body")).toEqual(["runed-plate", "obsidian-plate", "dragonscale-plate", "sunforged-plate"]);
  });

  test("Wilfred keeps the Starter sword on his list to equip, though it isn't for sale", () => {
    expect(gearSoldBy("wilfred", "sword")[0]).toBe(STARTER_SWORD);
  });

  test("both sell the red, greater and mega potions; only Daniel Kim sells Elixirs; nobody sells the blue", () => {
    expect(potionsSoldBy("wilfred")).toEqual(["red-potion", "greater-potion", "mega-potion"]);
    expect(potionsSoldBy("danielkim")).toEqual(["red-potion", "greater-potion", "mega-potion", "elixir", "grand-elixir"]);
    for (const keeper of GEAR_KEEPERS) expect(sellsPotion(keeper, "blue-potion")).toBe(false);
    expect(POTION_IDS.filter((id) => !sellsPotion("wilfred", id) && sellsPotion("danielkim", id))).toEqual(["elixir", "grand-elixir"]);
  });

  test("a refusal names the keeper who does sell it, and where", () => {
    expect(soldElsewhere("wilfred")).toBe("Daniel Kim sells that in The Outpost.");
    expect(soldElsewhere("danielkim")).toBe("Wilfred Teh sells that in The Garden.");
    expect(keeperFirstName("danielkim")).toBe("Daniel");
  });

  test("the keeper standing in a field: Daniel Kim in The Outpost, nobody elsewhere", () => {
    expect(fieldKeeperIn("outpost")).toBe(DANIEL_KIM);
    expect(fieldKeeperIn("highlands1")).toBeNull();
    expect(fieldKeeperIn("garden")).toBeNull();
  });
});

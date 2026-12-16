import { describe, expect, test } from "vitest";
import { GEAR, GEAR_IDS, STARTER_SWORD } from "./plainsGear";
import { POTION_IDS } from "./plainsPotions";
import { fieldKeeperIn, gearSellerOf, gearSoldBy, GEAR_KEEPERS, keeperFirstName, potionsSoldBy, sellsGear, sellsPotion, soldElsewhere } from "./plainsShops";
import { DANIEL_KIM, WILFRED_CAMP } from "./world";

describe("who sells what (Daniel, 8 Dec, Q11 and Q15)", () => {
  test("Daniel Kim sells every piece from Lv. 30 and Wilfred Teh every piece below it, and nobody sells the Starter sword, nor the boss prizes (the Crystal helmet, the Engineer's plate) only a boss gives", () => {
    for (const id of GEAR_IDS) {
      const high = GEAR[id].level >= 30;
      expect(gearSellerOf(id), id).toBe(high ? "danielkim" : "wilfred");
      expect(sellsGear("danielkim", id), id).toBe(high && !("unsold" in GEAR[id]));
      expect(sellsGear("wilfred", id), id).toBe(!high && id !== STARTER_SWORD);
    }
  });

  test("nobody lists the Crystal helmet", () => {
    for (const keeper of GEAR_KEEPERS) expect(gearSoldBy(keeper, "helmet"), keeper).not.toContain("crystal-helmet");
  });

  test("Wilfred sells nothing at Lv. 30 or above", () => {
    for (const slot of ["sword", "helmet", "body"] as const) for (const id of gearSoldBy("wilfred", slot)) expect(GEAR[id].level, id).toBeLessThan(30);
  });

  test("Daniel Kim's list: the Runed, Obsidian, Dragonscale, Sunforged and Railsteel helmets and plates, and every class's Lv. 30, 40, 50, 60 and 70 weapons (#876, #878)", () => {
    expect(gearSoldBy("danielkim", "sword")).toEqual(["ranger-bow", "phantom-dagger", "champion-greatsword", "archmage-staff", "storm-bow", "nightfang-dagger", "warlord-greatsword", "elder-staff", "dragonbone-bow", "dragonfang-dagger", "dragonslayer-greatsword", "dragonheart-staff", "sunstrike-bow", "sunfang-dagger", "sunforged-greatsword", "sunfire-staff", "railsteel-bow", "railsteel-dagger", "railsteel-greatsword", "railsteel-staff"]);
    expect(gearSoldBy("danielkim", "helmet")).toEqual(["runed-helmet", "obsidian-helmet", "dragonscale-helmet", "sunforged-helmet", "railsteel-helmet"]);
    expect(gearSoldBy("danielkim", "body")).toEqual(["runed-plate", "obsidian-plate", "dragonscale-plate", "sunforged-plate", "railsteel-plate"]);
  });

  test("Wilfred in The Lantern Camp sells the weapons and armour from Lv. 60, the Sunforged and Railsteel sets Daniel Kim also sells (Daniel, 14 Dec 2026; The Metro's plan, \"Picked\" 2)", () => {
    expect(gearSoldBy("wilfredcamp", "sword")).toEqual(["sunstrike-bow", "sunfang-dagger", "sunforged-greatsword", "sunfire-staff", "railsteel-bow", "railsteel-dagger", "railsteel-greatsword", "railsteel-staff"]);
    expect(gearSoldBy("wilfredcamp", "helmet")).toEqual(["sunforged-helmet", "railsteel-helmet"]);
    expect(gearSoldBy("wilfredcamp", "body")).toEqual(["sunforged-plate", "railsteel-plate"]);
    for (const id of GEAR_IDS) expect(sellsGear("wilfredcamp", id), id).toBe(GEAR[id].level >= 60 && !("unsold" in GEAR[id]));
    expect(potionsSoldBy("wilfredcamp")).toEqual(potionsSoldBy("wilfred"));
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

  test("a refusal names the first other keeper who does sell it, and where, or says nobody here does", () => {
    const gear = (id: (typeof GEAR_IDS)[number]) => (other: (typeof GEAR_KEEPERS)[number]) => sellsGear(other, id);
    expect(soldElsewhere("wilfred", gear("runed-helmet"))).toBe("Daniel Kim sells that in The Outpost.");
    expect(soldElsewhere("wilfred", gear("sunforged-helmet"))).toBe("Daniel Kim sells that in The Outpost.");
    expect(soldElsewhere("danielkim", gear("steel-helmet"))).toBe("Wilfred Teh sells that in The Garden.");
    expect(soldElsewhere("wilfredcamp", gear("dragonscale-helmet"))).toBe("Daniel Kim sells that in The Outpost.");
    expect(soldElsewhere("wilfredcamp", gear("steel-helmet"))).toBe("Wilfred Teh sells that in The Garden.");
    expect(soldElsewhere("wilfredcamp", (other) => sellsPotion(other, "elixir"))).toBe("Daniel Kim sells that in The Outpost.");
    expect(soldElsewhere("danielkim", gear("crystal-helmet"))).toBe("Daniel doesn't sell that.");
    expect(keeperFirstName("danielkim")).toBe("Daniel");
    expect(keeperFirstName("wilfredcamp")).toBe("Wilfred");
  });

  test("the keeper standing in a field: Daniel Kim in The Outpost, nobody elsewhere", () => {
    expect(fieldKeeperIn("outpost")).toBe(DANIEL_KIM);
    expect(fieldKeeperIn("cavecamp")).toBe(WILFRED_CAMP);
    expect(fieldKeeperIn("highlands1")).toBeNull();
    expect(fieldKeeperIn("garden")).toBeNull();
  });
});

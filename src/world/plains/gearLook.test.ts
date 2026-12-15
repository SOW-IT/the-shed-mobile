import { describe, expect, test } from "vitest";
import { BARE, GEAR_IDS, gearOfSlot, weaponKindOf } from "../../../shared/plainsGear";
import { customRgb, randomLook } from "../../../shared/world";
import { gearColour, gearedLook, weaponLook } from "./gearLook";

const LOOK = { ...randomLook(() => 0.5), hat: 4 };

describe("gear as drawn in a map", () => {
  test("no armour leaves the look alone, the same object, so a memo keyed on it holds", () => {
    expect(gearedLook(LOOK, BARE)).toEqual({ look: LOOK });
    expect(gearedLook(LOOK, BARE).look).toBe(LOOK);
  });

  test("a weapon's look is one object per weapon, so the drawn weapon's memo holds from frame to frame", () => {
    expect(weaponLook("iron-sword")).toBe(weaponLook("iron-sword"));
  });

  test("a helmet replaces the hat, in its metal", () => {
    const worn = gearedLook(LOOK, { ...BARE, helmet: "iron-helmet" });
    expect(worn.look.hat).toBe(1);
    expect(worn.capColour).toBe(gearColour("iron-helmet"));
  });

  test("body armour tints the top", () => {
    const worn = gearedLook(LOOK, { ...BARE, body: "bronze-mail" });
    expect(customRgb(worn.look.shirt)).toBe(parseInt(gearColour("bronze-mail").slice(1), 16));
    expect(worn.look.hat).toBe(4);
  });

  test("each sword tier has its own blade, and steel a gold guard", () => {
    expect(new Set(["starter-sword", "bronze-sword", "iron-sword", "steel-sword"].map((id) => weaponLook(id as "starter-sword").main)).size).toBe(4);
    expect(weaponLook("steel-sword").guard).not.toBe(weaponLook("starter-sword").guard);
  });

  test("no two weapons look the same: each is its kind's shape, in colours, a gem and a size of its own (Daniel, 5 Dec)", () => {
    const weapons = gearOfSlot("sword");
    const looks = weapons.map((id) => JSON.stringify(weaponLook(id)));
    expect(new Set(looks).size).toBe(weapons.length);
    for (const id of weapons) expect(weaponLook(id).kind).toBe(weaponKindOf(id));
  });

  test("a class's weapons grow and gain trim by level, and glow from Lv. 30", () => {
    for (const kind of ["apprentice-bow", "apprentice-dagger", "apprentice-greatsword", "apprentice-staff"] as const) {
      const job = weaponKindOf(kind);
      const line = GEAR_IDS.filter((id) => weaponKindOf(id) === job).map(weaponLook);
      expect(line.map((l) => l.size)).toEqual([1, 1.1, 1.2, 1.25, 1.3, 1.35, 1.4]);
      expect(line.map((l) => l.glow !== null)).toEqual([false, false, true, true, true, true, true]);
      // Each level has a look of its own, the Lv. 70 one too, rather than repeating the last.
      expect(new Set(line.map((l) => l.main)).size).toBe(line.length);
      expect(line[1].gem).not.toBeNull();
    }
    expect(gearOfSlot("sword").filter((id) => weaponLook(id).glow !== null)).toHaveLength(20);
  });

  test("Obsidian and Dragonscale each have a metal of their own (Daniel, 8 Dec, Q9)", () => {
    const metals = gearOfSlot("helmet").map(gearColour);
    expect(new Set(metals).size).toBe(metals.length);
    expect(gearColour("obsidian-plate")).toBe(gearColour("obsidian-helmet"));
    expect(gearColour("dragonscale-plate")).toBe(gearColour("dragonscale-helmet"));
  });
});

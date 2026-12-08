import { describe, expect, test } from "vitest";
import { BARE, canEquip, classLockOf, classOnlyLabel, compareToWorn, defenceOf, equippedFor, GEAR, GEAR_IDS, gearOfSlot, gearSeen, hitTaken, isGearId, needsConfirm, ownedCount, sellPrice, statOf, swordDamage, weaponKindOf, type GearCatalogue, type GearSpec } from "./plainsGear";
import { GIANT_SNAIL_KIND, MAX_LEVEL, MONSTERS } from "./plains";

describe("Wilfred's catalogue", () => {
  test("armour above Steel carries on to the level cap: Mithril at Lv. 15, Gilded at 20, Runed at 30, each tier tougher (Daniel, 5 Dec)", () => {
    for (const slot of ["helmet", "body"] as const) {
      const line: GearSpec[] = gearOfSlot(slot).map((id) => GEAR[id]);
      expect(line.at(-1)?.level).toBe(MAX_LEVEL);
      for (let i = 1; i < line.length; i++) {
        expect(line[i].level).toBeGreaterThan(line[i - 1].level);
        expect(line[i].price).toBeGreaterThan(line[i - 1].price);
        expect(line[i].defence ?? 0).toBeGreaterThan(line[i - 1].defence ?? 0);
        expect(line[i].tier).toBeGreaterThanOrEqual(line[i - 1].tier);
      }
    }
    expect(defenceOf({ helmet: "runed-helmet", body: "runed-plate" })).toBe(24);
  });

  test("a full set cuts 30% to 45% off the touch of a monster at its level, at every tier (Daniel, 8 Dec)", () => {
    const monsters = Object.entries(MONSTERS).filter(([kind]) => kind !== GIANT_SNAIL_KIND).map(([, spec]) => spec);
    const levels = [...new Set(monsters.map((m) => m.level))].sort((a, b) => a - b);
    const touchAt = (level: number) => {
      const here = monsters.filter((m) => m.level === level);
      return here.reduce((sum, m) => sum + (m.touch.min + m.touch.max) / 2, 0) / here.length;
    };
    const onLevelTouch = (level: number) => {
      const below = levels.filter((l) => l <= level).at(-1) ?? levels[0];
      const above = levels.find((l) => l >= level) ?? below;
      return below === above ? touchAt(below) : touchAt(below) + ((level - below) / (above - below)) * (touchAt(above) - touchAt(below));
    };
    const helmets = gearOfSlot("helmet");
    const bodies = gearOfSlot("body");
    expect(helmets.length).toBe(bodies.length);
    const cuts = helmets.map((helmet, i) => {
      const body = bodies[i];
      expect(GEAR[body].level).toBe(GEAR[helmet].level);
      return defenceOf({ helmet, body }) / onLevelTouch(GEAR[helmet].level);
    });
    for (const cut of cuts) {
      expect(cut).toBeGreaterThanOrEqual(0.3);
      expect(cut).toBeLessThanOrEqual(0.45);
    }
  });

  test("a sword, a helmet and body armour at Lv. 1, 3, 6 and 9, priced as settled", () => {
    expect(gearOfSlot("sword").map((id) => [GEAR[id].level, GEAR[id].price])).toEqual([
      [1, 0],
      [3, 20],
      [6, 40],
      [9, 60],
      [10, 80],
      [10, 80],
      [10, 80],
      [10, 80],
      [20, 120],
      [20, 120],
      [20, 120],
      [20, 120],
      [30, 180],
      [30, 180],
      [30, 180],
      [30, 180],
    ]);
    expect(gearOfSlot("helmet").map((id) => [GEAR[id].level, GEAR[id].price])).toEqual([[1, 10], [3, 15], [6, 25], [9, 35], [15, 50], [20, 70], [30, 100]]);
    expect(gearOfSlot("body").map((id) => [GEAR[id].level, GEAR[id].price])).toEqual([[1, 15], [3, 20], [6, 30], [9, 45], [15, 65], [20, 90], [30, 130]]);
    expect(GEAR_IDS).toHaveLength(30);
  });

  test("Wilfred sells each class weapon at Lv. 10, 20 and 30, in that order", () => {
    const classWeapons = GEAR_IDS.filter((id) => "job" in GEAR[id]);
    expect(classWeapons.map((id) => [id, GEAR[id].level, GEAR[id].price])).toEqual([
      ["apprentice-bow", 10, 80],
      ["apprentice-dagger", 10, 80],
      ["apprentice-greatsword", 10, 80],
      ["apprentice-staff", 10, 80],
      ["hunter-bow", 20, 120],
      ["shadow-dagger", 20, 120],
      ["knight-greatsword", 20, 120],
      ["sage-staff", 20, 120],
      ["ranger-bow", 30, 180],
      ["phantom-dagger", 30, 180],
      ["champion-greatsword", 30, 180],
      ["archmage-staff", 30, 180],
    ]);
    expect(statOf("hunter-bow")).toBe("Damage 30-37");
    expect(statOf("archmage-staff")).toBe("Damage 38-46");
    expect(canEquip("ranger-bow", 30, "archer")).toBe(true);
    expect(canEquip("ranger-bow", 30, "mage")).toBe(false);
    expect(canEquip("sage-staff", 15, "mage")).toBe(false);
  });

  test("a weapon is drawn by its class's weapon kind, never by its id", () => {
    expect(weaponKindOf("starter-sword")).toBe("sword");
    expect(weaponKindOf("steel-sword")).toBe("sword");
    expect(weaponKindOf("hunter-bow")).toBe("bow");
    expect(weaponKindOf("phantom-dagger")).toBe("dagger");
    expect(weaponKindOf("knight-greatsword")).toBe("greatsword");
    expect(weaponKindOf("sage-staff")).toBe("staff");
    expect(weaponKindOf("nope")).toBe("sword");
    expect(weaponKindOf("apprentice-staff")).toBe("staff");
    expect(weaponKindOf("apprentice-bow")).toBe("bow");
    expect(weaponKindOf("apprentice-dagger")).toBe("dagger");
    expect(weaponKindOf("apprentice-greatsword")).toBe("greatsword");
  });

  test("gear sells back for half its price, rounded down", () => {
    expect(sellPrice("bronze-sword")).toBe(10);
    expect(sellPrice("bronze-helmet")).toBe(7);
    expect(sellPrice("starter-sword")).toBe(0);
  });

  test("each card names its stat", () => {
    expect(statOf("iron-sword")).toBe("Damage 13-17");
    expect(statOf("iron-helmet")).toBe("Defence 3");
  });
});

describe("damage and Defence", () => {
  test("a sword's damage gains 1 a level, as before", () => {
    expect(swordDamage(1)).toEqual({ min: 6, max: 9 });
    expect(swordDamage(3, "bronze-sword")).toEqual({ min: 11, max: 14 });
    expect(swordDamage(9, "steel-sword")).toEqual({ min: 26, max: 31 });
  });

  test("Defence comes off each hit taken, never below 1", () => {
    expect(defenceOf({ helmet: "leather-cap", body: "padded-tunic" })).toBe(3);
    expect(defenceOf({ helmet: "steel-helmet", body: "steel-plate" })).toBe(11);
    expect(defenceOf(BARE)).toBe(0);
    expect([8, 9, 10].map((roll) => hitTaken(roll, 1, 2))).toEqual([6, 7, 8]);
    expect(hitTaken(8, 1, 10)).toBe(1);
    expect(hitTaken(8, 1.15, 0)).toBe(9);
  });

  test("▲ or ▼ against what you wear", () => {
    expect(compareToWorn("bronze-sword", BARE)).toBe("up");
    expect(compareToWorn("starter-sword", { ...BARE, sword: "iron-sword" })).toBe("down");
    expect(compareToWorn("leather-cap", BARE)).toBe("up");
    expect(compareToWorn("leather-cap", { ...BARE, helmet: "leather-cap" })).toBe("same");
  });
});

describe("what you can wear", () => {
  test("only at the piece's level", () => {
    expect(canEquip("iron-mail", 5)).toBe(false);
    expect(canEquip("iron-mail", 6)).toBe(true);
  });

  test("the Starter sword is always owned", () => {
    expect(ownedCount({}, "starter-sword")).toBe(1);
    expect(ownedCount({}, "bronze-sword")).toBe(0);
  });

  test("unknown, wrong-slot, unowned or too-high pieces fall back to the Starter sword and nothing", () => {
    expect(equippedFor(undefined, 1)).toEqual(BARE);
    expect(equippedFor({ sword: "laser", helmet: "padded-tunic", body: 5 }, 9)).toEqual(BARE);
    expect(equippedFor({ sword: "iron-sword", helmet: "iron-helmet" }, 5, { "iron-sword": 1, "iron-helmet": 1 })).toEqual(BARE);
    expect(equippedFor({ sword: "bronze-sword", body: "bronze-mail" }, 3, { "bronze-sword": 1 })).toEqual({ sword: "bronze-sword", helmet: null, body: null });
    expect(equippedFor({ sword: "bronze-sword", body: "bronze-mail" }, 3, { "bronze-sword": 1, "bronze-mail": 1 })).toEqual({ sword: "bronze-sword", helmet: null, body: "bronze-mail" });
  });

  test("what others wear is drawn from known ids only", () => {
    expect(gearSeen({ sword: "steel-sword", helmet: "crown" })).toEqual({ sword: "steel-sword", helmet: null, body: null });
    expect(gearSeen(undefined)).toEqual(BARE);
  });

  test("class-restricted gear requires matching job and level, and gearSeen keeps it", () => {
    const catalogue: GearCatalogue = {
      ...GEAR,
      "oak-bow": { slot: "sword", name: "Oak bow", level: 10, price: 80, tier: 3, damage: { min: 22, max: 28 }, job: "archer" },
      "mage-hat": { slot: "helmet", name: "Mage hat", level: 10, price: 50, tier: 3, defence: 4, job: "mage" },
    };
    expect(GEAR_IDS).toHaveLength(30);
    expect(isGearId("oak-bow")).toBe(false);
    expect(canEquip("oak-bow", 10, "archer")).toBe(false);
    expect(canEquip("oak-bow", 10, "archer", catalogue)).toBe(true);
    expect(canEquip("oak-bow", 9, "archer", catalogue)).toBe(false);
    expect(canEquip("oak-bow", 10, "mage", catalogue)).toBe(false);
    expect(canEquip("oak-bow", 10, undefined, catalogue)).toBe(false);
    expect(canEquip("steel-sword", 10, "archer", catalogue)).toBe(true);
    expect(equippedFor({ sword: "oak-bow", helmet: "mage-hat" }, 10, { "oak-bow": 1, "mage-hat": 1 }, "archer", catalogue)).toEqual({
      sword: "oak-bow",
      helmet: null,
      body: null,
    });
    expect(equippedFor({ sword: "oak-bow", helmet: "mage-hat" }, 10, { "oak-bow": 1, "mage-hat": 1 }, undefined, catalogue)).toEqual(BARE);
    expect(gearSeen({ sword: "oak-bow", helmet: "mage-hat" }, catalogue)).toEqual({ sword: "oak-bow", helmet: "mage-hat", body: null });
  });
});

test("buying from 10 coins asks first: all the gear and 50 potions for 10 coins, not a 5-pack for 1 coin (Daniel, 4 Dec)", () => {
  expect(needsConfirm(1)).toBe(false);
  expect(needsConfirm(9)).toBe(false);
  expect(needsConfirm(10)).toBe(true);
  expect(Object.values(GEAR).filter((g) => g.price > 0).every((g) => needsConfirm(g.price))).toBe(true);
});

describe("class weapons are sold to their own class only (Daniel, 7 Dec)", () => {
  test("a class weapon is locked to everyone but its class, a beginner included", () => {
    expect(classLockOf("apprentice-bow", "archer")).toBeNull();
    expect(classLockOf("apprentice-bow", "mage")).toBe("archer");
    expect(classLockOf("apprentice-bow", undefined)).toBe("archer");
    expect(classLockOf("archmage-staff", "rogue")).toBe("mage");
    expect(classLockOf("shadow-dagger", "rogue")).toBeNull();
  });

  test("gear with no class is never locked", () => {
    for (const id of ["starter-sword", "steel-sword", "runed-helmet", "runed-plate"] as const) {
      expect(classLockOf(id, undefined)).toBeNull();
      expect(classLockOf(id, "warrior")).toBeNull();
    }
  });

  test("every class weapon names its class in the plural", () => {
    expect(classOnlyLabel("archer")).toBe("Archers only");
    expect(classOnlyLabel("mage")).toBe("Mages only");
    expect(classOnlyLabel("rogue")).toBe("Rogues only");
    expect(classOnlyLabel("warrior")).toBe("Warriors only");
    expect(GEAR_IDS.filter((id) => classLockOf(id, undefined) !== null)).toHaveLength(12);
  });
});

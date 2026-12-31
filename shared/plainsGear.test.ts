import { describe, expect, test } from "vitest";
import { BARE, canEquip, classLockOf, classOnlyLabel, compareToWorn, defenceOf, equippedFor, GEAR, GEAR_DROP_CHANCE, GEAR_IDS, gearDropAt, gearDropsAt, gearOfSlot, gearSeen, hitTaken, isGearId, needsConfirm, ownedCount, sellPrice, statOf, swordDamage, damageScale, hitGrowth, weaponKindOf, type GearCatalogue, type GearId, type GearSpec } from "./plainsGear";
import { isMiniKind, isBossKind, MAX_LEVEL, MONSTERS, type MonsterKind } from "./plains";

/** The shops' gear: all but what only a boss gives (the Crystal helmet). */
const sold = (id: GearId) => (GEAR[id] as GearSpec).unsold !== true;
const soldOfSlot = (slot: "helmet" | "body") => gearOfSlot(slot).filter(sold);

describe("Wilfred's catalogue", () => {
  test("armour above Steel goes on to Lv. 70: Mithril at Lv. 15, Gilded at 20, Runed at 30, Obsidian at 40, Dragonscale at 50, Sunforged at 60 (the Sand Wyrm's), Railsteel at 70 (The Metro's plan), each tier tougher (Daniel, 5 Dec; 8 Dec, Q9; 15 Dec)", () => {
    for (const slot of ["helmet", "body"] as const) {
      const line: GearSpec[] = soldOfSlot(slot).map((id) => GEAR[id]);
      expect(line.at(-1)?.level).toBe(70);
      for (let i = 1; i < line.length; i++) {
        expect(line[i].level).toBeGreaterThan(line[i - 1].level);
        expect(line[i].price).toBeGreaterThan(line[i - 1].price);
        expect(line[i].defence ?? 0).toBeGreaterThan(line[i - 1].defence ?? 0);
        expect(line[i].tier).toBeGreaterThanOrEqual(line[i - 1].tier);
      }
    }
    expect(defenceOf({ helmet: "runed-helmet", body: "runed-plate" })).toBe(24);
    expect(defenceOf({ helmet: "obsidian-helmet", body: "obsidian-plate" })).toBe(29);
    expect(defenceOf({ helmet: "dragonscale-helmet", body: "dragonscale-plate" })).toBe(34);
    expect(defenceOf({ helmet: "sunforged-helmet", body: "sunforged-plate" })).toBe(41);
  });

  test("a full set cuts 30% to 45% off the touch of a monster at its level, at every tier, bosses aside (Daniel, 8 Dec)", () => {
    const monsters = Object.entries(MONSTERS).filter(([kind]) => !isBossKind(kind as MonsterKind) && !isMiniKind(kind as MonsterKind)).map(([, spec]) => spec);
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
    const helmets = soldOfSlot("helmet");
    const bodies = soldOfSlot("body");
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
      [40, 270],
      [40, 270],
      [40, 270],
      [40, 270],
      [50, 400],
      [50, 400],
      [50, 400],
      [50, 400],
      [60, 600],
      [60, 600],
      [60, 600],
      [60, 600],
      [70, 900],
      [70, 900],
      [70, 900],
      [70, 900],
    ]);
    expect(soldOfSlot("helmet").map((id) => [GEAR[id].level, GEAR[id].price])).toEqual([[1, 10], [3, 15], [6, 25], [9, 35], [15, 50], [20, 70], [30, 100], [40, 140], [50, 200], [60, 280], [70, 390]]);
    expect(soldOfSlot("body").map((id) => [GEAR[id].level, GEAR[id].price])).toEqual([[1, 15], [3, 20], [6, 30], [9, 45], [15, 65], [20, 90], [30, 130], [40, 180], [50, 260], [60, 370], [70, 520]]);
    expect(GEAR_IDS).toHaveLength(58);
  });

  test("the Crystal helmet, the Crystal Spider's own prize: Defence 20 at Lv. 65, a tier above Sunforged; no shop sells it and nothing else drops it; it sells for what a Sunforged helmet does (docs/plains/plans/caverns.md, \"Picked\", 7)", () => {
    const helmet: GearSpec = GEAR["crystal-helmet"];
    expect(helmet).toMatchObject({ slot: "helmet", level: 65, defence: 20, tier: 10, unsold: true });
    expect(helmet.defence).toBeGreaterThan(GEAR["sunforged-helmet"].defence);
    expect(sellPrice("crystal-helmet")).toBe(sellPrice("sunforged-helmet"));
    expect(GEAR_IDS.filter((id) => !sold(id))).toEqual(["crystal-helmet", "idol-mask", "lamplighters-coat", "engineers-plate"]);
    for (let level = 1; level <= MAX_LEVEL + 5; level++) for (const job of [undefined, "warrior", "archer", "rogue", "mage"] as const) expect(gearDropsAt(level, job), `Lv. ${level} ${job}`).not.toContain("crystal-helmet");
  });

  test("each class has a weapon at Lv. 10, 20, 30, 40, 50, 60 and 70, in that order", () => {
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
      ["storm-bow", 40, 270],
      ["nightfang-dagger", 40, 270],
      ["warlord-greatsword", 40, 270],
      ["elder-staff", 40, 270],
      ["dragonbone-bow", 50, 400],
      ["dragonfang-dagger", 50, 400],
      ["dragonslayer-greatsword", 50, 400],
      ["dragonheart-staff", 50, 400],
      ["sunstrike-bow", 60, 600],
      ["sunfang-dagger", 60, 600],
      ["sunforged-greatsword", 60, 600],
      ["sunfire-staff", 60, 600],
      ["railsteel-bow", 70, 900],
      ["railsteel-dagger", 70, 900],
      ["railsteel-greatsword", 70, 900],
      ["railsteel-staff", 70, 900],
    ]);
    expect(statOf("hunter-bow")).toBe("Damage 30-37");
    expect(statOf("archmage-staff")).toBe("Damage 39-47");
    expect(canEquip("ranger-bow", 30, "archer")).toBe(true);
    expect(canEquip("ranger-bow", 30, "mage")).toBe(false);
    expect(canEquip("sage-staff", 15, "mage")).toBe(false);
    expect(statOf("elder-staff")).toBe("Damage 51-60");
    expect(statOf("dragonslayer-greatsword")).toBe("Damage 66-76");
    expect(statOf("sunforged-greatsword")).toBe("Damage 84-95");
    expect(canEquip("sunfire-staff", 59, "mage")).toBe(false);
    expect(canEquip("sunfire-staff", 60, "mage")).toBe(true);
    expect(canEquip("sunfire-staff", 60, "rogue")).toBe(false);
    expect(canEquip("warlord-greatsword", 39, "warrior")).toBe(false);
    expect(canEquip("warlord-greatsword", 40, "warrior")).toBe(true);
    expect(canEquip("dragonfang-dagger", 50, "archer")).toBe(false);
    expect(statOf("obsidian-plate")).toBe("Defence 16");
  });

  test("from Lv. 20 each class weapon hits 10% harder than the one before it in the same hands, all four classes alike, its range a smaller share of it (Daniel, 23 Dec 2026: \"the weapons should scale more with level\"; 31 Dec: \"not 15% increase but 10% increase\")", () => {
    const tiers = (["apprentice-greatsword", "knight-greatsword", "champion-greatsword", "warlord-greatsword", "dragonslayer-greatsword", "sunforged-greatsword", "railsteel-greatsword"] as const).map((id) => ({ id, level: GEAR[id].level, ...GEAR[id].damage }));
    const hit = (level: number, id: GearId) => swordDamage(level, id).min + swordDamage(level, id).max;
    const share = ({ min, max }: { min: number; max: number }) => (max - min) / (min + max);
    for (const [n, tier] of tiers.entries()) {
      expect(new Set(GEAR_IDS.filter((id) => "job" in GEAR[id] && GEAR[id].level === tier.level).map(statOf)).size).toBe(1);
      if (n === 0) continue;
      const gain = hit(tier.level, tier.id) / hit(tier.level, tiers[n - 1].id);
      expect(gain, tier.id).toBeGreaterThan(1.095);
      expect(gain, tier.id).toBeLessThan(1.105);
      expect(share(tier), tier.id).toBeLessThan(share(tiers[n - 1]));
    }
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
  // The 17 Dec curve's numbers at three levels, worked out by hand: (min + 2 x 19) x 1.05^19 and so on.
  const SWORDS_AT = { knight: { min: 172, max: 190 }, dragonslayer: { min: 1791, max: 1900 }, railsteel: { min: 9394, max: 9838 } };
  test("a sword's damage gains 2 a level, and 5% more a level from Lv. 1 on top (Daniel, 17 Dec 2026: docs/plains/plans/skills-layer3.md, round 3 Q1)", () => {
    expect(swordDamage(1)).toEqual({ min: 6, max: 9 });
    expect(damageScale(1)).toBe(1);
    expect(damageScale(2)).toBeCloseTo(1.05, 10);
    expect(damageScale(50)).toBeCloseTo(1.05 ** 49, 10);
    expect(swordDamage(3, "bronze-sword")).toEqual({ min: Math.round(13 * 1.05 ** 2), max: Math.round(16 * 1.05 ** 2) });
    expect(swordDamage(20, "knight-greatsword")).toEqual(SWORDS_AT.knight);
    expect(swordDamage(50, "dragonslayer-greatsword")).toEqual(SWORDS_AT.dragonslayer);
    expect(swordDamage(75, "railsteel-greatsword")).toEqual(SWORDS_AT.railsteel);
  });

  test("`hitGrowth`, what the 17 Dec curve did to a hit and so to monster HP, is 1 at Lv. 1 and about 3.5 at Lv. 75", () => {
    expect(hitGrowth(1)).toBe(1);
    expect(hitGrowth(20)).toBeGreaterThan(3);
    expect(hitGrowth(75)).toBeGreaterThan(3.4);
    expect(hitGrowth(75)).toBeLessThan(3.6);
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
    expect(GEAR_IDS).toHaveLength(58);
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
    expect(GEAR_IDS.filter((id) => classLockOf(id, undefined) !== null)).toHaveLength(28);
  });
});

describe("gear a monster drops", () => {
  test("one kill in 200 drops a piece", () => {
    expect(GEAR_DROP_CHANCE).toBe(1 / 200);
  });

  test("the piece's level is within 3 of the monster's", () => {
    expect(gearDropsAt(1, undefined).sort()).toEqual(["bronze-helmet", "bronze-mail", "bronze-sword", "leather-cap", "padded-tunic"].sort());
    expect(gearDropsAt(12, "warrior").sort()).toEqual(["apprentice-greatsword", "mithril-helmet", "mithril-plate", "steel-helmet", "steel-plate"].sort());
    for (let level = 1; level <= 20; level++) for (const id of gearDropsAt(level, "mage")) expect(Math.abs(GEAR[id].level - level)).toBeLessThanOrEqual(3);
  });

  test("with nothing within 3 levels, the nearest level drops", () => {
    expect(gearDropsAt(24, "archer").sort()).toEqual(["gilded-helmet", "gilded-plate", "hunter-bow"].sort());
    expect(gearDropsAt(40, undefined).sort()).toEqual(["obsidian-helmet", "obsidian-plate"].sort());
  });

  test("a stone golem (Lv. 34) still drops Lv. 30 gear; Lv. 40 gear drops from Lv. 35 to 45, Lv. 50 gear from Lv. 45 to 56, Lv. 60 gear from Lv. 55 to 65, Lv. 70 gear from Lv. 65", () => {
    expect(gearDropsAt(34, "warrior").sort()).toEqual(["champion-greatsword", "runed-helmet", "runed-plate"].sort());
    expect(gearDropsAt(35, "mage").sort()).toEqual(["archmage-staff", "elder-staff", "obsidian-helmet", "obsidian-plate", "runed-helmet", "runed-plate"].sort());
    expect(gearDropsAt(36, "mage").sort()).toEqual(["elder-staff", "obsidian-helmet", "obsidian-plate"].sort());
    expect(gearDropsAt(45, "warrior").sort()).toEqual(["dragonscale-helmet", "dragonscale-plate", "dragonslayer-greatsword", "obsidian-helmet", "obsidian-plate", "warlord-greatsword"].sort());
    expect(gearDropsAt(37, "archer").sort()).toEqual(["obsidian-helmet", "obsidian-plate", "storm-bow"].sort());
    expect(gearDropsAt(46, "rogue").sort()).toEqual(["dragonfang-dagger", "dragonscale-helmet", "dragonscale-plate"].sort());
    expect(gearDropsAt(50, undefined).sort()).toEqual(["dragonscale-helmet", "dragonscale-plate"].sort());
    expect(gearDropsAt(54, "mage").sort()).toEqual(["dragonheart-staff", "dragonscale-helmet", "dragonscale-plate"].sort());
    expect(gearDropsAt(55, "archer").sort()).toEqual(["dragonbone-bow", "dragonscale-helmet", "dragonscale-plate", "sunforged-helmet", "sunforged-plate", "sunstrike-bow"].sort());
    expect(gearDropsAt(57, "warrior").sort()).toEqual(["sunforged-greatsword", "sunforged-helmet", "sunforged-plate"].sort());
    expect(gearDropsAt(64, "rogue").sort()).toEqual(["sunfang-dagger", "sunforged-helmet", "sunforged-plate"].sort());
    expect(gearDropsAt(65, "rogue").sort()).toEqual(["railsteel-dagger", "railsteel-helmet", "railsteel-plate", "sunfang-dagger", "sunforged-helmet", "sunforged-plate"].sort());
    expect(gearDropsAt(75, "warrior").sort()).toEqual(["railsteel-greatsword", "railsteel-helmet", "railsteel-plate"].sort());
  });

  test("weapons are only the killer's class, a beginner's only the beginner swords, and the Starter sword never drops", () => {
    const weapons = (job: Parameters<typeof gearDropsAt>[1]) => [...new Set(Array.from({ length: MAX_LEVEL }, (_, i) => gearDropsAt(i + 1, job)).flat())].filter((id) => GEAR[id].slot === "sword").sort();
    expect(weapons(undefined)).toEqual(["bronze-sword", "iron-sword", "steel-sword"]);
    expect(weapons("rogue")).toEqual(["apprentice-dagger", "dragonfang-dagger", "nightfang-dagger", "phantom-dagger", "railsteel-dagger", "shadow-dagger", "sunfang-dagger"]);
    expect(weapons("archer")).toEqual(["apprentice-bow", "dragonbone-bow", "hunter-bow", "railsteel-bow", "ranger-bow", "storm-bow", "sunstrike-bow"]);
  });

  test("the roll picks evenly across the window", () => {
    const drops = gearDropsAt(9, undefined);
    expect(gearDropAt(9, undefined, 0)).toBe(drops[0]);
    expect(gearDropAt(9, undefined, 0.999999)).toBe(drops.at(-1));
    expect(new Set(Array.from({ length: drops.length }, (_, i) => gearDropAt(9, undefined, (i + 0.5) / drops.length)))).toEqual(new Set(drops));
  });
});

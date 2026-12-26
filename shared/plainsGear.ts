import { JOBS, type Job, type WeaponKind } from "./plainsJobs";

export type GearSlot = "sword" | "helmet" | "body";
export const GEAR_SLOTS: readonly GearSlot[] = ["sword", "helmet", "body"];

type Range = { min: number; max: number };
/**
 * `unsold`: no shop sells it and no monster drops it at random; one boss gives it (the Crystal helmet, the Crystal
 * Spider's own prize; the Engineer's plate, the Runaway Engine's). It still sells back, for `price` halved, as anything does.
 */
export type GearSpec = { slot: GearSlot; name: string; level: number; price: number; tier: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12; damage?: Range; defence?: number; job?: Job; unsold?: true };
export type GearCatalogue = Readonly<Record<string, GearSpec>>;

export const GEAR = {
  "starter-sword": { slot: "sword", name: "Starter sword", level: 1, price: 0, tier: 0, damage: { min: 6, max: 9 } },
  "bronze-sword": { slot: "sword", name: "Bronze sword", level: 3, price: 20, tier: 1, damage: { min: 9, max: 12 } },
  "iron-sword": { slot: "sword", name: "Iron sword", level: 6, price: 40, tier: 2, damage: { min: 13, max: 17 } },
  "steel-sword": { slot: "sword", name: "Steel sword", level: 9, price: 60, tier: 3, damage: { min: 18, max: 23 } },
  "apprentice-bow": { slot: "sword", name: "Apprentice bow", level: 10, price: 80, tier: 3, damage: { min: 24, max: 30 }, job: "archer" },
  "apprentice-dagger": { slot: "sword", name: "Apprentice dagger", level: 10, price: 80, tier: 3, damage: { min: 24, max: 30 }, job: "rogue" },
  "apprentice-greatsword": { slot: "sword", name: "Apprentice greatsword", level: 10, price: 80, tier: 3, damage: { min: 24, max: 30 }, job: "warrior" },
  "apprentice-staff": { slot: "sword", name: "Apprentice staff", level: 10, price: 80, tier: 3, damage: { min: 24, max: 30 }, job: "mage" },
  // From Lv. 20 each tier's average hit is 16% above the same player's with the tier before (Daniel, 23 Dec 2026: "the
  // weapons should scale more with level"; 24 Dec: "make the weapons scale 16%"): middle = 1.16 x the last + 0.32 x (level - 1).
  "hunter-bow": { slot: "sword", name: "Hunter bow", level: 20, price: 120, tier: 3, damage: { min: 34, max: 41 }, job: "archer" },
  "shadow-dagger": { slot: "sword", name: "Shadow dagger", level: 20, price: 120, tier: 3, damage: { min: 34, max: 41 }, job: "rogue" },
  "knight-greatsword": { slot: "sword", name: "Knight greatsword", level: 20, price: 120, tier: 3, damage: { min: 34, max: 41 }, job: "warrior" },
  "sage-staff": { slot: "sword", name: "Sage staff", level: 20, price: 120, tier: 3, damage: { min: 34, max: 41 }, job: "mage" },
  "ranger-bow": { slot: "sword", name: "Ranger bow", level: 30, price: 180, tier: 3, damage: { min: 48, max: 57 }, job: "archer" },
  "phantom-dagger": { slot: "sword", name: "Phantom dagger", level: 30, price: 180, tier: 3, damage: { min: 48, max: 57 }, job: "rogue" },
  "champion-greatsword": { slot: "sword", name: "Champion greatsword", level: 30, price: 180, tier: 3, damage: { min: 48, max: 57 }, job: "warrior" },
  "archmage-staff": { slot: "sword", name: "Archmage staff", level: 30, price: 180, tier: 3, damage: { min: 48, max: 57 }, job: "mage" },
  "storm-bow": { slot: "sword", name: "Storm bow", level: 40, price: 270, tier: 3, damage: { min: 68, max: 79 }, job: "archer" },
  "nightfang-dagger": { slot: "sword", name: "Nightfang dagger", level: 40, price: 270, tier: 3, damage: { min: 68, max: 79 }, job: "rogue" },
  "warlord-greatsword": { slot: "sword", name: "Warlord greatsword", level: 40, price: 270, tier: 3, damage: { min: 68, max: 79 }, job: "warrior" },
  "elder-staff": { slot: "sword", name: "Elder staff", level: 40, price: 270, tier: 3, damage: { min: 68, max: 79 }, job: "mage" },
  "dragonbone-bow": { slot: "sword", name: "Dragonbone bow", level: 50, price: 400, tier: 3, damage: { min: 94, max: 108 }, job: "archer" },
  "dragonfang-dagger": { slot: "sword", name: "Dragonfang dagger", level: 50, price: 400, tier: 3, damage: { min: 94, max: 108 }, job: "rogue" },
  "dragonslayer-greatsword": { slot: "sword", name: "Dragonslayer greatsword", level: 50, price: 400, tier: 3, damage: { min: 94, max: 108 }, job: "warrior" },
  "dragonheart-staff": { slot: "sword", name: "Dragonheart staff", level: 50, price: 400, tier: 3, damage: { min: 94, max: 108 }, job: "mage" },
  "sunstrike-bow": { slot: "sword", name: "Sunstrike bow", level: 60, price: 600, tier: 3, damage: { min: 128, max: 144 }, job: "archer" },
  "sunfang-dagger": { slot: "sword", name: "Sunfang dagger", level: 60, price: 600, tier: 3, damage: { min: 128, max: 144 }, job: "rogue" },
  "sunforged-greatsword": { slot: "sword", name: "Sunforged greatsword", level: 60, price: 600, tier: 3, damage: { min: 128, max: 144 }, job: "warrior" },
  "sunfire-staff": { slot: "sword", name: "Sunfire staff", level: 60, price: 600, tier: 3, damage: { min: 128, max: 144 }, job: "mage" },
  // The Lv. 70 weapons for The Metro (docs/plains/plans/metro.md, "What you win").
  "railsteel-bow": { slot: "sword", name: "Railsteel bow", level: 70, price: 900, tier: 3, damage: { min: 170, max: 190 }, job: "archer" },
  "railsteel-dagger": { slot: "sword", name: "Railsteel dagger", level: 70, price: 900, tier: 3, damage: { min: 170, max: 190 }, job: "rogue" },
  "railsteel-greatsword": { slot: "sword", name: "Railsteel greatsword", level: 70, price: 900, tier: 3, damage: { min: 170, max: 190 }, job: "warrior" },
  "railsteel-staff": { slot: "sword", name: "Railsteel staff", level: 70, price: 900, tier: 3, damage: { min: 170, max: 190 }, job: "mage" },
  "leather-cap": { slot: "helmet", name: "Leather cap", level: 1, price: 10, tier: 0, defence: 1 },
  "bronze-helmet": { slot: "helmet", name: "Bronze helmet", level: 3, price: 15, tier: 1, defence: 2 },
  "iron-helmet": { slot: "helmet", name: "Iron helmet", level: 6, price: 25, tier: 2, defence: 3 },
  "steel-helmet": { slot: "helmet", name: "Steel helmet", level: 9, price: 35, tier: 3, defence: 5 },
  "mithril-helmet": { slot: "helmet", name: "Mithril helmet", level: 15, price: 50, tier: 4, defence: 7 },
  "gilded-helmet": { slot: "helmet", name: "Gilded helmet", level: 20, price: 70, tier: 5, defence: 9 },
  "runed-helmet": { slot: "helmet", name: "Runed helmet", level: 30, price: 100, tier: 6, defence: 11 },
  "obsidian-helmet": { slot: "helmet", name: "Obsidian helmet", level: 40, price: 140, tier: 7, defence: 13 },
  "dragonscale-helmet": { slot: "helmet", name: "Dragonscale helmet", level: 50, price: 200, tier: 8, defence: 15 },
  "sunforged-helmet": { slot: "helmet", name: "Sunforged helmet", level: 60, price: 280, tier: 9, defence: 18 },
  // The Crystal Spider's own prize (docs/plains/plans/caverns.md, "Picked", 7): it sells for what a Sunforged helmet
  // does, and worn in The Caverns your own light reaches further (CAVE_REACH.helmet).
  "crystal-helmet": { slot: "helmet", name: "Crystal helmet", level: 65, price: 280, tier: 10, defence: 20, unsold: true },
  "railsteel-helmet": { slot: "helmet", name: "Railsteel helmet", level: 70, price: 390, tier: 11, defence: 21 },
  "idol-mask": { slot: "helmet", name: "Many-Handed Mask", level: 30, price: 100, tier: 6, defence: 11, unsold: true },
  "padded-tunic": { slot: "body", name: "Padded tunic", level: 1, price: 15, tier: 0, defence: 2 },
  "bronze-mail": { slot: "body", name: "Bronze mail", level: 3, price: 20, tier: 1, defence: 3 },
  "iron-mail": { slot: "body", name: "Iron mail", level: 6, price: 30, tier: 2, defence: 5 },
  "steel-plate": { slot: "body", name: "Steel plate", level: 9, price: 45, tier: 3, defence: 6 },
  "mithril-plate": { slot: "body", name: "Mithril plate", level: 15, price: 65, tier: 4, defence: 9 },
  "gilded-plate": { slot: "body", name: "Gilded plate", level: 20, price: 90, tier: 5, defence: 11 },
  "runed-plate": { slot: "body", name: "Runed plate", level: 30, price: 130, tier: 6, defence: 13 },
  "obsidian-plate": { slot: "body", name: "Obsidian plate", level: 40, price: 180, tier: 7, defence: 16 },
  "dragonscale-plate": { slot: "body", name: "Dragonscale plate", level: 50, price: 260, tier: 8, defence: 19 },
  "sunforged-plate": { slot: "body", name: "Sunforged plate", level: 60, price: 370, tier: 9, defence: 23 },
  "railsteel-plate": { slot: "body", name: "Railsteel plate", level: 70, price: 520, tier: 11, defence: 27 },
  "lamplighters-coat": { slot: "body", name: "Lamplighter's Coat", level: 50, price: 260, tier: 8, defence: 19, unsold: true },
  // The Runaway Engine's own prize (docs/plains/plans/metro.md, "What you win"): a little better than Railsteel plate,
  // never sold; it sells back for what Railsteel plate does, and has a look of its own (tier 12, soot-black iron).
  "engineers-plate": { slot: "body", name: "Engineer's plate", level: 75, price: 520, tier: 12, defence: 29, unsold: true },
} as const satisfies Record<string, GearSpec>;

export type GearId = keyof typeof GEAR;
export const GEAR_IDS = Object.keys(GEAR) as GearId[];
export const isGearId = (id: unknown): id is GearId => typeof id === "string" && Object.hasOwn(GEAR, id);
export const STARTER_SWORD = "starter-sword" satisfies GearId;
const CLASS_WEAPONS: Record<Job, GearId> = {
  archer: "apprentice-bow",
  rogue: "apprentice-dagger",
  warrior: "apprentice-greatsword",
  mage: "apprentice-staff",
};
export const classWeaponOf = (job: Job): GearId => CLASS_WEAPONS[job];
/** A class's weapon of a level (the Lv. 20 and Lv. 30 ones a boss drops), if it has one. */
export const classWeaponAt = (level: number, job: Job): GearId | undefined => GEAR_IDS.find((id) => (GEAR[id] as GearSpec).job === job && GEAR[id].level === level);

export const gearOfSlot = (slot: GearSlot) => GEAR_IDS.filter((id) => GEAR[id].slot === slot);

export type Equipped = { sword: GearId; helmet: GearId | null; body: GearId | null };
export const BARE: Equipped = { sword: STARTER_SWORD, helmet: null, body: null };

export const sellPrice = (id: GearId) => Math.floor(GEAR[id].price / 2);

/**
 * Buying anything from 10 coins asks first (Daniel, 4 Dec: "for buying sword,
 * and any bigger item, confirmation dialog before buying"): every sword, helmet
 * and piece of armour (the cheapest is 10), and 50 potions for 10 coins, but not
 * a single 5-pack for 1 coin.
 */
const CONFIRM_FROM_COINS = 10;
export const needsConfirm = (price: number) => price >= CONFIRM_FROM_COINS;
const specIn = (catalogue: GearCatalogue, id: unknown): GearSpec | undefined =>
  typeof id === "string" && Object.hasOwn(catalogue, id) ? catalogue[id] : undefined;

export const canEquip = (id: string, level: number, job?: Job, catalogue: GearCatalogue = GEAR) => {
  const spec = specIn(catalogue, id);
  return spec !== undefined && level >= spec.level && (spec.job === undefined || spec.job === job);
};

export const classLockOf = (id: GearId, job: Job | undefined): Job | null => {
  const wanted = (GEAR[id] as GearSpec).job;
  return wanted !== undefined && wanted !== job ? wanted : null;
};

export const classOnlyLabel = (job: Job) => `${JOBS[job].name}s only`;

export const ownedCount = (owned: Partial<Record<string, number>>, id: GearId) => (id === STARTER_SWORD ? Math.max(1, owned[id] ?? 0) : (owned[id] ?? 0));

const pick = (slot: GearSlot, id: unknown, level: number, owned?: Partial<Record<string, number>>, job?: Job, catalogue: GearCatalogue = GEAR): GearId | null => {
  const spec = specIn(catalogue, id);
  if (!spec || spec.slot !== slot || !canEquip(id as string, level, job, catalogue)) return null;
  if (owned && ownedCount(owned, id as GearId) < 1) return null;
  return id as GearId;
};

export const equippedFor = (
  raw: unknown,
  level: number,
  owned?: Partial<Record<string, number>>,
  job?: Job,
  catalogue: GearCatalogue = GEAR,
): Equipped => {
  const worn = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  return {
    sword: pick("sword", worn.sword, level, owned, job, catalogue) ?? STARTER_SWORD,
    helmet: pick("helmet", worn.helmet, level, owned, job, catalogue),
    body: pick("body", worn.body, level, owned, job, catalogue),
  };
};

const specOf = (id: GearId): GearSpec => GEAR[id];

export const weaponKindOf = (id: unknown, catalogue: GearCatalogue = GEAR): WeaponKind | "sword" => {
  const job = specIn(catalogue, id)?.job;
  return job ? JOBS[job].weapon : "sword";
};

const knownInSlot = (slot: GearSlot, id: unknown, catalogue: GearCatalogue): GearId | null => {
  const spec = specIn(catalogue, id);
  return spec && spec.slot === slot ? (id as GearId) : null;
};

export const gearSeen = (raw: unknown, catalogue: GearCatalogue = GEAR): Equipped => {
  const worn = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  return {
    sword: knownInSlot("sword", worn.sword, catalogue) ?? STARTER_SWORD,
    helmet: knownInSlot("helmet", worn.helmet, catalogue),
    body: knownInSlot("body", worn.body, catalogue),
  };
};

/**
 * A hit is (weapon + 2 a level) x 1.05 a level from Lv. 1 (Daniel, 17 Dec 2026, docs/plains/plans/skills-layer3.md,
 * round 3 Q1: "n=2"), about 12,100 at Lv. 75 with the weapon of that level. Until then it was (weapon + 1 a level) x 1.05
 * a level from Lv. 20 (`hitBefore`). Monster HP grew with that curve (`hitGrowth`); the stronger weapons of 23 Dec
 * 2026 came on top, so a monster of your level falls sooner from Lv. 20; `shared/plainsDamageCurve.test.ts` holds it.
 */
const DAMAGE_GROWTH = 1.05;
const DAMAGE_A_LEVEL = 2;
export const damageScale = (level: number) => DAMAGE_GROWTH ** Math.max(0, Math.floor(level) - 1);
const grown = (base: number, level: number) => Math.round((base + DAMAGE_A_LEVEL * (Math.floor(level) - 1)) * damageScale(level));

export const swordDamage = (level: number, sword: GearId = STARTER_SWORD) => {
  const { min, max } = specOf(sword).damage ?? GEAR[STARTER_SWORD].damage;
  return { min: grown(min, level), max: grown(max, level) };
};

/** The curve before 17 Dec 2026, rounded as `swordDamage` rounded it: +1 a level, and 5% a level from Lv. 20. Only `hitGrowth` reads it. */
const HIT_BEFORE_GROWS_FROM = 20;
const hitBefore = (base: number, level: number) => Math.round((base + (Math.floor(level) - 1)) * DAMAGE_GROWTH ** Math.max(0, Math.floor(level) - HIT_BEFORE_GROWS_FROM));

/**
 * The shop's best weapon from each level, as it was until 23 Dec 2026. Monster HP is read from these and not from `GEAR`,
 * so stronger weapons don't raise it (Daniel, 23 Dec 2026: "let monster stay the same"); they lower EXP (`killExpShare`).
 * A new weapon tier needs a row here.
 */
export const WEAPONS_BEFORE: readonly (Range & { from: number })[] = [
  { from: 1, min: 6, max: 9 },
  { from: 3, min: 9, max: 12 },
  { from: 6, min: 13, max: 17 },
  { from: 9, min: 18, max: 23 },
  { from: 10, min: 24, max: 30 },
  { from: 20, min: 33, max: 40 },
  { from: 30, min: 44, max: 52 },
  { from: 40, min: 57, max: 66 },
  { from: 50, min: 72, max: 82 },
  { from: 60, min: 89, max: 100 },
  { from: 70, min: 108, max: 120 },
];
/**
 * How much harder a hit of `level` landed with the 17 Dec curve than before it, with that level's weapon in `WEAPONS_BEFORE`:
 * monster HP grew by it (round 2 Q4), and stays there.
 */
const weaponBefore = (level: number) => WEAPONS_BEFORE.findLast(({ from }) => from <= level) ?? WEAPONS_BEFORE[0];
export const hitGrowth = (level: number) => {
  const { min, max } = weaponBefore(level);
  return (grown(min, level) + grown(max, level)) / (hitBefore(min, level) + hitBefore(max, level));
};
/** How much of what a hit gained comes off EXP: about 30 hours alone from Lv. 20 to 75, as before (`killExpShare`). */
const EXP_CUT_SHARE = 0.35;
/**
 * The share of its EXP a monster of `level` still gives. Stronger weapons shorten its fight by the level's hit before
 * 23 Dec 2026 over its hit now; EXP drops by `EXP_CUT_SHARE` of that (Daniel, 23 Dec 2026: "make the monsters in the
 * higher level give less exp scale based on how fast they are killed"; 24 Dec: "let the exp not reduce as much so that it
 * is still 30ish hours"). 1 below Lv. 20. It goes by the monster's level, not the player's.
 */
export const killExpShare = (level: number) => {
  const before = weaponBefore(level);
  const hits = GEAR_IDS.filter((id) => GEAR[id].slot === "sword" && GEAR[id].level <= level).map((id) => swordDamage(level, id));
  const fight = (grown(before.min, level) + grown(before.max, level)) / Math.max(...hits.map(({ min, max }) => min + max));
  return 1 - EXP_CUT_SHARE * (1 - fight);
};

const defenceOfPiece = (id: GearId | null) => (id === null ? 0 : (specOf(id).defence ?? 0));
export const defenceOf = (worn: Pick<Equipped, "helmet" | "body">) => defenceOfPiece(worn.helmet) + defenceOfPiece(worn.body);

export const hitTaken = (roll: number, multiplier: number, defence: number) => Math.max(1, Math.round(roll * multiplier) - defence);

export const statOf = (id: GearId) => {
  const spec = specOf(id);
  return spec.damage ? `Damage ${spec.damage.min}-${spec.damage.max}` : `Defence ${spec.defence ?? 0}`;
};

const strength = (id: GearId | null) => {
  if (id === null) return 0;
  const spec = specOf(id);
  return spec.damage ? (spec.damage.min + spec.damage.max) / 2 : (spec.defence ?? 0);
};

export const compareToWorn = (id: GearId, worn: Equipped): "up" | "down" | "same" => {
  const diff = strength(id) - strength(worn[GEAR[id].slot]);
  return diff > 0 ? "up" : diff < 0 ? "down" : "same";
};

export const GEAR_DROP_CHANCE = 1 / 200;
const GEAR_DROP_WINDOW = 3;

const droppable = (id: GearId, job: Job | undefined) => {
  const spec: GearSpec = GEAR[id];
  if (spec.price === 0 || spec.unsold) return false;
  return spec.slot !== "sword" || spec.job === job;
};

export const gearDropsAt = (monsterLevel: number, job: Job | undefined): GearId[] => {
  const pool = GEAR_IDS.filter((id) => droppable(id, job));
  const gap = (id: GearId) => Math.abs(GEAR[id].level - monsterLevel);
  const nearest = Math.min(...pool.map(gap));
  const reach = Math.max(GEAR_DROP_WINDOW, nearest);
  return pool.filter((id) => gap(id) <= reach);
};

export const gearDropAt = (monsterLevel: number, job: Job | undefined, roll: number): GearId => {
  const drops = gearDropsAt(monsterLevel, job);
  return drops[Math.min(drops.length - 1, Math.floor(roll * drops.length))];
};

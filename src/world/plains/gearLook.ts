import { GEAR, GEAR_IDS, weaponKindOf, type Equipped, type GearId, type GearSpec } from "../../../shared/plainsGear";
import type { WeaponKind } from "../../../shared/plainsJobs";
import { customColour, type Look } from "../../../shared/world";
import { plains as colours } from "../palette";


/**
 * How a weapon is drawn, in hand and as a thumbnail: its kind's shape, then its own colours, a size, a gem on the
 * guard (the staff's orb), and a glow at the top tier. Looks only: the room and Convex never read it.
 */
export type WeaponLook = { kind: WeaponKind | "sword"; main: string; guard: string; gem: string | null; glow: string | null; size: number };

/** A sword grows a little with its tier; a class weapon by its place in its class's list (Lv. 10, 20, … 70). */
const SWORD_SIZES = [0.92, 1, 1.06, 1.12] as const;
const CLASS_SIZES = [1, 1.1, 1.2, 1.25, 1.3, 1.35, 1.4] as const;

/** 0 for a class's first weapon, 1 for its next, …, by level. */
const specOf = (id: GearId): GearSpec => GEAR[id];
const rankInClass = (id: GearId) => {
  const { job, level } = specOf(id);
  if (!job) return 0;
  return GEAR_IDS.filter((other) => specOf(other).job === job && specOf(other).level < level).length;
};

const weaponLooks = new Map<GearId, WeaponLook>();

export const weaponLook = (id: GearId): WeaponLook => {
  const known = weaponLooks.get(id);
  if (known) return known;
  const look = drawnWeapon(id);
  weaponLooks.set(id, look);
  return look;
};

const drawnWeapon = (id: GearId): WeaponLook => {
  const kind = weaponKindOf(id);
  if (kind === "sword") {
    const tier = Math.min(SWORD_SIZES.length - 1, GEAR[id].tier);
    const metal = colours.blades[Math.min(colours.blades.length - 1, tier)];
    return { kind, main: metal.blade, guard: metal.guard, gem: null, glow: null, size: SWORD_SIZES[tier] };
  }
  const looks = colours.classWeapons[kind];
  const rank = Math.min(looks.length - 1, rankInClass(id));
  return { kind, ...looks[rank], size: CLASS_SIZES[Math.min(CLASS_SIZES.length - 1, rank)] };
};

export const gearColour = (id: GearId) => (id === "padded-tunic" ? colours.tunic : id === "idol-mask" ? colours.idolMask : id === "lamplighters-coat" ? colours.lampCoat : colours.tierMetal[GEAR[id].tier]);

const rgbOf = (hex: string) => parseInt(hex.slice(1), 16);

export const gearedLook = (look: Look, gear: Pick<Equipped, "body" | "helmet">): { look: Look; capColour?: string } => {
  if (!gear.body && !gear.helmet) return { look };
  const worn: Look = { ...look };
  if (gear.body) worn.shirt = customColour(rgbOf(gearColour(gear.body)));
  if (!gear.helmet) return { look: worn };
  worn.hat = 1;
  return { look: worn, capColour: gearColour(gear.helmet) };
};

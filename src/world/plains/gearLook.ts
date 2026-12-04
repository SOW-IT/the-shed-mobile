import { GEAR, type Equipped, type GearId } from "../../../shared/plainsGear";
import { customColour, type Look } from "../../../shared/world";
import { plains as colours } from "../palette";


export const bladeOf = (sword: GearId) => colours.blades[GEAR[sword].tier];

export const gearColour = (id: GearId) => (id === "padded-tunic" ? colours.tunic : colours.tierMetal[GEAR[id].tier]);

const rgbOf = (hex: string) => parseInt(hex.slice(1), 16);

export const gearedLook = (look: Look, gear: Equipped): { look: Look; capColour?: string } => {
  const worn: Look = { ...look };
  if (gear.body) worn.shirt = customColour(rgbOf(gearColour(gear.body)));
  if (!gear.helmet) return { look: worn };
  worn.hat = 1;
  return { look: worn, capColour: gearColour(gear.helmet) };
};

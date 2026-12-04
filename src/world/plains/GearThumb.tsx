import { memo } from "react";
import { View } from "react-native";
import { GEAR, type GearId } from "@shared/plainsGear";
import { garden, plains as colours, shade } from "../palette";
import { bladeOf, gearColour } from "./gearLook";

const SwordArt = ({ item, size }: { item: GearId; size: number }) => {
  const metal = bladeOf(item);
  const ink = Math.max(1, size * 0.03);
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center", transform: [{ rotate: "45deg" }] }}>
      <View style={{ width: size * 0.13, height: size * 0.58, backgroundColor: metal.blade, borderColor: garden.ink, borderWidth: ink, borderTopLeftRadius: size * 0.07, borderTopRightRadius: size * 0.07 }} />
      <View style={{ width: size * 0.38, height: size * 0.09, backgroundColor: metal.guard, borderColor: garden.ink, borderWidth: ink, borderRadius: size * 0.03 }} />
      <View style={{ width: size * 0.09, height: size * 0.18, backgroundColor: colours.grip, borderColor: garden.ink, borderWidth: ink }} />
    </View>
  );
};

const HelmetArt = ({ item, size }: { item: GearId; size: number }) => {
  const fill = gearColour(item);
  const ink = Math.max(1, size * 0.035);
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <View style={{ width: size * 0.66, height: size * 0.42, backgroundColor: fill, borderColor: garden.ink, borderWidth: ink, borderTopLeftRadius: size * 0.33, borderTopRightRadius: size * 0.33 }} />
      <View style={{ width: size * 0.8, height: size * 0.11, marginTop: -ink, backgroundColor: shade(fill, -0.18), borderColor: garden.ink, borderWidth: ink, borderRadius: size * 0.05 }} />
    </View>
  );
};

const ArmourArt = ({ item, size }: { item: GearId; size: number }) => {
  const fill = gearColour(item);
  const ink = Math.max(1, size * 0.035);
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <View style={{ width: size * 0.62, height: size * 0.66, backgroundColor: fill, borderColor: garden.ink, borderWidth: ink, borderTopLeftRadius: size * 0.2, borderTopRightRadius: size * 0.2, borderBottomLeftRadius: size * 0.08, borderBottomRightRadius: size * 0.08, alignItems: "center" }}>
        <View style={{ width: size * 0.2, height: size * 0.14, marginTop: -ink, backgroundColor: garden.ink, borderBottomLeftRadius: size * 0.1, borderBottomRightRadius: size * 0.1 }} />
        <View style={{ width: ink, flex: 1, backgroundColor: shade(fill, -0.3) }} />
      </View>
    </View>
  );
};

export const GearThumb = memo(function GearThumb({ item, size }: { item: GearId; size: number }) {
  const slot = GEAR[item].slot;
  return (
    <View pointerEvents="none" style={{ width: size, height: size }}>
      {slot === "sword" ? <SwordArt item={item} size={size} /> : slot === "helmet" ? <HelmetArt item={item} size={size} /> : <ArmourArt item={item} size={size} />}
    </View>
  );
});

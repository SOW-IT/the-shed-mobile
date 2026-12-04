import { memo } from "react";
import { View } from "react-native";
import type { PotionId } from "@shared/plainsPotions";
import { garden, plains as colours } from "../palette";

export const PotionIcon = memo(function PotionIcon({ potion, size }: { potion: PotionId; size: number }) {
  const ink = Math.max(1, size * 0.04);
  const fill = colours.potions[potion];
  return (
    <View pointerEvents="none" style={{ width: size, height: size, alignItems: "center", justifyContent: "flex-end", paddingBottom: size * 0.06 }}>
      <View style={{ width: size * 0.24, height: size * 0.14, backgroundColor: colours.cork, borderColor: garden.ink, borderWidth: ink, borderRadius: size * 0.04 }} />
      <View style={{ width: size * 0.2, height: size * 0.12, marginTop: -ink, backgroundColor: fill, borderColor: garden.ink, borderLeftWidth: ink, borderRightWidth: ink }} />
      <View style={{ width: size * 0.62, height: size * 0.56, marginTop: -ink, borderRadius: size * 0.31, backgroundColor: fill, borderColor: garden.ink, borderWidth: ink }}>
        <View style={{ position: "absolute", left: size * 0.1, top: size * 0.08, width: size * 0.12, height: size * 0.18, borderRadius: size * 0.06, backgroundColor: colours.glassShine }} />
      </View>
    </View>
  );
});

import { memo } from "react";
import { View } from "react-native";
import type { PotionId } from "@shared/plainsPotions";
import { garden, plains as colours } from "../palette";

type PotionLook = { bulbWidth: number; bulbHeight: number; band: boolean; cork: string };

const ROUND = { bulbWidth: 0.62, bulbHeight: 0.56, band: false, cork: colours.cork };

const POTION_LOOK: Record<PotionId, PotionLook> = {
  "red-potion": ROUND,
  "greater-potion": { bulbWidth: 0.56, bulbHeight: 0.66, band: false, cork: colours.cork },
  "mega-potion": { bulbWidth: 0.7, bulbHeight: 0.7, band: true, cork: colours.goldCork },
  "blue-potion": ROUND,
  elixir: { bulbWidth: 0.5, bulbHeight: 0.72, band: true, cork: colours.cork },
  "grand-elixir": { bulbWidth: 0.74, bulbHeight: 0.74, band: true, cork: colours.goldCork },
};

export const PotionIcon = memo(function PotionIcon({ potion, size, testID }: { potion: PotionId; size: number; testID?: string }) {
  const ink = Math.max(1, size * 0.04);
  const fill = colours.potions[potion];
  const look = POTION_LOOK[potion];
  const bulbWidth = size * look.bulbWidth;
  const bulbHeight = size * look.bulbHeight;
  return (
    <View pointerEvents="none" testID={testID} style={{ width: size, height: size, alignItems: "center", justifyContent: "flex-end", paddingBottom: size * 0.04 }}>
      <View style={{ width: size * 0.24, height: size * 0.14, backgroundColor: look.cork, borderColor: garden.ink, borderWidth: ink, borderRadius: size * 0.04 }} />
      <View style={{ width: size * (look.band ? 0.26 : 0.2), height: size * 0.12, marginTop: -ink, backgroundColor: look.band ? colours.goldCork : fill, borderColor: garden.ink, borderLeftWidth: ink, borderRightWidth: ink, borderTopWidth: look.band ? ink : 0, borderBottomWidth: look.band ? ink : 0 }} />
      <View style={{ width: bulbWidth, height: bulbHeight, marginTop: -ink, borderRadius: Math.min(bulbWidth, bulbHeight) / 2, backgroundColor: fill, borderColor: garden.ink, borderWidth: ink }}>
        <View style={{ position: "absolute", left: bulbWidth * 0.16, top: bulbHeight * 0.14, width: size * 0.12, height: size * 0.18, borderRadius: size * 0.06, backgroundColor: colours.glassShine }} />
      </View>
    </View>
  );
});

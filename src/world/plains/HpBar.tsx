import { memo } from "react";
import { StyleSheet, View } from "react-native";
import { plains as colours } from "../palette";

export const LABEL_TO_HP_BAR = 18;

export const HpBar = memo(function HpBar({ k, x = 0, top, share, boss = false, testID }: { k: number; x?: number; top: number; share: number; boss?: boolean; testID?: string }) {
  const width = (boss ? 1.3 : 0.7) * k;
  return (
    <View style={[styles.track, { left: x - width / 2, top, width }]} testID={testID}>
      <View style={[styles.fill, { width: `${100 * share}%` }]} />
    </View>
  );
});

const styles = StyleSheet.create({
  track: { position: "absolute", height: 6, borderRadius: 3, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colours.monsterTrack, backgroundColor: colours.monsterTrack, overflow: "hidden" },
  fill: { height: "100%", backgroundColor: colours.hp, borderTopWidth: 1, borderTopColor: colours.hpShine },
});

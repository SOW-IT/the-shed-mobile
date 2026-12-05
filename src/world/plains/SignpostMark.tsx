import { StyleSheet, Text, View } from "react-native";
import type { QuestMark } from "@shared/plains";
import { garden, plains as colours } from "../palette";

export const SignpostMark = ({ mark, now, left, bottom, size }: { mark: Exclude<QuestMark, null>; now: number; left: number; bottom: number; size: number }) => {
  const bob = mark === "ready" ? -Math.abs(Math.sin(now / 180)) * size * 0.28 : mark === "gold" ? Math.sin(now / 220) * size * 0.08 : 0;
  return (
    <View
      pointerEvents="none"
      style={[styles.mark, { left: left - size / 2, top: bottom - size + bob, width: size, height: size, borderRadius: size / 2 }, mark === "grey" ? styles.grey : styles.gold]}
      testID={`quest-mark-${mark}`}
    >
      <Text style={[styles.text, { fontSize: size * 0.72, lineHeight: size * 0.9 }]}>{mark === "ready" ? "?" : "!"}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  mark: { position: "absolute", alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: garden.ink },
  gold: { backgroundColor: colours.markGold },
  grey: { backgroundColor: colours.markGrey },
  text: { color: garden.ink, fontWeight: "900", textAlign: "center" },
});

import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import Reanimated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import type { QuestMark } from "@shared/plains";
import { garden, plains as colours } from "../palette";

type Mark = Exclude<QuestMark, null>;

const markBob = (mark: Mark, now: number, size: number) => {
  "worklet";
  return mark === "ready" ? -Math.abs(Math.sin(now / 180)) * size * 0.28 : mark === "gold" ? Math.sin(now / 220) * size * 0.08 : 0;
};

const markFace = (mark: Mark, left: number, top: number, size: number): StyleProp<ViewStyle> => [styles.mark, { left: left - size / 2, top, width: size, height: size, borderRadius: size / 2 }, mark === "grey" ? styles.grey : styles.gold];

const MarkText = ({ mark, size }: { mark: Mark; size: number }) => <Text style={[styles.text, { fontSize: size * 0.72, lineHeight: size * 0.9 }]}>{mark === "ready" ? "?" : "!"}</Text>;

export const SignpostMark = ({ mark, now, left, bottom, size }: { mark: Mark; now: number; left: number; bottom: number; size: number }) => (
  <View pointerEvents="none" style={markFace(mark, left, bottom - size + markBob(mark, now, size), size)} testID={`quest-mark-${mark}`}>
    <MarkText mark={mark} size={size} />
  </View>
);

export const BobbingSignpostMark = ({ mark, now, left, bottom, size }: { mark: Mark; now: SharedValue<number>; left: number; bottom: number; size: number }) => {
  const bob = useAnimatedStyle(() => ({ transform: [{ translateY: markBob(mark, now.value, size) }] }), [mark, size]);
  return (
    <Reanimated.View pointerEvents="none" style={[markFace(mark, left, bottom - size, size), bob]} testID={`quest-mark-${mark}`}>
      <MarkText mark={mark} size={size} />
    </Reanimated.View>
  );
};

const styles = StyleSheet.create({
  mark: { position: "absolute", alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: garden.ink },
  gold: { backgroundColor: colours.markGold },
  grey: { backgroundColor: colours.markGrey },
  text: { color: garden.ink, fontWeight: "900", textAlign: "center" },
});

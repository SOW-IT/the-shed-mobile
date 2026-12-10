import { useState } from "react";
import { Animated, StyleSheet, Text, type StyleProp, type ViewStyle } from "react-native";
import { hud, plains as colours } from "../palette";
import { usePresence } from "../Overlays";

type Props = { text: string | null; testID: string; style?: StyleProp<ViewStyle> };

/**
 * A message that comes and goes, drawn over its container instead of in its flow, so showing it
 * never moves anything (Daniel, 10 Dec 2026: "display error message over the top of the map").
 * It fades in and out on the shared panel clock and keeps its last words while it fades out.
 * Taps go through it.
 */
export const FloatNote = ({ text, testID, style }: Props) => {
  const { mounted, shown } = usePresence(text !== null);
  const [last, setLast] = useState(text);
  if (text !== null && text !== last) setLast(text);
  if (!mounted || last === null) return null;
  return (
    <Animated.View pointerEvents="none" style={[styles.over, style, { opacity: shown }]}>
      <Text style={styles.note} accessibilityRole="alert" accessibilityLiveRegion="polite" testID={text === null ? undefined : testID}>
        {last}
      </Text>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  over: { position: "absolute", left: 0, top: 8, width: "100%", paddingHorizontal: 8, alignItems: "center" },
  note: { overflow: "hidden", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, backgroundColor: hud.card, borderWidth: 1.5, borderColor: colours.tooLow, color: colours.tooLow, fontSize: 13, fontWeight: "700", textAlign: "center" },
});

import { hapticSelect } from "@/components/ui";
import { fixedColours, radius, spacing, typography } from "@/theme";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { Controls } from "./useTilt";

const g = fixedColours.games;

const OPTIONS: { key: Controls; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: "touch", label: "Touch", icon: "hand-left-outline" },
  { key: "tilt", label: "Tilt", icon: "phone-portrait-outline" },
];

/**
 * Touch or Tilt, on a game's start card. Only shown where the phone can tilt
 * to steer. The choice is remembered on this phone.
 */
export const ControlsChoice = ({ controls, onChange, testID }: { controls: Controls; onChange: (controls: Controls) => void; testID: string }) => (
  <View style={styles.row} role="radiogroup" accessibilityLabel="Controls" testID={testID}>
    {OPTIONS.map(({ key, label, icon }) => {
      const selected = controls === key;
      return (
        <Pressable
          key={key}
          onPress={() => {
            if (selected) return;
            hapticSelect();
            onChange(key);
          }}
          role="radio"
          aria-checked={selected}
          accessibilityLabel={`${label} controls`}
          testID={`${testID}-${key}`}
          style={({ pressed }) => [styles.option, selected && styles.selected, pressed && styles.pressed]}
        >
          <Ionicons name={icon} size={18} color={g.text} />
          <Text style={[styles.label, selected && styles.selectedLabel]}>{label}</Text>
        </Pressable>
      );
    })}
  </View>
);

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: g.cardEdge,
    backgroundColor: g.buttonGhost.bg,
  },
  selected: { borderColor: g.button.bg },
  pressed: { opacity: 0.7 },
  label: { ...typography.caption, color: g.text, opacity: 0.8 },
  selectedLabel: { opacity: 1, fontWeight: "700" },
});

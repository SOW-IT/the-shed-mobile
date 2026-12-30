import { spokenState } from "@/components/ui/spokenState";
import { radius, spacing, typography, useAppTheme } from "@/theme";
import Ionicons from "@expo/vector-icons/Ionicons";
import { DEVOTIONAL_SHARING_LEVELS, SHARING_LEVEL_DESCRIPTIONS, SHARING_LEVEL_LABELS, type DevotionalSharingLevel } from "@shared/devotionalGroups";
import type { ComponentProps } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

const LEVEL_ICONS: Record<DevotionalSharingLevel, ComponentProps<typeof Ionicons>["name"]> = {
  count: "checkmark-done-outline",
  passage: "book-outline",
  everything: "document-text-outline",
};

export const SharingLevelPicker = ({
  level: chosen,
  testID,
  onPick,
}: {
  level: DevotionalSharingLevel | null;
  testID: string;
  onPick: (level: DevotionalSharingLevel) => void;
}) => {
  const t = useAppTheme();
  return (
    <View style={styles.list}>
      {DEVOTIONAL_SHARING_LEVELS.map((level) => {
        const selected = chosen === level;
        return (
          <Pressable
            key={level}
            onPress={() => onPick(level)}
            accessibilityRole="radio"
            {...spokenState({ checked: selected })}
            testID={`${testID}-${level}`}
            style={({ pressed }) => [
              styles.row,
              {
                backgroundColor: selected ? t.primarySoft : t.inputBackground,
                borderColor: selected ? t.primary : t.border,
              },
              pressed && { opacity: 0.75 },
            ]}
          >
            <View style={[styles.icon, { backgroundColor: selected ? t.card : t.ghost }]}>
              <Ionicons name={LEVEL_ICONS[level]} size={17} color={selected ? (t.dark ? t.text : t.primary) : t.muted} />
            </View>
            <View style={styles.text}>
              <Text style={[typography.body, { color: t.text, fontWeight: selected ? "700" : "600" }]}>{SHARING_LEVEL_LABELS[level]}</Text>
              <Text style={[typography.caption, { color: t.muted }]}>{SHARING_LEVEL_DESCRIPTIONS[level]}</Text>
            </View>
            <Ionicons name={selected ? "checkmark-circle" : "ellipse-outline"} size={20} color={selected ? t.primary : t.faint} />
          </Pressable>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  list: { gap: spacing.xs, marginTop: spacing.xs },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    minHeight: 56,
  },
  text: { flex: 1, gap: 2 },
  icon: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
});

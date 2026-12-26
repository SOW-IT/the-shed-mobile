import Ionicons from "@expo/vector-icons/Ionicons";
import { type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { type Pill } from "../../../shared/weeklyInsightsView";
import { keyed } from "@/lib/listKeys";
import { Avatar } from "@/components/ui";
import { radius, spacing, typography, useAppTheme } from "@/theme";

export function CategoryPill({ pill }: { pill: Pill }) {
  const t = useAppTheme();
  return (
    <View style={[styles.pill, { backgroundColor: `${pill.colour}22` }]}>
      <View style={[styles.dot, { backgroundColor: pill.colour }]} />
      <Text style={[typography.caption, { color: t.text, fontWeight: "700" }]} numberOfLines={1}>
        {pill.label}
      </Text>
    </View>
  );
}

export function Panel({ title, icon, trailing, children }: { title: string; icon?: string; trailing?: ReactNode; children: ReactNode }) {
  const t = useAppTheme();
  return (
    <View style={[styles.panel, { backgroundColor: t.card }, t.surfaceEdge]}>
      <View style={styles.panelHeader}>
        {icon ? (
          <Ionicons
            name={(icon in Ionicons.glyphMap ? icon : "list-outline") as keyof typeof Ionicons.glyphMap}
            size={18}
            color={t.primary}
          />
        ) : null}
        <Text style={[typography.headline, { color: t.text, flex: 1 }]}>{title}</Text>
        {trailing}
      </View>
      {children}
    </View>
  );
}

export function PersonRow({
  name,
  photo,
  pill,
  badge,
  dimmed,
  lines,
  trailing,
  warning,
  onPress,
}: {
  name: string;
  photo?: string | null;
  pill: Pill;
  badge?: Pill;
  dimmed?: boolean;
  lines: string[];
  trailing?: string;
  warning?: string;
  onPress?: () => void;
}) {
  const t = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[`Open ${name}`, pill.label, badge?.label, ...lines, trailing, warning].filter(Boolean).join(", ")}
      onPress={onPress}
      style={({ pressed }) => [
        styles.personRow,
        { borderTopColor: t.separator },
        dimmed && styles.dimmed,
        pressed && { opacity: 0.7 },
      ]}
    >
      <Avatar photo={photo ?? null} name={name} size={40} />
      <View style={{ flex: 1, gap: 3 }}>
        <View style={styles.nameLine}>
          <Text style={[typography.headline, { color: t.text, flexShrink: 1 }]} numberOfLines={1}>
            {name}
          </Text>
          <CategoryPill pill={pill} />
          {badge ? <CategoryPill pill={badge} /> : null}
        </View>
        {keyed(lines.filter(Boolean), (line) => line).map(({ item: line, key }) => (
          <Text key={key} style={[typography.caption, { color: t.muted }]} numberOfLines={2}>
            {line}
          </Text>
        ))}
        {warning ? (
          <Text style={[typography.caption, { color: t.warning, fontWeight: "700" }]}>{warning}</Text>
        ) : null}
      </View>
      {trailing ? (
        <Text style={[typography.caption, { color: t.text, fontWeight: "800" }]}>{trailing}</Text>
      ) : null}
    </Pressable>
  );
}

export function SectionLabel({ title, count }: { title: string; count: number }) {
  const t = useAppTheme();
  return (
    <View style={[styles.sectionLabel, { borderBottomColor: t.separator }]}>
      <Text style={[styles.sectionTitle, { color: t.text }]} numberOfLines={1}>
        {title}
      </Text>
      <Text style={[styles.sectionCount, { color: t.faint }]}>{count}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderRadius: radius.md, padding: spacing.md, gap: spacing.sm },
  panelHeader: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
    alignSelf: "flex-start",
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  dimmed: { opacity: 0.55 },
  personRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  nameLine: { flexDirection: "row", alignItems: "center", gap: spacing.xs, flexWrap: "wrap" },
  sectionLabel: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingBottom: spacing.xs,
  },
  sectionTitle: { flex: 1, fontSize: 13, fontWeight: "700", letterSpacing: -0.05 },
  sectionCount: { fontSize: 13, fontWeight: "600" },
});

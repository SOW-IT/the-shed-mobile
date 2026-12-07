import Ionicons from "@expo/vector-icons/Ionicons";
import { StyleSheet, Text, View } from "react-native";
import { garden, hud, plains as colours } from "../palette";
import { STAT_ICONS, STAT_NAMES, STAT_TAGS, type Stat, type StatChange } from "./skillStats";

type Tone = "light" | "dark";

export const StatChips = ({ stats, tone = "light", testID }: { stats: readonly Stat[]; tone?: Tone; testID?: string }) => (
  <View style={styles.row} testID={testID}>
    {stats.map(({ kind, value }) => (
      <View key={kind} style={[styles.chip, tone === "dark" ? styles.chipDark : null]} accessible accessibilityLabel={`${STAT_NAMES[kind]} ${value}`}>
        <Ionicons name={STAT_ICONS[kind]} size={12} color={tone === "dark" ? colours.exp : hud.primary} />
        <Text style={[styles.tag, tone === "dark" ? styles.tagDark : null]}>{STAT_TAGS[kind]}</Text>
        <Text style={[styles.value, tone === "dark" ? styles.valueDark : null]}>{value}</Text>
      </View>
    ))}
  </View>
);

export const ChangeChips = ({ changes, testID }: { changes: readonly StatChange[]; testID?: string }) => (
  <View style={styles.row} testID={testID}>
    {changes.map(({ kind, now, next }) => {
      const moved = now !== null && next !== null && now !== next;
      const label = moved ? `${STAT_NAMES[kind]} ${now} to ${next}` : `${STAT_NAMES[kind]} ${next ?? now}`;
      return (
        <View key={kind} style={[styles.chip, moved ? styles.chipUp : null]} accessible accessibilityLabel={label}>
          <Ionicons name={STAT_ICONS[kind]} size={12} color={hud.primary} />
          <Text style={styles.tag}>{STAT_TAGS[kind]}</Text>
          {moved ? (
            <>
              <Text style={[styles.value, styles.was]}>{now}</Text>
              <Ionicons name="caret-forward" size={10} color={colours.skillUp} />
              <Text style={[styles.value, styles.next]}>{next}</Text>
            </>
          ) : (
            <Text style={styles.value}>{next ?? now}</Text>
          )}
        </View>
      );
    })}
  </View>
);

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { flexDirection: "row", alignItems: "center", gap: 4, height: 26, paddingHorizontal: 8, borderRadius: 8, backgroundColor: hud.primarySoft },
  chipDark: { height: 22, paddingHorizontal: 6, backgroundColor: colours.skillLine },
  chipUp: { borderWidth: 1, borderColor: colours.skillLineOn },
  tag: { color: garden.ink, fontSize: 10, fontWeight: "700", opacity: 0.65 },
  tagDark: { color: hud.cream, opacity: 0.7 },
  value: { color: garden.ink, fontSize: 12, fontWeight: "800", fontVariant: ["tabular-nums"] },
  valueDark: { color: hud.cream, fontSize: 11 },
  was: { opacity: 0.55 },
  next: { color: colours.skillUp },
});

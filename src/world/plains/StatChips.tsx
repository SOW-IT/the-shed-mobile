import Ionicons from "@expo/vector-icons/Ionicons";
import { StyleSheet, Text, View } from "react-native";
import { hud, menu, plains as colours } from "../palette";
import { STAT_NAMES, STAT_TAGS, type Stat, type StatChange } from "./skillStats";

type Tone = "light" | "dark";

export const StatChips = ({ stats, tone = "light", testID }: { stats: readonly Stat[]; tone?: Tone; testID?: string }) => (
  <View style={styles.row} testID={testID}>
    {stats.map(({ kind, value }) => (
      <View key={kind} style={[styles.chip, tone === "dark" ? styles.chipDark : null]} accessible accessibilityLabel={`${STAT_NAMES[kind]} ${value}`}>
        <Text style={[styles.tag, tone === "dark" ? styles.tagDark : null]}>{STAT_TAGS[kind]}</Text>
        <Text style={[styles.value, tone === "dark" ? styles.valueDark : null]}>{value}</Text>
      </View>
    ))}
  </View>
);

/** A stat in a word and its number, on a soft pill in the glass: "DMG 171%", or "DMG 171% → 189%" when a rank moves it. */
export const ChangeChips = ({ changes, testID }: { changes: readonly StatChange[]; testID?: string }) => (
  <View style={styles.row} testID={testID}>
    {changes.map(({ kind, now, next }) => {
      const moved = now !== null && next !== null && now !== next;
      const label = moved ? `${STAT_NAMES[kind]} ${now} to ${next}` : `${STAT_NAMES[kind]} ${next ?? now}`;
      return (
        <View key={kind} style={[styles.chip, moved ? styles.chipUp : null]} accessible accessibilityLabel={label}>
          <Text style={styles.tag}>{STAT_TAGS[kind]}</Text>
          {moved ? (
            <>
              <Text style={[styles.value, styles.was]}>{now}</Text>
              <Ionicons name="arrow-forward" size={10} color={menu.muted} />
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
  chip: { flexDirection: "row", alignItems: "center", gap: 4, height: 24, paddingHorizontal: 9, borderRadius: 12, backgroundColor: menu.soft },
  chipDark: { height: 22, paddingHorizontal: 6, backgroundColor: colours.skillLine },
  chipUp: { backgroundColor: menu.raised },
  tag: { color: menu.muted, fontSize: 10, fontWeight: "700" },
  tagDark: { color: hud.cream, opacity: 0.7 },
  value: { color: menu.ink, fontSize: 12, fontWeight: "800", fontVariant: ["tabular-nums"] },
  valueDark: { color: hud.cream, fontSize: 11 },
  was: { opacity: 0.55 },
  next: { color: menu.green },
});

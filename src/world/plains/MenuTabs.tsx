import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { hud, plains as colours } from "../palette";

export type MenuTab = "skills" | "quests" | "settings";

const TABS: readonly { id: MenuTab; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: "skills", label: "Skills", icon: "sparkles" },
  { id: "quests", label: "Quests", icon: "flag" },
  { id: "settings", label: "Settings", icon: "settings" },
];

type Props = { tab: MenuTab; onTab: (tab: MenuTab) => void; skillsWaiting: number; questsReady: number };

export const MenuTabs = ({ tab, onTab, skillsWaiting, questsReady }: Props) => (
  <View style={styles.tabs} accessibilityRole="tablist" testID="plains-menu-tabs">
    {TABS.map(({ id, label, icon }) => {
      const on = tab === id;
      const count = id === "skills" ? skillsWaiting : id === "quests" ? questsReady : 0;
      const waiting = count > 0;
      return (
        <Pressable
          key={id}
          onPress={() => onTab(id)}
          accessibilityRole="tab"
          aria-selected={on}
          accessibilityLabel={!waiting ? label : id === "skills" ? `${label}, ${count} points to spend` : `${label}, ${count} ready to claim`}
          testID={`plains-tab-${id}`}
          style={({ pressed }) => [styles.tab, on && styles.tabOn, pressed && !on && styles.pressed]}
        >
          <View>
            <Ionicons name={icon} size={16} color={on ? colours.skillBadge : hud.cream} style={on ? null : styles.dim} />
            {waiting ? (
              <View style={styles.badgeSpot} pointerEvents="none">
                <Text style={styles.badge} numberOfLines={1} testID={`plains-tab-${id}-badge`}>
                  {count}
                </Text>
              </View>
            ) : null}
          </View>
          <Text style={[styles.label, on && styles.labelOn]} numberOfLines={1}>
            {label}
          </Text>
        </Pressable>
      );
    })}
  </View>
);

const styles = StyleSheet.create({
  tabs: { flex: 1, flexDirection: "row", gap: 4, padding: 4, borderRadius: 14, backgroundColor: colours.skillBadge },
  tab: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 44, paddingHorizontal: 2, borderRadius: 10 },
  tabOn: { backgroundColor: hud.cream },
  pressed: { backgroundColor: colours.skillLine },
  dim: { opacity: 0.7 },
  label: { color: hud.cream, fontSize: 13, fontWeight: "800", opacity: 0.85, flexShrink: 1 },
  labelOn: { color: colours.skillBadge, opacity: 1 },
  // Placed in a holder wider than the 16-point icon, so a count of 10 or more stays on one line and grows to the left
  // (it wrapped to "1" over "2" inside the icon's width, iPhone 17 Pro Max, 11 Dec 2026).
  badgeSpot: { position: "absolute", top: -8, right: -7, width: 40, alignItems: "flex-end" },
  badge: { minWidth: 16, paddingHorizontal: 4, borderRadius: 8, overflow: "hidden", backgroundColor: hud.accent, color: hud.onAccent, fontSize: 10, fontWeight: "900", textAlign: "center", lineHeight: 16, borderWidth: 1.5, borderColor: colours.skillBadge },
});

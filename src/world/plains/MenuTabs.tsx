import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { gold, menu } from "../palette";

export type MenuTab = "skills" | "quests" | "settings";

const TABS: readonly { id: MenuTab; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: "skills", label: "Skills", icon: "sparkles" },
  { id: "quests", label: "Quests", icon: "flag" },
  { id: "settings", label: "Settings", icon: "settings" },
];

type Props = { tab: MenuTab; onTab: (tab: MenuTab) => void; skillsWaiting: number; questsReady: number };

/**
 * The menu's tabs: an icon each, and the open one named (19 Dec 2026, the glass look). A count waiting on a tab
 * (points to spend, quests to claim) shows as a small gold number on its icon, and in full to a screen reader.
 */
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
            <Ionicons name={on ? icon : OUTLINE[id]} size={18} color={on ? menu.ink : menu.muted} />
            {waiting ? (
              <View style={styles.badgeSpot} pointerEvents="none">
                <Text style={styles.badge} numberOfLines={1} testID={`plains-tab-${id}-badge`}>
                  {count}
                </Text>
              </View>
            ) : null}
          </View>
          {on ? (
            <Text style={styles.label} numberOfLines={1}>
              {label}
            </Text>
          ) : null}
        </Pressable>
      );
    })}
  </View>
);

const OUTLINE: Record<MenuTab, keyof typeof Ionicons.glyphMap> = { skills: "sparkles-outline", quests: "flag-outline", settings: "settings-outline" };

const styles = StyleSheet.create({
  tabs: { flexDirection: "row", gap: 2, padding: 3, borderRadius: 24, backgroundColor: menu.soft },
  tab: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minWidth: 48, minHeight: 44, paddingHorizontal: 14, borderRadius: 22 },
  tabOn: { backgroundColor: menu.raised },
  pressed: { backgroundColor: menu.hairline },
  label: { color: menu.ink, fontSize: 14, fontWeight: "800", flexShrink: 1 },
  // Placed in a holder wider than the icon, so a count of 10 or more stays on one line and grows to the left
  // (it wrapped to "1" over "2" inside the icon's width, iPhone 17 Pro Max, 11 Dec 2026).
  badgeSpot: { position: "absolute", top: -7, right: -8, width: 40, alignItems: "flex-end" },
  badge: { minWidth: 15, paddingHorizontal: 4, borderRadius: 8, overflow: "hidden", backgroundColor: gold.light, color: menu.onGold, fontSize: 10, fontWeight: "900", textAlign: "center", lineHeight: 15 },
});

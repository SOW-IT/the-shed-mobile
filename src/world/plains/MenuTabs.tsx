import { Pressable, StyleSheet, Text, View } from "react-native";
import { hud } from "../palette";

export type MenuTab = "skills" | "quests" | "settings";

const TABS: readonly { id: MenuTab; label: string }[] = [
  { id: "skills", label: "Skills" },
  { id: "quests", label: "Quests" },
  { id: "settings", label: "Settings" },
];

export const MenuTabs = ({ tab, onTab, skillsWaiting }: { tab: MenuTab; onTab: (tab: MenuTab) => void; skillsWaiting: number }) => (
  <View style={styles.tabs} accessibilityRole="tablist" testID="plains-menu-tabs">
    {TABS.map(({ id, label }) => {
      const on = tab === id;
      const waiting = id === "skills" && skillsWaiting > 0;
      return (
        <Pressable
          key={id}
          onPress={() => onTab(id)}
          accessibilityRole="tab"
          accessibilityState={{ selected: on }}
          accessibilityLabel={waiting ? `${label}, ${skillsWaiting} points to spend` : label}
          testID={`plains-tab-${id}`}
          style={[styles.tab, on && styles.tabOn]}
        >
          <Text style={[styles.label, on && styles.labelOn]} numberOfLines={1}>
            {label}
          </Text>
          {waiting ? (
            <Text style={styles.badge} testID="plains-tab-skills-badge">
              {skillsWaiting}
            </Text>
          ) : null}
        </Pressable>
      );
    })}
  </View>
);

const styles = StyleSheet.create({
  tabs: { flexDirection: "row", gap: 6, flexShrink: 1 },
  tab: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 36, paddingHorizontal: 12, borderRadius: 999, backgroundColor: hud.primarySoft },
  tabOn: { backgroundColor: hud.primary },
  label: { color: hud.forest, fontSize: 13, fontWeight: "800" },
  labelOn: { color: hud.cream },
  badge: { minWidth: 18, paddingHorizontal: 5, borderRadius: 9, overflow: "hidden", backgroundColor: hud.accent, color: hud.onAccent, fontSize: 11, fontWeight: "900", textAlign: "center", lineHeight: 18 },
});

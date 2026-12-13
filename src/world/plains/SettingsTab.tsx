import Ionicons from "@expo/vector-icons/Ionicons";
import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { garden, hud, plains as colours } from "../palette";
import { useWorldSetting } from "../settings";
import { usePanelSize } from "./MenuPanel";

const Switch = ({ on, label, onChange, testID }: { on: boolean; label: string; onChange: (on: boolean) => void; testID: string }) => (
  <Pressable onPress={() => onChange(!on)} accessibilityRole="switch" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={label} hitSlop={8} testID={testID} style={[styles.switch, on ? styles.switchOn : null]}>
    <View style={[styles.knob, on ? styles.knobOn : null]} />
  </Pressable>
);

const Row = ({ icon, title, children }: { icon: keyof typeof Ionicons.glyphMap; title: string; children: ReactNode }) => (
  <View style={styles.row}>
    <View style={styles.icon}>
      <Ionicons name={icon} size={18} color={hud.cream} />
    </View>
    <Text style={styles.title} numberOfLines={2}>
      {title}
    </Text>
    {children}
  </View>
);

export const SettingsTab = ({ onEditHud, caves = false }: { onEditHud: () => void; /** Whether there is a dark map to light: without one the "Cave light" row would do nothing. */ caves?: boolean }) => {
  const [minimap, setMinimap] = useWorldSetting("plainsMinimap");
  const [autoLock, setAutoLock] = useWorldSetting("plainsAutoLock");
  const [caveLight, setCaveLight] = useWorldSetting("plainsCaveLight");
  const { wide } = usePanelSize();
  return (
    <ScrollView contentContainerStyle={[styles.body, wide ? styles.bodyWide : null]}>
      <View style={styles.group}>
        <Row icon="map" title="Small minimap">
          <Switch on={minimap === "small"} label="Small minimap" onChange={(on) => setMinimap(on ? "small" : "big")} testID="plains-setting-minimap" />
        </Row>
        <View style={styles.rule} />
        <Row icon="locate" title="Auto-lock on hit">
          <Switch on={autoLock === "on"} label="Auto-lock on hit" onChange={(on) => setAutoLock(on ? "on" : "off")} testID="plains-setting-auto-lock" />
        </Row>
        {caves ? (
          <>
            <View style={styles.rule} />
            <Row icon="flashlight" title="Bright cave light">
              <Switch on={caveLight === "bright"} label="Bright cave light" onChange={(on) => setCaveLight(on ? "bright" : "normal")} testID="plains-setting-cave-light" />
            </Row>
          </>
        ) : null}
      </View>
      <Pressable onPress={onEditHud} accessibilityRole="button" accessibilityLabel="Edit HUD" testID="plains-setting-edit-hud" style={({ pressed }) => [styles.group, pressed ? styles.pressed : null]}>
        <Row icon="grid" title="Edit HUD">
          <Ionicons name="chevron-forward" size={18} color={garden.ink} style={styles.chevron} />
        </Row>
      </Pressable>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  body: { gap: 10, padding: 12 },
  bodyWide: { alignSelf: "center", width: "100%", maxWidth: 520 },
  group: { borderRadius: 16, borderWidth: 1.5, borderBottomWidth: 3, borderColor: hud.chipRing, backgroundColor: hud.card },
  pressed: { opacity: 0.75 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60, paddingHorizontal: 12 },
  rule: { height: 1, marginLeft: 62, backgroundColor: hud.primarySoft },
  icon: { width: 38, height: 38, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: colours.skillBoard, borderWidth: 1.5, borderColor: colours.skillLineOn },
  title: { flex: 1, color: garden.ink, fontSize: 15, fontWeight: "700" },
  chevron: { opacity: 0.6, marginLeft: "auto" },
  switch: { width: 50, height: 30, borderRadius: 15, padding: 3, backgroundColor: hud.chipRing, borderWidth: 1.5, borderColor: hud.chipRing },
  switchOn: { backgroundColor: hud.primary, borderColor: hud.primary },
  knob: { width: 21, height: 21, borderRadius: 10.5, backgroundColor: hud.card, borderWidth: 1, borderColor: hud.chipRing },
  knobOn: { transform: [{ translateX: 20 }], borderColor: hud.card },
});

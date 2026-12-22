import Ionicons from "@expo/vector-icons/Ionicons";
import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { menu } from "../palette";
import { useWorldSetting } from "../settings";
import { usePanelSize } from "./MenuPanel";
import type { Mood } from "./Mood";

/**
 * A setting's whole card is its switch: a 52-point tap on web as well, which has no hitSlop (Fable on #1022, where the
 * 26-point switch alone was the tap).
 */
const SwitchCard = ({ on, label, hint, icon, onChange, testID }: { on: boolean; label: string; hint: string; icon: keyof typeof Ionicons.glyphMap; onChange: (on: boolean) => void; testID: string }) => (
  <Pressable onPress={() => onChange(!on)} accessibilityRole="switch" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={label} accessibilityHint={hint} testID={testID} style={({ pressed }) => [styles.card, pressed ? styles.pressed : null]}>
    <Row icon={icon} title={label}>
      <View style={[styles.switch, on ? styles.switchOn : null]}>
        <View style={[styles.knob, on ? styles.knobOn : null]} />
      </View>
    </Row>
  </Pressable>
);

/** A setting on a soft card of its own: an outline icon, a word or two, and its switch. */
const Row = ({ icon, title, children }: { icon: keyof typeof Ionicons.glyphMap; title: string; children: ReactNode }) => (
  <>
    <Ionicons name={icon} size={20} color={menu.muted} />
    <Text style={styles.title} numberOfLines={1}>
      {title}
    </Text>
    {children}
  </>
);

/** What the switch's lighting is doing on this phone just now, so whoever compares knows which they are looking at. */
const lightNow = ({ calm, cut, everCut }: Pick<Mood, "calm" | "cut" | "everCut">, on: boolean) => {
  if (!on) return "Off. The map looks as it does in today's app.";
  if (cut === 1) return "Reduced: this phone fell behind, so there is no snow in front of the fight. It comes back by itself.";
  if (cut === 2) return "Reduced: this phone fell well behind, so spells don't light the snow and there is no snow in front of the fight. Both come back by themselves.";
  if (calm) return "Reduced: battery saver or reduced motion is on, so spells don't light the snow and there is no snow in front of the fight.";
  return everCut ? "Full lighting. It was reduced for a while on this visit, when the phone fell behind." : "Full lighting. It hasn't been reduced on this visit.";
};

/**
 * The Plains menu's Settings. Each row is a soft card inside the glass, named in a word or two ("Small map", not
 * "Small minimap"); what a switch does in full is its screen-reader hint (19 Dec 2026).
 */
export const SettingsTab = ({ onEditHud, caves = false, lit = null }: { /** This map's own light, in the staging app: to turn it off and on and compare, and to say what this phone goes without. */ lit?: Pick<Mood, "calm" | "cut" | "everCut"> | null; onEditHud: () => void; /** Whether there is a dark map to light: without one the "Cave light" row would do nothing. */ caves?: boolean }) => {
  const [minimap, setMinimap] = useWorldSetting("plainsMinimap");
  const [autoLock, setAutoLock] = useWorldSetting("plainsAutoLock");
  const [caveLight, setCaveLight] = useWorldSetting("plainsCaveLight");
  const [reach, setReach] = useWorldSetting("plainsReach");
  const [light, setLight] = useWorldSetting("plainsLight");
  const { wide } = usePanelSize();
  return (
    <ScrollView contentContainerStyle={[styles.body, wide ? styles.bodyWide : null]}>
      <SwitchCard icon="map-outline" on={minimap === "small"} label="Small map" hint="Draws the minimap in the corner smaller" onChange={(on) => setMinimap(on ? "small" : "big")} testID="plains-setting-minimap" />
      <SwitchCard icon="locate-outline" on={autoLock === "on"} label="Auto-lock" hint="Locks on to what you hit" onChange={(on) => setAutoLock(on ? "on" : "off")} testID="plains-setting-auto-lock" />
      <SwitchCard icon="radio-button-off-outline" on={reach === "on"} label="Attack range" hint="Draws a faint ring round you as far as your basic attack reaches" onChange={(on) => setReach(on ? "on" : "off")} testID="plains-setting-reach" />
      {lit ? <SwitchCard icon="sunny-outline" on={light === "on"} label="New lighting" hint="Turns this map's new lighting off and on, to compare" onChange={(on) => setLight(on ? "on" : "off")} testID="plains-setting-light" /> : null}
      {lit ? (
        <Text style={styles.note} testID="plains-setting-light-now">
          {lightNow(lit, light === "on")}
        </Text>
      ) : null}
      {caves ? <SwitchCard icon="flashlight-outline" on={caveLight === "bright"} label="Bright caves" hint="Lifts the dark on a cave map" onChange={(on) => setCaveLight(on ? "bright" : "normal")} testID="plains-setting-cave-light" /> : null}
      <Pressable onPress={onEditHud} accessibilityRole="button" accessibilityLabel="Edit HUD" testID="plains-setting-edit-hud" style={({ pressed }) => [styles.card, pressed ? styles.pressed : null]}>
        <Row icon="grid-outline" title="Edit HUD">
          <Ionicons name="chevron-forward" size={16} color={menu.muted} />
        </Row>
      </Pressable>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  body: { gap: 8, padding: 12, paddingTop: 6 },
  bodyWide: { alignSelf: "center", width: "100%", maxWidth: 520 },
  card: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingHorizontal: 14, borderRadius: 18, backgroundColor: menu.soft },
  pressed: { backgroundColor: menu.raised },
  title: { flex: 1, color: menu.ink, fontSize: 15, fontWeight: "600" },
  note: { color: menu.muted, fontSize: 13, paddingHorizontal: 14 },
  switch: { width: 44, height: 26, borderRadius: 13, padding: 3, backgroundColor: menu.raised },
  switchOn: { backgroundColor: menu.green },
  knob: { width: 20, height: 20, borderRadius: 10, backgroundColor: menu.ink },
  knobOn: { transform: [{ translateX: 18 }], backgroundColor: menu.onGold },
});

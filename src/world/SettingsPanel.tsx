import { SharpScrollView } from "@/components/ui/SharpScrollView";
import Ionicons from "@expo/vector-icons/Ionicons";
import type { ReactNode } from "react";
import { Animated, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { styledName } from "@shared/names";
import { blurBehind, itemStyle, popStyle, scrimStyle, useOverlayClock, WifiBars } from "./Overlays";
import { glass, gold, menu } from "./palette";
import { TapBox } from "./plains/TapBox";
import { saverOn, useWorldSetting, type WorldSettingKey, type WorldSettingValue } from "./settings";
import { frameRateShown, useFrameRateShown } from "@/lib/frameRate";
import { shareFrameRates } from "@/lib/shareFrameRates";
import { playSound, soundAvailable } from "@/lib/sound";
import { saveSoundSettingsNow, setSoundSettings, useSoundSettings } from "@/lib/soundSettings";
import { VolumeSlider } from "./VolumeSlider";

export const Toggle = ({ on, label, hint, onChange, testID }: { on: boolean; label: string; hint?: string; onChange: (on: boolean) => void; testID: string }) => (
  <Pressable
    onPress={() => onChange(!on)}
    accessibilityRole="switch"
    accessibilityState={{ checked: on }}
    // react-native-web reads aria-checked, not accessibilityState: without it a browser can't tell the switch is on.
    aria-checked={on}
    accessibilityLabel={label}
    accessibilityHint={hint}
    testID={testID}
    style={styles.toggleTap}
  >
    <View style={[styles.toggle, on && styles.toggleOn]}>
      <View style={[styles.knob, on && styles.knobOn]} />
    </View>
  </Pressable>
);

const Choice = <K extends WorldSettingKey>({
  setting,
  options,
  label,
  fill = false,
}: {
  setting: K;
  options: readonly { value: WorldSettingValue<K>; text: string; hint: string }[];
  label: string;
  fill?: boolean;
}) => {
  const [value, set] = useWorldSetting(setting);
  return (
    <View style={[styles.choices, fill && styles.choicesFill]} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((option) => (
        <Pressable
          key={option.value}
          onPress={() => set(option.value)}
          accessibilityRole="radio"
          accessibilityState={{ checked: value === option.value }}
          accessibilityLabel={option.hint}
          testID={`world-setting-${setting}-${option.value}`}
          style={({ pressed }) => [styles.choiceTap, fill && styles.choiceFill, pressed && styles.pressed]}
        >
          <View style={[styles.choice, value === option.value && styles.choiceOn]}>
            <Text style={[styles.choiceText, value === option.value && styles.choiceTextOn]} numberOfLines={1}>
              {option.text}
            </Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
};

type IconName = keyof typeof Ionicons.glyphMap;

/** A setting on a soft card in the glass: an outline icon (an emoji until 19 Dec 2026), its name, its control. */
export const Row = ({ icon, title, note, children, style }: { icon: IconName; title: string; note?: string | undefined; children: ReactNode; style: object | null }) => (
  <Animated.View style={[styles.row, style]}>
    <Ionicons name={icon} size={20} color={menu.muted} style={styles.rowIcon} />
    <View style={styles.rowText}>
      <Text style={styles.rowTitle} numberOfLines={1}>
        {title}
      </Text>
      {note ? <Text style={styles.rowNote}>{note}</Text> : null}
    </View>
    {children}
  </Animated.View>
);

const StackedRow = ({ icon, title, children, style }: { icon: IconName; title: string; children: ReactNode; style: object | null }) => (
  <Animated.View style={[styles.row, styles.stacked, style]}>
    <View style={styles.stackedHead}>
      <Ionicons name={icon} size={20} color={menu.muted} style={styles.rowIcon} />
      <Text style={styles.rowTitle} numberOfLines={1}>
        {title}
      </Text>
    </View>
    {children}
  </Animated.View>
);

const SAMPLE_TIME = "[2:15 PM]";

// Played when the Effects slider is let go, to hear the new level.
const EFFECT_SAMPLE = require("../../assets/sounds/effects/sample.wav") as number;
/** How long the sample plays (scripts/sounds/effects.mjs). */
const EFFECT_SAMPLE_MS = 1200;

export const SettingsPanel = ({
  open,
  top,
  myName,
  farmReminders,
  onFarmReminders,
  onClose,
}: {
  open: boolean;
  top: number;
  myName: string;
  farmReminders?: boolean;
  onFarmReminders: (on: boolean) => void;
  onClose: () => void;
}) => {
  const overlay = useOverlayClock(open, 9);
  const { width, height } = useWindowDimensions();
  const [times, setTimes] = useWorldSetting("chatTimes");
  const [ping, setPing] = useWorldSetting("pingMs");
  const [motion, setMotion] = useWorldSetting("motion");
  const systemReduce = useReducedMotion();
  const sound = useSoundSettings();
  const frameRate = useFrameRateShown();
  if (!overlay.mounted) return null;
  const saver = saverOn(motion, systemReduce);
  const name = myName || "Your Name";
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={open ? "box-none" : "none"}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close settings" testID="world-settings-close">
        <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, scrimStyle(overlay)]} />
      </Pressable>
      <Animated.View
        style={[styles.panel, blurBehind, { top, width: Math.min(380, width - 28), maxHeight: Math.max(0, height - top - 24) }, popStyle(overlay)]}
        testID="world-settings"
      >
        <Animated.View style={[styles.header, itemStyle(overlay, 0)]}>
          <Ionicons name="settings" size={16} color={gold.light} />
          <Text style={styles.title} accessibilityRole="header">
            Settings
          </Text>
          <View style={styles.grow} />
          <TapBox onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" look={styles.close} box={styles.closeTap} testID="world-settings-x">
            <Ionicons name="close" size={18} color={menu.muted} />
          </TapBox>
        </Animated.View>
        <SharpScrollView style={styles.scroll} contentContainerStyle={styles.rows}>
          <Row icon={sound.on ? "volume-high-outline" : "volume-mute-outline"} title="Sound" note={soundAvailable() ? undefined : "Needs the latest app from the App Store"} style={itemStyle(overlay, 1)}>
            <Toggle
              on={sound.on}
              label="Sound"
              hint="Music and effects"
              onChange={(on) => {
                setSoundSettings({ on });
                saveSoundSettingsNow();
              }}
              testID="world-setting-sound"
            />
          </Row>
          <StackedRow icon="options-outline" title="Volume" style={itemStyle(overlay, 2)}>
            <View style={styles.sliders}>
              <VolumeSlider label="Master" value={sound.master} dim={!sound.on} onChange={(master) => setSoundSettings({ master })} onDone={saveSoundSettingsNow} testID="world-setting-volume-master" />
              <VolumeSlider label="Music" value={sound.music} dim={!sound.on} onChange={(music) => setSoundSettings({ music })} onDone={saveSoundSettingsNow} testID="world-setting-volume-music" />
              <VolumeSlider
                label="Effects"
                value={sound.effects}
                dim={!sound.on}
                onChange={(effects) => setSoundSettings({ effects })}
                onDone={() => {
                  saveSoundSettingsNow();
                  void playSound(EFFECT_SAMPLE, { lengthMs: EFFECT_SAMPLE_MS });
                }}
                testID="world-setting-volume-effects"
              />
            </View>
          </StackedRow>
          <Row icon="time-outline" title="Chat times" note={times === "on" ? SAMPLE_TIME : undefined} style={itemStyle(overlay, 3)}>
            <Toggle on={times === "on"} label="Chat times" onChange={(on) => setTimes(on ? "on" : "off")} testID="world-setting-chatTimes" />
          </Row>
          <Row icon="cellular-outline" title="Ping" style={itemStyle(overlay, 4)}>
            <View style={styles.pingSample}>
              {ping === "on" ? <Text style={styles.pingMs}>42 ms</Text> : null}
              <WifiBars bars={4} size={18} off={glass.row} />
            </View>
            <Toggle on={ping === "on"} label="Show ping in milliseconds" onChange={(on) => setPing(on ? "on" : "off")} testID="world-setting-pingMs" />
          </Row>
          <Row icon="speedometer-outline" title="Frame rate" style={itemStyle(overlay, 4)}>
            {frameRate ? (
              <TapBox onPress={shareFrameRates} accessibilityRole="button" accessibilityLabel="Share frame rates" look={styles.close} box={styles.closeTap} testID="world-frame-rate-share">
                <Ionicons name="share-outline" size={16} color={menu.ink} />
              </TapBox>
            ) : null}
            <Toggle on={frameRate} label="Frame rate" hint="Shows how smoothly the app is running. Low Power Mode holds an iPhone at 60." onChange={frameRateShown.set} testID="world-setting-frame-rate" />
          </Row>
          <Row icon="battery-half-outline" title="Battery saver" note={motion === "auto" && systemReduce ? "On with Reduce Motion" : undefined} style={itemStyle(overlay, 5)}>
            <Toggle on={saver} label="Battery saver" hint="Fewer animations" onChange={(on) => setMotion(on ? "saver" : "full")} testID="world-setting-motion" />
          </Row>
          <Row icon="pricetag-outline" title="Name tags" style={itemStyle(overlay, 6)}>
            <Choice
              setting="nameTags"
              label="Name tags"
              options={[
                { value: "all", text: "All", hint: "Everyone's name tag" },
                { value: "near", text: "Near me", hint: "Name tags of people near me" },
              ]}
            />
          </Row>
          <Row icon="leaf-outline" title="Farm reminders" note="6 pm" style={itemStyle(overlay, 7)}>
            <Toggle on={farmReminders ?? true} label="Farm reminders" onChange={onFarmReminders} testID="world-setting-farmReminders" />
          </Row>
          <StackedRow icon="person-outline" title="Names" style={itemStyle(overlay, 8)}>
            <Choice
              setting="names"
              label="Names"
              fill
              options={[
                { value: "initials", text: styledName(name, "initials"), hint: "Initials" },
                { value: "short", text: styledName(name, "short"), hint: "First name and last initial" },
                { value: "full", text: styledName(name, "full"), hint: "Full name" },
              ]}
            />
          </StackedRow>
        </SharpScrollView>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  scrim: { backgroundColor: glass.scrim },
  panel: {
    position: "absolute",
    left: 14,
    borderRadius: 28,
    // The Plains menus' glass: nearly solid, as a phone blurs nothing behind it and the garden showed through the rows.
    backgroundColor: menu.card,
    borderWidth: 1,
    borderColor: menu.edge,
    paddingTop: 12,
    overflow: "hidden",
    transformOrigin: "top left",
  },
  header: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
  title: { fontSize: 17, fontWeight: "800", color: menu.ink },
  grow: { flex: 1 },
  // The 30pt circle in a 44pt tap box; the margins hand back what the box adds, so the header keeps its height.
  closeTap: { margin: -7, borderRadius: 22 },
  close: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: menu.raised },
  pressed: { opacity: 0.7 },
  scroll: { flexGrow: 0 },
  rows: { gap: 8, paddingHorizontal: 12, paddingBottom: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 18, backgroundColor: menu.soft },
  rowIcon: { width: 22, textAlign: "center" },
  rowText: { flex: 1, gap: 1 },
  rowTitle: { fontSize: 15, fontWeight: "600", color: menu.ink },
  rowNote: { fontSize: 12, color: menu.muted, fontWeight: "600" },
  // The 30pt switch in a 44pt tap box (the web has no hitSlop); the margins keep the row's height.
  toggleTap: { minHeight: 44, marginVertical: -7, borderRadius: 22, justifyContent: "center" },
  toggle: { width: 44, height: 26, borderRadius: 13, padding: 3, backgroundColor: menu.raised },
  toggleOn: { backgroundColor: menu.green },
  knob: { width: 20, height: 20, borderRadius: 10, backgroundColor: menu.ink },
  // Dark on the green track, so on reads by more than the track's colour.
  knobOn: { transform: [{ translateX: 18 }], backgroundColor: menu.onGold },
  choices: { flexDirection: "row", gap: 4, padding: 3, borderRadius: 16, backgroundColor: glass.scrim },
  // Each 28pt chip takes a 44pt tap: its box reaches 5pt past the control's edge, into the row's padding.
  choiceTap: { minHeight: 44, marginVertical: -8, borderRadius: 22, justifyContent: "center" },
  choice: { minWidth: 46, height: 28, paddingHorizontal: 10, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  // Cream with dark ink: the chosen one has to stand out on a phone outdoors (Fable on #1022).
  choiceOn: { backgroundColor: menu.ink },
  choicesFill: { alignSelf: "stretch" },
  choiceFill: { flex: 1, minWidth: 0 },
  stacked: { flexDirection: "column", alignItems: "stretch" },
  stackedHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  sliders: { gap: 2, paddingLeft: 4 },
  choiceText: { color: menu.ink, fontWeight: "700", fontSize: 13 },
  choiceTextOn: { color: menu.onGold, fontWeight: "800" },
  pingSample: { flexDirection: "row", alignItems: "center", gap: 4 },
  pingMs: { color: menu.ink, fontSize: 12, fontWeight: "800", fontVariant: ["tabular-nums"] },
});

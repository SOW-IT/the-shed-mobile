import Ionicons from "@expo/vector-icons/Ionicons";
import { createContext, useContext, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { gold, glass, menu } from "../palette";
import { MenuTabs, type MenuTab } from "./MenuTabs";
import { PopIn } from "./PopIn";
import { TapBox } from "./TapBox";

const WIDE_MIN = 600;
const TALL_MAX = 640;

const isWide = (size: { width: number; height: number }) => size.width > size.height && size.width >= WIDE_MIN;

const PanelSize = createContext<{ width: number; height: number } | null>(null);

type Insets = { top: number; right: number; bottom: number; left: number };

const PanelInsetsContext = createContext<Insets | null>(null);

export const PanelInsets = PanelInsetsContext.Provider;

/** The insets a Plains card keeps clear of: the field's own, turned with it, inside The Plains; the device's elsewhere. */
export const usePanelInsets = () => {
  const deviceSafe = useSafeAreaInsets();
  return useContext(PanelInsetsContext) ?? deviceSafe;
};

export const usePanelSize = () => {
  const window = useWindowDimensions();
  const size = useContext(PanelSize) ?? window;
  return { width: size.width, height: size.height, wide: isWide(size) };
};

type FrameProps = {
  head: ReactNode;
  onClose: () => void;
  closeLabel: string;
  testID: string;
  closeTestID: string;
  wideMax?: number;
  children: ReactNode;
};

/**
 * A Plains card: its top stays where it opened and it grows and shrinks downward only, so a block
 * that shows below (the Skills confirm, an upgrade's preview, a problem line) never moves what is above
 * it. Until 10 Dec 2026 only the Plains menu (#839) was held at the top; every other card was centred, and
 * pressing Learn in the Garden's Skills card pushed the whole window up (Daniel).
 */
export const PanelFrame = ({ head, onClose, closeLabel, testID, closeTestID, wideMax = 720, children }: FrameProps) => {
  const window = useWindowDimensions();
  const safe = usePanelInsets();
  const [measured, setMeasured] = useState<{ width: number; height: number } | null>(null);
  const screen = measured ?? window;
  const wide = isWide(screen);
  const edge = { top: Math.max(12, safe.top + 8), bottom: Math.max(12, safe.bottom + 8) };
  const tallest = Math.min(TALL_MAX, screen.height - edge.top - edge.bottom);
  const top = Math.max(edge.top, (screen.height - tallest) / 2);
  return (
    <View style={[styles.scrim, { paddingLeft: Math.max(12, safe.left), paddingRight: Math.max(12, safe.right), paddingBottom: edge.bottom, paddingTop: top }]} onLayout={(event) => setMeasured({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height })} testID={testID}>
      <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel={closeLabel} onPress={onClose} />
      <PopIn style={[styles.card, { maxWidth: wide ? wideMax : 440, maxHeight: screen.height - top - edge.bottom }]} accessibilityViewIsModal>
        <View style={[styles.head, wide ? styles.headWide : null]}>
          {head}
          <TapBox box={styles.closeBox} look={styles.close} accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} testID={closeTestID}>
            <Ionicons name="close" size={18} color={menu.muted} />
          </TapBox>
        </View>
        <View style={styles.body}>
          <PanelSize.Provider value={screen}>{children}</PanelSize.Provider>
        </View>
      </PopIn>
    </View>
  );
};

export const PanelTitle = ({ icon, title }: { icon: keyof typeof Ionicons.glyphMap; title: string }) => (
  <View style={styles.title}>
    <Ionicons name={icon} size={16} color={gold.light} />
    <Text style={styles.titleText} accessibilityRole="header" numberOfLines={1}>
      {title}
    </Text>
  </View>
);

const CARD_TEST_IDS: Record<MenuTab, { card: string; close: string; label: string }> = {
  skills: { card: "plains-skills-card", close: "plains-skills-close", label: "Close skills" },
  quests: { card: "quest-card", close: "quest-card-close", label: "Close quests" },
  settings: { card: "plains-settings-card", close: "plains-settings-close", label: "Close settings" },
};

type MenuProps = { tab: MenuTab; onTab: (tab: MenuTab) => void; skillsWaiting: number; questsReady: number; onClose: () => void; children: ReactNode };

export const MenuPanel = ({ tab, onTab, skillsWaiting, questsReady, onClose, children }: MenuProps) => (
  <PanelFrame
    head={<MenuTabs tab={tab} onTab={onTab} skillsWaiting={skillsWaiting} questsReady={questsReady} />}
    onClose={onClose}
    closeLabel={CARD_TEST_IDS[tab].label}
    testID={CARD_TEST_IDS[tab].card}
    closeTestID={CARD_TEST_IDS[tab].close}
  >
    {children}
  </PanelFrame>
);

const styles = StyleSheet.create({
  scrim: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: glass.scrimDeep, alignItems: "center" },
  // Dark glass with a 1-point hairline (19 Dec 2026): it was cream in a 4-point dark green frame under a dark green
  // head band, which Daniel found "too verbose and sharp and thick".
  card: { width: "100%", borderRadius: 28, overflow: "hidden", backgroundColor: menu.card, borderWidth: 1, borderColor: menu.edge, shadowColor: menu.shadow, shadowOpacity: 0.35, shadowRadius: 30, shadowOffset: { width: 0, height: 14 }, elevation: 12 },
  head: { flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 12, paddingRight: 6, paddingTop: 8, paddingBottom: 4 },
  headWide: { paddingTop: 6, paddingBottom: 2, justifyContent: "space-between" },
  close: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: menu.raised },
  closeBox: { marginLeft: "auto" },
  body: { flexShrink: 1 },
  title: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingLeft: 4 },
  titleText: { color: menu.ink, fontSize: 17, fontWeight: "800", flexShrink: 1 },
});

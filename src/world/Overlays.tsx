import { AppIcon, type AppIconName } from "@/components/ui/icon";
import { fonts } from "@/theme";
import Ionicons from "@expo/vector-icons/Ionicons";
import { elsewhereTitle, PLACE_TITLES, type Look, type Place } from "@shared/world";
import { memo, useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { glass, hud, signal, signalColour } from "./palette";
import { Avatar } from "./Person";
import { backdropOf, BUST_BORDER, bustFigure } from "./bust";
import { ITEM_MS, LEAD_MS, overlayTiming, presenceTiming, STAGGER_MS, STAGGERED } from "./overlayTiming";
import { useBatterySaver } from "./settings";
import { PlaceThumb } from "./Thumb";
import { webStyle } from "@/lib/webOnly";

const NATIVE = Platform.OS !== "web";
const STEPS = [0, 0.25, 0.5, 0.75, 1];
const EASE_OUT = STEPS.map((k) => 1 - (1 - k) ** 3);

const PLACE_ICONS: Record<Place, string> = {
  garden: "🌿",
  chapel: "⛪",
  campfire: "🔥",
  cafe: "☕",
  beach: "🏖️",
  library: "📚",
  plains1: "⚔️",
  plains2: "⚔️",
  plains3: "⚔️",
  forest1: "🌲",
  forest2: "🌲",
  forest3: "🌴",
  beach1: "🦀",
  beach2: "🦀",
  highlands1: "⛰️",
  highlands2: "⛰️",
  highlands3: "⛰️",
  ruins1: "🏛️",
  ruins2: "🏛️",
  ruins3: "🏛️",
  mountains1: "🏔️",
  mountains2: "🏔️",
  mountains3: "🏔️",
  desert1: "🌵",
  desert2: "🌵",
  desert3: "🌵",
  outpost: "⛺",
  caverns1: "🦇",
  caverns2: "🦇",
  caverns3: "🦇",
  metro1: "🚇",
  metro2: "🚇",
  metro3: "🚇",
  metro4: "🚇",
  cloudtop: "☁️",
  temple: "🏛️",
  cellar: "🫖",
  quarry: "🏮",
  terraces1: "🌸",
  terraces2: "🌸",
  terraces3: "🌸",
  terraces4: "🌸",
  cloudtop2: "☁️",
  cloudtop3: "☁️",
  caverns4: "🕷️",
  cavecamp: "🏮",
  home: "🏠",
  backyard: "🌱",
};

export const placeLabel = (place: Place) => `${PLACE_ICONS[place]} ${PLACE_TITLES[place]}`;

export const elsewhereLabel = (place: Place) => `${PLACE_ICONS[place]} ${elsewhereTitle(place)}`;

const EVERY_ITEM = STAGGERED + 1;
/** A place tile's picture, wide enough to fill a tile whether two or three share the row; the tile crops it. */
const THUMB_WIDTH = 130;

type OverlayClock = { mounted: boolean; clock: Animated.Value; calm: boolean };

export const useOverlayClock = (open: boolean, items = EVERY_ITEM): OverlayClock => {
  const calm = useBatterySaver();
  const [mounted, setMounted] = useState(open);
  const [clock] = useState(() => new Animated.Value(open ? overlayTiming(true, items, calm).toValue : 0));
  if (open && !mounted) setMounted(true);
  useEffect(() => {
    if (!mounted) return;
    const run = Animated.timing(clock, { ...overlayTiming(open, items, calm), easing: Easing.linear, useNativeDriver: NATIVE });
    run.start(({ finished }) => {
      if (finished && !open) setMounted(false);
    });
    return () => run.stop();
  }, [open, mounted, calm, items, clock]);
  return { mounted, clock, calm };
};

export const usePresence = (open: boolean) => {
  const calm = useBatterySaver();
  const [mounted, setMounted] = useState(open);
  const [shown] = useState(() => new Animated.Value(0));
  if (open && !mounted) setMounted(true);
  useEffect(() => {
    if (!mounted) return;
    const run = Animated.timing(shown, {
      ...presenceTiming(open, calm),
      easing: open ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: NATIVE,
    });
    run.start(({ finished }) => {
      if (finished && !open) setMounted(false);
    });
    return () => run.stop();
  }, [open, mounted, calm, shown]);
  return { mounted, shown, calm };
};

type Clock = Animated.Value;

const eased = (clock: Clock, start: number, from: number, to: number) =>
  clock.interpolate({
    inputRange: STEPS.map((k) => start + k * ITEM_MS),
    outputRange: EASE_OUT.map((e) => from + (to - from) * e),
    extrapolate: "clamp",
  });

export const scrimStyle = ({ clock }: OverlayClock) => ({ opacity: eased(clock, 0, 0, 1) });

export const popStyle = ({ clock, calm }: OverlayClock) =>
  calm
    ? { opacity: eased(clock, 0, 0, 1) }
    : {
        opacity: eased(clock, 0, 0, 1),
        transform: [{ translateY: eased(clock, 0, -12, 0) }, { scale: eased(clock, 0, 0.94, 1) }],
      };

export const itemStyle = ({ clock, calm }: OverlayClock, index: number) => {
  if (calm) return null;
  const start = LEAD_MS + Math.min(index, STAGGERED) * STAGGER_MS;
  return { opacity: eased(clock, start, 0, 1), transform: [{ translateY: eased(clock, start, -8, 0) }] };
};

export const blurBehind = webStyle(Platform.OS === "web" ? { backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)" } : {});

const BUST_POSE = { x: 0, z: 0, walking: false, arrivesAt: 0, heading: 0 };

export const Bust = memo(function Bust({ look, size }: { look: Look; size: number }) {
  return (
    <View pointerEvents="none" style={[styles.bust, { width: size, height: size, borderRadius: size / 2, backgroundColor: backdropOf(look) }]}>
      <Avatar figure={bustFigure(look, size)} pose={BUST_POSE} look={look} t={0} seed={0} shadow={false} />
    </View>
  );
});

const QUALITY = ["unknown", "poor", "fair", "good", "great"] as const;

export const connectionLabel = (bars: number | undefined) => `Connection ${QUALITY[bars ?? 0]}`;

export const SignalBars = ({ bars, size = 16 }: { bars?: number; size?: number }) => {
  const lit = bars ?? 0;
  const colour = lit > 0 ? signalColour(lit) : signal.offOnGlass;
  return (
    <View style={[styles.bars, { height: size, gap: size * 0.12 }]} accessible accessibilityLabel={connectionLabel(bars)}>
      {[1, 2, 3, 4].map((n) => (
        <View
          key={n}
          style={{
            width: size * 0.17,
            height: size * (0.3 + 0.233 * (n - 1)),
            borderRadius: size * 0.06,
            backgroundColor: n <= lit ? colour : signal.offOnGlass,
          }}
        />
      ))}
    </View>
  );
};

export const WifiBars = ({ bars, size = 20, off = signal.offOnCard }: { bars?: number; size?: number; off?: string }) => {
  const lit = bars ?? 0;
  const colour = lit > 0 ? signalColour(lit) : off;
  const cx = size / 2;
  const cy = size * 0.86;
  const stroke = size * 0.11;
  const dot = size * 0.09;
  return (
    <View style={{ width: size, height: size * 0.92, overflow: "hidden" }} pointerEvents="none">
      {[0.3, 0.52, 0.74].map((k, i) => {
        const radius = size * k;
        return (
          <View
            key={k}
            style={{
              position: "absolute",
              left: cx - radius,
              top: cy - radius,
              width: radius * 2,
              height: radius * 2,
              borderRadius: radius,
              borderWidth: stroke,
              borderColor: "transparent",
              borderTopColor: i + 2 <= lit ? colour : off,
            }}
          />
        );
      })}
      <View style={{ position: "absolute", left: cx - dot, top: cy - dot, width: dot * 2, height: dot * 2, borderRadius: dot, backgroundColor: lit > 0 ? colour : off }} />
    </View>
  );
};

export type MenuEntry = {
  id: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  /**
   * Where it sits: "you" (your outfit and bag, side by side), "place" (a
   * picture of somewhere to go) or "action" (settings and leave, along the
   * bottom).
   */
  group: "you" | "place" | "action";
  tone?: "leave";
  /** A picture in place of the icon: your own bust for Outfit. */
  art?: ReactNode;
  /** The place a "place" entry goes to, drawn as its thumbnail. */
  place?: Place;
  accessibilityLabel?: string;
  onPress: () => void;
};

const GROUPS = ["you", "place", "action"] as const;
const THUMB_HEIGHT = 72;

export const WorldMenu = ({
  open,
  top,
  entries,
  onClose,
}: {
  open: boolean;
  top: number;
  entries: readonly MenuEntry[];
  onClose: () => void;
}) => {
  const rows = GROUPS.map((group) => entries.filter((entry) => entry.group === group)).filter((row) => row.length > 0);
  const overlay = useOverlayClock(open, rows.length);
  if (!overlay.mounted) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={open ? "box-none" : "none"}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close menu" testID="world-menu-close">
        <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, scrimStyle(overlay)]} />
      </Pressable>
      <Animated.View style={[styles.menu, blurBehind, { top }, popStyle(overlay)]} testID="world-menu">
        {rows.map((row, i) => {
          // Three buttons side by side leave a label about 27 points: stack each icon over its label instead.
          const stacked = row.length > 2;
          return (
          <Animated.View key={row[0].group} style={[styles.menuRow, itemStyle(overlay, i)]}>
            {row.map((entry) => (
              <Pressable
                key={entry.id}
                onPress={entry.onPress}
                accessibilityRole="button"
                accessibilityLabel={entry.accessibilityLabel ?? entry.label}
                testID={`world-menu-${entry.id}`}
                style={({ pressed }) => [
                  entry.group === "place" ? styles.placeTile : entry.group === "you" ? styles.youTile : stacked ? styles.placeStacked : styles.place,
                  entry.tone === "leave" && styles.leave,
                  pressed && styles.rowPressed,
                ]}
              >
                {entry.group === "place" && entry.place ? (
                  <>
                    <PlaceThumb place={entry.place} width={THUMB_WIDTH} height={THUMB_HEIGHT} />
                    <View style={styles.thumbTag}>
                      <Text style={styles.thumbTagText} numberOfLines={1}>
                        {entry.label}
                      </Text>
                    </View>
                  </>
                ) : (
                  <>
                    {entry.art ?? (
                      <View style={[styles.placeIcon, entry.tone === "leave" && styles.leaveIcon]}>
                        <Ionicons name={entry.icon} size={19} color={glass.text} />
                      </View>
                    )}
                    <Text style={stacked ? styles.placeTitleStacked : styles.placeTitle} numberOfLines={1}>
                      {entry.label}
                    </Text>
                  </>
                )}
              </Pressable>
            ))}
          </Animated.View>
          );
        })}
      </Animated.View>
    </View>
  );
};

export const LeaveDialog = ({ open, onStay, onLeave }: { open: boolean; onStay: () => void; onLeave: () => void }) => {
  const overlay = useOverlayClock(open, 3);
  if (!overlay.mounted) return null;
  return (
    <View style={[StyleSheet.absoluteFill, styles.centre]} pointerEvents={open ? "box-none" : "none"}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onStay} accessibilityRole="button" accessibilityLabel="Stay" testID="world-leave-scrim">
        <Animated.View style={[StyleSheet.absoluteFill, styles.scrimDeep, scrimStyle(overlay)]} />
      </Pressable>
      <Animated.View style={[styles.dialog, blurBehind, popStyle(overlay)]} testID="world-leave-dialog" role="dialog" aria-modal aria-label="Leave the World?">
        <Animated.View style={[styles.door, itemStyle(overlay, 0)]}>
          <Ionicons name="exit-outline" size={30} color={glass.text} />
        </Animated.View>
        <Animated.View style={itemStyle(overlay, 1)}>
          <Text style={styles.dialogTitle} accessibilityRole="header">
            Leave the World?
          </Text>
        </Animated.View>
        <Animated.View style={[styles.dialogButtons, itemStyle(overlay, 2)]}>
          <Pressable onPress={onStay} accessibilityRole="button" testID="world-leave-stay" style={({ pressed }) => [styles.dialogButton, pressed && styles.rowPressed]}>
            <Text style={styles.dialogButtonText}>Stay</Text>
          </Pressable>
          <Pressable
            onPress={onLeave}
            accessibilityRole="button"
            testID="world-leave-confirm"
            style={({ pressed }) => [styles.dialogButton, styles.dialogLeave, pressed && styles.rowPressed]}
          >
            <Ionicons name="exit-outline" size={17} color={hud.onAccent} />
            <Text style={styles.dialogButtonText}>Leave</Text>
          </Pressable>
        </Animated.View>
      </Animated.View>
    </View>
  );
};

export const DevotionalPromptDialog = ({
  open,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) => {
  const overlay = useOverlayClock(open, 3);
  if (!overlay.mounted) return null;
  return (
    <View style={[StyleSheet.absoluteFill, styles.centre]} pointerEvents={open ? "box-none" : "none"}>
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onCancel}
        accessibilityRole="button"
        accessibilityLabel="Not now"
        testID="world-devotional-scrim"
      >
        <Animated.View style={[StyleSheet.absoluteFill, styles.scrimDeep, scrimStyle(overlay)]} />
      </Pressable>
      <Animated.View style={[styles.dialog, blurBehind, popStyle(overlay)]} testID="world-devotional-dialog" role="dialog" aria-modal aria-label="Daily devotional">
        <Animated.View style={[styles.devotionalIcon, itemStyle(overlay, 0)]}>
          <Ionicons name="book-outline" size={30} color={glass.text} />
        </Animated.View>
        <Animated.View style={itemStyle(overlay, 1)}>
          <Text style={styles.dialogTitle} accessibilityRole="header">
            Daily devotional
          </Text>
          <Text style={styles.dialogText}>Open your devotionals?</Text>
        </Animated.View>
        <Animated.View style={[styles.dialogButtons, itemStyle(overlay, 2)]}>
          <Pressable
            onPress={onCancel}
            accessibilityRole="button"
            testID="world-devotional-cancel"
            style={({ pressed }) => [styles.dialogButton, pressed && styles.rowPressed]}
          >
            <Text style={styles.dialogButtonText}>Not now</Text>
          </Pressable>
          <Pressable
            onPress={onConfirm}
            accessibilityRole="button"
            testID="world-devotional-confirm"
            style={({ pressed }) => [styles.dialogButton, styles.dialogPrimary, pressed && styles.rowPressed]}
          >
            <Ionicons name="book-outline" size={17} color={glass.text} />
            <Text style={styles.dialogButtonText}>Open</Text>
          </Pressable>
        </Animated.View>
      </Animated.View>
    </View>
  );
};

/**
 * On web, while a dialog is open: focus its first field, keep Tab and Shift+Tab
 * among its own controls, and when it closes hand focus back to whatever had it
 * before (the button that opened it), if that is still on the page.
 */
export const useWebFocusTrap = (open: boolean) => {
  const box = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (Platform.OS !== "web" || !open || typeof document === "undefined") return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const node: unknown = box.current;
    if (!(node instanceof HTMLElement)) return;
    const stops = () =>
      [...node.querySelectorAll<HTMLElement>('input, textarea, [tabindex]:not([tabindex="-1"])')].filter(
        (el) => !el.hasAttribute("disabled") && el.getAttribute("aria-disabled") !== "true"
      );
    stops()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const list = stops();
      if (list.length === 0) return;
      const at = document.activeElement instanceof HTMLElement ? list.indexOf(document.activeElement) : -1;
      const next = e.shiftKey ? (at <= 0 ? list.length - 1 : at - 1) : at === -1 || at === list.length - 1 ? 0 : at + 1;
      e.preventDefault();
      list[next].focus();
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      if (opener?.isConnected) opener.focus();
    };
  }, [open]);
  return box;
};

/** The second step of buying an animal: name it (a default is filled in), then Buy. Closing buys nothing. */
export const NameAnimalDialog = ({
  open,
  top,
  title,
  text,
  art,
  name,
  maxLength,
  price,
  buyLabel,
  canBuy,
  busy,
  error,
  onName,
  onCancel,
  onBuy,
}: {
  open: boolean;
  top: number;
  title: string;
  text: string;
  art: ReactNode;
  name: string;
  maxLength: number;
  price: ReactNode;
  buyLabel: string;
  canBuy: boolean;
  busy: boolean;
  error: string | null;
  onName: (name: string) => void;
  onCancel: () => void;
  onBuy: () => void;
}) => {
  const overlay = useOverlayClock(open, 4);
  const box = useWebFocusTrap(open && overlay.mounted);
  if (!overlay.mounted) return null;
  return (
    <View style={[StyleSheet.absoluteFill, styles.topDialog, { paddingTop: top + 24 }]} pointerEvents={open ? "box-none" : "none"}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} disabled={busy} accessibilityRole="button" accessibilityLabel="Cancel" testID="world-name-animal-scrim">
        <Animated.View style={[StyleSheet.absoluteFill, styles.scrimDeep, scrimStyle(overlay)]} />
      </Pressable>
      <Animated.View style={[styles.dialog, blurBehind, popStyle(overlay)]} testID="world-name-animal-dialog" role="dialog" aria-modal aria-label={title} ref={box}>
        <Animated.View style={itemStyle(overlay, 0)}>{art}</Animated.View>
        <Animated.View style={itemStyle(overlay, 1)}>
          <Text style={styles.dialogTitle} accessibilityRole="header">
            {title}
          </Text>
          <Text style={styles.dialogText}>{text}</Text>
        </Animated.View>
        <Animated.View style={[styles.nameField, itemStyle(overlay, 2)]}>
          <TextInput
            value={name}
            onChangeText={onName}
            maxLength={maxLength}
            autoFocus={Platform.OS !== "web"}
            selectTextOnFocus
            returnKeyType="done"
            accessibilityLabel="Name"
            style={styles.nameInput}
            testID="world-name-animal-input"
          />
          {error ? <Text style={styles.nameError}>{error}</Text> : null}
        </Animated.View>
        <Animated.View style={[styles.dialogButtons, itemStyle(overlay, 3)]}>
          <Pressable
            onPress={onCancel}
            disabled={busy}
            accessibilityRole="button"
            testID="world-name-animal-cancel"
            style={({ pressed }) => [styles.dialogButton, busy && styles.dialogOff, pressed && styles.rowPressed]}
          >
            <Text style={styles.dialogButtonText}>Cancel</Text>
          </Pressable>
          <Pressable
            onPress={onBuy}
            disabled={!canBuy}
            accessibilityRole="button"
            accessibilityLabel={buyLabel}
            testID="world-name-animal-buy"
            style={({ pressed }) => [styles.dialogButton, styles.dialogLeave, !canBuy && styles.dialogOff, pressed && styles.rowPressed]}
          >
            {price}
          </Pressable>
        </Animated.View>
      </Animated.View>
    </View>
  );
};

export const GlassPill = ({
  label,
  icon,
  onPress,
  disabled = false,
  testID,
  accessibilityLabel,
  tone = "plain",
}: {
  label?: string;
  icon?: AppIconName;
  onPress: () => void;
  disabled?: boolean;
  testID?: string;
  accessibilityLabel?: string;
  tone?: "plain" | "accent";
}) => (
  <Pressable
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="button"
    accessibilityLabel={accessibilityLabel ?? label}
    accessibilityState={{ disabled }}
    testID={testID}
    style={({ pressed }) => [styles.pillTap, !label && styles.pillTapIcon, disabled && styles.pillDisabled, pressed && styles.rowPressed]}
  >
    <View style={[styles.pill, tone === "accent" && styles.pillAccent]}>
      {icon ? <AppIcon name={icon} size={14} color={glass.text} /> : null}
      {label ? <Text style={styles.pillText}>{label}</Text> : null}
    </View>
  </Pressable>
);

const styles = StyleSheet.create({
  scrim: { backgroundColor: glass.scrim },
  bust: { overflow: "hidden", borderWidth: BUST_BORDER, borderColor: glass.edge },
  bars: { flexDirection: "row", alignItems: "flex-end" },
  menu: {
    position: "absolute",
    left: 14,
    width: 270,
    maxWidth: "92%",
    padding: 8,
    gap: 6,
    borderRadius: 22,
    backgroundColor: glass.panel,
    borderWidth: 1.5,
    borderColor: glass.edge,
    transformOrigin: "top left",
  },
  menuRow: { flexDirection: "row", gap: 6 },
  youTile: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8, height: 56, paddingHorizontal: 8, borderRadius: 16, backgroundColor: glass.row },
  placeTile: { flex: 1, height: THUMB_HEIGHT, borderRadius: 14, overflow: "hidden", borderWidth: 1.5, borderColor: glass.edge, alignItems: "center", justifyContent: "flex-end" },
  thumbTag: { position: "absolute", bottom: 5, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, backgroundColor: hud.forest, maxWidth: "92%" },
  thumbTagText: { color: hud.cream, fontSize: 11.5, fontWeight: "800" },
  leave: { backgroundColor: "transparent", borderWidth: 1, borderColor: glass.edge },
  leaveIcon: { backgroundColor: hud.accent },
  centre: { alignItems: "center", justifyContent: "center" },
  scrimDeep: { backgroundColor: glass.scrimDeep },
  dialog: {
    width: 300,
    maxWidth: "88%",
    alignItems: "center",
    gap: 12,
    padding: 20,
    borderRadius: 26,
    backgroundColor: glass.panel,
    borderWidth: 1.5,
    borderColor: glass.edge,
  },
  door: { width: 58, height: 58, borderRadius: 29, alignItems: "center", justifyContent: "center", backgroundColor: hud.accent },
  devotionalIcon: { width: 58, height: 58, borderRadius: 29, alignItems: "center", justifyContent: "center", backgroundColor: hud.primary },
  dialogTitle: { fontFamily: fonts.display, fontSize: 21, color: glass.text, textAlign: "center", letterSpacing: -0.3 },
  dialogText: { color: glass.muted, fontSize: 14, lineHeight: 19, textAlign: "center", marginTop: 6 },
  dialogButtons: { flexDirection: "row", gap: 10, alignSelf: "stretch", marginTop: 4 },
  dialogButton: { flex: 1, flexDirection: "row", gap: 6, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", backgroundColor: glass.row, borderWidth: 1, borderColor: glass.edge },
  dialogLeave: { backgroundColor: hud.accent, borderColor: hud.accent },
  dialogPrimary: { backgroundColor: hud.primary, borderColor: hud.primary },
  dialogButtonText: { color: glass.text, fontFamily: fonts.display, fontSize: 16 },
  place: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, height: 52, paddingHorizontal: 8, borderRadius: 16, backgroundColor: glass.row },
  rowPressed: { opacity: 0.7 },
  topDialog: { alignItems: "center" },
  dialogOff: { opacity: 0.45 },
  nameField: { alignSelf: "stretch", gap: 6 },
  nameInput: { height: 44, paddingHorizontal: 14, borderRadius: 14, backgroundColor: glass.rowPressed, color: glass.text, fontSize: 17, fontWeight: "700", textAlign: "center" },
  nameError: { color: glass.error, fontSize: 12.5, textAlign: "center" },
  placeIcon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: glass.row },
  placeTitle: { flex: 1, fontFamily: fonts.display, fontSize: 16, color: glass.text },
  placeStacked: { flex: 1, alignItems: "center", justifyContent: "center", gap: 3, height: 68, paddingHorizontal: 4, borderRadius: 16, backgroundColor: glass.row },
  placeTitleStacked: { fontFamily: fonts.display, fontSize: 13, color: glass.text, textAlign: "center" },
  // The 30pt pill in a 44pt tap box (the web has no hitSlop); the margins hand back what the box adds, so rows keep their height.
  pillTap: { minHeight: 44, marginVertical: -7, borderRadius: 22, justifyContent: "center" },
  // An icon alone is a 40pt pill: its box is 44pt wide too.
  pillTapIcon: { minWidth: 44, marginHorizontal: -2, alignItems: "center" },
  pill: { flexDirection: "row", alignItems: "center", gap: 4, height: 30, paddingHorizontal: 12, borderRadius: 15, backgroundColor: glass.row, borderWidth: 1, borderColor: glass.edge },
  pillAccent: { backgroundColor: hud.accent, borderColor: hud.accent },
  pillDisabled: { opacity: 0.45 },
  pillText: { color: glass.text, fontSize: 13, fontWeight: "700" },
});

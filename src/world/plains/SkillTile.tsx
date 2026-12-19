import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { USE_NATIVE_DRIVER } from "@/theme";
import { gold, menu, plains as colours } from "../palette";

/** `closed` is the upgrade of a pair that wasn't chosen: grey for good, with no lock to open. */
type TileState = "locked" | "learnable" | "learned" | "maxed" | "closed";

export const tileState = (at: number, max: number, open: boolean): TileState => (at >= max ? "maxed" : at > 0 ? "learned" : open ? "learnable" : "locked");

type Props = {
  icon: keyof typeof Ionicons.glyphMap;
  at: number;
  max: number;
  state: TileState;
  size: number;
  selected: boolean;
  slotKey: string | null;
  pop: number;
  label: string;
  onPress: () => void;
  testID: string;
  levelTestID: string;
  /** An upgrade that isn't yours yet has no rank to show. */
  ranked?: boolean;
  /** The least width and height of what can be tapped: a small tile (a layer 3 on a short phone) still takes a 44-point tap. */
  minBox?: number;
  /** Shown in a bubble over the tile while it is held: where the tree has no room to name it under the tile. */
  name?: string | undefined;
  /**
   * Which way the bubble runs from the tile: from its left edge rightward on the tree's left edge, from its right edge
   * leftward on the right, centred between, so a long name stays inside the board (Fable on #1022).
   */
  bubble?: "start" | "center" | "end";
  /** Told when the tile is held and let go, so the tree can draw the held tile's column over its neighbours. */
  onHold?: (held: boolean) => void;
  /** A learned skill a point can raise again: it keeps its green fill and takes the gold edge (CodeRabbit on #1022). */
  ready?: boolean;
};

/** Under this a tile is small: its rank pill shrinks to its corner, clear of its icon. */
const SMALL_TILE = 34;

const PUNCH_MS = 80;
const BURST_MS = 750;

export const SkillTile = ({ icon, at, max, state, size, selected, slotKey, pop, label, onPress, testID, levelTestID, ranked = true, minBox = 0, name, bubble = "center", onHold, ready = false }: Props) => {
  const [punch] = useState(() => new Animated.Value(0));
  const [burst] = useState(() => new Animated.Value(0));
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (pop === 0) return;
    punch.setValue(0);
    burst.setValue(1);
    const run = Animated.parallel([
      Animated.sequence([
        Animated.timing(punch, { toValue: 1, duration: PUNCH_MS, useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.spring(punch, { toValue: 0, friction: 4, tension: 160, useNativeDriver: USE_NATIVE_DRIVER }),
      ]),
      Animated.timing(burst, { toValue: 0, duration: BURST_MS, useNativeDriver: USE_NATIVE_DRIVER }),
    ]);
    run.start();
    return () => run.stop();
  }, [pop, punch, burst]);
  const scale = punch.interpolate({ inputRange: [0, 1], outputRange: [1, 1.14] });
  const ringScale = burst.interpolate({ inputRange: [0, 1], outputRange: [1.35, 1] });
  const rise = burst.interpolate({ inputRange: [0, 1], outputRange: [-26, 0] });
  const tileLook = state === "maxed" ? styles.maxed : state === "learned" ? styles.learned : state === "learnable" ? styles.learnable : state === "closed" ? styles.closed : styles.locked;
  const iconColour = state === "maxed" ? menu.onGold : state === "locked" ? menu.faint : state === "closed" ? menu.muted : menu.ink;
  const radius = size / 2;
  const box = Math.max(size + 12, minBox);
  const small = size < SMALL_TILE;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={
        name
          ? () => {
              setHeld(true);
              onHold?.(true);
            }
          : undefined
      }
      onPressOut={() => {
        if (!held) return;
        setHeld(false);
        onHold?.(false);
      }}
      delayLongPress={HOLD_MS}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      testID={testID}
      style={({ pressed }) => [styles.box, { width: box, height: box }, pressed && styles.pressed]}
    >
      <Animated.View style={[styles.lift, { transform: [{ scale }] }]}>
        <Animated.View pointerEvents="none" style={[styles.ring, { width: size + 8, height: size + 8, borderRadius: radius + 4, opacity: burst, transform: [{ scale: ringScale }] }]} />
        {/* Outside the tile, on the board: it shows on a gold tile as well, where a cream edge didn't (Fable on #1022). */}
        {selected ? <View pointerEvents="none" style={[styles.selected, { width: size + 8, height: size + 8, borderRadius: radius + 4 }]} /> : null}
        <View style={[styles.tile, tileLook, ready && state === "learned" ? styles.ready : null, { width: size, height: size, borderRadius: radius }]}>
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.glow, { borderRadius: radius, opacity: burst }]} />
          <Ionicons name={icon} size={Math.round(size * 0.44)} color={iconColour} />
        </View>
        {ranked ? (
          <View style={[styles.rank, small ? styles.rankSmall : null, small ? { top: (box - size) / 2 - 9, right: (box - size) / 2 - 12 } : null, state === "maxed" ? styles.rankMax : state === "learnable" ? styles.rankOpen : null]} pointerEvents="none">
            <Text style={[styles.rankText, small ? styles.rankTextSmall : null, state === "maxed" ? styles.rankTextMax : null]} testID={levelTestID}>{`${at}/${max}`}</Text>
          </View>
        ) : null}
        {slotKey ? (
          <View style={styles.slot} pointerEvents="none">
            <Text style={styles.slotText}>{slotKey}</Text>
          </View>
        ) : null}
        <Animated.Text pointerEvents="none" style={[styles.plusOne, { opacity: burst, transform: [{ translateY: rise }] }]}>
          +1
        </Animated.Text>
      </Animated.View>
      {held && name ? (
        <View style={[styles.bubbleSpot, bubble === "start" ? { left: (box - size) / 2, alignItems: "flex-start" } : bubble === "end" ? { right: (box - size) / 2, alignItems: "flex-end" } : { left: (box - BUBBLE_ROOM) / 2 }]} pointerEvents="none" importantForAccessibility="no-hide-descendants" testID={`${testID}-name`}>
          <Text style={styles.bubble} numberOfLines={1}>
            {name}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
};

/** How long a tile is held before its name shows. */
const HOLD_MS = 350;
/** The room the name bubble is centred in, wider than any skill's name. */
const BUBBLE_ROOM = 160;

// Round tiles with 1-point edges, filled softly once learned: green while ranks are still to come, gold at the top
// (19 Dec 2026). They were rounded squares in 2-point frames, with a rank meter under the icon as well as the pill.
const styles = StyleSheet.create({
  box: { alignItems: "center", justifyContent: "center" },
  lift: { alignSelf: "stretch", flex: 1, alignItems: "center", justifyContent: "center" },
  ring: { position: "absolute", borderWidth: 2, borderColor: gold.light },
  plusOne: { position: "absolute", top: -6, alignSelf: "center", color: gold.light, fontSize: 15, fontWeight: "900", textShadowColor: colours.textShadow, textShadowRadius: 3 },
  pressed: { opacity: 0.8 },
  tile: { alignItems: "center", justifyContent: "center", borderWidth: 1, overflow: "hidden" },
  locked: { backgroundColor: menu.well, borderColor: menu.edge, borderStyle: "dashed" },
  learnable: { backgroundColor: menu.goldFill, borderColor: gold.light, borderWidth: 1.5 },
  // Faded, but still readable with no name under it on a phone on its side (Fable on #1022).
  closed: { backgroundColor: menu.well, borderColor: menu.edge, opacity: 0.7 },
  learned: { backgroundColor: menu.greenFill, borderColor: menu.green },
  ready: { borderColor: gold.light, borderWidth: 1.5 },
  maxed: { backgroundColor: gold.light, borderColor: gold.light },
  selected: { position: "absolute", borderWidth: 2, borderColor: menu.ink },
  glow: { backgroundColor: colours.skillGlow },
  rank: { position: "absolute", top: 0, right: 0, minWidth: 26, height: 17, paddingHorizontal: 4, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: menu.card, borderWidth: 1, borderColor: menu.edge },
  rankOpen: { borderColor: gold.light },
  // Off the small tile's top-right corner, so its icon shows (Fable on #1019).
  rankSmall: { minWidth: 22, height: 14, paddingHorizontal: 3, borderRadius: 7 },
  rankTextSmall: { fontSize: 8 },
  rankMax: { backgroundColor: gold.light, borderColor: menu.card },
  rankText: { color: menu.ink, fontSize: 10, fontWeight: "800", fontVariant: ["tabular-nums"] },
  rankTextMax: { color: menu.onGold },
  slot: { position: "absolute", top: 0, left: 0, minWidth: 16, height: 16, alignItems: "center", justifyContent: "center" },
  slotText: { color: menu.muted, fontSize: 10, fontWeight: "800" },
  bubbleSpot: { position: "absolute", bottom: "100%", width: BUBBLE_ROOM, alignItems: "center", zIndex: 10 },
  bubble: { color: menu.ink, fontSize: 12, fontWeight: "700", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, overflow: "hidden", backgroundColor: menu.card, borderWidth: 1, borderColor: menu.edge },
});

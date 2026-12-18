import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { USE_NATIVE_DRIVER } from "@/theme";
import { gold, hud, plains as colours } from "../palette";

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
};

/** Under this a tile is small: its rank pill and lock shrink to its corners, clear of its icon. */
const SMALL_TILE = 34;

const PUNCH_MS = 80;
const BURST_MS = 750;

export const SkillTile = ({ icon, at, max, state, size, selected, slotKey, pop, label, onPress, testID, levelTestID, ranked = true, minBox = 0 }: Props) => {
  const [punch] = useState(() => new Animated.Value(0));
  const [burst] = useState(() => new Animated.Value(0));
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
  const iconColour = state === "maxed" ? gold.light : state === "locked" || state === "closed" ? colours.skillEdge : hud.cream;
  const radius = size * 0.24;
  const box = Math.max(size + 12, minBox);
  const small = size < SMALL_TILE;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }} testID={testID} style={({ pressed }) => [styles.box, { width: box, height: box }, pressed && styles.pressed]}>
      <Animated.View style={[styles.lift, { transform: [{ scale }] }]}>
        <Animated.View pointerEvents="none" style={[styles.ring, { width: size + 8, height: size + 8, borderRadius: radius + 4, opacity: burst, transform: [{ scale: ringScale }] }]} />
        <View style={[styles.tile, tileLook, { width: size, height: size, borderRadius: radius }, selected && styles.selected]}>
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.glow, { borderRadius: radius, opacity: burst }]} />
          <Ionicons name={icon} size={Math.round(size * 0.46)} color={iconColour} />
          {state === "locked" ? (
            <View style={small ? styles.lockSmall : styles.lock} pointerEvents="none">
              <Ionicons name="lock-closed" size={small ? 7 : 10} color={hud.cream} />
            </View>
          ) : null}
          {ranked ? (
            <View style={[styles.meter, slotKey ? styles.meterAfterKey : null]} pointerEvents="none">
              <View style={[styles.meterFill, state === "maxed" ? styles.meterMax : null, { width: `${(100 * at) / max}%` }]} />
            </View>
          ) : null}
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
    </Pressable>
  );
};

const styles = StyleSheet.create({
  box: { alignItems: "center", justifyContent: "center" },
  lift: { alignSelf: "stretch", flex: 1, alignItems: "center", justifyContent: "center" },
  ring: { position: "absolute", borderWidth: 3, borderColor: gold.light },
  plusOne: { position: "absolute", top: -6, alignSelf: "center", color: gold.light, fontSize: 15, fontWeight: "900", textShadowColor: colours.textShadow, textShadowRadius: 3 },
  pressed: { opacity: 0.8 },
  tile: { alignItems: "center", justifyContent: "center", borderWidth: 2, overflow: "hidden" },
  locked: { backgroundColor: colours.skillTileLocked, borderColor: colours.skillLine, borderStyle: "dashed" },
  learnable: { backgroundColor: colours.skillTileLocked, borderColor: gold.light },
  closed: { backgroundColor: colours.skillTileLocked, borderColor: colours.skillLine, opacity: 0.55 },
  learned: { backgroundColor: colours.skillTile, borderColor: colours.skillLineOn },
  maxed: { backgroundColor: colours.skillTileMax, borderColor: gold.light },
  selected: { borderColor: hud.cream, borderWidth: 3, borderStyle: "solid" },
  glow: { backgroundColor: colours.skillGlow },
  lock: { position: "absolute", left: 5, top: 5 },
  lockSmall: { position: "absolute", left: 2, top: 1 },
  meter: { position: "absolute", left: 6, right: 6, bottom: 5, height: 4, borderRadius: 2, backgroundColor: colours.skillLine, overflow: "hidden" },
  meterAfterKey: { left: 18 },
  meterFill: { height: 4, borderRadius: 2, backgroundColor: colours.skillLineOn },
  meterMax: { backgroundColor: gold.light },
  rank: { position: "absolute", top: 0, right: 0, minWidth: 30, height: 20, paddingHorizontal: 5, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: colours.skillBadge, borderWidth: 1.5, borderColor: colours.skillLineOn },
  rankOpen: { borderColor: gold.light },
  // Off the small tile's top-right corner, so its icon shows (Fable on #1019).
  rankSmall: { minWidth: 22, height: 14, paddingHorizontal: 3, borderRadius: 7, borderWidth: 1 },
  rankTextSmall: { fontSize: 8 },
  rankMax: { backgroundColor: gold.light, borderColor: gold.light },
  rankText: { color: hud.cream, fontSize: 11, fontWeight: "900", fontVariant: ["tabular-nums"] },
  rankTextMax: { color: colours.skillBadge },
  slot: { position: "absolute", bottom: 0, left: 0, minWidth: 20, height: 20, paddingHorizontal: 4, borderRadius: 6, alignItems: "center", justifyContent: "center", backgroundColor: colours.skillBadge, borderWidth: 1.5, borderColor: hud.cream },
  slotText: { color: hud.cream, fontSize: 10, fontWeight: "900" },
});

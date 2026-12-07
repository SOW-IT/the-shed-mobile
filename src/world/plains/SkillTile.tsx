import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { gold, hud, plains as colours } from "../palette";

export type TileState = "locked" | "learnable" | "learned" | "maxed";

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
};

const POP_MS = 520;

export const SkillTile = ({ icon, at, max, state, size, selected, slotKey, pop, label, onPress, testID, levelTestID }: Props) => {
  const [burst] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (pop === 0) return;
    burst.setValue(1);
    const run = Animated.timing(burst, { toValue: 0, duration: POP_MS, useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [pop, burst]);
  const scale = burst.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] });
  const tileLook = state === "maxed" ? styles.maxed : state === "learned" ? styles.learned : state === "learnable" ? styles.learnable : styles.locked;
  const iconColour = state === "maxed" ? gold.light : state === "locked" ? colours.skillEdge : hud.cream;
  const iconFade = state === "learnable" ? styles.faded : null;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }} testID={testID} style={({ pressed }) => [styles.box, { width: size + 12, height: size + 12 }, pressed && styles.pressed]}>
      <Animated.View style={[styles.tile, tileLook, { width: size, height: size, borderRadius: size * 0.24, transform: [{ scale }] }, selected && styles.selected]}>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.glow, { borderRadius: size * 0.24, opacity: burst }]} />
        <View style={iconFade}>
          <Ionicons name={icon} size={Math.round(size * 0.46)} color={iconColour} />
        </View>
        {state === "locked" ? (
          <View style={styles.lock} pointerEvents="none">
            <Ionicons name="lock-closed" size={10} color={hud.cream} />
          </View>
        ) : null}
        <View style={styles.meter} pointerEvents="none">
          <View style={[styles.meterFill, state === "maxed" ? styles.meterMax : null, { width: `${(100 * at) / max}%` }]} />
        </View>
      </Animated.View>
      <View style={[styles.rank, state === "maxed" ? styles.rankMax : state === "learnable" ? styles.rankOpen : null]} pointerEvents="none">
        <Text style={[styles.rankText, state === "maxed" ? styles.rankTextMax : null]} testID={levelTestID}>{`${at}/${max}`}</Text>
      </View>
      {slotKey ? (
        <View style={styles.slot} pointerEvents="none">
          <Text style={styles.slotText}>{slotKey}</Text>
        </View>
      ) : null}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  box: { alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.8 },
  tile: { alignItems: "center", justifyContent: "center", borderWidth: 2, overflow: "hidden" },
  locked: { backgroundColor: colours.skillTileLocked, borderColor: colours.skillLine, borderStyle: "dashed" },
  learnable: { backgroundColor: colours.skillTileLocked, borderColor: colours.skillLineOn, borderStyle: "dashed" },
  learned: { backgroundColor: colours.skillTile, borderColor: colours.skillLineOn },
  maxed: { backgroundColor: colours.skillTileMax, borderColor: gold.light },
  selected: { borderColor: hud.cream, borderWidth: 3, borderStyle: "solid" },
  faded: { opacity: 0.75 },
  glow: { backgroundColor: colours.skillGlow },
  lock: { position: "absolute", left: 5, top: 5 },
  meter: { position: "absolute", left: 6, right: 6, bottom: 5, height: 4, borderRadius: 2, backgroundColor: colours.skillLine, overflow: "hidden" },
  meterFill: { height: 4, borderRadius: 2, backgroundColor: colours.skillLineOn },
  meterMax: { backgroundColor: gold.light },
  rank: { position: "absolute", top: 0, right: 0, minWidth: 30, height: 20, paddingHorizontal: 5, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: colours.skillBadge, borderWidth: 1.5, borderColor: colours.skillLineOn },
  rankOpen: { borderColor: colours.skillLineOn, borderStyle: "dashed" },
  rankMax: { backgroundColor: gold.light, borderColor: gold.light },
  rankText: { color: hud.cream, fontSize: 11, fontWeight: "900", fontVariant: ["tabular-nums"] },
  rankTextMax: { color: colours.skillBadge },
  slot: { position: "absolute", top: 0, left: 0, minWidth: 20, height: 20, paddingHorizontal: 4, borderRadius: 6, alignItems: "center", justifyContent: "center", backgroundColor: colours.skillBadge, borderWidth: 1.5, borderColor: hud.cream },
  slotText: { color: hud.cream, fontSize: 10, fontWeight: "900" },
});

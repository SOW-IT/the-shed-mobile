import { memo } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { TREE_TRUNK } from "@shared/plains";
import { garden, plains as colours } from "../palette";
import { fadeFor } from "./fade";
import type { PlainsCamera } from "./plainsCamera";
import { useEased } from "./useEased";

type Spot = { x: number; z: number };

const CANOPY = 1.25;
const HEIGHT = 2.9;
/** A tree fades to here with you behind it, so a snail behind it stays in sight. */
const TREE_FADED = 0.35;
const TREE_NEAR = 1.5;

/**
 * A tree on the field (Daniel, 4 Dec): its trunk is solid (`TREES` in
 * shared/plains.ts), its canopy isn't, and it fades as you or a snail come
 * near it or go behind it, gradually, like the minimap.
 */
export const Tree = memo(function Tree({ cam, at, near }: { cam: PlainsCamera; at: Spot; near: readonly { x: number; y: number }[] }) {
  const foot = cam.project([at.x, 0, at.z]);
  const top = cam.project([at.x, HEIGHT, at.z]);
  const k = cam.k;
  const canopy = { left: foot.x - CANOPY * k, top: top.y - 0.2 * k, width: 2 * CANOPY * k, height: (foot.y - top.y) * 0.75 };
  const opacity = useEased(fadeFor(near, canopy, TREE_NEAR * k, TREE_FADED));
  const trunk = { width: 2 * TREE_TRUNK * k * 0.8, height: (foot.y - top.y) * 0.45 };
  const ball = (dx: number, dy: number, r: number, light: boolean, key: string) => (
    <View key={key} style={[styles.round, { left: foot.x + dx * k - r * k, top: top.y + dy * k - r * k, width: 2 * r * k, height: 2 * r * k, borderRadius: r * k, backgroundColor: light ? colours.leafLight : colours.leaf }]} />
  );
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-tree">
      <View style={[styles.shadow, { left: foot.x - 0.9 * k, top: foot.y - 0.18 * k, width: 1.8 * k, height: 0.36 * k, borderRadius: k }]} />
      <Animated.View style={[StyleSheet.absoluteFill, { opacity }]}>
        <View style={[styles.trunk, { left: foot.x - trunk.width / 2, top: foot.y - trunk.height, width: trunk.width, height: trunk.height, borderRadius: 0.08 * k }]} />
        {ball(-0.55, 0.75, 0.8, false, "left")}
        {ball(0.55, 0.75, 0.8, false, "right")}
        {ball(0, 0.35, 0.95, false, "top")}
        {ball(-0.2, 0.2, 0.45, true, "shine")}
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  shadow: { position: "absolute", backgroundColor: garden.shadow },
  trunk: { position: "absolute", backgroundColor: colours.trunk, borderWidth: 1.5, borderColor: garden.ink },
  round: { position: "absolute", borderWidth: 1.5, borderColor: garden.ink },
});

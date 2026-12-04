import { memo } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { TREE_TRUNK } from "@shared/plains";
import { garden, plains as colours } from "../palette";
import { fadeFor } from "./fade";
import { depthOf, type PlainsCamera } from "./plainsCamera";
import { useEased } from "./useEased";

type Spot = { x: number; z: number };

const CANOPY = 1.25;
const HEIGHT = 2.9;
/** A tree fades to here with you behind it, so a snail behind it stays in sight. */
const TREE_FADED = 0.35;
const TREE_NEAR = 1.5;
export const TREE_REACH = CANOPY + 0.2;

/**
 * A tree on the field (Daniel, 4 Dec): its trunk is solid (`TREES` in
 * shared/plains.ts), its canopy isn't, and it fades as you or a snail come
 * near it or go behind it, gradually, like the minimap.
 */
const TreeShadow = memo(function TreeShadow({ k }: { k: number }) {
  return <View style={[styles.shadow, { left: -0.9 * k, top: -0.18 * k, width: 1.8 * k, height: 0.36 * k, borderRadius: k }]} />;
});

const BALLS = [
  { key: "left", dx: -0.55, dy: 0.75, r: 0.8, light: false },
  { key: "right", dx: 0.55, dy: 0.75, r: 0.8, light: false },
  { key: "top", dx: 0, dy: 0.35, r: 0.95, light: false },
  { key: "shine", dx: -0.2, dy: 0.2, r: 0.45, light: true },
] as const;
/** How far the art rises above the trunk's foot: its full height plus the top ball's overhang above it (CodeRabbit on #765). */
export const TREE_TALL = HEIGHT + Math.max(...BALLS.map((ball) => ball.r - ball.dy));

const TreeArt = memo(function TreeArt({ k, rise }: { k: number; rise: number }) {
  const trunk = { width: 2 * TREE_TRUNK * k * 0.8, height: rise * 0.45 };
  return (
    <>
      <View style={[styles.trunk, { left: -trunk.width / 2, top: -trunk.height, width: trunk.width, height: trunk.height, borderRadius: 0.08 * k }]} />
      {BALLS.map((ball) => (
        <View
          key={ball.key}
          style={[styles.round, { left: ball.dx * k - ball.r * k, top: ball.dy * k - ball.r * k - rise, width: 2 * ball.r * k, height: 2 * ball.r * k, borderRadius: ball.r * k, backgroundColor: ball.light ? colours.leafLight : colours.leaf }]}
        />
      ))}
    </>
  );
});

export const treeFade = (cam: PlainsCamera, at: Spot, near: readonly { x: number; y: number }[]) => {
  const foot = cam.project([at.x, 0, at.z]);
  const top = cam.project([at.x, HEIGHT, at.z]);
  const k = cam.k;
  const canopy = { left: foot.x - CANOPY * k, top: top.y - 0.2 * k, width: 2 * CANOPY * k, height: (foot.y - top.y) * 0.75 };
  return fadeFor(near, canopy, TREE_NEAR * k, TREE_FADED);
};

export const Tree = memo(function Tree({ cam, at, fade }: { cam: PlainsCamera; at: Spot; fade: number }) {
  const foot = cam.project([at.x, 0, at.z]);
  const top = cam.project([at.x, HEIGHT, at.z]);
  const k = cam.k;
  const opacity = useEased(fade);
  return (
    <View pointerEvents="none" style={[styles.at, { left: foot.x, top: foot.y, zIndex: depthOf(at.z) }]} testID="plains-tree">
      <TreeShadow k={k} />
      <Animated.View style={[styles.at, { opacity }]}>
        <TreeArt k={k} rise={foot.y - top.y} />
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  at: { position: "absolute" },
  shadow: { position: "absolute", backgroundColor: garden.shadow },
  trunk: { position: "absolute", backgroundColor: colours.trunk, borderWidth: 1.5, borderColor: garden.ink },
  round: { position: "absolute", borderWidth: 1.5, borderColor: garden.ink },
});

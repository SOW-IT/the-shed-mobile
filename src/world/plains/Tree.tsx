import { memo } from "react";
import { Image, StyleSheet, View } from "react-native";
import Reanimated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import type { TreeKind } from "@shared/plains";
import { garden } from "../palette";
import { fadeFor } from "./fade";
import { TREE_ART } from "./plainsArt";
import { depthOf, type PlainsCamera } from "./plainsCamera";

type Spot = { x: number; z: number };

/** A tree fades to here with you behind it, so a snail behind it stays in sight. */
const TREE_FADED = 0.35;
const TREE_NEAR = 1.5;
const CANOPY_SHARE = 0.75;

const halfWidth = (kind: TreeKind) => TREE_ART[kind].half;
const tallness = (kind: TreeKind) => (2 * TREE_ART[kind].half) / TREE_ART[kind].aspect;

export const treeReach = (kind: TreeKind) => halfWidth(kind) + 0.2;
export const treeTall = (kind: TreeKind) => tallness(kind);

/**
 * A tree on the field (Daniel, 4 Dec): its trunk is solid (`TREES` in
 * shared/plains.ts), its canopy isn't, and it fades as you or a snail come
 * near it or go behind it, gradually, like the minimap.
 */
const TreeShadow = memo(function TreeShadow({ k, kind }: { k: number; kind: TreeKind }) {
  const width = 1.45 * halfWidth(kind) * k;
  return <View style={[styles.shadow, { left: -width / 2, top: -0.18 * k, width, height: 0.36 * k, borderRadius: k }]} />;
});

export const treeFade = (cam: PlainsCamera, at: Spot, near: readonly { x: number; y: number }[], kind: TreeKind) => {
  const foot = cam.project([at.x, 0, at.z]);
  const k = cam.k;
  const height = tallness(kind) * k;
  const canopy = { left: foot.x - halfWidth(kind) * k, top: foot.y - height, width: 2 * halfWidth(kind) * k, height: height * CANOPY_SHARE };
  return fadeFor(near, canopy, TREE_NEAR * k, TREE_FADED);
};

export const Tree = memo(function Tree({ cam, at, kind, opacity }: { cam: PlainsCamera; at: Spot; kind: TreeKind; opacity: SharedValue<number> }) {
  const faded = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const foot = cam.project([at.x, 0, at.z]);
  const k = cam.k;
  const width = 2 * halfWidth(kind) * k;
  const height = tallness(kind) * k;
  return (
    <View pointerEvents="none" style={[styles.at, { left: foot.x, top: foot.y, zIndex: depthOf(at.z) }]} testID="plains-tree">
      <TreeShadow k={k} kind={kind} />
      <Reanimated.View style={[styles.at, { left: -width / 2, top: -height, width, height }, faded]}>
        <Image source={TREE_ART[kind].source} style={styles.art} resizeMode="stretch" />
      </Reanimated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  at: { position: "absolute" },
  shadow: { position: "absolute", backgroundColor: garden.shadow },
  art: { width: "100%", height: "100%" },
});

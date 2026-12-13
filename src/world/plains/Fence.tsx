import { memo } from "react";
import { StyleSheet, View } from "react-native";
import { FENCE_Z, type GateSide, type MapBox } from "@shared/plainsLayout";
import { garden, plains as colours } from "../palette";
import { depthOf, type PlainsCamera } from "./plainsCamera";
import { fenceLayout } from "./fenceLayout";

export const Fence = memo(function Fence({ cam, art, portals }: { cam: PlainsCamera; art: MapBox; portals: readonly { x: number; side?: GateSide }[] }) {
  const { posts, rails, shadow } = fenceLayout(cam, art, portals.flatMap((portal) => (portal.side === "N" ? [portal.x] : [])));
  const ink = Math.max(1, 0.022 * cam.k);
  return (
    <View pointerEvents="none" style={[styles.origin, { zIndex: depthOf(FENCE_Z) }]} testID="plains-fence">
      <View style={[styles.shadow, shadow, { borderRadius: shadow.height / 2 }]} />
      {posts.map((post) => (
        <View key={post.left} testID="plains-fence-post" style={[styles.post, post, { borderWidth: ink, borderTopLeftRadius: post.width / 2, borderTopRightRadius: post.width / 2 }]} />
      ))}
      {rails.map((rail) => (
        <View key={`${rail.left},${rail.top}`} style={[styles.rail, rail, { borderTopWidth: ink, borderBottomWidth: ink }]} />
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  origin: { position: "absolute", left: 0, top: 0 },
  shadow: { position: "absolute", backgroundColor: garden.shadow },
  post: { position: "absolute", backgroundColor: colours.fencePost, borderColor: garden.ink },
  rail: { position: "absolute", backgroundColor: colours.fenceRail, borderColor: garden.ink },
});

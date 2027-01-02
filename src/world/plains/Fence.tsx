import { memo } from "react";
import { Image, StyleSheet, View, type ImageSourcePropType } from "react-native";
import { FENCE_Z, type GateSide, type MapBox } from "@shared/plainsLayout";
import { ANCHOR } from "../../lib/anchor";
import { garden } from "../palette";
import { depthOf, type PlainsCamera } from "./plainsCamera";
import { fenceLayout, fenceSections } from "./fenceLayout";

const strips = [
  require("../../../assets/images/plains/lit/fence-0.png") as ImageSourcePropType,
  require("../../../assets/images/plains/lit/fence-1.png") as ImageSourcePropType,
  require("../../../assets/images/plains/lit/fence-2.png") as ImageSourcePropType,
  require("../../../assets/images/plains/lit/fence-3.png") as ImageSourcePropType,
  require("../../../assets/images/plains/lit/fence-4.png") as ImageSourcePropType,
];

export const Fence = memo(function Fence({ cam, art, portals }: { cam: PlainsCamera; art: MapBox; portals: readonly { x: number; side?: GateSide }[] }) {
  const layout = fenceLayout(cam, art, portals.flatMap((portal) => (portal.side === "N" ? [portal.x] : [])));
  const { shadow } = layout;
  return (
    <View pointerEvents="none" style={[styles.origin, { zIndex: depthOf(FENCE_Z) }]} testID="plains-fence">
      <View style={[styles.shadow, shadow, { borderRadius: shadow.height / 2 }]} />
      {fenceSections(layout).map(({ spans, ...box }) => (
        <Image key={box.left} testID="plains-fence-section" source={strips[spans]} resizeMode="stretch" style={[styles.section, box]} />
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  origin: ANCHOR,
  shadow: { position: "absolute", backgroundColor: garden.shadow },
  section: { position: "absolute" },
});

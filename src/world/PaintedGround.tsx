import { PORTALS, type Place } from "@shared/world";
import { Asset } from "expo-asset";
import { memo } from "react";
import { Image, StyleSheet, View } from "react-native";
import type { Camera } from "./camera";
import { floorColours } from "./palette";
import { groundFrame } from "./groundFrame";

const paintings: Record<keyof typeof floorColours, number> = {
  garden: require("../../assets/images/world/garden.jpg") as number,
  chapel: require("../../assets/images/world/chapel.jpg") as number,
  cafe: require("../../assets/images/world/cafe.jpg") as number,
  library: require("../../assets/images/world/library.jpg") as number,
  home: require("../../assets/images/world/home.jpg") as number,
  beach: require("../../assets/images/world/beach.jpg") as number,
  backyard: require("../../assets/images/world/backyard.jpg") as number,
  campfire: require("../../assets/images/world/campfire.jpg") as number,
};

const hasPainting = (place: Place): place is keyof typeof paintings => Object.hasOwn(paintings, place);

/** Only warm the doors from the actual stage. Thumbnails never fan out into more downloads. */
export const preloadFloors = (place: Place) => {
  for (const { to } of PORTALS[place]) {
    if (hasPainting(to)) {
      // Preloading is optional when offline. The stage always has its solid floor.
      void Image.prefetch(Asset.fromModule(paintings[to]).uri).catch(() => false);
    }
  }
};

export const PaintedGround = memo(function PaintedGround({ place, cam }: { place: Place; cam: Camera }) {
  // Field placeholders use buildGarden in the place picker.
  const floor = hasPainting(place) ? place : "garden";
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: floorColours[floor] }]}>
      <Image key={floor} accessible={false} fadeDuration={0} source={paintings[floor]} resizeMode="stretch" style={{ position: "absolute", ...groundFrame(cam) }} />
    </View>
  );
});

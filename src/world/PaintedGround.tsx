import type { Place } from "@shared/world";
import { memo } from "react";
import { Image, type ImageSourcePropType } from "react-native";
import type { Camera } from "./camera";
import { groundFrame } from "./groundFrame";

const paintings: Partial<Record<Place, ImageSourcePropType>> = {
  garden: require("../../assets/images/world/garden.jpg") as ImageSourcePropType,
  chapel: require("../../assets/images/world/chapel.jpg") as ImageSourcePropType,
  cafe: require("../../assets/images/world/cafe.jpg") as ImageSourcePropType,
  library: require("../../assets/images/world/library.jpg") as ImageSourcePropType,
  home: require("../../assets/images/world/home.jpg") as ImageSourcePropType,
  beach: require("../../assets/images/world/beach.jpg") as ImageSourcePropType,
  backyard: require("../../assets/images/world/backyard.jpg") as ImageSourcePropType,
  campfire: require("../../assets/images/world/campfire.jpg") as ImageSourcePropType,
};

export const PaintedGround = memo(function PaintedGround({ place, cam }: { place: Place; cam: Camera }) {
  // Field placeholders use buildGarden in the place picker.
  const source = paintings[place] ?? paintings.garden;
  return source ? <Image accessible={false} fadeDuration={0} source={source} resizeMode="stretch" style={{ position: "absolute", ...groundFrame(cam) }} /> : null;
});

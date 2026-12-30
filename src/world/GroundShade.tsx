import { memo } from "react";
import { Image, View, type ImageSourcePropType } from "react-native";

const SHADE = require("../../assets/images/plains/sun-shade.png") as ImageSourcePropType;

const Shade = memo(function Shade({ s }: { s: number }) {
  return <Image source={SHADE} resizeMode="stretch" style={{ position: "absolute", left: -0.92 * s, top: -0.34 * s, width: 1.5 * s, height: 0.56 * s, transform: [{ rotate: "180deg" }] }} />;
});

export const GroundShade = ({ x, y, s }: { x: number; y: number; s: number }) => (
  <View style={{ position: "absolute", left: 0, top: 0, transform: [{ translateX: x }, { translateY: y }] }}>
    <Shade s={Math.round(s)} />
  </View>
);

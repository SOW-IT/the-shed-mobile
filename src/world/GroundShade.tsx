import { Image, type ImageSourcePropType } from "react-native";

const SHADE = require("../../assets/images/plains/sun-shade.png") as ImageSourcePropType;

export const GroundShade = ({ x, y, s }: { x: number; y: number; s: number }) => (
  <Image source={SHADE} resizeMode="stretch" style={{ position: "absolute", left: x - 0.92 * s, top: y - 0.34 * s, width: 1.5 * s, height: 0.56 * s, transform: [{ rotate: "180deg" }] }} />
);

import { memo } from "react";
import { Image, type ImageSourcePropType } from "react-native";
import type { TreeSpot } from "./gardenScene";

const TREE = require("../../assets/images/plains/mood/golden-tree-round.webp") as ImageSourcePropType;

export const GardenTrees = memo(function GardenTrees({ trees }: { trees: readonly TreeSpot[] }) {
  return trees.map(({ key, ...box }) => <Image key={key} source={TREE} resizeMode="stretch" style={{ position: "absolute", transform: [{ scaleX: -1 }], ...box }} />);
});

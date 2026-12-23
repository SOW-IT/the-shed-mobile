import type { ImageSourcePropType } from "react-native";

// Painted by scripts/plains-grand.mjs from scripts/plains-grand.json. `wide` and `tall` are the size each is laid out at, in
// points: it is drawn bigger or smaller by its transform alone.
export const GRAND_ART = {
  "glow-fire": { wide: 96, tall: 96, source: require("../../../assets/images/plains/grand/glow-fire.webp") as ImageSourcePropType },
  "glow-gold": { wide: 96, tall: 96, source: require("../../../assets/images/plains/grand/glow-gold.webp") as ImageSourcePropType },
  "glow-wind": { wide: 96, tall: 96, source: require("../../../assets/images/plains/grand/glow-wind.webp") as ImageSourcePropType },
  "glow-shadow": { wide: 96, tall: 96, source: require("../../../assets/images/plains/grand/glow-shadow.webp") as ImageSourcePropType },
  "ring-fire": { wide: 256, tall: 256, source: require("../../../assets/images/plains/grand/ring-fire.webp") as ImageSourcePropType },
  "ring-gold": { wide: 256, tall: 256, source: require("../../../assets/images/plains/grand/ring-gold.webp") as ImageSourcePropType },
  "ring-wind": { wide: 256, tall: 256, source: require("../../../assets/images/plains/grand/ring-wind.webp") as ImageSourcePropType },
  "ring-shadow": { wide: 256, tall: 256, source: require("../../../assets/images/plains/grand/ring-shadow.webp") as ImageSourcePropType },
  "pillar-fire": { wide: 96, tall: 240, source: require("../../../assets/images/plains/grand/pillar-fire.webp") as ImageSourcePropType },
  "pillar-gold": { wide: 96, tall: 240, source: require("../../../assets/images/plains/grand/pillar-gold.webp") as ImageSourcePropType },
  "pillar-wind": { wide: 96, tall: 240, source: require("../../../assets/images/plains/grand/pillar-wind.webp") as ImageSourcePropType },
  "pillar-shadow": { wide: 96, tall: 240, source: require("../../../assets/images/plains/grand/pillar-shadow.webp") as ImageSourcePropType },
  "cracks-gold": { wide: 384, tall: 384, source: require("../../../assets/images/plains/grand/cracks-gold.webp") as ImageSourcePropType },
  "crater-fire": { wide: 384, tall: 384, source: require("../../../assets/images/plains/grand/crater-fire.webp") as ImageSourcePropType },
  "gust-wind": { wide: 256, tall: 256, source: require("../../../assets/images/plains/grand/gust-wind.webp") as ImageSourcePropType },
  "swirl-shadow": { wide: 256, tall: 256, source: require("../../../assets/images/plains/grand/swirl-shadow.webp") as ImageSourcePropType },
  "sigil-mage": { wide: 256, tall: 256, source: require("../../../assets/images/plains/grand/sigil-mage.webp") as ImageSourcePropType },
  "sigil-warrior": { wide: 256, tall: 256, source: require("../../../assets/images/plains/grand/sigil-warrior.webp") as ImageSourcePropType },
  "sigil-archer": { wide: 256, tall: 256, source: require("../../../assets/images/plains/grand/sigil-archer.webp") as ImageSourcePropType },
  "sigil-rogue": { wide: 256, tall: 256, source: require("../../../assets/images/plains/grand/sigil-rogue.webp") as ImageSourcePropType },
  meteor: { wide: 192, tall: 384, source: require("../../../assets/images/plains/grand/meteor.webp") as ImageSourcePropType },
  "light-arrow": { wide: 128, tall: 384, source: require("../../../assets/images/plains/grand/light-arrow.webp") as ImageSourcePropType },
  "ember-fire": { wide: 32, tall: 32, source: require("../../../assets/images/plains/grand/ember-fire.webp") as ImageSourcePropType },
  "ember-gold": { wide: 32, tall: 32, source: require("../../../assets/images/plains/grand/ember-gold.webp") as ImageSourcePropType },
  "ember-shadow": { wide: 32, tall: 32, source: require("../../../assets/images/plains/grand/ember-shadow.webp") as ImageSourcePropType },
  "gleam-wind": { wide: 64, tall: 64, source: require("../../../assets/images/plains/grand/gleam-wind.webp") as ImageSourcePropType },
  shard: { wide: 64, tall: 64, source: require("../../../assets/images/plains/grand/shard.webp") as ImageSourcePropType },
  feather: { wide: 64, tall: 96, source: require("../../../assets/images/plains/grand/feather.webp") as ImageSourcePropType },
  "smoke-shadow": { wide: 128, tall: 128, source: require("../../../assets/images/plains/grand/smoke-shadow.webp") as ImageSourcePropType },
  dust: { wide: 128, tall: 128, source: require("../../../assets/images/plains/grand/dust.webp") as ImageSourcePropType },
} as const;

export type GrandArt = keyof typeof GRAND_ART;

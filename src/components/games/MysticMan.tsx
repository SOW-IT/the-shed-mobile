import { fixedColours } from "@/theme";
import { StyleSheet, View } from "react-native";
import { Sprite } from "./Sprite";

const STANDING = require("../../../assets/images/arcade/runner-man.png") as number;
const SLIDING = require("../../../assets/images/arcade/runner-slide.png") as number;
/** Both, to load before he first slides. */
export const MYSTIC_POSES = [STANDING, SLIDING];

const c = fixedColours.games.runner;

/**
 * Mystic Man: a hooded figure in a coral cloak with a gold star and
 * glowing eyes. `stride` (0 to 1) swings his legs; sliding lays him low.
 */
export const MysticMan = ({ sliding, stride, airborne }: { sliding: boolean; stride: number; airborne: boolean }) => {
  if (sliding) {
    return <Sprite source={SLIDING} style={styles.slide} plain={styles.plain} />;
  }
  const swing = airborne ? 0.5 : stride;
  const front = Math.round((swing - 0.5) * 10);
  return (
    <View style={styles.stand} pointerEvents="none">
      <View style={[styles.cape, styles.rim, { backgroundColor: c.cloakDark, transform: [{ skewX: `${-12 - front}deg` }] }]} />
      <View style={[styles.leg, { backgroundColor: c.cloakDark, left: 9 + front }]} />
      <View style={[styles.leg, { backgroundColor: c.cloakDark, left: 15 - front }]} />
      <Sprite source={STANDING} style={styles.figure} plain={styles.plain} />
    </View>
  );
};

const styles = StyleSheet.create({
  stand: { width: 28, height: 54 },
  cape: { position: "absolute", left: 0, top: 20, width: 14, height: 26, borderRadius: 4 },
  leg: { position: "absolute", bottom: 0, width: 5, height: 10, borderRadius: 2 },
  rim: { borderWidth: 1.5, borderColor: c.rim },
  figure: { position: "absolute", left: 0, top: 0, width: 28, height: 48 },
  slide: { width: 40, height: 26 },
  plain: { backgroundColor: c.cloak, borderRadius: 13 },
});

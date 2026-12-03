import { StyleSheet, Text, View } from "react-native";
import type { Rest } from "@shared/plainsFountain";
import { hud, plains as colours } from "../palette";
import { useHealingHp } from "./useHealingHp";

export type FountainRest = Rest & { most: number; clock: () => number };

export const FountainHp = ({ x, y, rest }: { x: number; y: number; rest: FountainRest }) => {
  const hp = useHealingHp(rest, rest.most, rest.clock);
  return (
    <View pointerEvents="none" style={[styles.pill, { left: x - 60, top: y - 34 }]} accessible accessibilityLabel={`Resting at the fountain, ${hp} of ${rest.most} HP`} testID="fountain-hp">
      <Text style={styles.heart}>♥</Text>
      <Text style={styles.text}>
        {hp} / {rest.most}
      </Text>
      {hp < rest.most ? <Text style={styles.plus}>+4</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  pill: { position: "absolute", width: 120, height: 26, borderRadius: 13, backgroundColor: colours.pill, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5 },
  heart: { color: colours.hurt, fontSize: 13, fontWeight: "900" },
  text: { color: hud.card, fontSize: 13, fontWeight: "800" },
  plus: { color: colours.heal, fontSize: 12, fontWeight: "900" },
});

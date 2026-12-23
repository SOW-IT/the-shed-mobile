import { heatOf, type Heat } from "@/lib/golf/golfAim";
import { fonts, spacing } from "@/theme";
import { worldColours } from "@/worldColours";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { GolfButton } from "./GolfButton";

const c = worldColours.golf;
const HEAT: Record<Heat, string> = { soft: c.waterEdge, firm: c.aimHot, hot: c.slider };
const web = Platform.OS === "web";
const LOOK_HINT = web ? "Drag to look, scroll to zoom" : "Drag to look, pinch to zoom";
const PULL_HINT = web ? "Pull back, or arrows and space" : "Pull back, let go";

type BarProps = { bottom: number; aiming: boolean; power: number | null; first: boolean; onAim: () => void; onCancel: () => void };

export const GolfAimBar = ({ bottom, aiming, power, first, onAim, onCancel }: BarProps) => (
  <View style={[styles.at, { bottom }]} pointerEvents="box-none">
    {aiming ? (
      <View style={styles.row} pointerEvents="box-none">
        <View style={styles.track} pointerEvents="none" testID="golf-power" accessible accessibilityLabel={power === null ? PULL_HINT : `Power ${power}`}>
          {power === null ? null : <View style={[styles.fill, { width: `${power}%`, backgroundColor: HEAT[heatOf(power)] }]} />}
          <Text style={[power === null ? styles.hint : styles.power, power !== null && power > 86 && { color: c.ink }]}>{power ?? PULL_HINT}</Text>
        </View>
        <GolfButton icon="close" label="Cancel" onPress={onCancel} testID="golf-stop-aiming" />
      </View>
    ) : (
      <>
        {first ? (
          <View style={styles.pill} pointerEvents="none">
            <Text style={styles.hint}>{LOOK_HINT}</Text>
          </View>
        ) : null}
        <Pressable onPress={onAim} accessibilityRole="button" accessibilityLabel="Aim" testID="golf-aim" style={({ pressed }) => [styles.aim, pressed && styles.pressed]}>
          <Text style={styles.aimText}>Aim</Text>
        </Pressable>
      </>
    )}
  </View>
);

const styles = StyleSheet.create({
  at: { position: "absolute", left: spacing.md, right: spacing.md, alignItems: "center", gap: spacing.sm },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, width: "100%", maxWidth: 380 },
  track: { flex: 1, height: 44, borderRadius: 22, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: c.pill },
  fill: { position: "absolute", left: 0, top: 0, bottom: 0 },
  power: { position: "absolute", right: 16, fontFamily: fonts.display, fontSize: 19, color: c.pillText },
  pill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: c.pill },
  hint: { fontSize: 14, fontWeight: "700", color: c.pillText },
  aim: { minWidth: 148, height: 50, borderRadius: 25, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.xl, backgroundColor: c.button.bg },
  aimText: { fontFamily: fonts.display, fontSize: 19, color: c.button.text },
  pressed: { opacity: 0.8 },
});

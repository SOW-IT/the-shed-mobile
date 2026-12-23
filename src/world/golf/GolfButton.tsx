import { worldColours } from "@/worldColours";
import Ionicons from "@expo/vector-icons/Ionicons";
import type { ComponentProps } from "react";
import { Pressable, StyleSheet } from "react-native";

const { hud } = worldColours;

export const GolfButton = ({ icon, label, onPress, testID, disabled = false }: { icon: ComponentProps<typeof Ionicons>["name"]; label: string; onPress: () => void; testID: string; disabled?: boolean }) => (
  <Pressable disabled={disabled} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID={testID} style={({ pressed }) => [styles.round, disabled && styles.off, pressed && styles.pressed]}>
    <Ionicons name={icon} size={icon === "trophy" ? 19 : 24} color={hud.forest} />
  </Pressable>
);

const styles = StyleSheet.create({
  round: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: hud.card },
  off: { opacity: 0.45 },
  pressed: { opacity: 0.7 },
});

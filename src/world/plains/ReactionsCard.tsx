import { Pressable, StyleSheet, Text, View } from "react-native";
import { EMOTE_IDS, EMOTES, type EmoteId } from "@shared/world";
import { hud } from "../palette";
import { PopIn } from "./PopIn";

const COLUMNS = 4;
const CELL = 48;
const GAP = 6;
const PAD = 10;

export const ReactionsCard = ({ top, right, onPick, onClose }: { top: number; right: number; onPick: (id: EmoteId) => void; onClose: () => void }) => (
  <View style={StyleSheet.absoluteFill} testID="plains-reactions-card">
    <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close reactions" onPress={onClose} testID="plains-reactions-close" />
    <PopIn style={[styles.card, { top, right }]} accessibilityViewIsModal testID="plains-reactions">
      {EMOTE_IDS.map((id) => (
        <Pressable
          key={id}
          style={({ pressed }) => [styles.cell, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={`React: ${EMOTES[id].label}`}
          onPress={() => onPick(id)}
          testID={`plains-reaction-${id}`}
        >
          <Text style={styles.icon}>{EMOTES[id].icon}</Text>
        </Pressable>
      ))}
    </PopIn>
  </View>
);

const styles = StyleSheet.create({
  card: {
    position: "absolute",
    width: COLUMNS * CELL + (COLUMNS - 1) * GAP + 2 * PAD,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: GAP,
    padding: PAD,
    borderRadius: 18,
    backgroundColor: hud.card,
  },
  cell: { width: CELL, height: CELL, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: hud.primarySoft },
  pressed: { opacity: 0.6 },
  icon: { fontSize: 26 },
});

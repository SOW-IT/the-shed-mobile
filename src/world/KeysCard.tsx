import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SharpScrollView } from "@/components/ui/SharpScrollView";
import { fonts } from "@/theme";
import { glass, hud } from "./palette";
import { TapBox } from "./plains/TapBox";
import { keysFor, type KeysPlace } from "./webKeys";

export const KeysCard = ({ where, onClose }: { where: KeysPlace; onClose: () => void }) => (
  <View style={styles.scrim} testID="world-keys-card">
    <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close the keys" onPress={onClose} />
    <View style={styles.card} accessibilityViewIsModal>
      <View style={styles.header}>
        <View style={styles.icon}>
          <Ionicons name="keypad" size={18} color={hud.onAccent} />
        </View>
        <Text style={styles.title} accessibilityRole="header">
          Keys
        </Text>
        <View style={styles.grow} />
        <TapBox onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" look={styles.close} testID="world-keys-close">
          <Ionicons name="close" size={18} color={glass.text} />
        </TapBox>
      </View>
      <SharpScrollView style={styles.scroll}>
        {keysFor(where).map((row) => (
          <View key={row.shown} style={styles.row} testID="world-keys-row">
            <Text style={styles.keys}>{row.shown}</Text>
            <Text style={styles.does}>{row.does}</Text>
          </View>
        ))}
      </SharpScrollView>
    </View>
  </View>
);

const styles = StyleSheet.create({
  scrim: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: hud.scrim, alignItems: "center", justifyContent: "center", paddingHorizontal: 14, paddingVertical: 16 },
  card: { width: "100%", maxWidth: 420, maxHeight: "100%", borderRadius: 24, backgroundColor: glass.panel, borderWidth: 1.5, borderColor: glass.edge, paddingTop: 12, overflow: "hidden" },
  header: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingBottom: 10 },
  icon: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: hud.accent },
  title: { fontFamily: fonts.display, fontSize: 19, color: glass.text },
  grow: { flex: 1 },
  close: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: glass.row },
  scroll: { flexGrow: 0, flexShrink: 1, paddingHorizontal: 12, paddingBottom: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 7, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: glass.edge },
  keys: { minWidth: 130, fontSize: 13.5, fontWeight: "800", color: glass.text, fontVariant: ["tabular-nums"] },
  does: { flex: 1, fontSize: 13.5, color: glass.text },
});

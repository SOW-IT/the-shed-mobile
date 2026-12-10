import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SharpScrollView } from "@/components/ui/SharpScrollView";
import { fonts } from "@/theme";
import { glass, hud } from "../palette";
import type { Potions } from "@shared/plainsPotions";
import { FieldsBag } from "./FieldsBag";
import { PopIn } from "./PopIn";
import { TapBox } from "./TapBox";
import type { Loot } from "./unsavedLoot";

export const FieldsCard = ({ unsaved, onClose, potionsNow, hpNow, onEquipped }: { unsaved: Loot; onClose: () => void; potionsNow?: Potions; hpNow?: number; onEquipped: () => void }) => {
  return (
    <View style={styles.scrim} testID="plains-fields-card">
      <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close the bag" onPress={onClose} />
      <PopIn style={styles.card} accessibilityViewIsModal>
        <View style={styles.header}>
          <View style={styles.icon}>
            <Ionicons name="bag-handle" size={18} color={hud.onAccent} />
          </View>
          <Text style={styles.title} accessibilityRole="header">
            Bag
          </Text>
          <View style={styles.grow} />
          <TapBox onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" look={styles.close} testID="plains-fields-close">
            <Ionicons name="close" size={18} color={glass.text} />
          </TapBox>
        </View>
        <SharpScrollView style={styles.scroll}>
          <FieldsBag unsaved={unsaved} potionsNow={potionsNow} hpNow={hpNow} onEquipped={onEquipped} />
        </SharpScrollView>
      </PopIn>
    </View>
  );
};

const styles = StyleSheet.create({
  scrim: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: hud.scrim, alignItems: "center", justifyContent: "center", paddingHorizontal: 14, paddingVertical: 16 },
  card: { width: "100%", maxWidth: 420, maxHeight: "100%", borderRadius: 24, backgroundColor: glass.panel, borderWidth: 1.5, borderColor: glass.edge, paddingTop: 12, overflow: "hidden" },
  header: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingBottom: 10 },
  icon: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: hud.accent },
  title: { fontFamily: fonts.display, fontSize: 19, color: glass.text },
  grow: { flex: 1 },
  close: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: glass.row },
  scroll: { flexGrow: 0, flexShrink: 1 },
});

import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { PLAINS, PLAINS_MAPS, recommendedLabel, type PlainsMap } from "@shared/plains";
import { garden, hud, plains as colours } from "../palette";
import { TapBox } from "./TapBox";
import { CARD_PADDING, mapBoardScale, MAP_BOARD_WIDTH as WIDTH } from "./hudLayout";

type Spot = { id: "garden" | PlainsMap; title: string; level: string | null; x: number; y: number };

const HEIGHT = 190;
/** Where the Forest's ground starts across the board. */
const FOREST_FROM = 270;
const MAP_SPOTS: Record<PlainsMap, { x: number; y: number }> = {
  plains1: { x: 108, y: 62 },
  plains2: { x: 172, y: 140 },
  plains3: { x: 236, y: 62 },
  forest1: { x: 296, y: 140 },
};

const FIELD_LABELS = [
  { title: "The Plains", x: 172, y: 8 },
  { title: "The Forest", x: 304, y: 8 },
];

const inForest = (id: Spot["id"]) => id === "forest1";

const spots = (): Spot[] => [
  { id: "garden", title: "The Garden", level: null, x: 44, y: 140 },
  ...PLAINS_MAPS.map((map) => ({ id: map, title: PLAINS[map].title, level: recommendedLabel(map), ...MAP_SPOTS[map] })),
];

export const WorldMapCard = ({ here, onClose }: { here: "garden" | PlainsMap | null; onClose: () => void }) => {
  const scale = mapBoardScale(useWindowDimensions().width);
  const all = spots().map((spot) => ({ ...spot, x: spot.x * scale, y: spot.y * scale }));
  return (
    <View style={styles.scrim} testID="world-map">
      <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close the World map" onPress={onClose} />
      <View style={styles.card} accessibilityViewIsModal>
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">
            World map
          </Text>
          <TapBox box={styles.close} look={styles.closeIcon} accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} testID="world-map-close">
            <Ionicons name="close" size={20} color={garden.ink} />
          </TapBox>
        </View>
        <View style={[styles.board, { width: WIDTH * scale, height: HEIGHT * scale }]}>
          <View style={[styles.forestGround, { left: FOREST_FROM * scale }]} />
          {FIELD_LABELS.map((field) => (
            <Text key={field.title} style={[styles.fieldLabel, { left: field.x * scale - 50, top: field.y * scale }]} numberOfLines={1}>
              {field.title}
            </Text>
          ))}
          {all.slice(1).map((spot, i) => {
            const from = all[i];
            const dx = spot.x - from.x;
            const dy = spot.y - from.y;
            const length = Math.hypot(dx, dy);
            return (
              <View
                key={`path-${spot.id}`}
                style={[styles.path, { left: (from.x + spot.x) / 2 - length / 2, top: (from.y + spot.y) / 2 - 2, width: length, transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }] }]}
              />
            );
          })}
          {all.map((spot) => {
            const mine = spot.id === here;
            return (
              <View
                key={spot.id}
                style={[styles.spotWrap, { left: spot.x - 60, top: spot.y - 14 }]}
                accessible
                accessibilityLabel={`${spot.title}${spot.level ? `, recommended ${spot.level}` : ""}${mine ? ", you are here" : ""}`}
              >
                {mine ? (
                  <View style={styles.here}>
                    <Ionicons name="location" size={12} color={hud.onAccent} />
                    <Text style={styles.hereText}>You are here</Text>
                  </View>
                ) : null}
                <View style={[styles.dot, spot.id === "garden" ? styles.gardenDot : inForest(spot.id) ? styles.forestDot : styles.fieldDot, mine ? styles.mineDot : null]} />
                <Text style={styles.spotTitle} numberOfLines={1}>
                  {spot.title}
                </Text>
                {spot.level ? <Text style={styles.level}>{spot.level}</Text> : null}
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  scrim: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: hud.scrim, alignItems: "center", justifyContent: "center" },
  card: { backgroundColor: hud.card, borderRadius: 20, padding: CARD_PADDING, gap: 8 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { color: garden.ink, fontSize: 17, fontWeight: "800" },
  close: { marginRight: -10, marginTop: -8, marginBottom: -8 },
  closeIcon: { alignItems: "center", justifyContent: "center" },
  board: { borderRadius: 14, backgroundColor: colours.mapGround, overflow: "hidden" },
  path: { position: "absolute", height: 4, borderRadius: 2, backgroundColor: colours.mapPath, borderWidth: 1, borderColor: colours.mapEdge },
  spotWrap: { position: "absolute", width: 120, alignItems: "center" },
  dot: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: garden.ink },
  gardenDot: { backgroundColor: colours.gardenSpot },
  fieldDot: { backgroundColor: colours.fieldSpot },
  forestDot: { backgroundColor: colours.forestSpot },
  forestGround: { position: "absolute", top: 0, bottom: 0, right: 0, backgroundColor: colours.forestGround },
  fieldLabel: { position: "absolute", width: 100, textAlign: "center", color: garden.ink, fontSize: 10, fontWeight: "800", opacity: 0.6, textTransform: "uppercase" },
  mineDot: { borderColor: hud.accent, borderWidth: 3 },
  spotTitle: { marginTop: 4, color: garden.ink, fontSize: 12, fontWeight: "800" },
  level: { color: garden.ink, fontSize: 11, opacity: 0.75 },
  here: { position: "absolute", top: -26, flexDirection: "row", alignItems: "center", gap: 2, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: hud.accent },
  hereText: { color: hud.onAccent, fontSize: 10, fontWeight: "800" },
});

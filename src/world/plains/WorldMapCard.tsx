import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useRef, useState } from "react";
import { type LayoutChangeEvent, Pressable, ScrollView, type ScrollViewInstance, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { levelToEnter, PLAINS, PLAINS_MAPS, recommendedLabel, tooLowFor, tooLowNotice, type PlainsMap } from "@shared/plains";
import { garden, hud, plains as colours } from "../palette";
import { TapBox } from "./TapBox";
import { CARD_PADDING, mapWindowWidth, worldBoardWidth, worldMapZoom } from "./hudLayout";

type Place = "garden" | PlainsMap;
type Spot = { id: Place; title: string; level: string | null; x: number; y: number };

// Tall enough that the "You are here" tag over a spot clears the region's name above it and the level line beside it.
const HEIGHT = 208;
/**
 * Where each place sits on the board, and the roads between them. The main road zigzags left to right through the
 * Plains and the Forest; branches (the Beach off The Plains 3, Q80) hang below it.
 */
const SPOTS: Record<Place, { x: number; y: number }> = {
  garden: { x: 52, y: 114 },
  plains1: { x: 112, y: 70 },
  plains2: { x: 182, y: 158 },
  plains3: { x: 252, y: 70 },
  forest1: { x: 322, y: 158 },
  forest2: { x: 392, y: 70 },
  forest3: { x: 462, y: 158 },
};
const ROADS: readonly (readonly [Place, Place])[] = [
  ["garden", "plains1"],
  ["plains1", "plains2"],
  ["plains2", "plains3"],
  ["plains3", "forest1"],
  ["forest1", "forest2"],
  ["forest2", "forest3"],
];
/** The fields' grounds and names across the board, left to right. */
const REGIONS = [
  { title: "The Plains", from: 0, to: 287, ground: null },
  { title: "The Forest", from: 287, to: 520, ground: "forest" },
] as const;
const LEAST_WIDTH = REGIONS[REGIONS.length - 1].to;
const inForest = (id: Place) => id.startsWith("forest");

const spread = (at: { x: number; y: number }, stretch: number, zoom: number) => ({ x: at.x * stretch, y: at.y * zoom });
const spots = (stretch: number, zoom: number): Spot[] => [
  { id: "garden", title: "The Garden", level: null, ...spread(SPOTS.garden, stretch, zoom) },
  ...PLAINS_MAPS.map((map) => ({ id: map, title: PLAINS[map].title, level: recommendedLabel(map), ...spread(SPOTS[map], stretch, zoom) })),
];

const ATTACKED_NOTICE = "You're being attacked: you can't teleport right now";

/** What the World map needs to teleport you: your level (for the "too low" line), and the trip itself. */
export type Teleport = {
  level: number | null;
  /** True when a snail hurt you lately: the map shows the notice instead of asking. */
  attacked: () => boolean;
  /** "attacked" or "level" when the room refused, "failed" when the trip didn't go; on "ok" you're on your way. */
  go: (to: "garden" | PlainsMap) => Promise<"ok" | "attacked" | "level" | "failed">;
};

/**
 * The World map (Daniel, 4 Dec: "tapping on a place on the map should ask you teleport dialog"): with
 * `teleport`, tapping a place asks "Teleport to …?", or says you're being attacked. Only the World map's places,
 * not spots within a map, and not the minimap, which opens this card.
 */
export const WorldMapCard = ({ here, onClose, teleport }: { here: "garden" | PlainsMap | null; onClose: () => void; teleport?: Teleport }) => {
  const screen = useWindowDimensions();
  const [laidOut, setLaidOut] = useState<{ width: number; height: number } | null>(null);
  const room = laidOut ?? screen;
  const zoom = worldMapZoom(room.height, HEIGHT);
  const boardWidth = worldBoardWidth(room.width, LEAST_WIDTH * zoom);
  const boardHeight = HEIGHT * zoom;
  const stretch = boardWidth / LEAST_WIDTH;
  const windowWidth = mapWindowWidth(room.width, boardWidth);
  const measure = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setLaidOut((was) => (was && was.width === width && was.height === height ? was : { width, height }));
  };
  const sized = sizesFor(zoom);
  const all = spots(stretch, zoom);
  const byId = new Map(all.map((spot) => [spot.id, spot]));
  const scroller = useRef<ScrollViewInstance>(null);
  // Opens on where you are: the board is wider than most screens.
  const hereX = here ? SPOTS[here].x * stretch : 0;
  useEffect(() => {
    scroller.current?.scrollTo({ x: Math.max(0, Math.min(boardWidth - windowWidth, hereX - windowWidth / 2)), animated: false });
  }, [hereX, windowWidth, boardWidth]);
  const [asking, setAsking] = useState<Spot | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [going, setGoing] = useState(false);
  const locked = (id: Spot["id"]) => teleport?.level != null && id !== "garden" && tooLowFor(teleport.level, id);
  const pick = (spot: Spot) => {
    if (!teleport || spot.id === here || going) return;
    if (spot.id !== "garden" && teleport.level === null) return;
    if (spot.id !== "garden" && locked(spot.id)) {
      setAsking(null);
      setNotice(tooLowNotice(spot.id));
      return;
    }
    if (teleport.attacked()) {
      setAsking(null);
      setNotice(ATTACKED_NOTICE);
      return;
    }
    setNotice(null);
    setAsking(spot);
  };
  const yes = () => {
    if (!teleport || !asking || going) return;
    setGoing(true);
    void teleport.go(asking.id).then((how) => {
      setGoing(false);
      setAsking(null);
      if (how === "ok") onClose();
      else setNotice(how === "attacked" ? ATTACKED_NOTICE : how === "level" && asking.id !== "garden" ? tooLowNotice(asking.id) : "That didn't work. Try again.");
    });
  };
  return (
    <View style={styles.scrim} testID="world-map" onLayout={measure}>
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
        <ScrollView ref={scroller} horizontal style={[styles.board, { width: windowWidth, height: boardHeight }]} contentContainerStyle={{ width: boardWidth, height: boardHeight }} showsHorizontalScrollIndicator={false} testID="world-map-board">
          {REGIONS.map((region) =>
            region.ground ? <View key={`ground-${region.title}`} style={[styles.forestGround, { left: region.from * stretch, width: (region.to - region.from) * stretch }]} /> : null,
          )}
          {REGIONS.map((region) => (
            <Text key={region.title} style={[styles.fieldLabel, sized.fieldLabel, { left: ((region.from + region.to) / 2) * stretch - sized.fieldLabel.width / 2, top: 8 * zoom }]} numberOfLines={1}>
              {region.title}
            </Text>
          ))}
          {ROADS.map(([a, b]) => {
            const from = byId.get(a);
            const spot = byId.get(b);
            if (!from || !spot) return null;
            const dx = spot.x - from.x;
            const dy = spot.y - from.y;
            const length = Math.hypot(dx, dy);
            return (
              <View
                key={`path-${a}-${b}`}
                style={[styles.path, sized.path, { left: (from.x + spot.x) / 2 - length / 2, top: (from.y + spot.y) / 2 - sized.path.height / 2, width: length, transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }] }]}
              />
            );
          })}
          {all.map((spot) => {
            const mine = spot.id === here;
            const need = spot.id !== "garden" && locked(spot.id) ? levelToEnter(spot.id) : null;
            const shut = need !== null;
            return (
              <Pressable
                key={spot.id}
                style={[styles.spotWrap, sized.spotWrap, { left: spot.x - sized.spotWrap.width / 2, top: spot.y - sized.dot.height / 2 }]}
                accessibilityRole={teleport && !mine ? "button" : undefined}
                accessibilityLabel={`${spot.title}${spot.level ? `, recommended ${spot.level}` : ""}${mine ? ", you are here" : ""}${shut ? `, locked until Lv. ${need}` : ""}`}
                accessibilityHint={teleport && !mine ? "Teleport here" : undefined}
                disabled={!teleport || mine}
                onPress={() => pick(spot)}
                testID={`world-map-spot-${spot.id}`}
              >
                {mine ? (
                  <View style={[styles.here, sized.here]}>
                    <Ionicons name="location" size={12 * zoom} color={hud.onAccent} />
                    <Text style={[styles.hereText, sized.hereText]}>You are here</Text>
                  </View>
                ) : null}
                <View style={[styles.dot, sized.dot, spot.id === "garden" ? styles.gardenDot : inForest(spot.id) ? styles.forestDot : styles.fieldDot, mine ? styles.mineDot : null]} />
                <Text style={[styles.spotTitle, sized.spotTitle]} numberOfLines={1}>
                  {spot.title}
                </Text>
                {spot.level ? (
                  <View style={styles.levelRow}>
                    {shut ? <Ionicons name="lock-closed" size={10 * zoom} color={colours.tooLow} /> : null}
                    <Text style={[styles.level, sized.level, shut ? styles.levelLocked : null]} testID={shut ? `world-map-locked-${spot.id}` : undefined}>
                      {spot.level}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </ScrollView>
        {notice ? (
          <Text style={styles.notice} accessibilityRole="alert" testID="world-map-notice">
            {notice}
          </Text>
        ) : null}
      </View>
      {asking ? (
        <View style={styles.askScrim} testID="teleport-dialog">
          <View style={styles.ask} accessibilityViewIsModal>
            <Text style={styles.title} accessibilityRole="header">{`Teleport to ${asking.title}?`}</Text>
            <View style={styles.askRow}>
              <Pressable style={[styles.askButton, styles.askNo]} accessibilityRole="button" onPress={() => setAsking(null)} disabled={going} testID="teleport-no">
                <Text style={styles.askNoText}>No</Text>
              </Pressable>
              <Pressable style={styles.askButton} accessibilityRole="button" onPress={yes} disabled={going} testID="teleport-yes">
                <Text style={styles.askYesText}>{going ? "Teleporting…" : "Yes"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
};

const sizesFor = (zoom: number) => ({
  dot: { width: 28 * zoom, height: 28 * zoom, borderRadius: 14 * zoom },
  spotWrap: { width: 120 * zoom },
  spotTitle: { fontSize: 12 * zoom, marginTop: 4 * zoom },
  level: { fontSize: 11 * zoom },
  fieldLabel: { width: 100 * zoom, fontSize: 10 * zoom },
  here: { top: -26 * zoom, paddingHorizontal: 8 * zoom },
  hereText: { fontSize: 10 * zoom },
  path: { height: 4 * zoom, borderRadius: 2 * zoom },
});

const styles = StyleSheet.create({
  scrim: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: hud.scrim, alignItems: "center", justifyContent: "center" },
  card: { backgroundColor: hud.card, borderRadius: 20, padding: CARD_PADDING, gap: 8 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { color: garden.ink, fontSize: 17, fontWeight: "800" },
  close: { marginRight: -10, marginTop: -8, marginBottom: -8 },
  closeIcon: { alignItems: "center", justifyContent: "center" },
  board: { borderRadius: 14, backgroundColor: colours.mapGround, overflow: "hidden", height: HEIGHT, flexGrow: 0 },
  path: { position: "absolute", height: 4, borderRadius: 2, backgroundColor: colours.mapPath, borderWidth: 1, borderColor: colours.mapEdge },
  spotWrap: { position: "absolute", width: 120, alignItems: "center" },
  dot: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: garden.ink },
  gardenDot: { backgroundColor: colours.gardenSpot },
  fieldDot: { backgroundColor: colours.fieldSpot },
  forestDot: { backgroundColor: colours.forestSpot },
  forestGround: { position: "absolute", top: 0, bottom: 0, backgroundColor: colours.forestGround },
  fieldLabel: { position: "absolute", width: 100, textAlign: "center", color: garden.ink, fontSize: 10, fontWeight: "800", opacity: 0.6, textTransform: "uppercase" },
  mineDot: { borderColor: hud.accent, borderWidth: 3 },
  spotTitle: { marginTop: 4, color: garden.ink, fontSize: 12, fontWeight: "800" },
  level: { color: garden.ink, fontSize: 11, opacity: 0.75 },
  here: { position: "absolute", top: -26, flexDirection: "row", alignItems: "center", gap: 2, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: hud.accent },
  hereText: { color: hud.onAccent, fontSize: 10, fontWeight: "800" },
  notice: { color: colours.tooLow, fontSize: 13, fontWeight: "700", textAlign: "center" },
  askScrim: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: hud.scrim, alignItems: "center", justifyContent: "center" },
  ask: { backgroundColor: hud.card, borderRadius: 20, padding: CARD_PADDING, gap: 8, minWidth: 260, alignItems: "center" },
  levelRow: { flexDirection: "row", alignItems: "center", gap: 3 },
  levelLocked: { color: colours.tooLow, opacity: 1, fontWeight: "800" },
  askRow: { flexDirection: "row", gap: 10, marginTop: 4 },
  askButton: { minHeight: 44, minWidth: 100, paddingHorizontal: 20, borderRadius: 22, backgroundColor: hud.primary, alignItems: "center", justifyContent: "center" },
  askNo: { backgroundColor: hud.card, borderWidth: 1.5, borderColor: hud.primary },
  askYesText: { color: hud.card, fontSize: 15, fontWeight: "700" },
  askNoText: { color: hud.primary, fontSize: 15, fontWeight: "700" },
});

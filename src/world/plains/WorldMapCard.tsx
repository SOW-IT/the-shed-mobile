import Ionicons from "@expo/vector-icons/Ionicons";
import { type ComponentRef, useEffect, useMemo, useRef, useState } from "react";
import { Image, type ImageSourcePropType, type LayoutChangeEvent, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { levelToEnter, PLAINS, PLAINS_MAPS, recommendedLabel, TELEPORT_CALM_MS, tooLowFor, tooLowNotice, type PlainsMap } from "@shared/plains";
import { domNode } from "@/lib/webOnly";
import { garden, hud, mapArt, plains as colours } from "../palette";
import { FloatNote } from "./FloatNote";
import { usePanelInsets } from "./MenuPanel";
import { PopIn } from "./PopIn";
import { TapBox } from "./TapBox";
import { CARD_PADDING, mapWindowHeight, mapWindowWidth, worldBoardWidth, worldMapZoom } from "./hudLayout";
import { HEIGHT, LOCKED_SPOTS, OPENING_HEIGHT, type MapPlace, peopleOn, REGIONS, regionOf, SPOTS, WIDTH } from "./worldMapLayout";
import {
  type Camera,
  canZoom,
  COMPACT_LABEL_SIZE,
  detailAt,
  DOT,
  DRAG_TAP_GRACE_MS,
  fitCamera,
  HERE_RING,
  isFit,
  markScale,
  openingCamera,
  panCamera,
  pinchCamera,
  revealSpot,
  REGION_TITLE_FONT,
  REGION_TITLE_TALL,
  regionTitleHalf,
  regionTitleSpacing,
  regionTitlesFar,
  regionTitleScale,
  shortName,
  stepCamera,
  wheelCamera,
  zoomRange,
} from "./worldMapView";

const WORLD_MAP_ART = require("../../../assets/images/plains/world-map.png") as ImageSourcePropType;

type Place = MapPlace;
type Spot = { id: Place; title: string; level: string | null; x: number; y: number };

const dotStyleOf = (id: Place) => regionOf(id)?.ground ?? "plains";

const spots = (): Spot[] => [
  { id: "garden", title: "The Garden", level: null, ...SPOTS.garden },
  ...PLAINS_MAPS.map((map) => ({ id: map, title: PLAINS[map].title, level: recommendedLabel(map), ...SPOTS[map] })),
];

const ATTACKED_NOTICE = `You were hit just now. Teleport once nothing has hit you for ${TELEPORT_CALM_MS / 1000} seconds.`;
/** How long a "can't go there" note stays over the map before it fades. */
const MAP_NOTICE_MS = 4000;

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
export const WorldMapCard = ({ here, onClose, teleport, counts }: { here: "garden" | PlainsMap | null; onClose: () => void; teleport?: Teleport; counts?: Readonly<Record<string, number>> }) => {
  const screen = useWindowDimensions();
  // Held sideways on a Pro Max the field's left edge is the Dynamic Island's side (62 points), and the card
  // reached 8 points from it, the board's edge under the island; the other Plains cards already kept clear.
  const safe = usePanelInsets();
  const [laidOut, setLaidOut] = useState<{ width: number; height: number } | null>(null);
  const whole = laidOut ?? screen;
  const room = { width: Math.max(0, whole.width - safe.left - safe.right), height: whole.height };
  const startScale = worldMapZoom(room.height, OPENING_HEIGHT);
  const window = { width: mapWindowWidth(room.width, worldBoardWidth(room.width, WIDTH * startScale)), height: mapWindowHeight(room.height, HEIGHT * startScale) };
  const range = zoomRange(window, startScale);
  const hereAt = here ? SPOTS[here] : null;
  const frame = `${window.width}x${window.height}@${startScale}:${here ?? ""}`;
  const [view, setView] = useState<{ frame: string; camera: Camera } | null>(null);
  const camera = view?.frame === frame ? view.camera : openingCamera(startScale, hereAt, window);
  const move = (next: Camera) => setView({ frame, camera: next });
  const measure = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setLaidOut((was) => (was && was.width === width && was.height === height ? was : { width, height }));
  };
  const { scale } = camera;
  const detail = detailAt(scale);
  const sized = sizesFor(markScale(scale), regionTitleScale(scale), regionTitleSpacing(scale));
  const far = regionTitlesFar(scale);
  const all = spots();
  const [asking, setAsking] = useState<Spot | null>(null);
  // Each notice is a new one, even with the same words, so tapping a locked place again restarts its time.
  const [notice, setShown] = useState<{ text: string; n: number } | null>(null);
  const setNotice = (text: string | null) => setShown((was) => (text === null ? null : { text, n: (was?.n ?? 0) + 1 }));
  const [going, setGoing] = useState(false);
  useEffect(() => {
    if (notice === null) return;
    const timer = setTimeout(() => setShown(null), MAP_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);
  const justDragged = useRef(false);
  const gestureStart = useRef<{ camera: Camera; focal: { x: number; y: number } }>({ camera, focal: { x: 0, y: 0 } });
  const live = useRef({ camera, window, range, frame });
  useEffect(() => {
    live.current = { camera, window, range, frame };
  });
  const board = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    const node = domNode(board.current);
    if (!node) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const box = node.getBoundingClientRect();
      const now = live.current;
      setView({ frame: now.frame, camera: wheelCamera(now.camera, { deltaX: event.deltaX, deltaY: event.deltaY, zoom: event.ctrlKey, at: { x: event.clientX - box.left, y: event.clientY - box.top } }, now.window, now.range) });
    };
    // The window clips the board but a browser still scrolls it to show a focused or clicked spot, and then
    // everything pinned in it (the notice, the zoom buttons) slid off to the side. The camera does the moving
    // instead: a place that takes focus pans into view (`reveal`).
    const unscroll = () => {
      if (node.scrollLeft !== 0) node.scrollLeft = 0;
      if (node.scrollTop !== 0) node.scrollTop = 0;
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    node.addEventListener("scroll", unscroll);
    return () => {
      node.removeEventListener("wheel", onWheel);
      node.removeEventListener("scroll", unscroll);
    };
  }, []);
  /* eslint-disable react-hooks/refs -- the gestures read the refs only when a touch arrives, never while rendering */
  const gestures = useMemo(() => {
    const settle = () => {
      justDragged.current = true;
      setTimeout(() => {
        justDragged.current = false;
      }, DRAG_TAP_GRACE_MS);
    };
    const pan = Gesture.Pan()
      .runOnJS(true)
      .maxPointers(1)
      .minDistance(6)
      .onStart(() => {
        gestureStart.current = { camera: live.current.camera, focal: { x: 0, y: 0 } };
      })
      .onUpdate((event) => {
        const now = live.current;
        setView({ frame: now.frame, camera: panCamera(gestureStart.current.camera, event.translationX, event.translationY, now.window) });
      })
      .onEnd(settle);
    const pinch = Gesture.Pinch()
      .runOnJS(true)
      .onStart((event) => {
        gestureStart.current = { camera: live.current.camera, focal: { x: event.focalX, y: event.focalY } };
      })
      .onUpdate((event) => {
        const now = live.current;
        const start = gestureStart.current;
        setView({ frame: now.frame, camera: pinchCamera(start.camera, event.scale, start.focal, { x: event.focalX, y: event.focalY }, now.window, now.range) });
      })
      .onEnd(settle);
    return Gesture.Simultaneous(pinch, pan);
  }, []);
  /* eslint-enable react-hooks/refs */
  const reveal = (at: { x: number; y: number }, title: string) => move(revealSpot(camera, at, title, window));
  const zoom = (direction: 1 | -1) => move(stepCamera(camera, direction, hereAt, window, range));
  const locked = (id: Spot["id"]) => teleport?.level != null && id !== "garden" && tooLowFor(teleport.level, id);
  const pick = (spot: Spot) => {
    if (justDragged.current) return;
    if (!teleport || spot.id === here || going) return;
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
  const fit = fitCamera(window, range);
  const fitted = isFit(camera, window, range);
  return (
    <View style={[styles.scrim, { paddingLeft: safe.left, paddingRight: safe.right }]} testID="world-map" onLayout={measure}>
      <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close the World map" onPress={onClose} />
      <PopIn style={styles.card} accessibilityViewIsModal>
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">
            World map
          </Text>
          <TapBox box={styles.close} look={styles.closeIcon} accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} testID="world-map-close">
            <Ionicons name="close" size={20} color={garden.ink} />
          </TapBox>
        </View>
        <GestureDetector gesture={gestures} touchAction="none">
          <View ref={board} style={[styles.board, { width: window.width, height: window.height }]} testID="world-map-window">
            <View style={[styles.world, { left: camera.x, top: camera.y, width: WIDTH * scale, height: HEIGHT * scale }]} testID="world-map-board">
              <Image source={WORLD_MAP_ART} style={styles.art} resizeMode="stretch" accessibilityIgnoresInvertColors />
              {REGIONS.map((region) => {
                const at = far ? region.farTitleAt : region.titleAt;
                if (!at) return null;
                const half = far ? FAR_TITLE_HALF : regionTitleHalf(scale, region.title) * sized.titleM;
                return (
                  <View key={region.title} pointerEvents="none" testID={`world-map-region-${region.ground}`} style={[styles.fieldLabelWrap, far ? null : [styles.fieldLabelPaper, sized.fieldLabelWrap], { width: 2 * half, left: at.x * scale - half, top: at.y * scale }]}>
                    <Text style={far ? [styles.spotTitle, styles.farLabel] : [styles.fieldLabel, sized.fieldLabel]} numberOfLines={far ? 1 : undefined}>
                      {far ? shortName(region.title) : region.title}
                    </Text>
                  </View>
                );
              })}
              {all.map((spot) => {
                const mine = spot.id === here;
                const need = spot.id !== "garden" && locked(spot.id) ? levelToEnter(spot.id) : null;
                const shut = need !== null;
                const people = peopleOn(counts, spot.id);
                return (
                  <View key={spot.id} pointerEvents="box-none" style={[styles.spotWrap, sized.spotWrap, { left: spot.x * scale - sized.spotWrap.width / 2, top: spot.y * scale - sized.dot.height / 2 }]}>
                    <Pressable
                      style={styles.spotPress}
                      accessibilityRole={teleport && !mine ? "button" : undefined}
                      accessibilityLabel={`${spot.title}${spot.level ? `, recommended ${spot.level}` : ""}${mine ? ", you are here" : ""}${people ? `, ${people} here` : ""}${shut ? `, locked until Lv. ${need}` : ""}`}
                      accessibilityHint={teleport && !mine ? "Teleport here" : undefined}
                      disabled={!teleport || mine}
                      onPress={() => pick(spot)}
                      onFocus={() => reveal(spot, spot.title)}
                      testID={`world-map-spot-${spot.id}`}
                    >
                      {mine && detail === "full" ? (
                        <View style={[styles.here, sized.here]} testID="world-map-here">
                          <Ionicons name="location" size={sized.hereIcon} color={hud.onAccent} />
                          <Text style={[styles.hereText, sized.hereText]} numberOfLines={1} maxFontSizeMultiplier={1}>You are here</Text>
                        </View>
                      ) : null}
                      {mine && detail === "compact" ? <View style={[styles.hereRing, sized.hereRing]} testID="world-map-here" /> : null}
                      <View style={[styles.dot, sized.dot, DOT_STYLES[dotStyleOf(spot.id)], mine ? styles.mineDot : null]}>
                        {shut && detail === "compact" ? <Ionicons name="lock-closed" size={sized.lockIcon} color={colours.tooLow} testID={`world-map-locked-${spot.id}`} /> : null}
                        {people ? (
                          <View style={[styles.count, sized.count]} aria-hidden testID={`world-map-count-${spot.id}`}>
                            {detail === "full" ? <Ionicons name="person" size={sized.countIcon} color={garden.ink} /> : null}
                            <Text style={[styles.countText, sized.countText]}>{people}</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={[styles.spotTitle, sized.spotTitle]} numberOfLines={1}>
                        {detail === "full" ? spot.title : shortName(spot.title)}
                      </Text>
                      {spot.level && detail === "full" ? (
                        <View style={styles.levelRow}>
                          {shut ? <Ionicons name="lock-closed" size={sized.lockIcon} color={colours.tooLow} /> : null}
                          <Text style={[styles.level, sized.level, shut ? styles.levelLocked : null]} testID={shut ? `world-map-locked-${spot.id}` : undefined}>
                            {spot.level}
                          </Text>
                        </View>
                      ) : null}
                    </Pressable>
                  </View>
                );
              })}
              {LOCKED_SPOTS.map((spot) => (
                <View key={spot.id} pointerEvents="box-none" style={[styles.spotWrap, sized.spotWrap, { left: spot.x * scale - sized.spotWrap.width / 2, top: spot.y * scale - sized.dot.height / 2 }]}>
                  <Pressable
                    style={styles.spotPress}
                    accessibilityRole={teleport ? "button" : undefined}
                    accessibilityLabel={`${spot.title}, ${spot.note.toLowerCase()}, locked`}
                    disabled={!teleport}
                    onFocus={() => reveal(spot, spot.title)}
                    onPress={() => {
                      if (justDragged.current) return;
                      setAsking(null);
                      setNotice(`${spot.closed}.`);
                    }}
                    testID={`world-map-spot-${spot.id}`}
                  >
                    <View style={[styles.dot, sized.dot, styles.mountainsDot]}>
                      <Ionicons name="lock-closed" size={sized.shutIcon} color={garden.ink} />
                    </View>
                    <Text style={[styles.spotTitle, sized.spotTitle]} numberOfLines={1}>
                      {detail === "full" ? spot.title : shortName(spot.title)}
                    </Text>
                    {detail === "full" ? <Text style={[styles.level, sized.level]}>{spot.note}</Text> : null}
                  </Pressable>
                </View>
              ))}
            </View>
            <View style={styles.zoomBar}>
              <TapBox box={styles.zoomBox} look={styles.zoomButton} dim={!canZoom(camera, 1, range)} disabled={!canZoom(camera, 1, range)} accessibilityRole="button" accessibilityLabel="Zoom in" onPress={() => zoom(1)} testID="world-map-zoom-in">
                <Ionicons name="add" size={20} color={garden.ink} />
              </TapBox>
              <TapBox box={styles.zoomBox} look={styles.zoomButton} dim={!canZoom(camera, -1, range)} disabled={!canZoom(camera, -1, range)} accessibilityRole="button" accessibilityLabel="Zoom out" onPress={() => zoom(-1)} testID="world-map-zoom-out">
                <Ionicons name="remove" size={20} color={garden.ink} />
              </TapBox>
              <TapBox box={styles.zoomBox} look={styles.zoomButton} dim={fitted} disabled={fitted} accessibilityRole="button" accessibilityLabel="Show the whole map" onPress={() => move(fit)} testID="world-map-fit">
                <Ionicons name="scan-outline" size={18} color={garden.ink} />
              </TapBox>
            </View>
            <FloatNote text={notice?.text ?? null} testID="world-map-notice" />
          </View>
        </GestureDetector>
      </PopIn>
      {asking ? (
        <View style={styles.askScrim} testID="teleport-dialog">
          <PopIn style={styles.ask} accessibilityViewIsModal>
            <Text style={styles.title} accessibilityRole="header">{`Teleport to ${asking.title}?`}</Text>
            <View style={styles.askRow}>
              <Pressable style={({ pressed }) => [styles.askButton, styles.askNo, pressed && styles.pressed]} accessibilityRole="button" onPress={() => setAsking(null)} disabled={going} testID="teleport-no">
                <Text style={styles.askNoText}>No</Text>
              </Pressable>
              <Pressable style={({ pressed }) => [styles.askButton, pressed && styles.pressed]} accessibilityRole="button" onPress={yes} disabled={going} testID="teleport-yes">
                <Text style={styles.askYesText}>{going ? "Teleporting…" : "Yes"}</Text>
              </Pressable>
            </View>
          </PopIn>
        </View>
      ) : null}
    </View>
  );
};

/** Room each side of a far-out area name's middle: more than the longest needs, so none is cut short. */
const FAR_TITLE_HALF = 40;

const readable = (px: number) => Math.max(COMPACT_LABEL_SIZE, px);

const sizesFor = (m: number, titleM: number, spacing: number) => ({
  dot: { width: DOT * m, height: DOT * m, borderRadius: (DOT / 2) * m },
  spotWrap: { width: 120 * m },
  spotTitle: { fontSize: readable(12 * m), marginTop: 4 * m },
  level: { fontSize: readable(11 * m) },
  titleM,
  fieldLabelWrap: { height: REGION_TITLE_TALL * titleM, borderRadius: (REGION_TITLE_TALL / 2) * titleM },
  fieldLabel: { fontSize: REGION_TITLE_FONT * titleM, letterSpacing: spacing * titleM },
  // As wide as `spotBoxes` says: left to itself it takes the place's name's width, and wrapped over a short one. Its
  // label keeps its size whatever the system text size, or it would spill out of it (it grows with zoom instead).
  here: { top: -26 * m, width: 90 * m },
  hereIcon: 12 * m,
  hereText: { fontSize: readable(10 * m) },
  hereRing: { top: -HERE_RING * m, width: (DOT + 2 * HERE_RING) * m, height: (DOT + 2 * HERE_RING) * m, borderRadius: (DOT / 2 + HERE_RING) * m },
  count: { left: -16 * m, top: -4 * m, paddingHorizontal: 4 * m },
  countIcon: 9 * m,
  countText: { fontSize: readable(10 * m) },
  lockIcon: 10 * m,
  shutIcon: 13 * m,
});

const styles = StyleSheet.create({
  scrim: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: hud.scrim, alignItems: "center", justifyContent: "center" },
  card: { backgroundColor: hud.card, borderRadius: 20, padding: CARD_PADDING, gap: 8 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { color: garden.ink, fontSize: 17, fontWeight: "800" },
  close: { marginRight: -10, marginTop: -8, marginBottom: -8 },
  closeIcon: { alignItems: "center", justifyContent: "center" },
  board: { borderRadius: 14, backgroundColor: mapArt.sea, overflow: "hidden", flexGrow: 0 },
  world: { position: "absolute" },
  art: { position: "absolute", left: 0, top: 0, width: "100%", height: "100%" },
  spotWrap: { position: "absolute", alignItems: "center" },
  spotPress: { alignItems: "center" },
  dot: { borderWidth: 2, borderColor: garden.ink, alignItems: "center", justifyContent: "center" },
  gardenDot: { backgroundColor: colours.gardenSpot },
  plainsDot: { backgroundColor: colours.fieldSpot },
  forestDot: { backgroundColor: colours.forestSpot },
  beachDot: { backgroundColor: colours.beachSpot },
  highlandsDot: { backgroundColor: colours.highlandsSpot },
  ruinsDot: { backgroundColor: colours.ruinsSpot },
  outpostDot: { backgroundColor: colours.outpostSpot },
  mountainsDot: { backgroundColor: colours.mountainsSpot },
  desertDot: { backgroundColor: colours.desertSpot },
  cavernsDot: { backgroundColor: colours.cavernsSpot },
  fieldLabelWrap: { position: "absolute", alignItems: "center", justifyContent: "center" },
  fieldLabelPaper: { backgroundColor: mapArt.labelPaper, borderWidth: 1, borderColor: mapArt.border },
  farLabel: { fontSize: COMPACT_LABEL_SIZE, lineHeight: COMPACT_LABEL_SIZE + 2 },
  fieldLabel: { textAlign: "center", color: garden.ink, fontWeight: "800", textTransform: "uppercase", flexShrink: 0 },
  mineDot: { borderColor: hud.accent, borderWidth: 3 },
  hereRing: { position: "absolute", borderWidth: 3, borderColor: hud.accent },
  count: { position: "absolute", flexDirection: "row", alignItems: "center", gap: 1, paddingHorizontal: 4, paddingVertical: 1, borderRadius: 999, borderWidth: 1.5, borderColor: garden.ink, backgroundColor: hud.card },
  countText: { color: garden.ink, fontWeight: "800" },
  spotTitle: { color: garden.ink, fontWeight: "800", textShadowColor: mapArt.halo, textShadowRadius: 3, textShadowOffset: { width: 0, height: 0 } },
  level: { color: garden.ink, fontWeight: "700", textShadowColor: mapArt.halo, textShadowRadius: 3, textShadowOffset: { width: 0, height: 0 } },
  here: { position: "absolute", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 2, paddingVertical: 2, borderRadius: 999, backgroundColor: hud.accent },
  hereText: { color: hud.onAccent, fontWeight: "800" },
  askScrim: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: hud.scrim, alignItems: "center", justifyContent: "center" },
  ask: { backgroundColor: hud.card, borderRadius: 20, padding: CARD_PADDING, gap: 8, minWidth: 260, alignItems: "center" },
  levelRow: { flexDirection: "row", alignItems: "center", gap: 3 },
  levelLocked: { color: colours.tooLow, fontWeight: "800" },
  zoomBar: { position: "absolute", right: 2, bottom: 2 },
  zoomBox: { minWidth: 44, minHeight: 44 },
  zoomButton: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: hud.card, borderWidth: 1.5, borderColor: garden.ink },
  askRow: { flexDirection: "row", gap: 10, marginTop: 4 },
  askButton: { minHeight: 44, minWidth: 100, paddingHorizontal: 20, borderRadius: 22, backgroundColor: hud.primary, alignItems: "center", justifyContent: "center" },
  askNo: { backgroundColor: hud.card, borderWidth: 1.5, borderColor: hud.primary },
  askYesText: { color: hud.card, fontSize: 15, fontWeight: "700" },
  pressed: { opacity: 0.7 },
  askNoText: { color: hud.primary, fontSize: 15, fontWeight: "700" },
});

const DOT_STYLES = { garden: styles.gardenDot, plains: styles.plainsDot, forest: styles.forestDot, beach: styles.beachDot, highlands: styles.highlandsDot, ruins: styles.ruinsDot, outpost: styles.outpostDot, mountains: styles.mountainsDot, desert: styles.desertDot, caverns: styles.cavernsDot } as const;

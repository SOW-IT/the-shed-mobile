import Ionicons from "@expo/vector-icons/Ionicons";
import { type ComponentRef, useEffect, useMemo, useRef, useState } from "react";
import { Image, type ImageSourcePropType, type LayoutChangeEvent, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector, type GestureTouchEvent } from "react-native-gesture-handler";
import { levelToEnter, PLAINS, PLAINS_MAPS, recommendedLabel, TELEPORT_CALM_MS, tooLowFor, tooLowNotice, type PlainsMap } from "@shared/plains";
import { domNode } from "@/lib/webOnly";
import { garden, hud, mapArt, plains as colours } from "../palette";
import { popShadow } from "../popShadow";
import { FloatNote } from "./FloatNote";
import { usePanelInsets } from "./MenuPanel";
import { PopIn } from "./PopIn";
import { TapBox } from "./TapBox";
import { unturnedTouches } from "./touches";
import { CARD_PADDING, worldMapZoom } from "./hudLayout";
import { HEIGHT, isMapPlace, LOCKED_SPOTS, OPENING_HEIGHT, type MapPlace, peopleOn, REGIONS, regionOf, SPOTS, WIDTH } from "./worldMapLayout";
import {
  type Camera,
  canZoom,
  COMPACT_LABEL_SIZE,
  detailAt,
  DOT,
  doubleTapCamera,
  DRAG_SLOP,
  DRAG_TAP_GRACE_MS,
  type Finger,
  gripCamera,
  gripOf,
  type Grip,
  fitCamera,
  HERE_RING,
  isFit,
  markScale,
  openingCamera,
  pairTap,
  pastSlop,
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
  ...PLAINS_MAPS.filter(isMapPlace).map((map) => ({ id: map, title: PLAINS[map].title, level: recommendedLabel(map), ...SPOTS[map] })),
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
export const WorldMapCard = ({
  here,
  onClose,
  teleport,
  counts,
  turned = false,
}: {
  here: "garden" | PlainsMap | null;
  onClose: () => void;
  teleport?: Teleport;
  counts?: Readonly<Record<string, number>>;
  /** Drawn a quarter turn round, inside The Plains on a phone held upright (`Sideways`): the web's touches are turned back. */
  turned?: boolean;
}) => {
  const screen = useWindowDimensions();
  // The map fills the whole screen, under the status bar and the Dynamic Island too (Daniel, 14 Dec: "a full map
  // modal with a x at the top right on top is better and no white border or 'World map' title"); only the buttons
  // and the notice keep inside the safe area, where nothing covers them. Until then it was a white card, and its X sat
  // just under the status bar, hard to press.
  const safe = usePanelInsets();
  const [laidOut, setLaidOut] = useState<{ width: number; height: number } | null>(null);
  const whole = laidOut ?? screen;
  const startScale = worldMapZoom(whole.height, OPENING_HEIGHT);
  const window = { width: whole.width, height: whole.height };
  const range = zoomRange(window, startScale);
  // Somewhere not on the map yet (The Metro): the map opens as from nowhere, with no "You are here".
  const hereAt = here && isMapPlace(here) ? SPOTS[here] : null;
  const frame = `${window.width}x${window.height}@${startScale}:${here ?? ""}`;
  const [view, setView] = useState<{ frame: string; camera: Camera } | null>(null);
  const camera = view?.frame === frame ? view.camera : openingCamera(startScale, hereAt, window);
  // A camera set from outside the gesture (a zoom button, Show the whole map, a place taking focus, the wheel) while a
  // finger is down: the next move goes on from it instead of putting the map back (Fable on #954).
  const elsewhere = useRef<Camera | null>(null);
  const move = (next: Camera) => {
    elsewhere.current = next;
    setView({ frame, camera: next });
  };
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
  // One record of the fingers for every touch on the map: where each went down, and the camera and fingers the touch
  // is measured from (`gripCamera`), kept here as well as in state so that two moves before the next render both count.
  const hold = useRef<{ down: Finger[]; grip: Grip; camera: Camera; last: Finger[]; dragging: boolean }>({ down: [], grip: gripOf(camera, []), camera, last: [], dragging: false });
  // The fingers of the moves since the last frame, followed once a frame: a browser sends each finger's move as an
  // event of its own, and between the two half a two-finger pan reads as a pinch (Fable on #954).
  const queued = useRef<{ frame: number | null; now: Finger[] | null }>({ frame: null, now: null });
  useEffect(
    () => () => {
      if (queued.current.frame !== null) cancelAnimationFrame(queued.current.frame);
    },
    [],
  );
  const live = useRef({ camera, window, range, frame, turned });
  // The web's last single tap on the map, on the page, and when: a second near it soon after is a double tap (pairTap).
  const lastTap = useRef<{ x: number; y: number; at: number } | null>(null);
  // The most fingers down at once in the touch now (or the last one): a pinch is never one of a double tap's taps.
  const mostFingers = useRef(0);
  useEffect(() => {
    live.current = { camera, window, range, frame, turned };
  });
  const board = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    const node = domNode(board.current);
    if (!node) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const box = node.getBoundingClientRect();
      const now = live.current;
      const next = wheelCamera(now.camera, { deltaX: event.deltaX, deltaY: event.deltaY, zoom: event.ctrlKey, at: { x: event.clientX - box.left, y: event.clientY - box.top } }, now.window, now.range);
      elsewhere.current = next;
      setView({ frame: now.frame, camera: next });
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
    // On iOS a touch's x and y are already in the map's own turned frame; the web's are the page's, turned back here.
    // A lifted finger can still be among `allTouches` as it goes: it no longer counts.
    const fingersOf = (event: GestureTouchEvent, lifted = false) => {
      const { all, changed } = unturnedTouches(event, live.current.turned, live.current.window.height);
      return lifted ? all.filter((f) => !changed.some((c) => c.id === f.id)) : all;
    };
    const follow = (now: Finger[]) => {
      const held = hold.current;
      const view = live.current;
      const outside = elsewhere.current;
      if (outside) {
        // From where the fingers were when the camera changed, so this move counts too.
        elsewhere.current = null;
        held.camera = outside;
        held.grip = gripOf(outside, held.last);
      }
      const next = gripCamera(held.grip, held.camera, now, view.window, view.range);
      held.grip = next.grip;
      held.camera = next.camera;
      held.last = now;
      setView({ frame: view.frame, camera: next.camera });
    };
    const takeQueued = () => {
      const q = queued.current;
      if (q.frame !== null) cancelAnimationFrame(q.frame);
      const now = q.now;
      q.frame = null;
      q.now = null;
      return now;
    };
    const flush = () => {
      const now = takeQueued();
      if (now) follow(now);
    };
    const followSoon = (now: Finger[]) => {
      const q = queued.current;
      q.now = now;
      if (q.frame === null) q.frame = requestAnimationFrame(flush);
    };
    // One gesture for one finger or several: a drag and a pinch used to be two, each starting from its own camera.
    const fingers = Gesture.Manual()
      .runOnJS(true)
      .onTouchesDown((event, manager) => {
        flush();
        const held = hold.current;
        const now = fingersOf(event);
        // Fingers already down keep where they went down; a touch that ended unseen is forgotten.
        const still = held.down.filter((d) => now.some((f) => f.id === d.id));
        if (still.length === 0) held.dragging = false;
        held.down = [...still, ...now.filter((f) => !still.some((d) => d.id === f.id))];
        mostFingers.current = still.length === 0 ? held.down.length : Math.max(mostFingers.current, held.down.length);
        // Until it is a drag the grip is where the finger went down, so the map point under it stays under it. A second
        // finger takes hold where both are now: the first one's wander inside the slop moved nothing, so it can't count.
        if (!held.dragging) {
          held.camera = elsewhere.current ?? live.current.camera;
          elsewhere.current = null;
          held.grip = gripOf(held.camera, now.length > 1 ? now : held.down);
          held.last = held.grip.fingers.slice();
        } else follow(now);
        if (now.length > 1 && !held.dragging) {
          held.dragging = true;
          // A pinch between two taps parts them: no double tap across it (CodeRabbit on #988).
          lastTap.current = null;
          manager.activate();
        }
      })
      .onTouchesMove((event, manager) => {
        const held = hold.current;
        const now = fingersOf(event);
        if (!held.dragging && pastSlop(held.down, now)) {
          // From where the finger went down, so the map point it landed on stays under it.
          held.dragging = true;
          // A drag between two taps parts them too.
          lastTap.current = null;
          manager.activate();
        }
        if (held.dragging) followSoon(now);
      })
      .onTouchesUp((event, manager) => {
        flush();
        const held = hold.current;
        const now = fingersOf(event, true);
        held.down = held.down.filter((d) => now.some((f) => f.id === d.id));
        if (now.length > 0) {
          if (held.dragging) follow(now);
          return;
        }
        if (held.dragging) {
          settle();
          manager.end();
        } else manager.fail();
      })
      .onTouchesCancelled((_event, manager) => {
        takeQueued();
        const held = hold.current;
        if (held.dragging) settle();
        held.down = [];
        // Not lastTap: this gesture fails after every plain tap, and on the web that lands here after the tap's own end,
        // so clearing it here undid every first tap (world-map-gestures on #988's CI). A drag or pinch clears it above.
        manager.fail();
      });
    // A double tap zooms in a step where it lands. The system's own double tap, not one worked out from the fingers'
    // touches: on iOS a second tap 100 ms after the first never zoomed that way.
    // A finger that moves past the slop is a drag, not a tap: without the limit two quick drags zoomed in as a double tap.
    // On the web the handler's own double tap measures each tap from its own touch-down, so two taps far apart made one,
    // and a far second tap spent the pair: there single taps are paired here instead (pairTap). iOS keeps the system's.
    const twoTaps = Platform.OS === "web" ? Gesture.Tap() : Gesture.Tap().numberOfTaps(2);
    const doubleTap = twoTaps
      .runOnJS(true)
      .maxDistance(DRAG_SLOP)
      .onEnd((event, done) => {
        if (!done) return;
        if (Platform.OS === "web") {
          // A short pinch can end as a tap on the web: it neither zooms nor counts as a first tap (CodeRabbit on #988).
          if (mostFingers.current > 1) {
            lastTap.current = null;
            return;
          }
          // eslint-disable-next-line react-hooks/purity -- runs when a tap ends, never while rendering (as the refs above)
          const paired = pairTap(lastTap.current, { x: event.absoluteX, y: event.absoluteY, at: Date.now() });
          lastTap.current = paired.last;
          if (!paired.zoom) return;
        }
        const view = live.current;
        // As with the fingers: iOS gives the map's own turned frame, the web the page's.
        const box = Platform.OS === "web" ? domNode(board.current)?.getBoundingClientRect() : undefined;
        const page = box ? { x: event.absoluteX - box.left, y: event.absoluteY - box.top } : { x: event.x, y: event.y };
        const at = box && view.turned ? { x: page.y, y: view.window.height - page.x } : page;
        setView({ frame: view.frame, camera: doubleTapCamera(view.camera, at, view.window, view.range) });
      });
    return Gesture.Simultaneous(fingers, doubleTap);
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
    <View style={styles.scrim} testID="world-map" onLayout={measure}>
      <PopIn still style={StyleSheet.absoluteFill} accessibilityViewIsModal accessibilityLabel="World map">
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
            <FloatNote text={notice?.text ?? null} testID="world-map-notice" style={{ top: Math.max(safe.top, BUTTON_EDGE), paddingLeft: safe.left + NOTE_CLEAR, paddingRight: safe.right + NOTE_CLEAR }} />
          </View>
        </GestureDetector>
        {/* Outside the map's gesture, as the X is: two quick taps on Zoom in are two zooms, not a double tap on the map too. */}
        <View style={[styles.zoomBar, { right: Math.max(safe.right, BUTTON_EDGE) - BOX_SLACK, bottom: Math.max(safe.bottom, BUTTON_EDGE) - BOX_SLACK }]}>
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
        <TapBox box={[styles.close, { top: Math.max(safe.top, BUTTON_EDGE) - BOX_SLACK, right: Math.max(safe.right, BUTTON_EDGE) - BOX_SLACK }]} look={styles.zoomButton} accessibilityRole="button" accessibilityLabel="Close the World map" onPress={onClose} testID="world-map-close">
          <Ionicons name="close" size={22} color={garden.ink} />
        </TapBox>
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

/** The least gap between the screen's edge and a button's ring, where the safe area gives none (a phone held sideways). */
const BUTTON_EDGE = 12;
/** A button's 44-point tap box reaches this far past its 34-point ring. */
const BOX_SLACK = 5;
/** The notice keeps clear of the X at the top right, and the same each side so it stays centred. */
const NOTE_CLEAR = 52;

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
  scrim: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: mapArt.sea },
  title: { color: garden.ink, fontSize: 17, fontWeight: "800" },
  close: { position: "absolute" },
  board: { backgroundColor: mapArt.sea, overflow: "hidden" },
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
  metroDot: { backgroundColor: colours.metroSpot },
  skyDot: { backgroundColor: colours.skySpot },
  terracesDot: { backgroundColor: colours.terracesSpot },
  fieldLabelWrap: { position: "absolute", alignItems: "center", justifyContent: "center" },
  fieldLabelPaper: { ...popShadow(2), backgroundColor: mapArt.labelPaper, borderWidth: 1, borderColor: mapArt.border },
  farLabel: { fontSize: COMPACT_LABEL_SIZE, lineHeight: COMPACT_LABEL_SIZE + 2 },
  fieldLabel: { textAlign: "center", color: garden.ink, fontWeight: "800", textTransform: "uppercase", flexShrink: 0 },
  mineDot: { borderColor: hud.accent, borderWidth: 3 },
  hereRing: { position: "absolute", borderWidth: 3, borderColor: hud.accent },
  count: { position: "absolute", flexDirection: "row", alignItems: "center", gap: 1, paddingHorizontal: 4, paddingVertical: 1, borderRadius: 999, borderWidth: 1.5, borderColor: garden.ink, backgroundColor: hud.card },
  countText: { color: garden.ink, fontWeight: "800" },
  spotTitle: { color: garden.ink, fontWeight: "800", textShadowColor: mapArt.halo, textShadowRadius: 3, textShadowOffset: { width: 0, height: 0 } },
  level: { color: garden.ink, fontWeight: "700", textShadowColor: mapArt.halo, textShadowRadius: 3, textShadowOffset: { width: 0, height: 0 } },
  here: { ...popShadow(2), position: "absolute", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 2, paddingVertical: 2, borderRadius: 999, backgroundColor: hud.accent },
  hereText: { color: hud.onAccent, fontWeight: "800" },
  askScrim: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: hud.scrim, alignItems: "center", justifyContent: "center" },
  ask: { backgroundColor: hud.card, borderRadius: 20, padding: CARD_PADDING, gap: 8, minWidth: 260, alignItems: "center" },
  levelRow: { flexDirection: "row", alignItems: "center", gap: 3 },
  levelLocked: { color: colours.tooLow, fontWeight: "800" },
  zoomBar: { position: "absolute" },
  zoomBox: { minWidth: 44, minHeight: 44 },
  zoomButton: { ...popShadow(2), width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: hud.card, borderWidth: 1.5, borderColor: garden.ink },
  askRow: { flexDirection: "row", gap: 10, marginTop: 4 },
  askButton: { minHeight: 44, minWidth: 100, paddingHorizontal: 20, borderRadius: 22, backgroundColor: hud.primary, alignItems: "center", justifyContent: "center" },
  askNo: { backgroundColor: hud.card, borderWidth: 1.5, borderColor: hud.primary },
  askYesText: { color: hud.card, fontSize: 15, fontWeight: "700" },
  pressed: { opacity: 0.7 },
  askNoText: { color: hud.primary, fontSize: 15, fontWeight: "700" },
});

const DOT_STYLES = { garden: styles.gardenDot, plains: styles.plainsDot, forest: styles.forestDot, beach: styles.beachDot, highlands: styles.highlandsDot, ruins: styles.ruinsDot, outpost: styles.outpostDot, mountains: styles.mountainsDot, desert: styles.desertDot, caverns: styles.cavernsDot, metro: styles.metroDot, sky: styles.skyDot, terraces: styles.terracesDot } as const;

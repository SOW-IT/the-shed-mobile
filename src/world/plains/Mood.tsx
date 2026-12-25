import { createContext, memo, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Image, Platform, StyleSheet, View, type ImageSourcePropType, type ImageStyle, type StyleProp, type ViewStyle } from "react-native";
import Reanimated, { runOnJS, useAnimatedStyle, useFrameCallback, useSharedValue, type AnimatedStyle, type SharedValue } from "react-native-reanimated";
import { Asset } from "expo-asset";
import { webStyle } from "@/lib/webOnly";
import { artOf, type MonsterKind, type PlainsMap } from "@shared/plains";
import { plains as colours } from "../palette";
import { gatedFrames, newFrames, perFrame, sameEntries, useFrame, type Frames } from "./frames";
import { Loop, useLoopClock, type LoopTime } from "./Loop";
import { loopSteps } from "./loopSteps";
import { litMonster, MAP_MOODS, type MapMood, type MoodArt } from "./mapMoods";
import { CROWNS, hazeAt, leftAfter, lightsOn, litBy, moodLights, mostCut, pictureSide, PACE_AT_START, paceAfter, POOL_TINTS, poolsOf, steadyEdge, type Cut, type Lit, type LitEdge, type MoodLight } from "./moodLight";
import { TILT, type PlainsCamera } from "./plainsCamera";
import type { FieldView } from "./usePlainsRoom";

/** What the lights do in one frame: the pools to draw, and the light on each monster by its id. */
type Lighting = { lights: readonly MoodLight[]; pools: readonly (MoodLight | undefined)[]; monsters: ReadonlyMap<number, Lit | null> };

/** How a map with a mood is lit just now. Null on every other map, which are drawn as they always were. `frames` come 20 times a second and `slowFrames` 10, for what React draws: each of its commits has every moving view on the field placed again. */
export type Mood = { map: PlainsMap; art: MapMood; calm: boolean; /** Whether the battery saver or reduced motion is on, as against a phone falling behind. */ asked: boolean; /** What drifts in the air there: "snow". */ air: string | null; /** Whether it drifts in front of the fight as well as behind it. */ nearAir: boolean; /** What this phone goes without to keep up, and whether it ever has on this visit. */ cut: Cut; everCut: boolean; frames: Frames<FieldView>; slowFrames: Frames<FieldView>; lighting: (view: FieldView) => Lighting; haze: (z: number) => number };

const LIGHT_STEP_MS = 50;
const EDGE_STEP_MS = 100;

const lightingOf = (map: PlainsMap, art: MapMood, view: FieldView, calm: boolean): Lighting => {
  const lights = moodLights(map, view, calm, art.lamps);
  const monsters = new Map<number, Lit | null>();
  for (const monster of view.monsters) {
    if (!art.monsters[monster.kind]) continue;
    // Nobody is lit by their own crown.
    monsters.set(monster.id, litBy(CROWNS[monster.kind] ? lightsOn(lights, monster) : lights, monster));
  }
  return { lights, pools: poolsOf(lights), monsters };
};

const MoodContext = createContext<Mood | null>(null);
export const MoodProvider = MoodContext.Provider;
export const useMood = () => useContext(MoodContext);
/** Whether the map is lit as dusk (`dusk` in mapMoods.ts). A map lit as day dresses its names and warnings as an unlit one does. */
export const useDusk = () => useMood()?.art.dusk ?? false;

/**
 * `calm`: the battery saver or reduced motion, which go without the near air and the spells' light. A phone whose UI
 * thread falls behind while `watching` gives up the same, one at a time, and gets them back once it keeps up.
 * `art`: how the map is lit, for the test page to change.
 */
export const useMapMood = (map: PlainsMap, frames: Frames<FieldView>, calm: boolean, watching = true, art = MAP_MOODS[map]): Mood | null => {
  const [cut, setCut] = useState<Cut>(0);
  const [everCut, setEverCut] = useState(false);
  const air = art?.air?.name ?? null;
  const most = mostCut(air);
  const pace = useSharedValue(PACE_AT_START);
  const thin = useCallback((next: Cut) => {
    setCut(next);
    setEverCut(true);
  }, []);
  const watch = useFrameCallback(({ timeSincePreviousFrame: gap }) => {
    "worklet";
    if (gap === null) return;
    const was = pace.get();
    const next = paceAfter(was, gap, most);
    pace.set(next);
    if (next.cut !== was.cut) runOnJS(thin)(next.cut);
  }, false);
  const counts = art !== undefined && watching && !calm;
  useEffect(() => {
    watch.setActive(counts);
    return () => watch.setActive(false);
  }, [watch, counts]);
  const lights = useMemo(() => {
    if (!art) return null;
    const quiet = calm || !leftAfter(cut, air).spells;
    const slower = gatedFrames(frames);
    slower.gate(LIGHT_STEP_MS);
    const slowest = gatedFrames(frames);
    slowest.gate(EDGE_STEP_MS);
    return { map, art, air, calm: quiet, frames: slower.frames, slowFrames: slowest.frames, lighting: perFrame((view: FieldView) => lightingOf(map, art, view, quiet)), haze: (z: number) => hazeAt(z, artOf(map), art.hazeMost) };
  }, [art, map, calm, cut, air, frames]);
  return useMemo(() => lights && { ...lights, asked: calm, nearAir: !calm && leftAfter(cut, lights.air).nearAir, cut, everCut }, [lights, calm, cut, everCut]);
};

/** A pool's picture is this wide, and drawn bigger or smaller by its transform alone. */
const POOL_SIZE = 192;

const samePools = (a: Lighting["pools"], b: Lighting["pools"]) => a.length === b.length && a.every((light, n) => sameEntries(light, b[n]));

/**
 * The light on the ground, under everyone standing on it. Plain pictures that React moves, not animated ones: in a fight it
 * commits every frame anyway, and each commit has every animated view placed again, lit or not. Each place keeps its
 * colour (`POOL_TINTS`), so no picture is swapped as one spell outshines another.
 */
export const MoodPools = ({ cam, mood, depth }: { cam: PlainsCamera; mood: Mood; depth: number }) => {
  const pools = useFrame<FieldView, Lighting["pools"]>(mood.frames, (view) => (view ? mood.lighting(view).pools : []), samePools);
  return (
    <>
      {SLOTS.map((n) => {
        const light = pools[n];
        if (!light) return null;
        const { x, y } = cam.project([light.x, 0, light.z]);
        const scale = (2 * light.reach * cam.k) / POOL_SIZE;
        return <Image key={n} source={mood.art.glows[POOL_TINTS[n]]} style={[styles.pool, { zIndex: depth, opacity: light.glow, transform: [{ translateX: x }, { translateY: y }, { scaleX: scale }, { scaleY: scale * TILT }] }]} testID="plains-mood-pool" />;
      })}
    </>
  );
};

const SLOTS = POOL_TINTS.map((_, n) => n);

/** A monster's own pictures on a lit map, or undefined for one drawn as on any map. */
export const moodArtOf = (mood: Mood | null, kind: MonsterKind) => (mood ? litMonster(mood.art, kind) : undefined);

/** A monster's picture with the low sun on its edge, or null for one drawn as on any map. */
export const moodPicture = (mood: Mood | null, kind: MonsterKind, { right, flying, dying }: { right: boolean; flying: boolean; dying: boolean }) => {
  const art = moodArtOf(mood, kind);
  if (!art) return null;
  if (dying) return art.dying;
  return ((flying ? art.flying : undefined) ?? art.standing).sun[pictureSide(-1, right)];
};

const EDGE_GLOW = 0.85;

type LitMonster = { mood: Mood; id: number; art: MoodArt; right: boolean; flying: boolean; /** Where the monster's picture is, and how it moves. */ box: ViewStyle; pose: AnimatedStyle<ViewStyle> };

/**
 * The side of a monster a light falls on, in the light's colour, laid over its picture and moving as it does. It is
 * there only while a light falls on it: a view round every monster, lit or not, is one more for the phone to place in
 * each frame of a fight. On or off, as fading one took 2 frames a second off an iPhone.
 */
export const MonsterLight = memo(function MonsterLight({ mood, id, art, right, flying, box, pose }: LitMonster) {
  const steady = useMemo(() => steadyEdge(), []);
  const lit = useFrame<FieldView, LitEdge | null>(mood.slowFrames, (view) => (view ? steady(mood.lighting(view).monsters.get(id) ?? null, view.now) : null));
  if (!lit) return null;
  const mask = ((flying ? art.flying : undefined) ?? art.standing).lit[pictureSide(lit.side, right)];
  return (
    <Reanimated.View pointerEvents="none" style={[box, pose]}>
      <Silhouette source={mask} colour={colours.moodTints[lit.tint]} style={[styles.fill, styles.lit]} testID="plains-mood-lit" />
    </Reanimated.View>
  );
});

/** A picture's shape in one colour. The web's `Image` loads each new picture through a few renders and colours it with a filter, painted again whenever anything moves over it, so there it is a plain box cut to the shape. */
const Silhouette = ({ source, colour, style, testID }: { source: ImageSourcePropType; colour: string; style: StyleProp<ImageStyle>; testID?: string }) => {
  if (Platform.OS !== "web") return <Image source={source} tintColor={colour} style={style} resizeMode="stretch" testID={testID} />;
  const cut = `url("${Asset.fromModule(source as number).uri}") 0 0 / 100% 100% no-repeat`;
  return <View style={[style, webStyle({ backgroundColor: colour, mask: cut, WebkitMask: cut })]} testID={testID} />;
};

/** The edge of light round a fighter: the sun's, or a nearer light's. `side`: which side of them it's on. */
type Rim = LitEdge | { side: -1; tint: "sun" };
const SUN: Rim = { side: -1, tint: "sun" };

/** A hard shadow in the light's colour, a step towards it. Android has no shadow that follows an outline, and draws none. */
const rimStyle = (rim: Rim, k: number, sun: string): ViewStyle | null => {
  if (Platform.OS === "android") return null;
  const colour = rim.tint === "sun" ? sun : colours.moodTints[rim.tint];
  const x = rim.side * Math.max(1.2, 0.036 * k);
  const y = -Math.max(0.8, 0.022 * k);
  if (Platform.OS === "web") return { filter: `drop-shadow(${x}px ${y}px 0px ${colour})` };
  return { shadowColor: colour, shadowOffset: { width: x, height: y }, shadowOpacity: 1, shadowRadius: 0.4 };
};

type Edged = { mood: Mood | null; id: string; k: number; style: StyleProp<ViewStyle>; testID?: string; children: ReactNode };

const NO_FRAMES = newFrames<FieldView>();

/**
 * The view round a fighter's figure, with a thin edge of light following their outline on a map with a mood. Fighters
 * are drawn from views, so theirs can't be baked as a monster's is. A change of light redraws this view alone.
 */
export const EdgeLit = ({ mood, id, k, style, testID, children }: Edged) => {
  const steady = useMemo(() => steadyEdge(), []);
  const rim = useFrame<FieldView, Rim>(
    mood?.slowFrames ?? NO_FRAMES,
    (view) => {
      if (!view || !mood) return SUN;
      const fighter = view.me.id === id ? view.me : view.others.find((other) => other.id === id);
      return steady(fighter ? litBy(mood.lighting(view).lights, fighter) : null, view.now) ?? SUN;
    },
    sameEntries,
  );
  return (
    <View pointerEvents="none" style={mood ? [style, rimStyle(rim, k, mood.art.sun)] : style} testID={testID}>
      {children}
    </View>
  );
};

/** Haze over a tree at the back: its own shape again in the colour of the air. It stands still, so it costs nothing a frame. */
export const HazedArt = ({ source, haze, air, style }: { source: ImageSourcePropType; haze: number; /** The air's colour. */ air: string; style: ImageStyle }) => (
  <>
    <Image testID="plains-canopy" source={source} style={style} resizeMode="stretch" />
    {haze > 0.02 ? <Silhouette source={source} colour={air} style={[style, styles.over, { opacity: haze }]} /> : null}
  </>
);

/** The air tiles' own size, in points: they are drawn at it, repeated. */
const TILE = 512;
/** Tiles past the screen: one for how far the camera has it across a tile, one for the wind. */
const TILES_PAST = 2;
const wrap = (value: number) => {
  "worklet";
  return ((value % TILE) + TILE) % TILE;
};

type AirProps = { air: NonNullable<MapMood["air"]>; shift: SharedValue<{ x: number; y: number }>; time: LoopTime; width: number; height: number };

const GUST_STEPS = 24;

/**
 * What drifts in the air (snow) at one depth: the far layer lies on the field behind the fighters, the near one in front of them, and it
 * slides faster than the field as you walk. The wind is in the two loops; the layer round them moves only with the camera.
 */
export const MoodAir = memo(function MoodAir({ air, shift, time, width, height, near, depth }: AirProps & { near: boolean; depth?: number }) {
  const { picture, wind } = air[near ? "near" : "far"];
  const across = useLoopClock((TILE / wind.x) * 1000, time);
  const down = useLoopClock((TILE / wind.y) * 1000, time);
  const gusts = useMemo(() => loopSteps(GUST_STEPS, (share) => ({ x: (share - 1) * TILE + Math.sin(share * 2 * Math.PI) * wind.sway })), [wind]);
  const falls = useMemo(() => loopSteps(1, (share) => ({ y: (share - 1) * TILE })), []);
  const style = useAnimatedStyle(() => {
    const { x, y } = shift.value;
    // In the world the layer moves with it, so the far layer's own place is taken off to keep it over the screen.
    return near ? { transform: [{ translateX: wrap(1.45 * x) - TILE }, { translateY: wrap(1.45 * y) - TILE }] } : { transform: [{ translateX: wrap(x) - TILE - x }, { translateY: wrap(y) - TILE - y }] };
  });
  return (
    <Reanimated.View pointerEvents="none" style={[styles.over, depth === undefined ? null : { zIndex: depth }, style]}>
      <Loop clock={across} steps={gusts}>
        <Loop clock={down} steps={falls}>
          <Image source={picture} resizeMode="repeat" style={{ width: width + TILES_PAST * TILE, height: height + TILES_PAST * TILE }} testID={near ? "plains-air-near" : "plains-air-far"} />
        </Loop>
      </Loop>
    </Reanimated.View>
  );
});

const styles = StyleSheet.create({
  at: { position: "absolute" },
  fill: { position: "absolute", left: 0, top: 0, width: "100%", height: "100%" },
  lit: { opacity: EDGE_GLOW },
  over: { position: "absolute", left: 0, top: 0 },
  // The bake has worked out how its light adds to the ground (scripts/plains-mood.mjs), so it needs no blending.
  pool: { position: "absolute", left: -POOL_SIZE / 2, top: -POOL_SIZE / 2, width: POOL_SIZE, height: POOL_SIZE },
});

import { createContext, memo, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Image, Platform, StyleSheet, View, type ImageStyle, type StyleProp } from "react-native";
import Reanimated, { runOnJS, useAnimatedStyle, useFrameCallback, useSharedValue, type SharedValue } from "react-native-reanimated";
import { Asset } from "expo-asset";
import { webStyle } from "@/lib/webOnly";
import { type MonsterKind, type PlainsMap } from "@shared/plains";
import { plains as colours } from "../palette";
import { AirPicture } from "./AirPicture";
import { AIR_TILE } from "./airTiles";
import { gatedFrames, perFrame, sameEntries, useFrame, type Frames } from "./frames";
import { Loop, useLoopClock, type LoopTime } from "./Loop";
import { loopSteps } from "./loopSteps";
import { mapLights } from "./lighting";
import { GLOW_SIZE, GLOW_STYLES, isCell, partMask, sheetStyle, type Picture } from "./litSheets";
import { litMonster, MAP_MOODS, type MapMood, type MoodArt } from "./mapMoods";
import { ArtImage } from "./ArtImage";
import { leftAfter, mostCut, pictureSide, PACE_AT_START, paceAfter, POOL_TINTS, poolsOf, type Cut, type MoodLight } from "./moodLight";
import { TILT, type PlainsCamera } from "./plainsCamera";
import type { FieldView } from "./usePlainsRoom";

type Pools = ReturnType<typeof poolsOf>;

/** How a map with a mood is lit just now. Null on every other map, which are drawn as they always were. `frames` come 20 times a second, for what React draws: each of its commits has every moving view on the field placed again. */
export type Mood = { map: PlainsMap; art: MapMood; calm: boolean; /** Whether the battery saver or reduced motion is on, as against a phone falling behind. */ asked: boolean; /** What drifts in the air there: "snow". */ air: string | null; /** Whether it drifts in front of the fight as well as behind it. */ nearAir: boolean; /** What this phone goes without to keep up, and whether it ever has on this visit. */ cut: Cut; everCut: boolean; frames: Frames<FieldView>; lights: (view: FieldView) => readonly MoodLight[]; pools: (view: FieldView) => Pools };

const LIGHT_STEP_MS = 50;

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
    const lit = perFrame((view: FieldView) => mapLights(map, art, view, quiet));
    return { map, art, air, calm: quiet, lights: lit, frames: slower.frames, pools: perFrame((view: FieldView) => poolsOf(lit(view))) };
  }, [art, map, calm, cut, air, frames]);
  return useMemo(() => lights && { ...lights, asked: calm, nearAir: !calm && leftAfter(cut, lights.air).nearAir, cut, everCut }, [lights, calm, cut, everCut]);
};

const samePools = (a: Pools, b: Pools) => a.length === b.length && a.every((light, n) => sameEntries(light, b[n]));

/**
 * The light on the ground, under everyone standing on it. Plain pictures that React moves, not animated ones: in a fight it
 * commits every frame anyway, and each commit has every animated view placed again, lit or not. Each place keeps its
 * colour (`POOL_TINTS`), so no picture is swapped as one spell outshines another.
 */
export const MoodPools = ({ cam, mood, depth }: { cam: PlainsCamera; mood: Mood; depth: number }) => {
  const pools = useFrame<FieldView, Pools>(mood.frames, (view) => (view ? mood.pools(view) : []), samePools);
  return (
    <>
      {SLOTS.map((n) => {
        const light = pools[n];
        if (!light) return null;
        const { x, y } = cam.project([light.x, 0, light.z]);
        const scale = (2 * light.reach * cam.k) / GLOW_SIZE;
        return (
          <View key={n} style={[styles.pool, { zIndex: depth, transform: [{ translateX: x }, { translateY: y }, { scaleX: scale }, { scaleY: scale * TILT }] }]} testID="plains-mood-pool">
            <Image source={mood.art.glows} resizeMode="stretch" style={[GLOW_STYLES[POOL_TINTS[n]], { opacity: light.glow }]} />
          </View>
        );
      })}
    </>
  );
};

const SLOTS = POOL_TINTS.map((_, n) => n);

/** A monster's own pictures on a lit map, or undefined for one drawn as on any map. */
export const moodArtOf = (mood: Mood | null, kind: MonsterKind) => (mood ? litMonster(mood.art, kind) : undefined);

type Seen = { right: boolean; flying: boolean; dying?: boolean };

const litPlace = (art: MoodArt, { right, flying, dying }: Seen) => sheetStyle(art.flies ?? false, { pose: dying ? "dying" : flying ? "flying" : "standing", side: pictureSide(-1, right) });

export const LitBody = ({ art, right, flying, dying = false }: Seen & { art: MoodArt }) => <Image source={art.body} resizeMode="stretch" style={litPlace(art, { right, flying, dying })} />;

/** A picture's shape in one colour. The web's `Image` loads each new picture through a few renders and colours it with a filter, painted again whenever anything moves over it, so there it is a plain box cut to the shape. */
const Silhouette = ({ source, colour, style, testID }: { source: Picture; colour: string; style: StyleProp<ImageStyle>; testID?: string }) => {
  if (Platform.OS !== "web") return <ArtImage picture={source} tint={colour} style={style} resizeMode="stretch" testID={testID} />;
  const cut = isCell(source) ? `url("${Asset.fromModule(source.sheet as number).uri}") ${partMask(source.part)}` : `url("${Asset.fromModule(source as number).uri}") 0 0 / 100% 100% no-repeat`;
  return <View style={[style, webStyle({ backgroundColor: colour, mask: cut, WebkitMask: cut })]} testID={testID} />;
};

export const HurtFlush = ({ source, lit, right, flying, dying = false }: Seen & { source: Picture; lit: MoodArt | undefined }) => (
  <Silhouette source={lit ? lit.body : source} colour={colours.hurtFlush} style={[lit ? litPlace(lit, { right, flying, dying }) : styles.whole, styles.flush]} testID="plains-monster-hurt" />
);

/** The air tiles' own size, in points: they are drawn at it, repeated. */
const TILE = AIR_TILE;
/** Tiles past the screen: one for how far the camera has it across a tile, one for the wind. */
const TILES_PAST = 2;
const wrap = (value: number) => {
  "worklet";
  return ((value % TILE) + TILE) % TILE;
};

type AirProps = { air: NonNullable<MapMood["air"]>; share: number; shift: SharedValue<{ x: number; y: number }>; time: LoopTime; width: number; height: number };

const GUST_STEPS = 24;

/**
 * What drifts in the air (snow) at one depth: the far layer lies on the field behind the fighters, the near one in front of them, and it
 * slides faster than the field as you walk. The wind is in the two loops; the layer round them moves only with the camera.
 */
export const MoodAir = memo(function MoodAir({ air, share, shift, time, width, height, near, depth }: AirProps & { near: boolean; depth?: number }) {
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
          <AirPicture picture={picture} width={width + TILES_PAST * TILE} height={height + TILES_PAST * TILE} opacity={share} testID={near ? "plains-air-near" : "plains-air-far"} />
        </Loop>
      </Loop>
    </Reanimated.View>
  );
});

const styles = StyleSheet.create({
  at: { position: "absolute" },
  flush: { opacity: 0.5 },
  whole: { position: "absolute", left: 0, top: 0, width: "100%", height: "100%" },
  over: { position: "absolute", left: 0, top: 0 },
  // The bake has worked out how its light adds to the ground (scripts/plains-mood.mjs), so it needs no blending.
  pool: { position: "absolute", left: -GLOW_SIZE / 2, top: -GLOW_SIZE / 2, width: GLOW_SIZE, height: GLOW_SIZE, overflow: "hidden" },
});

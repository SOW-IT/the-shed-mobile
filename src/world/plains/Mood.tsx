import { createContext, memo, useContext, useEffect, useMemo, useState } from "react";
import { Image, Platform, StyleSheet, type ImageStyle, type ViewStyle } from "react-native";
import Reanimated, { useAnimatedStyle, type AnimatedStyle, type SharedValue } from "react-native-reanimated";
import { artOf, type MonsterKind, type PlainsMap } from "@shared/plains";
import type { SeenFighter, SeenMonster } from "@shared/plainsRoom";
import { plains as colours } from "../palette";
import { useDrawn } from "./drawn";
import { perFrame, sameEntries, useFrame, type Frames } from "./frames";
import { MOOD_GLOW, MOOD_MONSTERS, MOOD_SNOW, MOOD_TINTS } from "./moodArt";
import { hasMood, hazeAt, isMoodMonster, litBy, MOST_POOLS, moodLights, pictureSide, slowWatch, type Lit, type MoodLight, type MoodTint } from "./moodLight";
import { TILT, type PlainsCamera } from "./plainsCamera";
import type { FieldView } from "./usePlainsRoom";

/** How a map with a mood is lit just now. Null on every other map, which are drawn as they always were. */
export type Mood = { map: PlainsMap; calm: boolean; lights: (view: FieldView) => readonly MoodLight[]; haze: (z: number) => number };

const MoodContext = createContext<Mood | null>(null);
export const MoodProvider = MoodContext.Provider;
export const useMood = () => useContext(MoodContext);

/** `calm`: the battery saver or reduced motion. A phone that falls behind is treated the same, for the rest of its visit. */
export const useMapMood = (map: PlainsMap, frames: Frames<FieldView>, calm: boolean): Mood | null => {
  const on = hasMood(map);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!on || calm || slow) return;
    const behind = slowWatch();
    return frames.subscribe(() => {
      const view = frames.get();
      if (view && behind(view.now)) setSlow(true);
    });
  }, [on, calm, slow, frames]);
  return useMemo(() => {
    if (!on) return null;
    const quiet = calm || slow;
    return { map, calm: quiet, lights: perFrame((view: FieldView) => moodLights(map, view, quiet)), haze: (z) => hazeAt(z, artOf(map)) };
  }, [on, map, calm, slow]);
};

/** A pool's picture is this wide, and drawn bigger or smaller by its transform alone. */
const POOL_SIZE = 192;
const NO_POOL = { x: 0, y: 0, scale: 0, opacity: 0 };

const poolOf = (mood: Mood, view: FieldView | null, n: number) => (view ? mood.lights(view).filter((light) => !light.painted)[n] : undefined);

/** One light's pool on the snow. There are always as many of these, so a spell that lights up mounts nothing. */
const Pool = ({ frames, cam, mood, n, depth }: { frames: Frames<FieldView>; cam: PlainsCamera; mood: Mood; n: number; depth: number }) => {
  const tint = useFrame<FieldView, MoodTint>(frames, (view) => poolOf(mood, view, n)?.tint ?? "ember");
  const place = useDrawn(frames, (view) => {
    const light = poolOf(mood, view, n);
    if (!light) return NO_POOL;
    const { x, y } = cam.project([light.x, 0, light.z]);
    return { x, y, scale: (2 * light.reach * cam.k) / POOL_SIZE, opacity: light.glow };
  });
  const style = useAnimatedStyle(() => ({ opacity: place.value.opacity, transform: [{ translateX: place.value.x }, { translateY: place.value.y }, { scaleX: place.value.scale }, { scaleY: place.value.scale * TILT }] }));
  return <Reanimated.Image source={MOOD_GLOW} tintColor={MOOD_TINTS[tint]} style={[styles.pool, { zIndex: depth }, style]} testID="plains-mood-pool" />;
};

const SLOTS = Array.from({ length: MOST_POOLS }, (_, n) => n);

/** The light on the snow, under everyone standing on it. */
export const MoodPools = ({ frames, cam, mood, depth }: { frames: Frames<FieldView>; cam: PlainsCamera; mood: Mood; depth: number }) => (
  <>
    {SLOTS.map((n) => (
      <Pool key={n} frames={frames} cam={cam} mood={mood} n={n} depth={depth} />
    ))}
  </>
);

/** A monster's picture with the low sun on its edge, or null for one drawn as on any map. */
export const moodPicture = (mood: Mood | null, kind: MonsterKind, { right, flying, dying }: { right: boolean; flying: boolean; dying: boolean }) => {
  if (!mood || !isMoodMonster(kind)) return null;
  const art = MOOD_MONSTERS[kind];
  if (dying) return art.dying;
  return ((flying ? art.flying : undefined) ?? art.standing).sun[pictureSide(-1, right)];
};

const sameLit = (a: Omit<Lit, "glow"> | null, b: Omit<Lit, "glow"> | null) => a === b || (a !== null && b !== null && a.side === b.side && a.tint === b.tint);

/** The side of a monster a light falls on, in the light's colour, moving with its body. Nothing is mounted with no light near. */
export const MonsterLight = ({ frames, id, kind, right, flying, width, height, body }: { frames: Frames<FieldView>; id: number; kind: MonsterKind; right: boolean; flying: boolean; width: number; height: number; body: AnimatedStyle<ImageStyle> }) => {
  const mood = useMood();
  const litNow = (view: FieldView | null) => {
    const monster: SeenMonster | undefined = view?.monsters.find((m) => m.id === id);
    if (!mood || !view || !monster) return null;
    // The boss isn't lit by its own crown.
    const lights = monster.kind === "great-yeti" ? mood.lights(view).filter((light) => light.x !== monster.x || light.z !== monster.z) : mood.lights(view);
    return litBy(lights, monster);
  };
  const lit = useFrame(frames, litNow, sameLit);
  const glow = useDrawn(frames, (view) => ({ opacity: litNow(view)?.glow ?? 0 }));
  const shining = useAnimatedStyle(() => ({ opacity: glow.value.opacity }));
  if (!lit || !isMoodMonster(kind)) return null;
  const art = MOOD_MONSTERS[kind];
  const mask = ((flying ? art.flying : undefined) ?? art.standing).lit[pictureSide(lit.side, right)];
  return <Reanimated.Image source={mask} tintColor={MOOD_TINTS[lit.tint]} style={[styles.at, { left: -width / 2, top: -height, width, height }, body, shining]} testID="plains-mood-lit" />;
};

/** The edge of light round a fighter: the sun's, or a nearer light's. `side`: which side of them it's on. */
export type Rim = { side: -1 | 1; tint: MoodTint | "sun" };
const SUN: Rim = { side: -1, tint: "sun" };
const RIM_FROM = 0.3;

export const useRim = (frames: Frames<FieldView>, fighterOf: (view: FieldView) => SeenFighter | null): Rim | null => {
  const mood = useMood();
  return useFrame<FieldView, Rim | null>(
    frames,
    (view) => {
      if (!mood) return null;
      const fighter = view ? fighterOf(view) : null;
      const lit = view && fighter ? litBy(mood.lights(view), fighter) : null;
      return lit && lit.glow > RIM_FROM ? { side: lit.side, tint: lit.tint } : SUN;
    },
    (a, b) => a === b || (a !== null && b !== null && sameEntries(a, b)),
  );
};

/**
 * A thin edge of light that follows a fighter's outline: a hard shadow of them, in the light's colour, a step towards
 * it. Fighters are drawn from views, so theirs can't be baked as a monster's is. Android has no shadow that follows an
 * outline, and draws none.
 */
export const rimStyle = (rim: Rim | null | undefined, k: number): ViewStyle | null => {
  if (!rim || Platform.OS === "android") return null;
  const colour = rim.tint === "sun" ? colours.moodSun : MOOD_TINTS[rim.tint];
  const x = rim.side * Math.max(1.2, 0.036 * k);
  const y = -Math.max(0.8, 0.022 * k);
  if (Platform.OS === "web") return { filter: `drop-shadow(${x}px ${y}px 0px ${colour})` };
  return { shadowColor: colour, shadowOffset: { width: x, height: y }, shadowOpacity: 1, shadowRadius: 0.4 };
};

/** Haze over a tree at the back: its own shape again in the colour of the air. It stands still, so it costs nothing a frame. */
export const HazedArt = ({ source, haze, style }: { source: Parameters<typeof Image>[0]["source"]; haze: number; style: ImageStyle }) => (
  <>
    <Image testID="plains-canopy" source={source} style={style} resizeMode="stretch" />
    {haze > 0.02 ? <Image source={source} tintColor={colours.moodAir} style={[style, styles.over, { opacity: haze }]} resizeMode="stretch" /> : null}
  </>
);

/** The snow tiles' own size, in points: they are drawn at it, repeated. */
const TILE = 512;
const wrap = (value: number) => {
  "worklet";
  return ((value % TILE) + TILE) % TILE;
};

type SnowProps = { shift: SharedValue<{ x: number; y: number }>; now: SharedValue<number>; width: number; height: number };

/**
 * Snow in two depths. The far one lies behind everyone, in the world, so it stays with the ground as you walk; the near
 * one is in front, bigger and out of focus, and goes by faster than the ground does. Both stand still with the battery saver.
 */
export const MoodSnow = memo(function MoodSnow({ shift, now, width, height, near, depth }: SnowProps & { near: boolean; depth?: number }) {
  const style = useAnimatedStyle(() => {
    const t = now.value / 1000;
    const { x, y } = shift.value;
    const blownX = t * (near ? 46 : 15) + Math.sin(t * 0.7) * (near ? 14 : 6);
    const blownY = t * (near ? 74 : 26);
    // In the world the layer moves with it, so the far snow's own place is taken off to keep it over the screen.
    return near
      ? { transform: [{ translateX: wrap(1.45 * x + blownX) - TILE }, { translateY: wrap(1.45 * y + blownY) - TILE }] }
      : { transform: [{ translateX: wrap(x + blownX) - TILE - x }, { translateY: wrap(y + blownY) - TILE - y }] };
  });
  return <Reanimated.Image source={near ? MOOD_SNOW.near : MOOD_SNOW.far} resizeMode="repeat" style={[styles.at, { left: 0, top: 0, width: width + TILE, height: height + TILE }, depth === undefined ? null : { zIndex: depth }, style]} testID={near ? "plains-snow-near" : "plains-snow-far"} />;
});

const styles = StyleSheet.create({
  at: { position: "absolute" },
  over: { position: "absolute", left: 0, top: 0 },
  pool: { position: "absolute", left: -POOL_SIZE / 2, top: -POOL_SIZE / 2, width: POOL_SIZE, height: POOL_SIZE, mixBlendMode: "screen" },
});

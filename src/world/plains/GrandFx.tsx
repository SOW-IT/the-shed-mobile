import { Asset } from "expo-asset";
import { createElement, memo, useCallback, useEffect, useState } from "react";
import { Image, Platform, StyleSheet, View, type ImageSourcePropType } from "react-native";
import { runOnJS, useFrameCallback, useReducedMotion, useSharedValue } from "react-native-reanimated";
import { useFrame, type Frames } from "./frames";
import { grandOf, lessFor } from "./grand";
import { GRAND_ART, type GrandArt } from "./grandArt";
import type { Grand, Thin } from "./grandPaint";
import { slotter } from "./grandSlots";
import { monsterTall } from "./plainsArt";
import { PACE_AT_START, paceAfter } from "./moodLight";
import { TILT, type PlainsCamera, type Sight } from "./plainsCamera";
import type { FieldView } from "./usePlainsRoom";

/** Each picture's own box, its middle on the layer's corner: made once, so a frame says only where it goes and how bright. */
const boxOf = ({ wide, tall }: { wide: number; tall: number }) => ({ position: "absolute", left: -wide / 2, top: -tall / 2, width: wide, height: tall }) as const;
const BOXES = Object.fromEntries(Object.entries(GRAND_ART).map(([art, size]) => [art, boxOf(size)])) as Record<GrandArt, ReturnType<typeof boxOf>>;

/** Where a picture goes, as one matrix: squashed onto the ground if it lies there, its foot on its spot if it stands. */
const placed = (cam: PlainsCamera, { art, x, z, high = 0, wide, flat, stands, turn = 0, stretch = 1 }: Grand) => {
  const at = cam.project([x, high, z]);
  const across = (wide * cam.k) / GRAND_ART[art].wide;
  const up = across * stretch;
  const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
  const squash = flat ? TILT : 1;
  const foot = stands ? (GRAND_ART[art].tall / 2) * up : 0;
  return [across * cos, across * sin * squash, 0, 0, -up * sin, up * cos * squash, 0, 0, 0, 0, 1, 0, at.x + foot * sin, at.y - foot * cos, 0, 1];
};

/**
 * On the web, a browser's own picture: React Native's is three elements and a loader each, too much for dozens a frame on
 * a slow computer. Its matrix is flat, as a `matrix3d` puts each picture on a layer of its own, and all drawn over it too.
 */
const WebPicture = ({ art, opacity, at: m }: PictureProps) =>
  createElement("img", { src: Asset.fromModule(GRAND_ART[art].source as number).uri, alt: "", draggable: false, style: { ...BOXES[art], opacity, transform: `matrix(${m[0]},${m[1]},${m[4]},${m[5]},${m[12]},${m[13]})` } });
const FILES = new Map<GrandArt, ImageSourcePropType>();
/** Where a picture's file is, looked up once: an Image given the asset itself looks again each time it is drawn. */
const fileOf = (art: GrandArt) => {
  const file = FILES.get(art) ?? Image.resolveAssetSource(GRAND_ART[art].source) ?? GRAND_ART[art].source;
  FILES.set(art, file);
  return file;
};
const PhonePicture = ({ art, opacity, at }: PictureProps) => <Image source={fileOf(art)} fadeDuration={0} style={[BOXES[art], { opacity, transform: [{ matrix: at }] }]} />;
type PictureProps = { art: GrandArt; opacity: number; /** Where it goes (`placed`). */ at: number[] };
const Picture = memo(Platform.OS === "web" ? WebPicture : PhonePicture, (was, now) => was.art === now.art && was.opacity === now.opacity && was.at.every((n, i) => n === now.at[i]));

/** Brightness goes in steps too small to see, so a picture that hardly changes is left as it is. */
const STEPS = 64;

/** One picture anywhere on the field. */
export const GrandPicture = ({ cam, item }: { cam: PlainsCamera; item: Grand }) => <Picture art={item.art} opacity={Math.round(item.opacity * STEPS) / STEPS} at={placed(cam, item)} />;

/**
 * The pictures themselves. Plain ones that React moves, not animated ones: in a fight it commits every frame anyway, and
 * each commit has every animated view placed again, lit or not (Mood.tsx).
 */
export const GrandPictures = ({ cam, slots, depth }: { cam: PlainsCamera; slots: readonly Grand[]; depth: number }) =>
  slots.length === 0 ? null : (
    <View pointerEvents="none" style={[styles.layer, { zIndex: depth }]} testID="plains-grand">
      {slots.map((item) => (
        <GrandPicture key={item.key} cam={cam} item={item} />
      ))}
    </View>
  );

const ALL_GRAND = Object.keys(GRAND_ART) as GrandArt[];
export const inPlace = slotter(ALL_GRAND);
const LOADING_MS = 3000;
/** Small and clear, off the corner: loaded, and never seen. */
const HIDDEN = [0.01, 0, 0, 0, 0, 0.01, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
/** Every picture once, unseen, as the field opens: the first cast of a skill then has its pictures ready. */
const Loading = () => {
  const [done, setDone] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setDone(true), LOADING_MS);
    return () => clearTimeout(timer);
  }, []);
  return done ? null : (
    <View pointerEvents="none" style={styles.layer}>
      {ALL_GRAND.map((art) => (
        <Picture key={art} art={art} opacity={0} at={HIDDEN} />
      ))}
    </View>
  );
};

/** What a phone whose UI thread falls behind goes without, as the mood's light does: one thing at a time, back once it keeps up. */
const useThin = (watching: boolean): Thin => {
  const [thin, setThin] = useState<Thin>(0);
  const pace = useSharedValue(PACE_AT_START);
  const change = useCallback((next: Thin) => setThin(next), []);
  const watch = useFrameCallback(({ timeSincePreviousFrame: gap }) => {
    "worklet";
    if (gap === null) return;
    const was = pace.get();
    const next = paceAfter(was, gap);
    pace.set(next);
    if (next.cut !== was.cut) runOnJS(change)(next.cut);
  }, false);
  useEffect(() => {
    watch.setActive(watching);
    return () => watch.setActive(false);
  }, [watch, watching]);
  return thin;
};

const same = (a: readonly Grand[], b: readonly Grand[]) => a === b || (a.length === 0 && b.length === 0);
const NOTHING: readonly Grand[] = [];

/**
 * The grand part of every skill on the field (grand.ts), at `depth`: over the ground and under everything else, so no
 * name, HP bar, pickup or warning is ever behind it. `calm`: the battery saver, which goes without what skills leave, and is as still as Reduce Motion.
 */
export const GrandFx = ({ frames, cam, sight, depth, calm, watch = true }: { frames: Frames<FieldView>; cam: PlainsCamera; /** What of the map is on the screen. */ sight: (view: FieldView) => Sight | null; depth: number; calm: boolean; watch?: boolean }) => {
  const behind = useThin(watch && !calm);
  const still = useReducedMotion();
  const less = lessFor({ saver: calm, still, behind });
  const pick = useCallback((view: FieldView | null) => (view ? inPlace(grandOf({ ...view, sight: sight(view), tallOf: monsterTall }, less.thin, less.calm)) : NOTHING), [less.thin, less.calm, sight]);
  const slots = useFrame<FieldView, readonly Grand[]>(frames, pick, same);
  return (
    <>
      <Loading />
      <GrandPictures cam={cam} slots={slots} depth={depth} />
    </>
  );
};

const styles = StyleSheet.create({ layer: { position: "absolute", left: 0, top: 0 } });

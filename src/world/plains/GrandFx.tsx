import { useCallback, useEffect, useMemo, useState } from "react";
import { Image, Platform, StyleSheet, View, type ImageStyle } from "react-native";
import { runOnJS, useFrameCallback, useSharedValue } from "react-native-reanimated";
import { useFrame, type Frames } from "./frames";
import { grandOf, type Grand, type Thin } from "./grand";
import { GRAND_ART, type GrandArt } from "./grandArt";
import { PACE_AT_START, paceAfter } from "./moodLight";
import { TILT, type PlainsCamera } from "./plainsCamera";
import type { FieldView } from "./usePlainsRoom";

/** Each picture's own box, its middle on the layer's corner: made once, so a frame says only where it goes and how bright. */
const BOXES = Object.fromEntries(Object.entries(GRAND_ART).map(([art, { wide, tall }]) => [art, { position: "absolute", left: -wide / 2, top: -tall / 2, width: wide, height: tall }])) as Record<GrandArt, ImageStyle>;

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

/** The web calls a matrix of sixteen `matrix3d`, and would take `matrix` for one of six. */
const moved = (matrix: number[]): ImageStyle["transform"] => (Platform.OS === "web" ? `matrix3d(${matrix.join(",")})` : [{ matrix }]);

/**
 * The pictures themselves. Plain ones that React moves, not animated ones: in a fight it commits every frame anyway, and
 * each commit has every animated view placed again, lit or not (Mood.tsx).
 */
export const GrandPictures = ({ cam, items, depth }: { cam: PlainsCamera; items: readonly Grand[]; depth: number }) =>
  items.length === 0 ? null : (
    <View pointerEvents="none" style={[styles.layer, { zIndex: depth }]} testID="plains-grand">
      {items.map((item) => (
        <Image key={item.key} source={GRAND_ART[item.art].source} fadeDuration={0} style={[BOXES[item.art], { opacity: item.opacity, transform: moved(placed(cam, item)) }]} />
      ))}
    </View>
  );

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

const same = (a: readonly Grand[], b: readonly Grand[]) => a === b;
const NOTHING: readonly Grand[] = [];

/**
 * The grand part of every skill on the field (grand.ts), at `depth`: over the ground and under everything else, so no
 * name, HP bar, pickup or warning is ever behind it. `calm`: the battery saver, which goes without what skills leave.
 */
export const GrandFx = ({ frames, cam, depth, calm, watch = true }: { frames: Frames<FieldView>; cam: PlainsCamera; depth: number; calm: boolean; watch?: boolean }) => {
  const behind = useThin(watch && !calm);
  const thin: Thin = calm ? 2 : behind;
  const pick = useMemo(() => (view: FieldView | null) => (view ? grandOf(view, thin) : NOTHING), [thin]);
  return <GrandPictures cam={cam} items={useFrame<FieldView, readonly Grand[]>(frames, pick, same)} depth={depth} />;
};

const styles = StyleSheet.create({ layer: { position: "absolute", left: 0, top: 0 } });

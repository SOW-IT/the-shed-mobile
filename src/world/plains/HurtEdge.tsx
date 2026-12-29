import { useEffect } from "react";
import { StyleSheet } from "react-native";
import Reanimated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from "react-native-reanimated";
import { plains as colours } from "../palette";
import { useFrame, type Frames } from "./frames";
import { latestHurt, sameHurt, type Hurt } from "./hurtLook";
import type { FieldView } from "./usePlainsRoom";

const RISE_MS = 70;
const FADE_MS = 650;
const POISON_SHARE = 0.5;

export const HurtEdge = ({ frames }: { frames: Frames<FieldView> }) => {
  const hurt = useFrame<FieldView, Hurt | null>(frames, (view) => (view ? latestHurt(view.effects, view.now) : null), sameHurt);
  const at = hurt?.at;
  const gentle = hurt?.gentle ?? false;
  const strength = useSharedValue(0);
  useEffect(() => {
    if (at === undefined) return;
    strength.set(withSequence(withTiming(gentle ? POISON_SHARE : 1, { duration: RISE_MS }), withTiming(0, { duration: FADE_MS })));
  }, [at, gentle, strength]);
  const shown = useAnimatedStyle(() => ({ opacity: strength.get() }));
  return <Reanimated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.edge, shown]} testID="plains-hurt-edge" />;
};

const styles = StyleSheet.create({
  edge: { boxShadow: [{ inset: true, offsetX: 0, offsetY: 0, blurRadius: 56, spreadDistance: 10, color: colours.hurtEdge }] },
});

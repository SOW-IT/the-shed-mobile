import { fonts } from "@/theme";
import { memo, useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { mahjong as m } from "../palette";
import { stackBox, wallStacks, type frontSpot } from "./wall";

type Spot = ReturnType<typeof frontSpot>;

/** How long a stack takes to fade when its tile is drawn. */
const TAKE_MS = 360;

/**
 * A tile just drawn off the wall: there a moment, then growing a little
 * and fading where it was. Mounted once per draw (keyed by it), and kept
 * mounted through `calm`, which only finishes it at once: so turning the
 * phone (a frame of calm) never plays a finished draw again.
 */
const Taken = ({ box, calm }: { box: { x: number; y: number; width: number; height: number }; calm: boolean }) => {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(calm ? 1 : withTiming(1, { duration: TAKE_MS, easing: Easing.in(Easing.quad) }));
  }, [t, calm]);
  const fading = useAnimatedStyle(() => ({ opacity: 1 - t.get(), transform: [{ scale: 1 + 0.6 * t.get() }] }));
  return <Reanimated.View pointerEvents="none" style={[styles.stack, styles.taken, { left: box.x, top: box.y, width: box.width, height: box.height }, fading]} />;
};

/**
 * The wall, small, in the middle of the table: its stacks round a square,
 * two tiles high (a stack down to one tile is paler), broken where the dice
 * said. `taken` is the stack a tile was just drawn from, which fades away
 * (keyed by `takenKey`, so each draw fades once). The round's wind sits
 * inside. A screen reader hears how many tiles are left.
 */
export const TableWall = memo(function TableWall({
  size,
  dealer,
  breakAt,
  front,
  back,
  viewer,
  roundWind,
  wallLeft,
  taken,
  takenKey,
  calm,
  testID,
}: {
  size: number;
  dealer: number;
  breakAt: number;
  front: number;
  back: number;
  viewer: number;
  roundWind: string | null;
  wallLeft: number;
  taken: Spot | null;
  takenKey: string | null;
  calm: boolean;
  testID?: string;
}) {
  const stacks = wallStacks({ dealer, breakAt, front, back });
  return (
    <View style={{ width: size, height: size }} testID={testID}>
      <View style={StyleSheet.absoluteFill} accessible accessibilityLabel={`${wallLeft} tiles left in the wall`} testID="mahjong-wall-left">
        {stacks.map((stack) => {
          if (stack.left === 0) return null;
          const box = stackBox(stack, viewer, size);
          return <View key={stack.key} style={[styles.stack, stack.left === 1 && styles.single, { left: box.x, top: box.y, width: box.width, height: box.height }]} />;
        })}
        {taken && takenKey ? <Taken key={takenKey} box={stackBox(taken, viewer, size)} calm={calm} /> : null}
      </View>
      {roundWind ? (
        <View style={styles.middle} pointerEvents="none">
          <Text style={[styles.wind, { fontSize: Math.max(11, Math.round(size * 0.22)) }]} accessibilityElementsHidden importantForAccessibility="no">
            {roundWind}
          </Text>
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  stack: { position: "absolute", borderRadius: 1, backgroundColor: m.backOrange, borderWidth: StyleSheet.hairlineWidth, borderColor: m.backOrangeEdge },
  single: { opacity: 0.55 },
  taken: { backgroundColor: m.lit, borderColor: m.lit },
  middle: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center" },
  wind: { fontFamily: fonts.display, color: m.muted },
});

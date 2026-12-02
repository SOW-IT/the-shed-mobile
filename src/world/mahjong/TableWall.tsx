import { memo, useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { mahjong as m } from "../palette";
import { stackBox, wallStacks, type frontSpot } from "./wall";

type Spot = ReturnType<typeof frontSpot>;

/** How long a stack takes to fade when its tile is drawn. */
const TAKE_MS = 360;
/** How long a tile drawn by someone else takes to fly from the wall towards them: as quick as your own draw. */
const DRAW_MS = 300;
/** Where each seat is from the middle, seen from yours: you below, the next seat right, across above, the last left. */
const TOWARDS = [{ x: 0, y: 1 }, { x: 1, y: 0 }, { x: 0, y: -1 }, { x: -1, y: 0 }] as const;

type Box = { x: number; y: number; width: number; height: number };

/**
 * A tile someone else drew, face down, flying off its stack towards their
 * seat (`place`, seen from yours) and gone as it gets there. Mounted once
 * per draw; with `calm` it's never seen.
 */
const Drawn = ({ box, place, reach, calm }: { box: Box; place: number; reach: number; calm: boolean }) => {
  const t = useSharedValue(calm ? 1 : 0);
  useEffect(() => {
    t.set(calm ? 1 : withTiming(1, { duration: DRAW_MS, easing: Easing.out(Easing.quad) }));
  }, [t, calm]);
  const to = TOWARDS[place];
  const flying = useAnimatedStyle(() => ({
    opacity: t.get() >= 1 ? 0 : t.get() < 0.6 ? 1 : (1 - t.get()) / 0.4,
    transform: [{ translateX: to.x * reach * t.get() }, { translateY: to.y * reach * t.get() }, { scale: 1 + t.get() }],
  }));
  // A tile back about the size of two stacks, centred on the one it came off.
  const long = Math.max(box.width, box.height) * 1.6;
  const side = place % 2 === 1;
  const width = side ? long * 1.3 : long;
  const height = side ? long : long * 1.3;
  return <Reanimated.View pointerEvents="none" style={[styles.drawn, { left: box.x + box.width / 2 - width / 2, top: box.y + box.height / 2 - height / 2, width, height }, flying]} testID="mahjong-wall-draw" />;
};

/**
 * A tile just drawn off the wall: there a moment, then growing a little
 * and fading where it was. Mounted once per draw (keyed by it), and kept
 * mounted through `calm`, which only finishes it at once: so turning the
 * phone (a frame of calm) never plays a finished draw again.
 */
const Taken = ({ box, calm }: { box: Box; calm: boolean }) => {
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
 * (keyed by `takenKey`, so each draw fades once), and when someone else
 * drew it (`drawnBy`, their place seen from yours) a tile back flies off it
 * to them. A screen reader hears how many tiles are left.
 */
export const TableWall = memo(function TableWall({
  size,
  dealer,
  breakAt,
  front,
  back,
  viewer,
  wallLeft,
  taken,
  takenKey,
  drawnBy,
  calm,
  testID,
}: {
  size: number;
  dealer: number;
  breakAt: number;
  front: number;
  back: number;
  viewer: number;
  wallLeft: number;
  taken: Spot | null;
  takenKey: string | null;
  drawnBy: number | null;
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
      {taken && takenKey && drawnBy !== null ? <Drawn key={takenKey} box={stackBox(taken, viewer, size)} place={drawnBy} reach={size * 1.4} calm={calm} /> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  stack: { position: "absolute", borderRadius: 1, backgroundColor: m.backOrange, borderWidth: StyleSheet.hairlineWidth, borderColor: m.backOrangeEdge },
  single: { opacity: 0.55 },
  taken: { backgroundColor: m.lit, borderColor: m.lit },
  drawn: { position: "absolute", zIndex: 3, borderRadius: 2, backgroundColor: m.back, borderBottomWidth: 2, borderBottomColor: m.backEdge },
});

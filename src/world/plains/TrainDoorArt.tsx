import { StyleSheet, View } from "react-native";
import { plains as colours } from "../palette";
import type { PlainsCamera } from "./plainsCamera";

type Spot = { x: number; z: number };

/** A train's doorway, in units: as wide as a gate's swirl, and a little taller than a fighter. */
const DOOR_WIDE = 1.7;
const DOOR_TALL = 2.3;
const FRAME = 0.12;

/**
 * The carriage behind a train's doors (`isTrainDoor`): its frame and dark inside, drawn behind whoever stands in the
 * doorway.
 */
export const TrainDoorway = ({ cam, at }: { cam: PlainsCamera; at: Spot }) => {
  const foot = cam.project([at.x, 0, at.z]);
  const wide = DOOR_WIDE * cam.k;
  const tall = DOOR_TALL * cam.k;
  const frame = FRAME * cam.k;
  return (
    <View pointerEvents="none" style={[styles.frame, { left: foot.x - wide / 2 - frame, top: foot.y - tall - frame, width: wide + frame * 2, height: tall + frame, borderWidth: frame, borderBottomWidth: 0 }]} testID="plains-train-doorway">
      <View style={styles.inside} />
    </View>
  );
};

/**
 * A train's two doors, drawn in front of whoever stands in the doorway: open, they are back in the walls either side;
 * `shut` (0 to 1, `doorsShut`) slides them together as the gate's wait runs, so you are inside the train as you go.
 */
export const TrainDoors = ({ cam, at, shut }: { cam: PlainsCamera; at: Spot; shut: number }) => {
  if (shut <= 0) return null;
  const foot = cam.project([at.x, 0, at.z]);
  const wide = DOOR_WIDE * cam.k;
  const tall = DOOR_TALL * cam.k;
  const half = wide / 2;
  const open = half * (1 - shut);
  const pane = { width: half * 0.56, height: tall * 0.36, top: tall * 0.14 };
  return (
    <View pointerEvents="none" style={[styles.doors, { left: foot.x - half, top: foot.y - tall, width: wide, height: tall }]} testID="plains-train-doors">
      {[-1, 1].map((side) => (
        <View key={side} style={[styles.door, { width: half, height: tall, left: side < 0 ? -open : half + open }]}>
          <View style={[styles.window, { ...pane, left: (half - pane.width) / 2 }]} />
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  frame: { position: "absolute", borderColor: colours.doorFrame, backgroundColor: colours.doorInside },
  inside: { flex: 1, backgroundColor: colours.doorInside },
  doors: { position: "absolute", overflow: "hidden" },
  door: { position: "absolute", top: 0, backgroundColor: colours.door, borderColor: colours.doorEdge, borderWidth: 1.5 },
  window: { position: "absolute", backgroundColor: colours.doorWindow, opacity: 0.75, borderRadius: 3 },
});

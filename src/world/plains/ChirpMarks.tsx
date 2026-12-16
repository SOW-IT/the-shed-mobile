import { StyleSheet, View } from "react-native";
import { plains as colours } from "../palette";
import { CHIRP_MS } from "./chirp";
import type { PlainsCamera } from "./plainsCamera";

type Spot = { x: number; z: number };

/** How many arcs a side, and how far out from its head the first is, in units. */
const ARCS = 2;
const NEAR = 0.32;
const GAP = 0.16;

/**
 * A track cricket chirping (`chirpAge`): short arcs either side of it, over its back, spreading out and fading over CHIRP_MS, as
 * sound is drawn in a comic. Drawn at `height` units up, over its head.
 */
export const ChirpMarks = ({ cam, at, age, height }: { cam: PlainsCamera; at: Spot; age: number; height: number }) => {
  const u = Math.max(0, Math.min(1, age / CHIRP_MS));
  const tall = Math.max(8, 0.3 * cam.k);
  const wide = tall * 0.45;
  const stroke = Math.max(1.5, 0.05 * cam.k);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-chirp">
      {[-1, 1].flatMap((side) =>
        Array.from({ length: ARCS }, (_, n) => {
          const out = NEAR + n * GAP + 0.12 * u;
          const spot = cam.project([at.x + side * out, height, at.z]);
          const size = tall * (1 + 0.35 * n);
          return (
            <View
              key={`${side}${n}`}
              style={[
                styles.arc,
                side > 0 ? { borderRightWidth: stroke } : { borderLeftWidth: stroke },
                { left: spot.x - wide / 2, top: spot.y - size / 2, width: wide, height: size, borderRadius: size / 2, opacity: (1 - u) * (1 - 0.3 * n) },
              ]}
            />
          );
        }),
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  arc: { position: "absolute", borderColor: colours.chirp },
});

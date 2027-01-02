import { StyleSheet, View } from "react-native";
import Reanimated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import { ANCHOR } from "../../lib/anchor";
import { plains as colours } from "../palette";
import type { PlainsCamera } from "./plainsCamera";

type Spot = { x: number; z: number };

/** How many arcs a side, and how far out from its middle the first is, in units. */
const ARCS = 2;
const NEAR = 0.32;
const GAP = 0.16;
/** How much wider the arcs spread by the end of a chirp. */
const SPREAD = 0.35;

/**
 * A track cricket chirping (`chirpAge`): short arcs either side of it, over its back, spreading out and fading over
 * CHIRP_MS, as sound is drawn in a comic. Drawn at `height` units up. `chirp.u` runs 0 to 1 through a chirp and is -1
 * between chirps; it is an animated value, so a chirp redraws nothing through React (Fable on #989).
 */
export const ChirpMarks = ({ cam, at, chirp, height }: { cam: PlainsCamera; at: Spot; chirp: SharedValue<{ u: number }>; height: number }) => {
  const tall = Math.max(8, 0.3 * cam.k);
  const wide = tall * 0.45;
  const stroke = Math.max(1.5, 0.05 * cam.k);
  const centre = cam.project([at.x, height, at.z]);
  const shown = useAnimatedStyle(() => {
    const u = chirp.value.u;
    return { opacity: u < 0 ? 0 : 1 - u, transform: [{ scaleX: 1 + SPREAD * Math.max(0, u) }] };
  });
  return (
    <Reanimated.View pointerEvents="none" style={[styles.chirp, { left: centre.x, top: centre.y }, shown]} testID="plains-chirp">
      {[-1, 1].flatMap((side) =>
        Array.from({ length: ARCS }, (_, n) => {
          const out = (NEAR + n * GAP) * cam.k;
          const size = tall * (1 + 0.35 * n);
          return (
            <View
              key={`${side}${n}`}
              style={[
                styles.arc,
                side > 0 ? { borderRightWidth: stroke } : { borderLeftWidth: stroke },
                { left: side * out - wide / 2, top: -size / 2, width: wide, height: size, borderRadius: size / 2, opacity: 1 - 0.3 * n },
              ]}
            />
          );
        }),
      )}
    </Reanimated.View>
  );
};

const styles = StyleSheet.create({
  chirp: ANCHOR,
  arc: { position: "absolute", borderColor: colours.chirp },
});

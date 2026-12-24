import { StyleSheet, View } from "react-native";
import { plains as colours } from "../palette";
import { EDGE_ONLY, GroundRing } from "./fxParts";
import type { PlainsCamera } from "./plainsCamera";

type Spot = { x: number; z: number };

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/** Whirlwind's hold: the circle it will sweep, growing with the hold, as Cleave's wedge does. */
export const WhirlCharge = ({ cam, at, reach }: { cam: PlainsCamera; at: Spot; reach: number }) => (
  <GroundRing cam={cam} at={at} radius={reach} fill={colours.cleaveFill} edge={colours.cleaveEdge} opacity={0.8} testID="plains-whirlwind-area" />
);

/** Fortress on a fighter: a heavier shell than Iron Wall's, gold-edged, over a ring at the feet that says nothing moves them. */
export const FortressGlow = ({ cam, at, now }: { cam: PlainsCamera; at: Spot; now: number }) => {
  const centre = cam.project([at.x, 0.8, at.z]);
  const pulse = 0.5 + 0.5 * Math.sin(now / 200);
  const width = 1.4 * cam.k * (1 + 0.03 * pulse);
  const height = 2.05 * cam.k;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-fortress">
      <GroundRing cam={cam} at={at} radius={0.7} fill={colours.fortressRoot} edge={colours.fortressEdge} opacity={0.65 + 0.25 * pulse} width={3} />
      <View style={[styles.shell, { left: centre.x - width / 2, top: centre.y - height / 2, width, height, borderRadius: width / 2 }]} />
    </View>
  );
};

const STARS = 3;
const STAR_TURN_MS = 1000;
const STAR_FADE_MS = 300;
/** How far from the middle of its head the stars circle, in units. */
const STAR_ORBIT = 0.42;

/** A stunned monster: three stars circling over its head, fading out as the stun runs out. */
export const DazedStars = ({ cam, at, left, now, height }: { cam: PlainsCamera; at: Spot; left: number; now: number; height: number }) => {
  const fade = clamp01(left / STAR_FADE_MS);
  const size = Math.max(12, 0.36 * cam.k);
  const centre = cam.project([at.x, height, at.z]);
  const ring = cam.project([at.x + STAR_ORBIT, height, at.z]);
  const ringTop = cam.project([at.x, height, at.z + STAR_ORBIT]);
  const rx = Math.abs(ring.x - centre.x);
  const ry = Math.max(2, Math.abs(ringTop.y - centre.y));
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-dazed">
      <View style={[styles.orbit, { left: centre.x - rx, top: centre.y - ry, width: rx * 2, height: ry * 2, borderRadius: rx, opacity: 0.55 * fade }]} />
      {Array.from({ length: STARS }, (_, n) => {
        const angle = (now / STAR_TURN_MS) * 2 * Math.PI + (n * 2 * Math.PI) / STARS;
        const spot = cam.project([at.x + Math.sin(angle) * STAR_ORBIT, height, at.z + Math.cos(angle) * STAR_ORBIT]);
        // The stars behind its head are smaller and dimmer.
        const near = 0.75 + 0.25 * Math.cos(angle);
        const s = size * near;
        return (
          <View key={n} style={{ position: "absolute", left: spot.x - s / 2, top: spot.y - s / 2, width: s, height: s, opacity: fade * (0.6 + 0.4 * near), transform: [{ rotate: `${(now / 4) % 360}deg` }] }}>
            <View style={[styles.rayEdge, { width: s, height: s / 3, top: s / 3, borderRadius: s / 6 }]} />
            <View style={[styles.rayEdge, { width: s / 3, height: s, left: s / 3, borderRadius: s / 6 }]} />
            <View style={[styles.ray, { left: 1.5, width: s - 3, height: s / 3 - 3, top: s / 3 + 1.5, borderRadius: s / 6 }]} />
            <View style={[styles.ray, { top: 1.5, width: s / 3 - 3, height: s - 3, left: s / 3 + 1.5, borderRadius: s / 6 }]} />
            <View style={[styles.core, { left: s * 0.32, top: s * 0.32, width: s * 0.36, height: s * 0.36, borderRadius: s * 0.18 }]} />
          </View>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  shell: { ...EDGE_ONLY, position: "absolute", borderWidth: 3, borderColor: colours.fortressEdge, backgroundColor: colours.fortressGlow },
  ray: { position: "absolute", backgroundColor: colours.dazeStar },
  rayEdge: { position: "absolute", backgroundColor: colours.dazeEdge },
  orbit: { ...EDGE_ONLY, position: "absolute", borderWidth: 1.5, borderColor: colours.dazeStar },
  core: { position: "absolute", backgroundColor: colours.dazeCore },
});

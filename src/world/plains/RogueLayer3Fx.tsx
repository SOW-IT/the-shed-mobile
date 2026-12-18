import { StyleSheet, View } from "react-native";
import { plains as colours } from "../palette";
import { Streak } from "./fxParts";
import type { PlainsCamera } from "./plainsCamera";

// The Rogue's layer 3 (docs/plains/plans/skills-layer3.md, section 3, "On screen"). Flurry, Assassinate, Cyclone and
// Smoke Screen draw with their upgrade's effects (`RogueFx`); what is new is here: Barbed Volley's barb and its tear.

type Spot = { x: number; z: number };

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/** How long a barb fades out before it is gone, and how long its tear shows. */
const BARB_OUT_MS = 300;
export const TEAR_MS = 380;

/** Barbed Volley: a small barbed dagger stuck in a monster, `height` up its side, while it stays (`left` ms to go). */
export const BarbMark = ({ cam, at, left, height }: { cam: PlainsCamera; at: Spot; left: number; height: number }) => {
  const root = cam.project([at.x + 0.18, height, at.z]);
  const size = Math.max(10, 0.34 * cam.k);
  const tip = { x: root.x + size * 0.7, y: root.y - size * 0.7 };
  const hookA = { x: tip.x - size * 0.36, y: tip.y + size * 0.06 };
  const hookB = { x: tip.x - size * 0.06, y: tip.y + size * 0.36 };
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: clamp01(left / BARB_OUT_MS) }]} testID="plains-barbed">
      <Streak a={root} b={tip} thick={Math.max(2, size * 0.16)} colour={colours.barbSpike} opacity={0.95} />
      <Streak a={tip} b={hookA} thick={Math.max(1.5, size * 0.1)} colour={colours.barbTip} opacity={0.9} />
      <Streak a={tip} b={hookB} thick={Math.max(1.5, size * 0.1)} colour={colours.barbTip} opacity={0.9} />
    </View>
  );
};

/** A barb torn out: a red tear across the monster, `rise` up it, opening then fading over TEAR_MS. */
export const BarbTear = ({ cam, at, rise, age }: { cam: PlainsCamera; at: Spot; rise: number; age: number }) => {
  const u = clamp01(age / TEAR_MS);
  const centre = cam.project([at.x, rise, at.z]);
  const reach = Math.max(14, 0.5 * cam.k) * (0.4 + 0.6 * Math.min(1, u * 3));
  const thick = Math.max(2, 0.1 * cam.k) * (1 - 0.5 * u);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: 1 - u }]} testID="plains-barb-tear">
      <Streak a={{ x: centre.x - reach * 0.7, y: centre.y + reach * 0.5 }} b={{ x: centre.x + reach * 0.7, y: centre.y - reach * 0.5 }} thick={thick} colour={colours.barbTear} opacity={0.95} />
      <Streak a={{ x: centre.x - reach * 0.35, y: centre.y + reach * 0.6 }} b={{ x: centre.x + reach * 0.45, y: centre.y - reach * 0.1 }} thick={thick * 0.6} colour={colours.barbTear} opacity={0.7} />
    </View>
  );
};

import { StyleSheet, View } from "react-native";
import { plains as colours } from "../palette";
import { Dot, Streak } from "./fxParts";
import type { PlainsCamera } from "./plainsCamera";

// The Mage's layer 3 (docs/plains/plans/skills-layer3.md, section 3, "On screen"): what its
// skills leave on a fighter or a monster. The skills themselves are drawn by grandSkills.ts.

type Spot = { x: number; z: number };

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const easeOut3 = (t: number) => 1 - (1 - t) * (1 - t) * (1 - t);

/** How long a burn's flames show on the monster it hit. */
export const FLARE_MS = 500;

/** A burn's tick (Pyroblast, Hallowed Ground): three small flames flicker up off the monster and go out. */
export const BurnFlare = ({ cam, at, rise, age }: { cam: PlainsCamera; at: Spot; rise: number; age: number }) => {
  const u = clamp01(age / FLARE_MS);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-flare">
      {[-0.18, 0, 0.18].map((side, n) => (
        <Dot key={side} cam={cam} at={{ x: at.x + side, z: at.z }} height={rise + 0.15 + 0.45 * u + 0.08 * n} size={0.16 * (1 - 0.6 * u)} colour={n === 1 ? colours.fireGlow : colours.fire} opacity={1 - u} />
      ))}
    </View>
  );
};

/**
 * A Lifeward save (Fable on #1013: it looked like any heal, and the wings just vanished): the wings sweep up and out
 * and fade, and gold feathers scatter off them. `age` from the save; it runs `span` ms.
 */
export const SaveBurst = ({ cam, at, age, span }: { cam: PlainsCamera; at: Spot; age: number; span: number }) => {
  const u = clamp01(age / span);
  const out = easeOut3(clamp01(age / (span * 0.4)));
  const body = cam.project([at.x, 1.05, at.z]);
  const reach = (0.55 + 0.45 * out) * cam.k;
  const fade = 1 - u;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-saved">
      {([-1, 1] as const).map((side) => (
        <Streak key={side} a={body} b={{ x: body.x + side * reach, y: body.y - reach * (0.45 + 0.35 * out) }} thick={Math.max(2.5, 0.13 * cam.k)} colour={colours.wardWing} opacity={fade} />
      ))}
      {[-0.5, -0.25, 0, 0.25, 0.5].map((side, n) => (
        <Dot key={side} cam={cam} at={{ x: at.x + side * (0.4 + out), z: at.z }} height={1.1 + 0.6 * out + 0.1 * (n % 2)} size={0.1 * (1 - 0.5 * u)} colour={n % 2 === 0 ? colours.wardWing : colours.wardWingEdge} opacity={fade} />
      ))}
    </View>
  );
};

/** Lifeward's ward on a player: a pair of gold wings over them while it lasts, beating slowly. `left`: ms of it to go. */
export const WardWings = ({ cam, at, now, left }: { cam: PlainsCamera; at: Spot; now: number; left: number }) => {
  const beat = 0.12 * Math.sin(now / 260);
  const fade = clamp01(left / 400);
  const body = cam.project([at.x, 1.05, at.z]);
  const span = 0.55 * cam.k;
  const wing = (side: -1 | 1) => {
    const tip = { x: body.x + side * span, y: body.y - span * (0.45 + beat) };
    const low = { x: body.x + side * span * 0.7, y: body.y + span * 0.15 };
    return (
      <View key={side}>
        <Streak a={body} b={tip} thick={Math.max(2, 0.1 * cam.k)} colour={colours.wardWing} opacity={fade} />
        <Streak a={body} b={low} thick={Math.max(1.5, 0.08 * cam.k)} colour={colours.wardWing} opacity={0.8 * fade} />
        <Streak a={tip} b={low} thick={Math.max(1, 0.03 * cam.k)} colour={colours.wardWingEdge} opacity={fade} />
      </View>
    );
  };
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-ward">
      {wing(-1)}
      {wing(1)}
    </View>
  );
};

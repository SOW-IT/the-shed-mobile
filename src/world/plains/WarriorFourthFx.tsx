import { StyleSheet, View } from "react-native";
import { JOB_SKILL_TABLE, type LeapSkill } from "@shared/plainsJobs";
import { plains as colours } from "../palette";
import { LEAP_SHOCK_MS } from "./fieldEffects";
import { GroundRing } from "./fxParts";
import type { PlainsCamera } from "./plainsCamera";

type Spot = { x: number; z: number };

/** A landing's ring: it spreads from the Warrior's feet out to the ring the room hit, and fades as it goes. */
const LandingRing = ({ cam, at, age, reach, testID }: { cam: PlainsCamera; at: Spot; age: number; reach: number; testID?: string }) => {
  if (age < 0 || age > LEAP_SHOCK_MS) return null;
  const u = age / LEAP_SHOCK_MS;
  const radius = 0.35 + (reach - 0.35) * (1 - (1 - u) * (1 - u));
  return (
    <>
      <GroundRing cam={cam} at={at} radius={radius} fill={colours.cleaveFill} edge={colours.cleaveEdge} opacity={0.95 * (1 - u)} testID={testID} />
      <GroundRing cam={cam} at={at} radius={radius * 0.72} fill="transparent" edge={colours.shockEdge} opacity={0.85 * Math.max(0, 1 - u * 1.25)} />
    </>
  );
};

/**
 * Leap and its upgrades: while the Warrior is in the air, a mark on the ground where they will land, firming up as
 * they come down (everyone sees it, as a Meteor Orb's); then the landing's ring, and Aftershock's second, wider one
 * a moment later. `lasts` is the time in the air; `size` the landing's ring.
 */
export const LeapFx = ({ cam, skill, at, size, lasts, age }: { cam: PlainsCamera; skill: LeapSkill; at: Spot; size: number; lasts: number; age: number }) => {
  const row = JOB_SKILL_TABLE[skill];
  const ring = "ringMs" in row ? { afterMs: row.ringMs, radius: row.ringRadius } : null;
  const coming = Math.min(1, Math.max(0, age / Math.max(1, lasts)));
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID={`plains-zone-${skill}`}>
      {age < lasts ? <GroundRing cam={cam} at={at} radius={size} fill={colours.cleaveFill} edge={colours.cleaveEdge} opacity={0.2 + 0.45 * coming} testID="plains-leap-mark" /> : null}
      <LandingRing cam={cam} at={at} age={age - lasts} reach={size} testID="plains-leap-landing" />
      {ring ? <LandingRing cam={cam} at={at} age={age - lasts - ring.afterMs} reach={ring.radius} testID="plains-leap-aftershock" /> : null}
    </View>
  );
};

/** A held Leap: its landing ring where it will land, pulsing while the Warrior holds it. */
export const LeapAim = ({ cam, at, radius, now }: { cam: PlainsCamera; at: Spot; radius: number; now: number }) => {
  const pulse = 0.5 + 0.5 * Math.sin(now / 160);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-leap-aim">
      <GroundRing cam={cam} at={at} radius={radius} fill={colours.cleaveFill} edge={colours.cleaveEdge} opacity={0.35 + 0.25 * pulse} />
      <GroundRing cam={cam} at={at} radius={radius * 0.3} fill="transparent" edge={colours.shockEdge} opacity={0.8} />
    </View>
  );
};

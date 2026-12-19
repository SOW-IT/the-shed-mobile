import { StyleSheet, View } from "react-native";
import { JOB_SKILL_TABLE } from "@shared/plainsJobs";
import { plains as colours } from "../palette";
import { ZONE_FADE_MS } from "./fieldEffects";
import { Streak } from "./fxParts";
import { TILT, type PlainsCamera } from "./plainsCamera";

// The Mage's fourth skill (docs/plains/plans/skills-layer3.md, section 4): Arcane Orb's orb rolling out ahead. Meteor
// Orb and Meteor Shower draw as a Falling Star and a Starfall, burning (ArcherFx, ArcherLayer3Fx); Orb Explosion's and
// Chain Reaction's bursts as rings where each lands (fieldEffects).

type Spot = { x: number; z: number };

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
/** How high the orb rolls, in units: above a slime, below a bull's head. */
const ORB_HIGH = 0.55;

const Disc = ({ at, size, colour, opacity, squash = 1 }: { at: { x: number; y: number }; size: number; colour: string; opacity: number; squash?: number }) => (
  <View style={{ position: "absolute", left: at.x - size / 2, top: at.y - size / 2, width: size, height: size, borderRadius: size / 2, backgroundColor: colour, opacity, transform: [{ scaleY: squash }] }} />
);

/**
 * Arcane Orb (Orb Explosion's, Chain Reaction's): a ball of arcane light that rolls from the Mage along `heading` at
 * its skill's speed for `lasts` ms, `size` its touch's radius, then fades where it stops.
 */
export const OrbFx = ({ cam, skill, at, heading, size, lasts, age }: { cam: PlainsCamera; skill: "arcaneorb" | "orbexplosion" | "chainreaction"; at: Spot; heading: number; size: number; lasts: number; age: number }) => {
  const speed = JOB_SKILL_TABLE[skill].speed ?? 1;
  const rolled = (Math.min(age, lasts) / 1000) * speed;
  const way = { x: Math.sin(heading), z: Math.cos(heading) };
  const here = { x: at.x + way.x * rolled, z: at.z + way.z * rolled };
  const fade = clamp01(1 - (age - lasts) / ZONE_FADE_MS);
  const pulse = 0.85 + 0.15 * Math.sin(age / 70);
  const ball = size * cam.k;
  const centre = cam.project([here.x, ORB_HIGH, here.z]);
  const foot = cam.project([here.x, 0.02, here.z]);
  const tail = cam.project([at.x + way.x * Math.max(0, rolled - 1.4), ORB_HIGH, at.z + way.z * Math.max(0, rolled - 1.4)]);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: fade }]} testID={`plains-zone-${skill}`}>
      <Disc at={foot} size={ball * 1.2} colour={colours.rainShade} opacity={0.3} squash={TILT} />
      <Streak a={tail} b={centre} thick={Math.max(4, ball * 0.7)} colour={colours.orbTrail} opacity={0.9} />
      <Disc at={centre} size={ball * 1.5 * pulse} colour={colours.orbGlow} opacity={0.8} />
      <Disc at={centre} size={ball * 0.8} colour={colours.orbGlow} opacity={1} />
      <Disc at={centre} size={ball * 0.42} colour={colours.orbCore} opacity={1} />
    </View>
  );
};

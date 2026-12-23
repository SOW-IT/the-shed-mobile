import { StyleSheet, View } from "react-native";
import { plains as colours } from "../palette";
import { STAR_BURST_MS } from "./fieldEffects";
import { Disc, GroundRing, Streak } from "./fxParts";
import { TILT, type PlainsCamera } from "./plainsCamera";

type Spot = { x: number; z: number };
type Zone = { cam: PlainsCamera; at: Spot; size: number; lasts: number; age: number };

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const easeOut2 = (t: number) => 1 - (1 - t) * (1 - t);
const easeOut3 = (t: number) => 1 - (1 - t) * (1 - t) * (1 - t);

const STAR_TICKS = [0, 1, 2, 3];

/**
 * Falling Star: a gold mark on the ground that everyone sees from the moment the Archer lets go, closing in as the
 * arrow comes down (`lasts`, the time until it lands), then the arrow's strike, a ring as wide as the hit. The
 * arrow itself, its fall and what it leaves are drawn under this, by grandSkills.ts. `meteor`: the Mage's Meteor Orb,
 * and each of Meteor Shower's.
 */
export const FallingStarFx = ({ cam, at, size, lasts, age, meteor = false }: Zone & { meteor?: boolean }) => {
  const foot = cam.project([at.x, 0.02, at.z]);
  if (age < lasts) {
    const due = clamp01(age / Math.max(1, lasts));
    const shown = clamp01(age / 120);
    // It falls faster the lower it gets: its shadow grows most in the last third.
    const fallen = due * due * due;
    const blink = 0.75 + 0.25 * Math.sin(age / 45);
    const ball = 0.34 * cam.k;
    return (
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: shown }]} testID={meteor ? "plains-zone-meteor" : "plains-zone-fallingstar"}>
        <GroundRing cam={cam} at={at} radius={size} fill={colours.starFill} edge={colours.starMark} opacity={0.55 + 0.4 * due} width={2.5} />
        <GroundRing cam={cam} at={at} radius={Math.max(0.12, size * (1 - 0.82 * easeOut2(due)))} fill="transparent" edge={colours.starCore} opacity={blink} width={2} />
        <Disc at={foot} size={ball * (0.5 + 2.2 * fallen)} colour={colours.rainShade} opacity={0.2 + 0.5 * fallen} squash={TILT} />
      </View>
    );
  }
  const u = clamp01((age - lasts) / STAR_BURST_MS);
  const out = easeOut3(u);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-fallingstar-burst">
      <GroundRing cam={cam} at={at} radius={size * (0.25 + 0.75 * out)} fill="transparent" edge={colours.starMark} opacity={0.95 * (1 - u * u)} width={3.5 * (1 - 0.5 * u)} />
      <GroundRing cam={cam} at={at} radius={size * 0.6 * out} fill="transparent" edge={colours.starCore} opacity={0.8 * (1 - u)} width={2} />
    </View>
  );
};

/** The mark a held Falling Star is aimed at, on the Archer's own screen: where the arrow will land, and how wide. */
export const StarAim = ({ cam, at, radius, now }: { cam: PlainsCamera; at: Spot; radius: number; now: number }) => {
  const beat = 0.5 + 0.5 * Math.sin(now / 140);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-star-aim">
      <GroundRing cam={cam} at={at} radius={radius + 2 / cam.k} fill="transparent" edge={colours.rainShade} opacity={0.7} width={5} />
      <GroundRing cam={cam} at={at} radius={radius} fill={colours.starFill} edge={colours.starMark} opacity={0.95} width={2.5} />
      <GroundRing cam={cam} at={at} radius={radius * (0.3 + 0.12 * beat)} fill="transparent" edge={colours.starCore} opacity={0.9} width={2} />
      {STAR_TICKS.map((n) => {
        const angle = (n * Math.PI) / 2;
        const a = cam.project([at.x + Math.sin(angle) * radius * 0.82, 0.02, at.z + Math.cos(angle) * radius * 0.82]);
        const b = cam.project([at.x + Math.sin(angle) * radius * 1.12, 0.02, at.z + Math.cos(angle) * radius * 1.12]);
        return <Streak key={n} a={a} b={b} thick={Math.max(2, 0.06 * cam.k)} colour={colours.starMark} opacity={0.95} />;
      })}
    </View>
  );
};

const PIN_IN_MS = 140;
const PIN_OUT_MS = 300;
const PIN_SHAFT = 0.95;

/**
 * A Pinning Shot's pin, drawn at a pinned monster's feet (`at`) for as long as it holds (`left` ms to go, `age`
 * since it was pinned): the arrow standing in the ground through it, and a tight ring it can't leave.
 */
export const PinMark = ({ cam, at, left, age }: { cam: PlainsCamera; at: Spot; left: number; age: number }) => {
  const shown = clamp01(age / PIN_IN_MS) * clamp01(left / PIN_OUT_MS);
  // The shaft quivers as it lands and settles within a third of a second.
  const quiver = 0.09 * Math.exp(-age / 110) * Math.sin(age / 22);
  const tip = cam.project([at.x, 0.03, at.z + 0.12]);
  const nock = cam.project([at.x + 0.32 + quiver, PIN_SHAFT, at.z + 0.12]);
  const along = (share: number) => ({ x: tip.x + (nock.x - tip.x) * share, y: tip.y + (nock.y - tip.y) * share });
  const feather = Math.max(4, 0.16 * cam.k);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: shown }]} testID="plains-pin">
      <GroundRing cam={cam} at={at} radius={0.5 + 0.04 * Math.sin(age / 160)} fill={colours.pinFill} edge={colours.pinEdge} opacity={0.95} width={2} />
      <Streak a={tip} b={nock} thick={Math.max(4, 0.13 * cam.k)} colour={colours.arrowGlow} opacity={0.55} />
      <Streak a={tip} b={nock} thick={Math.max(2, 0.055 * cam.k)} colour={colours.arrowShaft} opacity={1} />
      <Streak a={along(0.78)} b={{ x: along(1).x - feather * 0.5, y: along(1).y - feather * 0.2 }} thick={Math.max(2, 0.05 * cam.k)} colour={colours.pinEdge} opacity={1} />
      <Streak a={along(0.78)} b={{ x: along(1).x + feather * 0.5, y: along(1).y + feather * 0.1 }} thick={Math.max(2, 0.05 * cam.k)} colour={colours.pinEdge} opacity={1} />
    </View>
  );
};

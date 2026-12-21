import Ionicons from "@expo/vector-icons/Ionicons";
import { Image, StyleSheet, View } from "react-native";
import Reanimated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import type { HawkSkill } from "@shared/plainsJobs";
import { plains as colours } from "../palette";
import type { PlainsCamera } from "./plainsCamera";
import { MONSTER_ART } from "./plainsArt";

// The Archer's fourth skill (docs/plains/plans/skills-layer3.md, section 4): their hawk, circling over the monster it
// pecks (or over them, while it has none), and the gold eye of Scout Hawk's and Eagle Eye's mark.

type Spot = { x: number; z: number };

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
/** One turn of the hawk's circle. */
const CIRCLE_MS = 1800;
/** How long a mark or a leaving hawk takes to fade. */
const FADE_MS = 400;
const HAWK_ART = MONSTER_ART.hawk.flying ?? MONSTER_ART.hawk.source;
/** Raptor's and Sky Hunter's hawk is the bigger. */
const bigHawk = (skill: HawkSkill) => skill === "raptor" || skill === "skyhunter";

/**
 * Where a companion hawk is in its circle `height` units over `at`, `left` ms before it goes, at `now`: its spot on the
 * screen, which way it faces (the art looks left) and how far it has faded. `half`: a second hawk on the same monster,
 * half a turn round from the first.
 */
export const hawkFlight = (cam: PlainsCamera, at: Spot, { height, left, now, half = false }: { height: number; left: number; now: number; half?: boolean }) => {
  const turn = ((now % CIRCLE_MS) / CIRCLE_MS) * Math.PI * 2 + (half ? Math.PI : 0);
  const radius = 0.4;
  const here = cam.project([at.x + Math.cos(turn) * radius, height + Math.sin(turn * 2) * 0.06, at.z + Math.sin(turn) * radius]);
  // Flying round: it faces the way it goes, left on the near side of the circle, right on the far.
  return { x: here.x, y: here.y, scaleX: Math.sin(turn) < 0 ? -1 : 1, opacity: clamp01(left / FADE_MS) };
};
type HawkFlight = ReturnType<typeof hawkFlight>;
/** No hawk to draw. */
export const NO_FLIGHT: HawkFlight = { x: 0, y: 0, scaleX: 1, opacity: 0 };

/** The hawk itself, round the spot it is at: with a green band, so it reads as someone's, not a monster. */
const HawkArt = ({ k, skill }: { k: number; skill: HawkSkill }) => {
  const size = Math.max(18, (bigHawk(skill) ? 0.85 : 0.65) * k);
  return (
    <>
      <View style={[styles.band, { left: -size * 0.18, top: size * 0.1, width: size * 0.36, height: Math.max(3, size * 0.08) }]} />
      <Image source={HAWK_ART} resizeMode="contain" style={{ position: "absolute", left: -size / 2, top: -size / 2, width: size, height: size }} />
    </>
  );
};

const flown = ({ x, y, scaleX, opacity }: HawkFlight) => {
  "worklet";
  return { opacity, transform: [{ translateX: x }, { translateY: y }, { scaleX }] };
};

/** A hawk drawn at `flight`, for a picture drawn a frame at a time (the Moves card). */
export const CompanionHawk = ({ k, skill, flight }: { k: number; skill: HawkSkill; flight: HawkFlight }) => (
  <View pointerEvents="none" style={[styles.hawk, flown(flight)]} testID={`plains-companion-hawk-${skill}`}>
    <HawkArt k={k} skill={skill} />
  </View>
);

/** The same hawk on the field, moved on the UI thread: it circles for as long as it stays, so it costs no render a frame. */
export const FlyingHawk = ({ k, skill, flight }: { k: number; skill: HawkSkill; flight: SharedValue<HawkFlight> }) => {
  const style = useAnimatedStyle(() => flown(flight.value));
  return (
    <Reanimated.View pointerEvents="none" style={[styles.hawk, style]} testID={`plains-companion-hawk-${skill}`}>
      <HawkArt k={k} skill={skill} />
    </Reanimated.View>
  );
};

/** Scout Hawk's or Eagle Eye's mark: a gold eye over a monster that takes more from everyone, `left` ms to go, `height` up. */
export const SpotMark = ({ cam, at, left, height }: { cam: PlainsCamera; at: Spot; left: number; height: number }) => {
  const top = cam.project([at.x, height, at.z]);
  const size = Math.max(14, 0.45 * cam.k);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: clamp01(left / FADE_MS) }]} testID="plains-spotted">
      <View style={[styles.eye, { left: top.x - size * 0.65, top: top.y - size * 1.15, width: size * 1.3, height: size * 1.3, borderRadius: size * 0.65 }]}>
        <Ionicons name="eye" size={size} color={colours.spotEye} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  hawk: { position: "absolute", left: 0, top: 0 },
  band: { position: "absolute", borderRadius: 2, backgroundColor: colours.hawkBand },
  eye: { position: "absolute", alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: colours.spotEdge, backgroundColor: colours.spotBack },
});

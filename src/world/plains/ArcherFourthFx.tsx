import Ionicons from "@expo/vector-icons/Ionicons";
import { StyleSheet, View } from "react-native";
import Reanimated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import type { HawkSkill } from "@shared/plainsJobs";
import { ANCHOR } from "../../lib/anchor";
import { plains as colours } from "../palette";
import { FADE_MS, type HawkFlight } from "./hawks";
import type { PlainsCamera } from "./plainsCamera";
import { MONSTER_ART } from "./plainsArt";
import { ArtImage } from "./ArtImage";

// The Archer's fourth skill (docs/plains/plans/skills-layer3.md, section 4): their hawk, circling over the monster it
// pecks (or over them, while it has none), and the gold eye of Scout Hawk's and Eagle Eye's mark.

type Spot = { x: number; z: number };

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const HAWK_ART = MONSTER_ART.hawk.flying ?? MONSTER_ART.hawk.source;
/** Raptor's and Sky Hunter's hawk is the bigger. */
const bigHawk = (skill: HawkSkill) => skill === "raptor" || skill === "skyhunter";

/** The hawk itself, round the spot it is at: with a green band, so it reads as someone's, not a monster. */
const HawkArt = ({ k, skill }: { k: number; skill: HawkSkill }) => {
  const size = Math.max(18, (bigHawk(skill) ? 0.85 : 0.65) * k);
  return (
    <>
      <View style={[styles.band, { left: -size * 0.18, top: size * 0.1, width: size * 0.36, height: Math.max(3, size * 0.08) }]} />
      <ArtImage picture={HAWK_ART} resizeMode="contain" style={{ position: "absolute", left: -size / 2, top: -size / 2, width: size, height: size }} />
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
  hawk: ANCHOR,
  band: { position: "absolute", borderRadius: 2, backgroundColor: colours.hawkBand },
  eye: { position: "absolute", alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: colours.spotEdge, backgroundColor: colours.spotBack },
});

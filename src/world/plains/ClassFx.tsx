import { memo } from "react";
import { StyleSheet, View } from "react-native";
import type { WeaponKind } from "@shared/plainsJobs";
import { flatQuad } from "../Shapes";
import { garden, plains as colours } from "../palette";
import { TILT, type PlainsCamera } from "./plainsCamera";
import type { ZoneSkill } from "./usePlainsRoom";

type Spot = { x: number; z: number };

export const SHOT_MS = 340;
const ARROW_FLIGHT_MS = 160;
const CLAW_IN_MS = 120;
const ZONE_FADE_MS = 300;
const ARC_HALF = Math.acos(-0.25);
const ARC_STEPS = 8;
const KNIVES = 12;
const RAIN_DROPS = 7;
const RAIN_FALL_MS = 400;

const GroundRing = ({ cam, at, radius, fill, edge, opacity, testID }: { cam: PlainsCamera; at: Spot; radius: number; fill: string; edge: string; opacity: number; testID?: string }) => {
  const centre = cam.project([at.x, 0.02, at.z]);
  const width = 2 * radius * cam.k;
  const height = width * TILT;
  return (
    <View
      pointerEvents="none"
      testID={testID}
      style={[styles.ring, { left: centre.x - width / 2, top: centre.y - height / 2, width, height, borderRadius: width / 2, backgroundColor: fill, borderColor: edge, opacity }]}
    />
  );
};

const Wedge = ({ cam, at, heading, reach, opacity, testID }: { cam: PlainsCamera; at: Spot; heading: number; reach: number; opacity: number; testID?: string }) => {
  const ground = (angle: number, length: number) => cam.project([at.x + Math.sin(angle) * length, 0.02, at.z + Math.cos(angle) * length]);
  const centre = ground(heading, 0);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity }]} testID={testID}>
      {Array.from({ length: ARC_STEPS }, (_, n) => {
        const a = heading - ARC_HALF + (2 * ARC_HALF * n) / ARC_STEPS;
        const b = heading - ARC_HALF + (2 * ARC_HALF * (n + 1)) / ARC_STEPS;
        return flatQuad([centre, ground(a, reach), ground(b, reach), centre], colours.cleaveFill, `slice-${n}`);
      })}
    </View>
  );
};

const Streak = ({ a, b, thick, colour, opacity }: { a: { x: number; y: number }; b: { x: number; y: number }; thick: number; colour: string; opacity: number }) => {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (length < 0.5) return null;
  return (
    <View
      style={{
        position: "absolute",
        left: (a.x + b.x) / 2 - length / 2,
        top: (a.y + b.y) / 2 - thick / 2,
        width: length,
        height: thick,
        borderRadius: thick / 2,
        backgroundColor: colour,
        opacity,
        transform: [{ rotate: `${Math.atan2(b.y - a.y, b.x - a.x)}rad` }],
      }}
    />
  );
};

export const ShotFx = ({ cam, from, to, age, shot }: { cam: PlainsCamera; from: Spot; to: Spot; age: number; shot: "claw" | "arrow" }) => {
  const fade = Math.max(0, 1 - Math.max(0, age - ARROW_FLIGHT_MS) / (SHOT_MS - ARROW_FLIGHT_MS));
  if (shot === "arrow") {
    const flown = Math.min(1, age / ARROW_FLIGHT_MS);
    const length = Math.hypot(to.x - from.x, to.z - from.z) || 1;
    const back = Math.min(0.7, length) / length;
    const head = cam.project([from.x + (to.x - from.x) * flown, 0.8, from.z + (to.z - from.z) * flown]);
    const tail = cam.project([from.x + (to.x - from.x) * Math.max(0, flown - back), 0.8, from.z + (to.z - from.z) * Math.max(0, flown - back)]);
    return (
      <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-shot-arrow">
        <Streak a={tail} b={head} thick={Math.max(3, 0.12 * cam.k)} colour={colours.arrowGlow} opacity={0.6 * fade} />
        <Streak a={tail} b={head} thick={Math.max(1.5, 0.05 * cam.k)} colour={colours.arrowShaft} opacity={fade} />
      </View>
    );
  }
  const grow = Math.min(1, age / CLAW_IN_MS);
  const centre = cam.project([to.x, 0.8, to.z]);
  const size = 0.55 * cam.k * grow;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-shot-claw">
      {[-1, 0, 1].map((n) => {
        const offset = n * 0.16 * cam.k;
        const a = { x: centre.x - size + offset, y: centre.y - size };
        const b = { x: centre.x + size + offset, y: centre.y + size };
        return (
          <View key={n}>
            <Streak a={a} b={b} thick={Math.max(3, 0.14 * cam.k)} colour={colours.claw} opacity={0.7 * fade} />
            <Streak a={a} b={b} thick={Math.max(1.5, 0.05 * cam.k)} colour={colours.clawCore} opacity={fade} />
          </View>
        );
      })}
    </View>
  );
};

export const zoneLasts = (skill: ZoneSkill, lasts: number) => (skill === "arrowrain" ? lasts + ZONE_FADE_MS : lasts);

export const ZoneFx = ({ cam, skill, at, heading, size, lasts, age }: { cam: PlainsCamera; skill: ZoneSkill; at: Spot; heading: number; size: number; lasts: number; age: number }) => {
  const fade = Math.max(0, Math.min(1, (zoneLasts(skill, lasts) - age) / ZONE_FADE_MS));
  if (skill === "groupheal") {
    const grow = 0.6 + 0.4 * Math.min(1, age / ZONE_FADE_MS);
    return <GroundRing cam={cam} at={at} radius={size * grow} fill={colours.healFill} edge={colours.healRing} opacity={fade} testID="plains-zone-groupheal" />;
  }
  if (skill === "cleave") return <Wedge cam={cam} at={at} heading={heading} reach={size} opacity={fade} testID="plains-zone-cleave" />;
  if (skill === "fanofknives") {
    const out = Math.min(1, age / 250);
    return (
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: fade }]} testID="plains-zone-fanofknives">
        {Array.from({ length: KNIVES }, (_, n) => {
          const angle = (2 * Math.PI * n) / KNIVES;
          const reach = 0.3 + (size - 0.3) * out;
          const head = cam.project([at.x + Math.sin(angle) * reach, 0.7, at.z + Math.cos(angle) * reach]);
          const tail = cam.project([at.x + Math.sin(angle) * Math.max(0, reach - 0.4), 0.7, at.z + Math.cos(angle) * Math.max(0, reach - 0.4)]);
          return <Streak key={n} a={tail} b={head} thick={Math.max(2, 0.07 * cam.k)} colour={colours.knife} opacity={1} />;
        })}
      </View>
    );
  }
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-zone-arrowrain">
      <GroundRing cam={cam} at={at} radius={size} fill={colours.rainZone} edge={colours.rainEdge} opacity={fade} />
      {age < lasts
        ? Array.from({ length: RAIN_DROPS }, (_, n) => {
            const angle = n * 2.39996;
            const spread = size * Math.sqrt((n + 0.5) / RAIN_DROPS);
            const spot = { x: at.x + Math.sin(angle) * spread, z: at.z + Math.cos(angle) * spread };
            const fall = (((age + n * 57) % RAIN_FALL_MS) + RAIN_FALL_MS) % RAIN_FALL_MS / RAIN_FALL_MS;
            const top = cam.project([spot.x, 2.6 * (1 - fall) + 0.5, spot.z]);
            const low = cam.project([spot.x, 2.6 * (1 - fall), spot.z]);
            return <Streak key={n} a={top} b={low} thick={Math.max(1.5, 0.05 * cam.k)} colour={colours.arrowShaft} opacity={0.9} />;
          })
        : null}
    </View>
  );
};

export const HealCharge = ({ cam, at, radius, full, now }: { cam: PlainsCamera; at: Spot; radius: number; full: boolean; now: number }) => (
  <GroundRing cam={cam} at={at} radius={radius * (full ? 1 + 0.03 * Math.sin(now / 80) : 1)} fill={colours.healFill} edge={colours.healRing} opacity={full ? 0.95 : 0.7} testID={full ? "plains-heal-circle-full" : "plains-heal-circle"} />
);

export const CleaveCharge = ({ cam, at, heading, reach }: { cam: PlainsCamera; at: Spot; heading: number; reach: number }) => <Wedge cam={cam} at={at} heading={heading} reach={reach} opacity={0.8} testID="plains-cleave-area" />;

export const IronWallGlow = ({ cam, at, now }: { cam: PlainsCamera; at: Spot; now: number }) => {
  const centre = cam.project([at.x, 0.8, at.z]);
  const width = 1.25 * cam.k * (1 + 0.04 * Math.sin(now / 160));
  const height = 1.9 * cam.k;
  return <View pointerEvents="none" testID="plains-iron-wall" style={[styles.wall, { left: centre.x - width / 2, top: centre.y - height / 2, width, height, borderRadius: width / 2 }]} />;
};

export const CritSpark = ({ x, y, size }: { x: number; y: number; size: number }) => (
  <View pointerEvents="none" style={[styles.spark, { left: x - size / 2, top: y - size / 2, width: size, height: size }]} testID="plains-crit-spark">
    <View style={[styles.sparkRay, { width: size, height: size / 5, top: (size * 2) / 5 }]} />
    <View style={[styles.sparkRay, { width: size / 5, height: size, left: (size * 2) / 5 }]} />
    <View style={[styles.sparkCore, { width: size / 2.5, height: size / 2.5, left: size * 0.3, top: size * 0.3, borderRadius: size / 5 }]} />
  </View>
);

type WeaponShape = { length: number; grip: number; width: number };

const WEAPONS: Record<WeaponKind, WeaponShape> = {
  dagger: { length: 0.42, grip: 0.14, width: 0.09 },
  greatsword: { length: 1.2, grip: 0.24, width: 0.16 },
  staff: { length: 1.35, grip: 0.1, width: 0.1 },
  bow: { length: 1.05, grip: 0.1, width: 0.3 },
};

const WeaponArt = memo(function WeaponArt({ k, kind, blade, guard, orb }: { k: number; kind: WeaponKind; blade: string; guard: string; orb: string }) {
  const shape = WEAPONS[kind];
  if (kind === "staff") {
    const ball = 0.2 * k;
    return (
      <>
        <View style={{ width: ball, height: ball, borderRadius: ball / 2, backgroundColor: orb, borderColor: garden.ink, borderWidth: 1 }} />
        <View style={{ width: 0.06 * k, height: (shape.length + shape.grip) * k - ball, backgroundColor: colours.staffWood, borderRadius: 0.03 * k }} />
      </>
    );
  }
  if (kind === "bow") {
    const tall = shape.length * k;
    return (
      <View style={{ width: shape.width * k, height: tall + shape.grip * k }}>
        <View style={{ position: "absolute", left: 0, top: 0, width: shape.width * k, height: tall, borderTopLeftRadius: shape.width * k, borderBottomLeftRadius: shape.width * k, borderLeftWidth: 0.06 * k, borderTopWidth: 0.02 * k, borderBottomWidth: 0.02 * k, borderColor: colours.bowWood }} />
        <View style={{ position: "absolute", right: 0.02 * k, top: 0, width: 1, height: tall, backgroundColor: colours.bowString }} />
        <View style={{ position: "absolute", left: 0, top: tall / 2 - 0.06 * k, width: 0.08 * k, height: 0.12 * k, backgroundColor: guard }} />
      </View>
    );
  }
  return (
    <>
      <View style={{ width: shape.width * k, height: shape.length * k - 0.05 * k, backgroundColor: blade, borderColor: garden.ink, borderWidth: 1.2, borderTopLeftRadius: shape.width * k * 0.5, borderTopRightRadius: shape.width * k * 0.5 }} />
      <View style={{ width: shape.width * k * 2.6, height: 0.05 * k, backgroundColor: guard, borderColor: garden.ink, borderWidth: 1, borderRadius: 2 }} />
      <View style={{ width: 0.05 * k, height: shape.grip * k, backgroundColor: colours.grip }} />
    </>
  );
});

export const Weapon = ({ cam, hand, angle, kind, metal, tier }: { cam: PlainsCamera; hand: { x: number; y: number }; angle: number; kind: WeaponKind; metal: { blade: string; guard: string }; tier: number }) => {
  const k = cam.k;
  const shape = WEAPONS[kind];
  const long = shape.length * k;
  const grip = shape.grip * k;
  const wide = Math.max(shape.width * 2.6, 0.3) * k;
  return (
    <View
      testID={`plains-weapon-${kind}`}
      style={{
        position: "absolute",
        left: hand.x - wide / 2,
        top: hand.y - long - grip / 2,
        width: wide,
        height: long + grip,
        transformOrigin: `${wide / 2}px ${long + grip / 2}px`,
        transform: [{ rotate: `${angle}deg` }],
        alignItems: "center",
      }}
    >
      <WeaponArt k={k} kind={kind} blade={metal.blade} guard={metal.guard} orb={colours.orbs[Math.min(colours.orbs.length - 1, Math.max(0, tier))]} />
    </View>
  );
};

const styles = StyleSheet.create({
  ring: { position: "absolute", borderWidth: 2 },
  wall: { position: "absolute", borderWidth: 2, borderColor: colours.wallEdge, backgroundColor: colours.wallGlow },
  spark: { position: "absolute" },
  sparkRay: { position: "absolute", backgroundColor: colours.crit, borderRadius: 2 },
  sparkCore: { position: "absolute", backgroundColor: colours.critCore },
});

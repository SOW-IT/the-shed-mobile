import { memo } from "react";
import { StyleSheet, View } from "react-native";
import { JOB_SKILL_TABLE, type WeaponKind } from "@shared/plainsJobs";
import { flatQuad } from "../Shapes";
import { garden, plains as colours } from "../palette";
import { ZONE_FADE_MS, zoneLasts } from "./fieldEffects";
import type { WeaponLook } from "./gearLook";
import { TILT, type PlainsCamera } from "./plainsCamera";
import type { ZoneSkill } from "./usePlainsRoom";

type Spot = { x: number; z: number };

export const SHOT_MS = 340;
const ARROW_FLIGHT_MS = 160;
const CLAW_IN_MS = 120;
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


export const ZoneFx = ({ cam, skill, at, heading, size, lasts, age }: { cam: PlainsCamera; skill: ZoneSkill; at: Spot; heading: number; size: number; lasts: number; age: number }) => {
  const fade = Math.max(0, Math.min(1, (zoneLasts(skill, lasts) - age) / ZONE_FADE_MS));
  if (skill === "groupheal") {
    const grow = 0.6 + 0.4 * Math.min(1, age / ZONE_FADE_MS);
    return <GroundRing cam={cam} at={at} radius={size * grow} fill={colours.healFill} edge={colours.healRing} opacity={fade} testID="plains-zone-groupheal" />;
  }
  if (skill === "cleave")
    return (
      <>
        <Shockwave cam={cam} at={at} age={age - CLEAVE_HIT_MS} reach={size} />
        <Wedge cam={cam} at={at} heading={heading} reach={size} opacity={fade} testID="plains-zone-cleave" />
      </>
    );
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

export const RainCharge = ({ cam, at, radius, share, now }: { cam: PlainsCamera; at: Spot; radius: number; share: number; now: number }) => {
  const full = share >= 1;
  const centre = cam.project([at.x, 0.02, at.z]);
  const cross = 0.36 * cam.k;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID={full ? "plains-rain-circle-full" : "plains-rain-circle"}>
      <GroundRing cam={cam} at={at} radius={radius} fill="transparent" edge={colours.rainEdge} opacity={full ? 0 : 0.35} />
      <GroundRing cam={cam} at={at} radius={radius * (0.35 + 0.65 * share) * (full ? 1 + 0.03 * Math.sin(now / 80) : 1)} fill={colours.rainZone} edge={full ? colours.charge : colours.rainEdge} opacity={full ? 0.95 : 0.55 + 0.35 * share} />
      <View style={[styles.cross, { left: centre.x - cross / 2, top: centre.y - 1, width: cross, height: 2, backgroundColor: full ? colours.arrowGlow : colours.rainEdge }]} />
      <View style={[styles.cross, { left: centre.x - 1, top: centre.y - (cross * TILT) / 2, width: 2, height: cross * TILT, backgroundColor: full ? colours.arrowGlow : colours.rainEdge }]} />
    </View>
  );
};

const SHOCK_MS = 350;

const Shockwave = ({ cam, at, age, reach }: { cam: PlainsCamera; at: Spot; age: number; reach: number }) => {
  if (age < 0 || age > SHOCK_MS) return null;
  const u = age / SHOCK_MS;
  const radius = 0.35 + (Math.max(1.8, reach * 0.85) - 0.35) * (1 - (1 - u) * (1 - u));
  return (
    <>
      <GroundRing cam={cam} at={at} radius={radius} fill={colours.cleaveFill} edge={colours.cleaveEdge} opacity={0.95 * (1 - u)} testID="plains-cleave-shockwave" />
      <GroundRing cam={cam} at={at} radius={radius * 0.72} fill="transparent" edge={colours.pierceCore} opacity={0.85 * Math.max(0, 1 - u * 1.25)} />
    </>
  );
};

const CLEAVE_HIT_MS = JOB_SKILL_TABLE.cleave.hitsAtMs[0];

export const RushAura = ({ cam, share, now, side }: { cam: PlainsCamera; share: number; now: number; side: number }) => {
  const centre = cam.project([0, 0.78, 0]);
  const fade = share < 0.15 ? share / 0.15 : share > 0.75 ? Math.max(0, (1 - share) / 0.25) : 1;
  const outer = 1.35 * cam.k * (1 + 0.05 * Math.sin(now / 45));
  const inner = 1.0 * cam.k;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-rush-aura">
      <View style={[styles.aura, { left: centre.x - outer / 2, top: centre.y - 0.925 * cam.k, width: outer, height: 1.85 * cam.k, borderRadius: outer / 2, backgroundColor: colours.stompFill, borderColor: colours.stompRing, opacity: 0.9 * fade }]} />
      <View style={[styles.aura, { left: centre.x - inner / 2 + 0.1 * cam.k * side, top: centre.y - 0.725 * cam.k, width: inner, height: 1.45 * cam.k, borderRadius: inner / 2, backgroundColor: colours.cleaveFill, borderColor: colours.heavyTrail, opacity: 0.85 * fade }]} />
    </View>
  );
};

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

/** A soft halo behind a top-tier weapon's blade, head or orb. */
const Glow = ({ colour, width, height, top }: { colour: string; width: number; height: number; top: number }) => (
  <View style={{ position: "absolute", top, alignSelf: "center", width, height, borderRadius: Math.min(width, height) / 2, backgroundColor: colour, opacity: 0.45 }} />
);

/** A small diamond on a guard or grip. */
const Gem = ({ colour, size }: { colour: string; size: number }) => (
  <View style={{ position: "absolute", alignSelf: "center", width: size, height: size, backgroundColor: colour, borderColor: garden.ink, borderWidth: 1, transform: [{ rotate: "45deg" }] }} />
);

const WeaponArt = memo(function WeaponArt({ k, kind, look }: { k: number; kind: Exclude<WeaponKind, "bow">; look: WeaponLook }) {
  const shape = WEAPONS[kind];
  const s = look.size;
  if (kind === "staff") {
    const ball = 0.2 * k * s;
    const long = (shape.length + shape.grip) * k * s - ball;
    return (
      <>
        {look.glow ? <Glow colour={look.glow} width={ball * 2} height={ball * 2} top={-ball / 2} /> : null}
        <View style={{ width: ball, height: ball, borderRadius: ball / 2, backgroundColor: look.gem ?? look.guard, borderColor: garden.ink, borderWidth: 1 }} />
        <View style={{ width: 0.12 * k * s, height: 0.05 * k, marginTop: -0.02 * k, backgroundColor: look.guard, borderColor: garden.ink, borderWidth: 1, borderRadius: 2 }} />
        <View style={{ width: 0.06 * k * s, height: long - 0.03 * k, backgroundColor: look.main, borderRadius: 0.03 * k }} />
      </>
    );
  }
  const blade = shape.length * k * s - 0.05 * k;
  const width = shape.width * k * s;
  return (
    <>
      {look.glow ? <Glow colour={look.glow} width={width * 2.4} height={blade * 1.1} top={-blade * 0.05} /> : null}
      <View style={{ width, height: blade, backgroundColor: look.main, borderColor: garden.ink, borderWidth: 1.2, borderTopLeftRadius: width * 0.5, borderTopRightRadius: width * 0.5 }} />
      <View style={{ width: width * 2.6, height: 0.05 * k * s, backgroundColor: look.guard, borderColor: garden.ink, borderWidth: 1, borderRadius: 2, alignItems: "center", justifyContent: "center" }}>
        {look.gem ? <Gem colour={look.gem} size={0.07 * k} /> : null}
      </View>
      <View style={{ width: 0.05 * k, height: shape.grip * k, backgroundColor: colours.grip }} />
    </>
  );
});

export const Weapon = ({ cam, hand, angle, kind, look }: { cam: PlainsCamera; hand: { x: number; y: number }; angle: number; kind: Exclude<WeaponKind, "bow">; look: WeaponLook }) => {
  const k = cam.k;
  const shape = WEAPONS[kind];
  const long = shape.length * k * look.size;
  const grip = shape.grip * k;
  const wide = Math.max(shape.width * 2.6, 0.3) * k * look.size;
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
      <WeaponArt k={k} kind={kind} look={look} />
    </View>
  );
};

const BOW_PULL = 0.36;
const ARROW_LONG = 0.72;

export const Bow = ({ cam, hand, angle, look, draw, nocked }: { cam: PlainsCamera; hand: { x: number; y: number }; angle: number; look: WeaponLook; draw: number; nocked: boolean }) => {
  const k = cam.k;
  const s = look.size;
  const tall = WEAPONS.bow.length * k * s;
  const wide = WEAPONS.bow.width * k * s;
  const thick = 0.06 * k * s;
  const grip = { x: wide - thick / 2, y: tall / 2 };
  const flex = Math.max(0, draw) * 0.05 * k * s;
  const tipX = 0.02 * k - flex;
  const nock = { x: 0.02 * k - draw * BOW_PULL * k * s, y: tall / 2 };
  const strung = Math.abs(draw) > 0.01;
  const string = Math.max(1, 0.022 * k);
  const shaft = Math.max(1.5, 0.035 * k);
  const arrow = ARROW_LONG * k * s;
  const head = 0.045 * k * s;
  return (
    <View
      testID="plains-weapon-bow"
      style={{ position: "absolute", left: hand.x - grip.x, top: hand.y - grip.y, width: wide, height: tall, transformOrigin: `${grip.x}px ${grip.y}px`, transform: [{ rotate: `${angle}deg` }] }}
    >
      {look.glow ? <Glow colour={look.glow} width={wide * 1.6} height={tall * 1.05} top={-tall * 0.025} /> : null}
      <View style={{ position: "absolute", left: 0, top: 0, width: wide, height: tall, borderTopRightRadius: wide, borderBottomRightRadius: wide, borderRightWidth: thick, borderTopWidth: 0.02 * k, borderBottomWidth: 0.02 * k, borderColor: look.main }} />
      {strung ? (
        <>
          <Streak a={{ x: tipX, y: 0.02 * k }} b={nock} thick={string} colour={colours.bowString} opacity={1} />
          <Streak a={nock} b={{ x: tipX, y: tall - 0.02 * k }} thick={string} colour={colours.bowString} opacity={1} />
        </>
      ) : (
        <View style={{ position: "absolute", left: tipX, top: 0.02 * k, width: string, height: tall - 0.04 * k, backgroundColor: colours.bowString }} />
      )}
      {nocked ? (
        <View testID="plains-bow-arrow" style={{ position: "absolute", left: nock.x, top: nock.y - head, width: arrow + head * 2.4, height: head * 2 }}>
          {draw > 0.6 ? <View style={{ position: "absolute", left: 0, top: head - shaft * 1.2, width: arrow, height: shaft * 2.4, borderRadius: shaft, backgroundColor: colours.arrowGlow, opacity: ((draw - 0.6) / 0.4) * 0.55 }} /> : null}
          <View style={{ position: "absolute", left: 0, top: head - shaft / 2, width: arrow, height: shaft, borderRadius: shaft / 2, backgroundColor: colours.arrowShaft }} />
          <View style={{ position: "absolute", left: arrow - 0.02 * k * s, top: 0, width: 0, height: 0, borderLeftWidth: head * 2.4, borderTopWidth: head, borderBottomWidth: head, borderLeftColor: colours.knife, borderTopColor: "transparent", borderBottomColor: "transparent" }} />
        </View>
      ) : null}
      <View style={{ position: "absolute", left: wide - thick * 1.3, top: tall / 2 - 0.06 * k, width: thick * 1.6, height: 0.12 * k, backgroundColor: look.guard, alignItems: "center", justifyContent: "center" }}>
        {look.gem ? <Gem colour={look.gem} size={0.06 * k} /> : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  ring: { position: "absolute", borderWidth: 2 },
  cross: { position: "absolute", borderRadius: 1 },
  aura: { position: "absolute", borderWidth: 2 },
  wall: { position: "absolute", borderWidth: 2, borderColor: colours.wallEdge, backgroundColor: colours.wallGlow },
  spark: { position: "absolute" },
  sparkRay: { position: "absolute", backgroundColor: colours.crit, borderRadius: 2 },
  sparkCore: { position: "absolute", backgroundColor: colours.critCore },
});

import { memo } from "react";
import { StyleSheet, View } from "react-native";
import { JOB_SKILL_TABLE, type WeaponKind } from "@shared/plainsJobs";
import { flatQuad } from "../Shapes";
import { garden, plains as colours } from "../palette";
import { ARROW_FLIGHT_MS, ZONE_FADE_MS, zoneLasts } from "./fieldEffects";
import type { WeaponLook } from "./gearLook";
import { TILT, type PlainsCamera } from "./plainsCamera";
import type { ZoneSkill } from "./usePlainsRoom";

type Spot = { x: number; z: number };

export const SHOT_MS = 340;
const CLAW_IN_MS = 120;
const ARC_HALF = Math.acos(-0.25);
const ARC_STEPS = 8;
const KNIVES = 12;
const RAIN_DROPS = 7;
const RAIN_FALL_MS = 400;

const GroundRing = ({ cam, at, radius, fill, edge, opacity, testID, width = 2 }: { cam: PlainsCamera; at: Spot; radius: number; fill: string; edge: string; opacity: number; testID?: string; width?: number }) => {
  const centre = cam.project([at.x, 0.02, at.z]);
  const across = 2 * radius * cam.k;
  return (
    <View
      pointerEvents="none"
      testID={testID}
      style={[styles.ring, { left: centre.x - across / 2, top: centre.y - across / 2, width: across, height: across, borderRadius: across / 2, borderWidth: width / TILT, backgroundColor: fill, borderColor: edge, opacity, transform: [{ scaleY: TILT }] }]}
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

const ARROW_TAIL = 0.7;

const groundUnder = (cam: PlainsCamera, to: Spot, rise: number) => {
  const foot = cam.project([to.x, 0, to.z]);
  return { x: foot.x, y: foot.y - rise };
};

export const ArrowShot = ({ cam, start, to, rise, age }: { cam: PlainsCamera; start: { x: number; y: number }; to: Spot; rise: number; age: number }) => {
  const fade = Math.max(0, 1 - Math.max(0, age - ARROW_FLIGHT_MS) / (SHOT_MS - ARROW_FLIGHT_MS));
  const end = groundUnder(cam, to, rise);
  const flown = Math.min(1, age / ARROW_FLIGHT_MS);
  const length = Math.hypot(end.x - start.x, end.y - start.y) || 1;
  const back = Math.max(0, flown - (ARROW_TAIL * cam.k) / length);
  const head = { x: start.x + (end.x - start.x) * flown, y: start.y + (end.y - start.y) * flown };
  const tail = { x: start.x + (end.x - start.x) * back, y: start.y + (end.y - start.y) * back };
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-shot-arrow">
      <Streak a={tail} b={head} thick={Math.max(3, 0.12 * cam.k)} colour={colours.arrowGlow} opacity={0.6 * fade} />
      <Streak a={tail} b={head} thick={Math.max(1.5, 0.05 * cam.k)} colour={colours.arrowShaft} opacity={fade} />
    </View>
  );
};

const CLAW_FROM = { x: -1, y: -0.9 };
const CLAW_BEND = { x: 0.65, y: -0.75 };
const CLAW_TO = { x: 0.9, y: 1 };
const CLAW_SEGMENTS = 5;
const CLAW_GAP = 0.3;

const clawPoint = (t: number, offset: number, mirror: number) => {
  const u = 1 - t;
  const x = u * u * CLAW_FROM.x + 2 * u * t * CLAW_BEND.x + t * t * CLAW_TO.x;
  const y = u * u * CLAW_FROM.y + 2 * u * t * CLAW_BEND.y + t * t * CLAW_TO.y;
  return { x: mirror * (x - offset * Math.SQRT1_2), y: y + offset * Math.SQRT1_2 };
};

export const ClawShot = ({ cam, to, rise, age, crossed }: { cam: PlainsCamera; to: Spot; rise: number; age: number; crossed: boolean }) => {
  const fade = Math.max(0, 1 - Math.max(0, age - CLAW_IN_MS) / (SHOT_MS - CLAW_IN_MS));
  const drawn = Math.min(1, age / CLAW_IN_MS);
  const centre = groundUnder(cam, to, rise);
  const size = 0.5 * cam.k;
  const mirror = crossed ? -1 : 1;
  const at = (t: number, offset: number) => {
    const p = clawPoint(t, offset, mirror);
    return { x: centre.x + p.x * size, y: centre.y + p.y * size };
  };
  const glow = Math.max(3, 0.14 * cam.k);
  const core = Math.max(1.5, 0.05 * cam.k);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID={crossed ? "plains-shot-claw-crossed" : "plains-shot-claw"}>
      {[-1, 0, 1].map((n) =>
        Array.from({ length: CLAW_SEGMENTS }, (_, step) => {
          const from = step / CLAW_SEGMENTS;
          if (from >= drawn) return null;
          const until = Math.min(drawn, (step + 1) / CLAW_SEGMENTS);
          const taper = 0.55 + 0.45 * Math.sin(Math.PI * ((from + until) / 2));
          const a = at(from, n * CLAW_GAP);
          const b = at(until, n * CLAW_GAP);
          return (
            <View key={`${n}-${step}`}>
              <Streak a={a} b={b} thick={glow * taper} colour={colours.claw} opacity={0.7 * fade} />
              <Streak a={a} b={b} thick={core * taper} colour={colours.clawCore} opacity={fade} />
            </View>
          );
        })
      )}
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

const SHADE_OUT = 2;
const SHADE_WIDTH = 5;

export const RainCharge = ({ cam, at, radius, share, now }: { cam: PlainsCamera; at: Spot; radius: number; share: number; now: number }) => {
  const full = share >= 1;
  const centre = cam.project([at.x, 0.02, at.z]);
  const cross = 0.36 * cam.k;
  const grown = radius * (0.35 + 0.65 * share) * (full ? 1 + 0.03 * Math.sin(now / 80) : 1);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID={full ? "plains-rain-circle-full" : "plains-rain-circle"}>
      <GroundRing cam={cam} at={at} radius={radius} fill="transparent" edge={colours.rainShade} opacity={full ? 0 : 0.45} width={1.5} />
      <GroundRing cam={cam} at={at} radius={grown + SHADE_OUT / cam.k} fill="transparent" edge={colours.rainShade} opacity={full ? 0.9 : 0.6 + 0.3 * share} width={SHADE_WIDTH} />
      <GroundRing cam={cam} at={at} radius={grown} fill={colours.rainZone} edge={full ? colours.charge : colours.rainEdge} opacity={full ? 0.95 : 0.55 + 0.35 * share} />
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
      <GroundRing cam={cam} at={at} radius={radius + SHADE_OUT / cam.k} fill="transparent" edge={colours.shockEdge} opacity={0.9 * (1 - u)} width={SHADE_WIDTH} />
      <GroundRing cam={cam} at={at} radius={radius} fill={colours.cleaveFill} edge={colours.cleaveEdge} opacity={0.95 * (1 - u)} testID="plains-cleave-shockwave" />
      <GroundRing cam={cam} at={at} radius={radius * 0.72} fill="transparent" edge={colours.pierceCore} opacity={0.85 * Math.max(0, 1 - u * 1.25)} />
    </>
  );
};

const CLEAVE_HIT_MS = JOB_SKILL_TABLE.cleave.hitsAtMs[0];

export const STOMP_DUST_MS = JOB_SKILL_TABLE.cleave.lastsMs - CLEAVE_HIT_MS;
const STOMP_PUFFS = 7;

export const StompDust = ({ cam, at, age, front }: { cam: PlainsCamera; at: Spot; age: number; front: boolean }) => {
  if (age < 0 || age > STOMP_DUST_MS) return null;
  const u = age / STOMP_DUST_MS;
  const spread = 1 - (1 - u) * (1 - u);
  const reach = 0.3 + 0.45 * spread;
  const across = (0.22 + 0.3 * spread) * cam.k;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID={front ? "plains-stomp-dust" : undefined}>
      {Array.from({ length: STOMP_PUFFS }, (_, n) => {
        const angle = (n / STOMP_PUFFS) * Math.PI * 2 + 0.4;
        if (Math.cos(angle) >= 0 ? !front : front) return null;
        const centre = cam.project([at.x + Math.sin(angle) * reach, 0.05 + 0.2 * spread, at.z + Math.cos(angle) * reach]);
        return <View key={n} style={[styles.dust, { left: centre.x - across / 2, top: centre.y - (across * 0.7) / 2, width: across, height: across * 0.7, borderRadius: across / 2, opacity: 0.7 * (1 - u * u) }]} />;
      })}
    </View>
  );
};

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
const ARROW_HEAD = 0.045;
const BOW_THICK = 0.06;
const STRING_INSET = 0.02;
const HEAD_SINK = 0.02;

export const bowTipReach = (k: number, size: number) => STRING_INSET * k + (ARROW_LONG - HEAD_SINK + ARROW_HEAD * 2.4 - BOW_PULL - WEAPONS.bow.width + BOW_THICK / 2) * k * size;

export const Bow = ({ cam, hand, angle, look, draw, nocked }: { cam: PlainsCamera; hand: { x: number; y: number }; angle: number; look: WeaponLook; draw: number; nocked: boolean }) => {
  const k = cam.k;
  const s = look.size;
  const tall = WEAPONS.bow.length * k * s;
  const wide = WEAPONS.bow.width * k * s;
  const thick = BOW_THICK * k * s;
  const grip = { x: wide - thick / 2, y: tall / 2 };
  const flex = Math.max(0, draw) * 0.05 * k * s;
  const tipX = STRING_INSET * k - flex;
  const nock = { x: STRING_INSET * k - draw * BOW_PULL * k * s, y: tall / 2 };
  const strung = Math.abs(draw) > 0.01;
  const string = Math.max(1, 0.022 * k);
  const shaft = Math.max(1.5, 0.035 * k);
  const arrow = ARROW_LONG * k * s;
  const head = ARROW_HEAD * k * s;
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
          <View style={{ position: "absolute", left: arrow - HEAD_SINK * k * s, top: 0, width: 0, height: 0, borderLeftWidth: head * 2.4, borderTopWidth: head, borderBottomWidth: head, borderLeftColor: colours.knife, borderTopColor: "transparent", borderBottomColor: "transparent" }} />
        </View>
      ) : null}
      <View style={{ position: "absolute", left: wide - thick * 1.3, top: tall / 2 - 0.06 * k, width: thick * 1.6, height: 0.12 * k, backgroundColor: look.guard, alignItems: "center", justifyContent: "center" }}>
        {look.gem ? <Gem colour={look.gem} size={0.06 * k} /> : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  ring: { position: "absolute" },
  cross: { position: "absolute", borderRadius: 1 },
  dust: { position: "absolute", backgroundColor: colours.dust },
  aura: { position: "absolute", borderWidth: 2 },
  wall: { position: "absolute", borderWidth: 2, borderColor: colours.wallEdge, backgroundColor: colours.wallGlow },
  spark: { position: "absolute" },
  sparkRay: { position: "absolute", backgroundColor: colours.crit, borderRadius: 2 },
  sparkCore: { position: "absolute", backgroundColor: colours.critCore },
});

import { StarfallFx, StormWallFx } from "./ArcherLayer3Fx";
import { memo } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { JOB_SKILL_TABLE, type WeaponKind } from "@shared/plainsJobs";
import { flatQuad } from "../Shapes";
import { garden, plains as colours } from "../palette";
import { ARROW_FLIGHT_MS, FIREBALL_BURST_MS, FIREBALL_FLIGHT_MS, ZONE_FADE_MS, zoneLasts } from "./fieldEffects";
import { EDGE_ONLY, GroundRing, Streak } from "./fxParts";
import { ArrowStormFx, FallingStarFx } from "./ArcherFx";
import { GuardianLightFx, NovaBurstFx, SanctuaryFx, WormholeFx } from "./MageFx";
import { HallowedGroundFx, LifewardFx, ShockStepFx, SingularityFx } from "./MageLayer3Fx";
import { OrbFx } from "./MageFourthFx";
import { BladeStormFx, DaggerVolleyFx, SmokeBombFx } from "./RogueFx";
import { CrushingBlowFx, WarCryFx, WhirlwindFx } from "./WarriorFx";
import { LeapFx } from "./WarriorFourthFx";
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

const ARROW_TAIL = 0.7;

const groundUnder = (cam: PlainsCamera, to: Spot, rise: number) => {
  const foot = cam.project([to.x, 0, to.z]);
  return { x: foot.x, y: foot.y - rise };
};

/** How much longer and thicker a Piercing Arrow is drawn than an arrow. */
const HEAVY_ARROW = 2.2;

/**
 * An arrow in flight. `heavy`: a Piercing Arrow (or a Ballista Bolt), bigger and brighter, with a wake of light along
 * the line it flew. `gold`: Deadeye's sure critical hit, a gold shaft in a gold glow.
 */
export const ArrowShot = ({ cam, start, to, rise, age, heavy = false, gold = false }: { cam: PlainsCamera; start: { x: number; y: number }; to: Spot; rise: number; age: number; heavy?: boolean; gold?: boolean }) => {
  const fade = Math.max(0, 1 - Math.max(0, age - ARROW_FLIGHT_MS) / (SHOT_MS - ARROW_FLIGHT_MS));
  const end = groundUnder(cam, to, rise);
  const flown = Math.min(1, age / ARROW_FLIGHT_MS);
  const length = Math.hypot(end.x - start.x, end.y - start.y) || 1;
  const big = heavy ? HEAVY_ARROW : 1;
  const back = Math.max(0, flown - (ARROW_TAIL * big * cam.k) / length);
  const head = { x: start.x + (end.x - start.x) * flown, y: start.y + (end.y - start.y) * flown };
  const tail = { x: start.x + (end.x - start.x) * back, y: start.y + (end.y - start.y) * back };
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID={heavy ? "plains-shot-piercing" : gold ? "plains-shot-gold" : "plains-shot-arrow"}>
      {heavy ? <Streak a={start} b={head} thick={Math.max(4, 0.16 * cam.k)} colour={colours.arrowGlow} opacity={0.5 * fade} /> : null}
      {heavy ? <Streak a={start} b={head} thick={Math.max(1.5, 0.045 * cam.k)} colour={colours.starCore} opacity={0.85 * fade} /> : null}
      <Streak a={tail} b={head} thick={Math.max(3, 0.12 * cam.k) * big * (gold ? 1.4 : 1)} colour={gold ? colours.starGlow : colours.arrowGlow} opacity={(heavy || gold ? 0.8 : 0.6) * fade} />
      <Streak a={tail} b={head} thick={Math.max(1.5, 0.05 * cam.k) * (heavy ? 1.7 : 1)} colour={gold ? colours.starMark : colours.arrowShaft} opacity={fade} />
    </View>
  );
};

/** How high above the ground a Fireball leaves the staff, in units. */
const FIREBALL_FROM_HEIGHT = 1.15;
const FIREBALL_SIZE = 0.42;
/** How much bigger a Pyroblast's ball is than a Fireball's. */
const PYROBLAST_SIZE = 1.4;
/** How far the ball lifts off its straight line at the middle of its flight, in units. */
const FIREBALL_ARC = 0.45;
/** The trail: how far behind the ball each ember is, as a share of the flight. */
const FIREBALL_TRAIL = [0.09, 0.17, 0.26, 0.36, 0.47];
/** The burst's embers: angle, reach share, peak rise in ball widths, and relative size. */
const FIREBALL_EMBERS = [0.2, 1.05, 1.8, 2.6, 3.35, 4.2, 4.9, 5.75].map((angle, n) => ({
  angle,
  far: 0.65 + 0.35 * (((n * 5) % 3) / 2),
  peak: 0.8 + 0.55 * (((n * 3) % 3) / 2),
  size: 0.24 + 0.08 * ((n + 1) % 2),
}));
/** Rising smoke puffs after impact: offset in ball widths and puff scale. */
const FIREBALL_SMOKE = [
  { dx: -0.38, dy: 0.85, scale: 0.9 },
  { dx: 0.08, dy: 1.25, scale: 1.15 },
  { dx: 0.42, dy: 0.78, scale: 0.85 },
];

/**
 * The Mage's Fireball: a ball of fire that arcs from the staff to the monster
 * it hits, trailing embers, then a burst as wide as its smaller hit reaches
 * (`burst`, in units): a flash, a ring over the ground and embers thrown out.
 */
/** `big`: a Pyroblast, a bigger ball with a longer trail. */
export const FireballShot = ({ cam, from, to, rise, age, burst, big = false }: { cam: PlainsCamera; from: Spot; to: Spot; rise: number; age: number; burst: number; big?: boolean }) => {
  const start = cam.project([from.x, FIREBALL_FROM_HEIGHT, from.z]);
  const end = groundUnder(cam, to, rise);
  const ball = FIREBALL_SIZE * cam.k * (big ? PYROBLAST_SIZE : 1);
  const disc = (look: StyleProp<ViewStyle>, at: { x: number; y: number }, size: number, opacity: number, squash = 1): StyleProp<ViewStyle> => [look, { left: at.x - size / 2, top: at.y - size / 2, width: size, height: size, borderRadius: size / 2, opacity, transform: [{ scaleY: squash }] }];
  if (age < FIREBALL_FLIGHT_MS) {
    const flown = Math.max(0, age) / FIREBALL_FLIGHT_MS;
    const at = (share: number) => ({ x: start.x + (end.x - start.x) * share, y: start.y + (end.y - start.y) * share - FIREBALL_ARC * cam.k * 4 * share * (1 - share) });
    const head = at(flown);
    const tx = end.x - start.x;
    const ty = end.y - start.y - FIREBALL_ARC * cam.k * 4 * (1 - 2 * flown);
    const tLen = Math.hypot(tx, ty) || 1;
    const ux = tx / tLen;
    const uy = ty / tLen;
    const fromFoot = cam.project([from.x, 0, from.z]);
    const toFoot = cam.project([to.x, 0, to.z]);
    // Its light on the grass, under where it is along the way, softening slightly at the peak of the arc.
    const under = { x: fromFoot.x + (toFoot.x - fromFoot.x) * flown, y: fromFoot.y + (toFoot.y - fromFoot.y) * flown };
    const groundDim = 1 - 0.25 * 4 * flown * (1 - flown);
    const flicker = 1 + 0.14 * Math.sin(age / 16) + 0.06 * Math.cos(age / 29);
    const wakeMid = at(Math.max(0, flown - 0.07));
    const wakeTail = at(Math.max(0, flown - 0.15));
    const wakeJoint = at(Math.max(0, flown - 0.05));
    return (
      <View pointerEvents="none" style={StyleSheet.absoluteFill} testID={big ? "plains-shot-pyroblast" : "plains-shot-fireball"}>
        <View style={disc(styles.fireFill, under, ball * 2.7 * flicker, 0.85 * groundDim, TILT)} />
        <View style={disc(styles.fireGlow, under, ball * 1.25 * flicker, 0.18 * groundDim, TILT)} />
        {FIREBALL_TRAIL.map((back, n) => {
          if (flown <= back) return null;
          const base = at(flown - back);
          const driftUp = ball * (0.45 * back + 0.08 * Math.sin(n * 2.3 + age / 28));
          const driftSide = ball * 0.26 * back * (n % 2 === 0 ? 1 : -1) * Math.cos(n * 1.7);
          const look = n === 0 ? styles.fireGlow : n < 3 ? styles.fireBall : styles.fireEmber;
          return <View key={back} style={disc(look, { x: base.x + driftSide, y: base.y - driftUp }, ball * (0.32 - 0.045 * n), 0.88 - 0.16 * n)} />;
        })}
        <Streak a={wakeTail} b={wakeJoint} thick={ball * 0.48} colour={colours.fireEmber} opacity={0.65} />
        <Streak a={wakeMid} b={head} thick={ball * 0.86} colour={colours.fire} opacity={0.88} />
        <View style={disc(styles.fireGlow, head, ball * 1.85 * flicker, 0.36 + 0.08 * Math.sin(age / 21))} />
        <View style={disc(styles.fireEmber, { x: head.x - ux * ball * 0.08, y: head.y - uy * ball * 0.08 }, ball * 1.12, 0.92)} />
        <View style={disc(styles.fireBall, head, ball * 0.96, 1)} />
        <View style={disc(styles.fireGlow, { x: head.x + ux * ball * 0.05, y: head.y + uy * ball * 0.05 }, ball * 0.7, 0.95)} />
        <View style={disc(styles.fireCore, { x: head.x + ux * ball * 0.11, y: head.y + uy * ball * 0.11 }, ball * (0.44 + 0.04 * Math.sin(age / 14)), 1)} />
      </View>
    );
  }
  const share = Math.min(1, (age - FIREBALL_FLIGHT_MS) / FIREBALL_BURST_MS);
  const out = 1 - (1 - share) ** 3;
  const softOut = 1 - (1 - share) ** 2;
  const foot = cam.project([to.x, 0.02, to.z]);
  const reach = Math.max(ball, burst * cam.k);
  const ring = burst > 0 ? 2 * burst * cam.k * (0.2 + 0.8 * out) : 0;
  const ringBorder = Math.max(1.5, 3.2 * (1 - 0.45 * share)) / TILT;
  const scorch = Math.max(ball * 1.6, burst * cam.k * 0.9) * (0.45 + 0.55 * softOut);
  // The flash is brightest as it lands and gone in the first third; the ring, smoke and embers carry the rest.
  const flash = Math.max(0, 1 - share * 3.2);
  const bloom = Math.max(0, 1 - share * 2.1);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-fireball-burst">
      <View style={disc(styles.fireSmoke, foot, scorch, 0.65 * (1 - share * share), TILT)} />
      {ring > 0 ? (
        <>
          <View style={disc(styles.fireFill, foot, ring, 1 - share, TILT)} />
          <View style={[disc(styles.fireRing, foot, ring, 0.92 * (1 - share * share), TILT), { borderWidth: ringBorder }]} />
        </>
      ) : null}
      {FIREBALL_SMOKE.map(({ dx, dy, scale }) => (
        <View
          key={dx}
          style={disc(
            styles.fireSmoke,
            { x: end.x + dx * ball * (0.4 + 1.1 * softOut), y: end.y - dy * ball * (0.25 + 1.35 * softOut) },
            ball * scale * (0.55 + 0.75 * softOut),
            0.65 * Math.sin(Math.PI * share) * (1 - 0.35 * share),
          )}
        />
      ))}
      {FIREBALL_EMBERS.map(({ angle, far, peak, size }, n) => {
        const rad = reach * far * (1 - (1 - share) ** 2.2);
        const groundY = foot.y + Math.sin(angle) * rad * TILT;
        const arcY = ball * peak * 4 * share * (1 - share);
        const spot = { x: foot.x + Math.cos(angle) * rad, y: groundY - rise * (1 - share) - arcY };
        const look = share > 0.55 ? styles.fireEmber : n % 2 === 0 ? styles.fireGlow : styles.fireBall;
        return <View key={angle} style={disc(look, spot, ball * size * (1 - 0.68 * share), (1 - share) * (1 - 0.2 * share))} />;
      })}
      <View style={disc(styles.fireEmber, end, ball * (1.2 + 2.3 * out), 0.55 * bloom)} />
      <View style={disc(styles.fireBall, end, ball * (1.0 + 1.8 * out), 0.75 * bloom)} />
      <View style={disc(styles.fireGlow, end, ball * (1.1 + 1.8 * out), 0.8 * flash)} />
      <View style={disc(styles.fireCore, end, ball * (0.85 + 1.15 * out), flash)} />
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

/** How much bigger Triple Claw's third claw is drawn than the two before it; Claw Barrage's fourth, gold, bigger again. */
const THIRD_CLAW = 1.35;
const GOLD_CLAW = 1.6;

/** `gold`: Claw Barrage's fourth claw, the finisher: drawn bigger, in gold. */
export const ClawShot = ({ cam, to, rise, age, crossed, third = false, gold = false }: { cam: PlainsCamera; to: Spot; rise: number; age: number; crossed: boolean; third?: boolean; gold?: boolean }) => {
  const fade = Math.max(0, 1 - Math.max(0, age - CLAW_IN_MS) / (SHOT_MS - CLAW_IN_MS));
  const drawn = Math.min(1, age / CLAW_IN_MS);
  const centre = groundUnder(cam, to, rise);
  const size = 0.5 * cam.k * (gold ? GOLD_CLAW : third ? THIRD_CLAW : 1);
  const mirror = crossed ? -1 : 1;
  const at = (t: number, offset: number) => {
    const p = clawPoint(t, offset, mirror);
    return { x: centre.x + p.x * size, y: centre.y + p.y * size };
  };
  const finisher = third || gold;
  const weight = gold ? 1.3 : third ? 1.15 : 1;
  const glow = Math.max(3, 0.14 * cam.k) * weight;
  const core = Math.max(1.5, 0.05 * cam.k) * weight;
  // The finisher lands with a quick, crisp spark that fades as the claw finishes drawing.
  const flash = Math.max(0, 1 - age / (1.4 * CLAW_IN_MS));
  const spark = size * (0.55 + 0.45 * (1 - flash));
  const ray = Math.max(1.5, spark * 0.13);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID={gold ? "plains-shot-claw-gold" : third ? "plains-shot-claw-third" : crossed ? "plains-shot-claw-crossed" : "plains-shot-claw"}>
      {finisher && flash > 0 ? (
        <View style={[styles.spark, { left: centre.x - spark / 2, top: centre.y - spark / 2, width: spark, height: spark, opacity: 0.8 * flash, transform: [{ rotate: `${mirror * 18}deg` }] }]}>
          <View style={[styles.clawHalo, { left: spark * 0.15, top: spark * 0.15, width: spark * 0.7, height: spark * 0.7, borderRadius: spark * 0.35 }]} />
          <View style={[styles.clawFlash, { left: 0, top: (spark - ray) / 2, width: spark, height: ray, borderRadius: ray / 2 }]} />
          <View style={[styles.clawFlash, { left: (spark - ray) / 2, top: 0, width: ray, height: spark, borderRadius: ray / 2 }]} />
          <View style={[styles.clawFlash, { left: spark * 0.36, top: spark * 0.36, width: spark * 0.28, height: spark * 0.28, borderRadius: spark * 0.14 }]} />
        </View>
      ) : null}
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
              <Streak a={a} b={b} thick={glow * taper} colour={gold ? colours.clawGold : colours.claw} opacity={0.7 * fade} />
              <Streak a={a} b={b} thick={core * taper} colour={gold ? colours.clawGoldCore : colours.clawCore} opacity={fade} />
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
  if (skill === "warp") return <WormholeFx cam={cam} at={at} size={size} lasts={lasts} age={age} />;
  if (skill === "novastep") return <NovaBurstFx cam={cam} at={at} size={size} lasts={lasts} age={age} />;
  if (skill === "sanctuary") return <SanctuaryFx cam={cam} at={at} size={size} lasts={lasts} age={age} />;
  if (skill === "guardianlight") return <GuardianLightFx cam={cam} at={at} size={size} lasts={lasts} age={age} />;
  if (skill === "singularity") return <SingularityFx cam={cam} at={at} size={size} lasts={lasts} age={age} />;
  if (skill === "shockstep") return <ShockStepFx cam={cam} at={at} size={size} lasts={lasts} age={age} />;
  if (skill === "hallowedground") return <HallowedGroundFx cam={cam} at={at} size={size} lasts={lasts} age={age} />;
  if (skill === "lifeward") return <LifewardFx cam={cam} at={at} size={size} lasts={lasts} age={age} />;
  if (skill === "arrowstorm") return <ArrowStormFx cam={cam} at={at} size={size} lasts={lasts} age={age} />;
  if (skill === "fallingstar") return <FallingStarFx cam={cam} at={at} size={size} lasts={lasts} age={age} />;
  if (skill === "stormwall") return <StormWallFx cam={cam} at={at} heading={heading} size={size} lasts={lasts} age={age} />;
  if (skill === "starfall") return <StarfallFx cam={cam} at={at} heading={heading} size={size} lasts={lasts} age={age} />;
  // The Mage's fourth skill: the orb rolls; its meteors fall as the Archer's stars, burning.
  if (skill === "arcaneorb" || skill === "orbexplosion" || skill === "chainreaction") return <OrbFx cam={cam} skill={skill} at={at} heading={heading} size={size} lasts={lasts} age={age} />;
  if (skill === "meteororb")
    return (
      <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-zone-meteororb">
        <FallingStarFx cam={cam} at={at} size={size} lasts={lasts} age={age} meteor />
      </View>
    );
  if (skill === "meteorshower") return <StarfallFx cam={cam} at={at} heading={heading} size={size} lasts={lasts} age={age} skill="meteorshower" />;
  if (skill === "bladestorm") return <BladeStormFx cam={cam} at={at} size={size} lasts={lasts} age={age} />;
  if (skill === "daggervolley") return <DaggerVolleyFx cam={cam} at={at} heading={heading} half={JOB_SKILL_TABLE.daggervolley.halfAngle} size={size} lasts={lasts} age={age} />;
  if (skill === "smokebomb") return <SmokeBombFx cam={cam} at={at} size={size} lasts={lasts} age={age} />;
  // The Rogue's layer 3 draw as their upgrades: Cyclone's ring has five hits, Smoke Screen's cloud stays and thins.
  if (skill === "cyclone") return <BladeStormFx cam={cam} at={at} size={size} lasts={lasts} age={age} hits={JOB_SKILL_TABLE.cyclone.hitsAtMs ?? []} testID="plains-zone-cyclone" />;
  if (skill === "barbedvolley") return <DaggerVolleyFx cam={cam} at={at} heading={heading} half={JOB_SKILL_TABLE.barbedvolley.halfAngle} size={size} lasts={lasts} age={age} />;
  if (skill === "smokescreen") return <SmokeBombFx cam={cam} at={at} size={size} lasts={lasts} age={age} thins testID="plains-zone-smokescreen" />;
  if (skill === "crushingblow") return <CrushingBlowFx cam={cam} at={at} heading={heading} size={size} lasts={lasts} age={age} />;
  if (skill === "whirlwind") return <WhirlwindFx cam={cam} at={at} size={size} lasts={lasts} age={age} />;
  if (skill === "warcry") return <WarCryFx cam={cam} at={at} size={size} age={age} />;
  // The Warrior's layer 3 draw as their upgrades: Stagger Blow's crack is Crushing Blow's, Rallying Cry's rings War Cry's.
  if (skill === "staggerblow") return <CrushingBlowFx cam={cam} at={at} heading={heading} size={size} lasts={lasts} age={age} />;
  if (skill === "rallyingcry") return <WarCryFx cam={cam} at={at} size={size} age={age} testID="plains-zone-rallyingcry" />;
  // The Warrior's fourth skill: the mark where they will land, then the landing's ring (Aftershock's two).
  if (skill === "leap" || skill === "earthquake" || skill === "aftershock" || skill === "guardianleap" || skill === "laststand") return <LeapFx cam={cam} skill={skill} at={at} size={size} lasts={lasts} age={age} />;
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
    <View style={[styles.sparkHalo, { width: size, height: size, borderRadius: size / 2 }]} />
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
  fireGlow: { position: "absolute", backgroundColor: colours.fireGlow },
  fireBall: { position: "absolute", backgroundColor: colours.fire },
  fireEmber: { position: "absolute", backgroundColor: colours.fireEmber },
  fireCore: { position: "absolute", backgroundColor: colours.fireCore },
  fireRing: { ...EDGE_ONLY, position: "absolute", borderWidth: 3, borderColor: colours.fire },
  fireFill: { position: "absolute", backgroundColor: colours.fireFill },
  fireSmoke: { position: "absolute", backgroundColor: colours.fireSmoke },
  clawHalo: { position: "absolute", backgroundColor: colours.claw, opacity: 0.35 },
  clawFlash: { position: "absolute", backgroundColor: colours.clawCore },
  cross: { position: "absolute", borderRadius: 1 },
  dust: { position: "absolute", backgroundColor: colours.dust },
  aura: { ...EDGE_ONLY, position: "absolute", borderWidth: 2 },
  wall: { ...EDGE_ONLY, position: "absolute", borderWidth: 2, borderColor: colours.wallEdge, backgroundColor: colours.wallGlow },
  spark: { position: "absolute" },
  sparkHalo: { position: "absolute", backgroundColor: colours.burstGlow },
  sparkRay: { position: "absolute", backgroundColor: colours.crit, borderRadius: 2 },
  sparkCore: { position: "absolute", backgroundColor: colours.critCore },
});

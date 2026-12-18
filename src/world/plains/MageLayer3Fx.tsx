import { StyleSheet, View } from "react-native";
import { plains as colours } from "../palette";
import { ZONE_FADE_MS } from "./fieldEffects";
import { GroundRing, Streak } from "./fxParts";
import { GuardianLightFx, NovaBurstFx, SanctuaryFx, WormholeFx } from "./MageFx";
import type { PlainsCamera } from "./plainsCamera";

// The Mage's layer 3 (docs/plains/plans/skills-layer3.md, section 3, "On screen"): each is its upgrade's effect with
// what is new on top, so an older phone, told the upgrade's name, still draws the right family.

type Spot = { x: number; z: number };
type Zone = { cam: PlainsCamera; at: Spot; size: number; lasts: number; age: number };

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const easeOut3 = (t: number) => 1 - (1 - t) * (1 - t) * (1 - t);

const Dot = ({ cam, at, height, size, colour, opacity }: { cam: PlainsCamera; at: Spot; height: number; size: number; colour: string; opacity: number }) => {
  const centre = cam.project([at.x, height, at.z]);
  const across = Math.max(0, size * cam.k);
  return <View style={{ position: "absolute", left: centre.x - across / 2, top: centre.y - across / 2, width: across, height: across, borderRadius: across / 2, backgroundColor: colour, opacity }} />;
};

/** How long Singularity's collapse flash shows, from its last pulse (`lasts` is when that lands). */
const COLLAPSE_MS = 300;

/** Singularity: Warp's wormhole, darker, then a white flash and a ring thrown outwards as it collapses. */
export const SingularityFx = ({ cam, at, size, lasts, age }: Zone) => {
  const since = age - lasts;
  const bang = since >= 0 && since <= COLLAPSE_MS ? since / COLLAPSE_MS : null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-zone-singularity">
      <WormholeFx cam={cam} at={at} size={size} lasts={lasts} age={age} />
      <GroundRing cam={cam} at={at} radius={size * 0.7} fill={colours.singularityShade} edge="transparent" opacity={clamp01(age / 200) * clamp01((lasts - age) / ZONE_FADE_MS + 1)} width={0} />
      {bang === null ? null : (
        <>
          <GroundRing cam={cam} at={at} radius={size * (0.3 + 1.1 * easeOut3(bang))} fill="transparent" edge={colours.collapseFlash} opacity={1 - bang} width={4 * (1 - bang) + 1} />
          <Dot cam={cam} at={at} height={0.3} size={0.9 * (1 - bang)} colour={colours.collapseFlash} opacity={1 - bang} />
        </>
      )}
    </View>
  );
};

const SHOCK_SPARKS = [0.3, 1.1, 1.9, 2.6, 3.4, 4.2, 5.0, 5.7];

/** Shock Step: Nova Step's burst with blue sparks crackling out over it; the stunned monsters show their own stars. */
export const ShockStepFx = ({ cam, at, size, lasts, age }: Zone) => {
  const u = clamp01(age / Math.max(1, lasts));
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-zone-shockstep">
      <NovaBurstFx cam={cam} at={at} size={size} lasts={lasts} age={age} />
      {SHOCK_SPARKS.map((angle, n) => {
        const reach = size * (0.25 + 0.85 * easeOut3(u));
        const jag = (n % 2 === 0 ? 0.18 : -0.18) * size;
        const a = cam.project([at.x + Math.sin(angle) * reach * 0.45, 0.3, at.z + Math.cos(angle) * reach * 0.45]);
        const mid = cam.project([at.x + Math.sin(angle + 0.2) * (reach * 0.7) + jag * 0.2, 0.36, at.z + Math.cos(angle + 0.2) * (reach * 0.7)]);
        const b = cam.project([at.x + Math.sin(angle) * reach, 0.24, at.z + Math.cos(angle) * reach]);
        const fade = 1 - u;
        return (
          <View key={angle}>
            <Streak a={a} b={mid} thick={Math.max(1.5, 0.06 * cam.k)} colour={colours.shockSpark} opacity={fade} />
            <Streak a={mid} b={b} thick={Math.max(1, 0.04 * cam.k)} colour={colours.shockCore} opacity={fade} />
          </View>
        );
      })}
    </View>
  );
};

const HALLOWED_SPARKS = [
  { angle: 0.2, reach: 0.55, period: 1300, phase: 0.1 },
  { angle: 1.3, reach: 0.85, period: 1500, phase: 0.4 },
  { angle: 2.4, reach: 0.4, period: 1200, phase: 0.7 },
  { angle: 3.5, reach: 0.75, period: 1450, phase: 0.25 },
  { angle: 4.6, reach: 0.6, period: 1350, phase: 0.55 },
  { angle: 5.6, reach: 0.9, period: 1550, phase: 0.85 },
];

/** Hallowed Ground: Sanctuary's circle, wider, rimmed in gold, with gold sparks rising off it. */
export const HallowedGroundFx = ({ cam, at, size, lasts, age }: Zone) => {
  const fade = clamp01(age / 280) * clamp01((lasts + ZONE_FADE_MS - age) / ZONE_FADE_MS);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-zone-hallowedground">
      <SanctuaryFx cam={cam} at={at} size={size} lasts={lasts} age={age} />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: fade }]}>
        <GroundRing cam={cam} at={at} radius={size} fill={colours.hallowedFill} edge={colours.hallowedRing} opacity={0.9} width={2.5} />
        {HALLOWED_SPARKS.map((spark) => {
          const rise = (((age / spark.period + spark.phase) % 1) + 1) % 1;
          return <Dot key={spark.angle} cam={cam} at={{ x: at.x + Math.sin(spark.angle) * size * spark.reach, z: at.z + Math.cos(spark.angle) * size * spark.reach }} height={0.1 + 1.3 * rise} size={0.12} colour={colours.hallowedSpark} opacity={Math.sin(Math.PI * rise)} />;
        })}
      </View>
    </View>
  );
};

/** Lifeward: Guardian Light's flash, with a gold ring on the ground; each player it wards wears wings (`WardWings`). */
export const LifewardFx = ({ cam, at, size, lasts, age }: Zone) => {
  const u = clamp01(age / Math.max(1, lasts));
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-zone-lifeward">
      <GuardianLightFx cam={cam} at={at} size={size} lasts={lasts} age={age} />
      <GroundRing cam={cam} at={at} radius={size * (0.5 + 0.5 * easeOut3(u))} fill="transparent" edge={colours.wardWingEdge} opacity={1 - u} width={2.5} />
    </View>
  );
};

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

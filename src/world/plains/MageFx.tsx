import { StyleSheet, View } from "react-native";
import { plains as colours } from "../palette";
import { ZONE_FADE_MS } from "./fieldEffects";
import { EDGE_ONLY, GroundRing, Streak } from "./fxParts";
import { TILT, type PlainsCamera } from "./plainsCamera";

type Spot = { x: number; z: number };
type Zone = { cam: PlainsCamera; at: Spot; size: number; lasts: number; age: number };

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const easeOut2 = (t: number) => 1 - (1 - t) * (1 - t);
const easeOut3 = (t: number) => 1 - (1 - t) * (1 - t) * (1 - t);
/** In over the first moments, out over the last ZONE_FADE_MS after `lasts`. */
const zoneFade = (age: number, lasts: number, inMs = 160) => clamp01(age / inMs) * clamp01((lasts + ZONE_FADE_MS - age) / ZONE_FADE_MS);
const wrap = (n: number) => ((n % 1) + 1) % 1;

const Dot = ({ cam, at, height, size, colour, opacity }: { cam: PlainsCamera; at: Spot; height: number; size: number; colour: string; opacity: number }) => {
  const centre = cam.project([at.x, height, at.z]);
  const across = Math.max(0, size * cam.k);
  return <View style={{ position: "absolute", left: centre.x - across / 2, top: centre.y - across / 2, width: across, height: across, borderRadius: across / 2, backgroundColor: colour, opacity }} />;
};

const WORM_PULSE_MS = 400;
const WORM_FIRST_MS = 300;
const WORM_RINGS = [0, 1 / 3, 2 / 3];
const WORM_ARMS = [0, 1, 2, 3, 4];
const WORM_MOTES = [
  { angle: 0.2, phase: 0.05, period: 780, height: 0.42, size: 0.14, bright: true },
  { angle: 1.45, phase: 0.18, period: 860, height: 0.34, size: 0.11, bright: false },
  { angle: 2.7, phase: 0.31, period: 720, height: 0.48, size: 0.13, bright: false },
  { angle: 3.95, phase: 0.44, period: 900, height: 0.3, size: 0.15, bright: true },
  { angle: 5.2, phase: 0.57, period: 810, height: 0.4, size: 0.11, bright: false },
  { angle: 0.85, phase: 0.69, period: 750, height: 0.36, size: 0.12, bright: false },
  { angle: 2.1, phase: 0.81, period: 880, height: 0.46, size: 0.14, bright: true },
  { angle: 3.35, phase: 0.92, period: 790, height: 0.32, size: 0.1, bright: false },
  { angle: 4.6, phase: 0.12, period: 840, height: 0.44, size: 0.12, bright: false },
  { angle: 5.85, phase: 0.63, period: 740, height: 0.38, size: 0.13, bright: true },
];

/** Warp's wormhole: a dark pool of arcane light whose rings, spiral tendrils and motes pull inward to its middle, pulsing every 400 ms. */
export const WormholeFx = ({ cam, at, size, lasts, age }: Zone) => {
  const fade = zoneFade(age, lasts);
  const open = 0.35 + 0.65 * easeOut3(clamp01(age / 220));
  const beatPhase = wrap((age - WORM_FIRST_MS) / WORM_PULSE_MS);
  const pulse = age >= 260 && age < lasts ? Math.exp(-beatPhase * 4.2) : 0;
  const well = size * open;
  const eye = Math.min(0.46, size * 0.32) * open * (1 - 0.12 * pulse);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: fade }]} testID="plains-zone-warp">
      <GroundRing cam={cam} at={at} radius={well * (1.06 + 0.04 * pulse)} fill={colours.novaFill} edge="transparent" opacity={0.65} width={0} />
      <GroundRing cam={cam} at={at} radius={well} fill={colours.wormFill} edge={colours.wormEdge} opacity={0.96} width={2.5} />
      <GroundRing cam={cam} at={at} radius={well * 0.56} fill={colours.wormCore} edge={colours.wormEdge} opacity={0.78} width={1.2} />
      {WORM_RINGS.map((phase) => {
        const fall = wrap(age / (WORM_PULSE_MS * 2) + phase);
        const inward = Math.pow(fall, 1.45);
        return (
          <GroundRing
            key={phase}
            cam={cam}
            at={at}
            radius={Math.max(0.06, well * (1 - 0.88 * inward))}
            fill="transparent"
            edge={phase === 0 ? colours.blinkCore : colours.blink}
            opacity={(0.7 + 0.25 * pulse) * Math.sin(Math.PI * fall)}
            width={2.2 * (1 - 0.5 * fall)}
          />
        );
      })}
      {WORM_ARMS.map((arm) => {
        const phase = wrap(age / 760 + arm * 0.2);
        const inward = Math.pow(phase, 1.35);
        const r0 = Math.max(0.14, well * (0.96 - 0.82 * inward));
        const r1 = Math.max(0.08, r0 - well * 0.25);
        const r2 = Math.max(0.03, r1 - well * 0.2);
        const t0 = (arm * 2 * Math.PI) / WORM_ARMS.length + age / 230 + phase * 2.0;
        const t1 = t0 + 0.55;
        const t2 = t1 + 0.7;
        const h0 = 0.02 + 0.08 * (1 - inward);
        const h1 = 0.02 + 0.04 * (1 - inward);
        const p0 = cam.project([at.x + Math.sin(t0) * r0, h0, at.z + Math.cos(t0) * r0]);
        const p1 = cam.project([at.x + Math.sin(t1) * r1, h1, at.z + Math.cos(t1) * r1]);
        const p2 = cam.project([at.x + Math.sin(t2) * r2, 0.02, at.z + Math.cos(t2) * r2]);
        const armAlpha = Math.sin(Math.PI * phase) * (0.62 + 0.34 * pulse);
        const thick = Math.max(1.5, 0.065 * cam.k * (1 - 0.45 * inward));
        return (
          <View key={arm}>
            <Streak a={p0} b={p1} thick={thick} colour={colours.wormEdge} opacity={armAlpha * 0.85} />
            <Streak a={p1} b={p2} thick={thick * 0.75} colour={arm % 2 === 0 ? colours.blinkCore : colours.blink} opacity={armAlpha} />
          </View>
        );
      })}
      {WORM_MOTES.map((m) => {
        const fall = wrap(age / m.period + m.phase);
        const inward = Math.pow(fall, 1.55);
        const reach = well * (0.98 - 0.92 * inward);
        const angle = m.angle + age / 215 + fall * 2.8;
        return (
          <Dot
            key={m.angle}
            cam={cam}
            at={{ x: at.x + Math.sin(angle) * reach, z: at.z + Math.cos(angle) * reach }}
            height={0.03 + m.height * (1 - inward)}
            size={m.size * (1 - 0.5 * inward)}
            colour={m.bright ? colours.blinkCore : colours.blink}
            opacity={0.92 * Math.sin(Math.PI * fall)}
          />
        );
      })}
      <GroundRing cam={cam} at={at} radius={Math.max(0.08, eye)} fill={colours.wormCore} edge={colours.blink} opacity={0.98} width={1.8 + 1.1 * pulse} />
      <GroundRing cam={cam} at={at} radius={Math.max(0.04, eye * (0.36 + 0.16 * pulse))} fill={colours.blinkCore} edge={colours.blink} opacity={0.45 + 0.55 * pulse} width={1} />
    </View>
  );
};

const NOVA_RAYS = [
  { angle: 0.18, far: 1.05, tail: 0.52, height: 0.62, thick: 0.085, core: true },
  { angle: 0.82, far: 0.86, tail: 0.42, height: 0.45, thick: 0.07, core: false },
  { angle: 1.44, far: 1.12, tail: 0.56, height: 0.78, thick: 0.09, core: true },
  { angle: 2.08, far: 0.82, tail: 0.38, height: 0.38, thick: 0.065, core: false },
  { angle: 2.72, far: 1.02, tail: 0.5, height: 0.66, thick: 0.08, core: true },
  { angle: 3.34, far: 0.9, tail: 0.44, height: 0.5, thick: 0.07, core: false },
  { angle: 3.96, far: 1.1, tail: 0.54, height: 0.74, thick: 0.088, core: true },
  { angle: 4.58, far: 0.84, tail: 0.4, height: 0.42, thick: 0.065, core: false },
  { angle: 5.2, far: 1.04, tail: 0.48, height: 0.6, thick: 0.082, core: true },
  { angle: 5.82, far: 0.88, tail: 0.42, height: 0.48, thick: 0.07, core: false },
];
const NOVA_SPARKS = [
  { angle: 0.48, far: 1.08, peak: 0.55, size: 0.15, core: true },
  { angle: 1.24, far: 0.94, peak: 0.72, size: 0.12, core: false },
  { angle: 2.02, far: 1.14, peak: 0.48, size: 0.16, core: true },
  { angle: 2.86, far: 0.92, peak: 0.65, size: 0.13, core: false },
  { angle: 3.62, far: 1.1, peak: 0.58, size: 0.15, core: true },
  { angle: 4.42, far: 0.96, peak: 0.7, size: 0.12, core: false },
  { angle: 5.18, far: 1.06, peak: 0.52, size: 0.14, core: true },
  { angle: 5.96, far: 0.9, peak: 0.62, size: 0.12, core: false },
];

/** Nova Step's burst: a flash and outward blast of violet-white arcane light where the Mage lands, with sparks flung past it. */
export const NovaBurstFx = ({ cam, at, size, lasts, age }: Zone) => {
  const u = clamp01(age / Math.max(1, lasts));
  const out = easeOut3(u);
  const softOut = easeOut2(u);
  const dim = 1 - u * u;
  const flash = Math.max(0, 1 - u * 3.2);
  const bloom = Math.max(0, 1 - u * 2.0);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-zone-novastep">
      <GroundRing cam={cam} at={at} radius={size * (0.28 + 0.78 * softOut)} fill={colours.novaFill} edge="transparent" opacity={0.85 * dim} width={0} />
      <GroundRing cam={cam} at={at} radius={size * (0.22 + 0.78 * out)} fill={colours.novaFill} edge={colours.blink} opacity={0.95 * dim} width={Math.max(1.5, 3.6 * (1 - 0.5 * u))} />
      <GroundRing cam={cam} at={at} radius={size * (0.14 + 0.66 * out)} fill="transparent" edge={colours.blinkCore} opacity={0.95 * Math.max(0, 1 - u * 1.35)} width={Math.max(1.2, 2.4 * (1 - u))} />
      <GroundRing cam={cam} at={at} radius={size * (0.1 + 0.48 * softOut)} fill="transparent" edge={colours.wormEdge} opacity={0.65 * Math.max(0, 1 - u * 1.5)} width={2} />
      {flash > 0 ? <GroundRing cam={cam} at={at} radius={size * (0.32 + 0.38 * out)} fill={colours.blinkCore} edge="transparent" opacity={0.62 * flash} width={0} /> : null}
      {NOVA_RAYS.map((ray) => {
        const far = size * ray.far * (0.18 + 0.92 * out);
        const near = Math.max(0.08, far - size * ray.tail * (1 - 0.45 * u));
        const height = 0.25 + ray.height * Math.sin(Math.PI * Math.min(1, u * 1.08));
        const head = cam.project([at.x + Math.sin(ray.angle) * far, height, at.z + Math.cos(ray.angle) * far]);
        const tail = cam.project([at.x + Math.sin(ray.angle) * near, height * 0.75, at.z + Math.cos(ray.angle) * near]);
        return <Streak key={ray.angle} a={tail} b={head} thick={Math.max(1.8, ray.thick * cam.k * (1 - 0.45 * u))} colour={ray.core ? colours.blinkCore : colours.blink} opacity={dim} />;
      })}
      {NOVA_SPARKS.map((spark) => {
        const rad = size * spark.far * (1 - Math.pow(1 - u, 2.4));
        const height = 0.22 + spark.peak * 4 * u * (1 - u);
        return (
          <Dot
            key={spark.angle}
            cam={cam}
            at={{ x: at.x + Math.sin(spark.angle) * rad, z: at.z + Math.cos(spark.angle) * rad }}
            height={height}
            size={spark.size * (1 - 0.55 * u)}
            colour={u > 0.55 ? colours.wormEdge : spark.core ? colours.blinkCore : colours.blink}
            opacity={(1 - u) * (1 - 0.2 * u)}
          />
        );
      })}
      {bloom > 0 ? (
        <>
          <Dot cam={cam} at={at} height={0.65} size={size * (0.6 + 0.85 * out)} colour={colours.wormEdge} opacity={0.5 * bloom} />
          <Dot cam={cam} at={at} height={0.65} size={size * (0.42 + 0.64 * out)} colour={colours.blink} opacity={0.78 * bloom} />
        </>
      ) : null}
      {flash > 0 ? <Dot cam={cam} at={at} height={0.65} size={size * (0.28 + 0.44 * out)} colour={colours.blinkCore} opacity={flash} /> : null}
    </View>
  );
};

const SANCTUARY_BEAT_MS = 1000;
const SANCTUARY_FIRST_MS = 500;
const SANCTUARY_PIPS = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];
const SANCTUARY_WISPS = [
  { angle: 0.4, reach: 0.34, period: 1900, phase: 0.1, size: 0.28 },
  { angle: 2.0, reach: 0.58, period: 2100, phase: 0.38, size: 0.26 },
  { angle: 3.6, reach: 0.44, period: 1750, phase: 0.64, size: 0.3 },
  { angle: 5.1, reach: 0.68, period: 2050, phase: 0.86, size: 0.25 },
];
const SANCTUARY_MOTES = [
  { angle: 0.0, reach: 0.22, period: 1450, phase: 0.06, size: 0.13, core: true },
  { angle: 2.4, reach: 0.38, period: 1620, phase: 0.19, size: 0.11, core: false },
  { angle: 4.8, reach: 0.5, period: 1380, phase: 0.32, size: 0.14, core: true },
  { angle: 0.9, reach: 0.6, period: 1550, phase: 0.44, size: 0.11, core: false },
  { angle: 3.3, reach: 0.69, period: 1480, phase: 0.57, size: 0.13, core: true },
  { angle: 5.7, reach: 0.77, period: 1660, phase: 0.68, size: 0.1, core: false },
  { angle: 1.8, reach: 0.84, period: 1400, phase: 0.79, size: 0.13, core: true },
  { angle: 4.2, reach: 0.9, period: 1580, phase: 0.88, size: 0.11, core: false },
  { angle: 0.5, reach: 0.46, period: 1500, phase: 0.95, size: 0.12, core: true },
  { angle: 2.9, reach: 0.74, period: 1420, phase: 0.48, size: 0.12, core: false },
];

/** Sanctuary: a calm, holy healing circle that stays 6 s. Soft waves cross it each second from 500 ms while motes of light rise. */
export const SanctuaryFx = ({ cam, at, size, lasts, age }: Zone) => {
  const fade = zoneFade(age, lasts, 280);
  const grow = 0.65 + 0.35 * easeOut3(clamp01(age / 280));
  const breath = 1 + 0.018 * Math.sin(age / 550);
  const hasWave = age >= SANCTUARY_FIRST_MS && age < lasts;
  const beat = hasWave ? wrap((age - SANCTUARY_FIRST_MS) / SANCTUARY_BEAT_MS) : 1;
  const waveOut = easeOut2(beat);
  const pulseFlash = hasWave ? Math.exp(-beat * 5.0) : 0;
  const last = clamp01((lasts - age) / SANCTUARY_BEAT_MS);
  const arm = size * grow * 0.34;
  const crossX1 = cam.project([at.x - arm, 0.02, at.z]);
  const crossX2 = cam.project([at.x + arm, 0.02, at.z]);
  const crossZ1 = cam.project([at.x, 0.02, at.z - arm]);
  const crossZ2 = cam.project([at.x, 0.02, at.z + arm]);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: fade }]} testID="plains-zone-sanctuary">
      <GroundRing cam={cam} at={at} radius={size * grow * 1.04 * breath} fill={colours.healMist} edge="transparent" opacity={0.42 + 0.14 * pulseFlash} width={0} />
      <GroundRing cam={cam} at={at} radius={size * grow} fill={colours.sanctuaryFill} edge={colours.healRing} opacity={0.96} width={2.5} />
      <GroundRing cam={cam} at={at} radius={size * grow * 0.96} fill="transparent" edge={colours.healRim} opacity={0.45 + 0.25 * pulseFlash} width={1.2} />
      <GroundRing cam={cam} at={at} radius={size * grow * 0.62} fill={colours.sanctuaryFill} edge={colours.healRing} opacity={0.42 + 0.18 * pulseFlash} width={1.2} />
      <GroundRing cam={cam} at={at} radius={size * grow * 0.24 * breath} fill={colours.healMist} edge={colours.healCore} opacity={0.48 + 0.3 * pulseFlash} width={1.2} />
      <Streak a={crossX1} b={crossX2} thick={Math.max(1.5, 0.045 * cam.k)} colour={colours.healCore} opacity={0.34 + 0.3 * pulseFlash} />
      <Streak a={crossZ1} b={crossZ2} thick={Math.max(1.5, 0.045 * cam.k)} colour={colours.healCore} opacity={0.34 + 0.3 * pulseFlash} />
      {SANCTUARY_PIPS.map((angle) => {
        const reach = size * grow * 0.62;
        const spin = angle + age / 3400;
        return (
          <Dot
            key={angle}
            cam={cam}
            at={{ x: at.x + Math.sin(spin) * reach, z: at.z + Math.cos(spin) * reach }}
            height={0.04}
            size={0.13 * (1 + 0.22 * pulseFlash)}
            colour={colours.healCore}
            opacity={0.55 + 0.35 * pulseFlash}
          />
        );
      })}
      {hasWave ? (
        <>
          <GroundRing cam={cam} at={at} radius={size * (0.14 + 0.86 * waveOut)} fill="transparent" edge={colours.heal} opacity={0.42 * (1 - beat)} width={Math.max(1.5, 6 * (1 - 0.6 * beat))} />
          <GroundRing cam={cam} at={at} radius={size * (0.14 + 0.86 * waveOut)} fill="transparent" edge={colours.healCore} opacity={0.88 * (1 - beat * beat)} width={2.2} />
        </>
      ) : null}
      {SANCTUARY_WISPS.map((wisp) => {
        const rise = wrap(age / wisp.period + wisp.phase);
        const reach = size * grow * wisp.reach;
        const sway = Math.sin(age / 750 + wisp.phase * 6.28) * 0.14;
        return (
          <Dot
            key={wisp.angle}
            cam={cam}
            at={{ x: at.x + Math.sin(wisp.angle + sway) * reach, z: at.z + Math.cos(wisp.angle + sway) * reach }}
            height={0.12 + 1.2 * rise}
            size={wisp.size * (0.75 + 0.35 * Math.sin(Math.PI * rise))}
            colour={colours.healMist}
            opacity={0.65 * Math.sin(Math.PI * rise) * (0.35 + 0.65 * last)}
          />
        );
      })}
      {SANCTUARY_MOTES.map((m) => {
        const rise = wrap(age / m.period + m.phase);
        const reach = size * grow * m.reach;
        const sway = Math.sin(age / 680 + m.phase * 6.28) * 0.1;
        return (
          <Dot
            key={m.angle}
            cam={cam}
            at={{ x: at.x + Math.sin(m.angle + sway) * reach, z: at.z + Math.cos(m.angle + sway) * reach }}
            height={0.08 + 1.45 * rise}
            size={m.size * (0.7 + 0.3 * Math.sin(Math.PI * rise))}
            colour={m.core ? colours.healCore : colours.heal}
            opacity={0.9 * Math.sin(Math.PI * rise) * (0.35 + 0.65 * last)}
          />
        );
      })}
    </View>
  );
};

const LIGHT_BEAMS = [
  { angle: 0.0, reach: 0.48, lift: 0.7, tall: 1.15, thick: 0.075, core: true },
  { angle: 0.63, reach: 0.72, lift: 0.5, tall: 0.88, thick: 0.06, core: false },
  { angle: 1.26, reach: 0.54, lift: 0.8, tall: 1.05, thick: 0.07, core: true },
  { angle: 1.88, reach: 0.78, lift: 0.45, tall: 0.82, thick: 0.058, core: false },
  { angle: 2.51, reach: 0.5, lift: 0.75, tall: 1.12, thick: 0.075, core: true },
  { angle: 3.14, reach: 0.74, lift: 0.55, tall: 0.92, thick: 0.062, core: false },
  { angle: 3.77, reach: 0.56, lift: 0.72, tall: 1.08, thick: 0.072, core: true },
  { angle: 4.4, reach: 0.8, lift: 0.48, tall: 0.85, thick: 0.058, core: false },
  { angle: 5.03, reach: 0.52, lift: 0.78, tall: 1.1, thick: 0.072, core: true },
  { angle: 5.65, reach: 0.7, lift: 0.52, tall: 0.9, thick: 0.06, core: false },
];
const LIGHT_SPARKS = [
  { angle: 0.32, reach: 0.36, rise: 1.65, size: 0.14, heal: false },
  { angle: 1.1, reach: 0.62, rise: 1.35, size: 0.12, heal: true },
  { angle: 1.92, reach: 0.44, rise: 1.75, size: 0.15, heal: false },
  { angle: 2.74, reach: 0.68, rise: 1.25, size: 0.11, heal: true },
  { angle: 3.56, reach: 0.4, rise: 1.6, size: 0.14, heal: false },
  { angle: 4.38, reach: 0.66, rise: 1.4, size: 0.12, heal: true },
  { angle: 5.2, reach: 0.46, rise: 1.7, size: 0.14, heal: false },
  { angle: 5.95, reach: 0.58, rise: 1.3, size: 0.12, heal: true },
];

/** Guardian Light: a warm golden flash and blessing pillar around the Mage as the heal and shield land, with rising beams of light. */
export const GuardianLightFx = ({ cam, at, size, lasts, age }: Zone) => {
  const u = clamp01(age / Math.max(1, lasts));
  const out = easeOut3(u);
  const softOut = easeOut2(u);
  const dim = 1 - u * u;
  const flash = Math.max(0, 1 - u * 2.6);
  const bloom = Math.max(0, 1 - u * 1.6);
  const pillarFoot = cam.project([at.x, 0.05, at.z]);
  const pillarTopOuter = cam.project([at.x, 1.35 + 1.1 * out, at.z]);
  const pillarTopInner = cam.project([at.x, 1.15 + 1.0 * out, at.z]);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-zone-guardianlight">
      <GroundRing cam={cam} at={at} radius={size * (0.45 + 0.6 * softOut)} fill={colours.lightFill} edge="transparent" opacity={0.82 * dim} width={0} />
      <GroundRing cam={cam} at={at} radius={size * (0.4 + 0.6 * out)} fill={colours.shieldGlow} edge={colours.burst} opacity={0.95 * dim} width={Math.max(1.5, 3.2 * (1 - 0.45 * u))} />
      <GroundRing cam={cam} at={at} radius={size * (0.28 + 0.57 * out)} fill="transparent" edge={colours.healRing} opacity={0.78 * dim} width={2} />
      {bloom > 0 ? <GroundRing cam={cam} at={at} radius={size * (0.16 + 0.42 * out)} fill={colours.burstCore} edge={colours.shieldEdge} opacity={0.82 * bloom} width={1.8} /> : null}
      {bloom > 0 ? <Streak a={pillarFoot} b={pillarTopOuter} thick={Math.max(6, 0.82 * cam.k * (1 - 0.35 * u))} colour={colours.burstGlow} opacity={0.55 * bloom} /> : null}
      {flash > 0 ? <Streak a={pillarFoot} b={pillarTopInner} thick={Math.max(3, 0.38 * cam.k * (1 - 0.4 * u))} colour={colours.burstCore} opacity={0.75 * flash} /> : null}
      {LIGHT_BEAMS.map((beam) => {
        const reach = size * beam.reach * (0.45 + 0.55 * out);
        const baseH = 0.04 + 0.55 * u * u * beam.lift;
        const topH = 0.45 + 1.75 * out * beam.tall;
        const foot = cam.project([at.x + Math.sin(beam.angle) * reach, baseH, at.z + Math.cos(beam.angle) * reach]);
        const top = cam.project([at.x + Math.sin(beam.angle) * reach, topH, at.z + Math.cos(beam.angle) * reach]);
        return (
          <Streak
            key={beam.angle}
            a={foot}
            b={top}
            thick={Math.max(1.8, beam.thick * cam.k * (1 - 0.3 * u))}
            colour={beam.core ? colours.burstCore : colours.shieldEdge}
            opacity={0.85 * Math.sin(Math.PI * Math.min(1, 0.25 + 0.75 * u)) * dim}
          />
        );
      })}
      {LIGHT_SPARKS.map((spark) => {
        const reach = size * spark.reach * (0.5 + 0.5 * softOut);
        return (
          <Dot
            key={spark.angle}
            cam={cam}
            at={{ x: at.x + Math.sin(spark.angle) * reach, z: at.z + Math.cos(spark.angle) * reach }}
            height={0.14 + spark.rise * softOut}
            size={spark.size * (1 - 0.45 * u)}
            colour={spark.heal ? colours.healCore : colours.burstCore}
            opacity={0.9 * dim}
          />
        );
      })}
      {bloom > 0 ? <Dot cam={cam} at={at} height={0.85} size={1.5 * (0.55 + 0.65 * out)} colour={colours.burstGlow} opacity={0.62 * bloom} /> : null}
      {flash > 0 ? <Dot cam={cam} at={at} height={0.85} size={0.9 * (0.45 + 0.55 * out)} colour={colours.burstCore} opacity={0.9 * flash} /> : null}
    </View>
  );
};

const SHIELD_MOTES = [
  { phase: 0.2, speed: 780, size: 0.11 },
  { phase: 2.3, speed: 940, size: 0.09 },
  { phase: 4.4, speed: 850, size: 0.1 },
];

/** Guardian Light's shield on a fighter: a warm translucent bubble round them while it still has HP left to soak up. */
export const ShieldBubble = ({ cam, at, now, left }: { cam: PlainsCamera; at: Spot; now: number; left: number }) => {
  const centre = cam.project([at.x, 0.8, at.z]);
  const pulse = 1 + 0.025 * Math.sin(now / 180);
  const width = 1.54 * cam.k * pulse;
  const height = 2.04 * cam.k * (1 + 0.015 * Math.cos(now / 180));
  // Its last second blinks, so you see it about to go.
  const ending = left < 1000 ? 0.45 + 0.55 * Math.abs(Math.sin(now / 90)) : 1;
  const shine = 0.34 * cam.k;
  return (
    <View pointerEvents="none" testID="plains-shield" style={[styles.bubble, { left: centre.x - width / 2, top: centre.y - height / 2, width, height, borderRadius: width / 2, opacity: ending }]}>
      <View style={[styles.shieldAura, { left: -width * 0.07, top: -height * 0.05, width: width * 1.14, height: height * 1.1, borderRadius: (width * 1.14) / 2 }]} />
      <View style={[styles.shieldInner, { left: 2, top: 2, width: width - 4, height: height - 4, borderRadius: (width - 4) / 2 }]} />
      <View style={[styles.shine, { left: width * 0.16, top: height * 0.1, width: shine, height: shine * 1.7, borderRadius: shine / 2 }]} />
      <View style={[styles.shieldGleam, { left: width * 0.34, top: height * 0.07, width: shine * 0.48, height: shine * 0.48, borderRadius: shine * 0.24 }]} />
      <View style={[styles.shine, { left: width * 0.72, top: height * 0.72, width: shine * 0.55, height: shine * 0.9, borderRadius: shine * 0.28, opacity: 0.45 }]} />
      {SHIELD_MOTES.map((m) => {
        const theta = m.phase + now / m.speed;
        const mx = width * 0.5 + Math.cos(theta) * width * 0.42;
        const my = height * 0.5 + Math.sin(theta * 1.3) * height * 0.36;
        const moteSize = m.size * cam.k;
        return (
          <View
            key={m.phase}
            style={[styles.shieldMote, { left: mx - moteSize / 2, top: my - moteSize / 2, width: moteSize, height: moteSize, borderRadius: moteSize / 2, opacity: 0.65 + 0.3 * Math.sin(now / 220 + m.phase) }]}
          />
        );
      })}
    </View>
  );
};

const AIM_TICKS = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];

/** Where a held Sanctuary will be laid: its circle, on the spot the stick aims at. */
export const SanctuaryAim = ({ cam, at, radius, now }: { cam: PlainsCamera; at: Spot; radius: number; now: number }) => {
  const centre = cam.project([at.x, 0.02, at.z]);
  const cross = 0.42 * cam.k;
  const pulse = 1 + 0.022 * Math.sin(now / 140);
  const ripple = wrap(now / 1300);
  const corePip = 0.14 * cam.k;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-sanctuary-aim">
      <GroundRing cam={cam} at={at} radius={radius * pulse + 2 / Math.max(1, cam.k)} fill="transparent" edge={colours.healMist} opacity={0.75} width={5} />
      <GroundRing cam={cam} at={at} radius={radius * pulse} fill={colours.sanctuaryFill} edge={colours.healRing} opacity={0.95} width={2.5} />
      <GroundRing cam={cam} at={at} radius={radius * 0.62} fill="transparent" edge={colours.healRim} opacity={0.4} width={1} />
      <GroundRing cam={cam} at={at} radius={radius * (0.18 + 0.82 * easeOut2(ripple))} fill="transparent" edge={colours.healCore} opacity={0.55 * (1 - ripple)} width={1.5} />
      {AIM_TICKS.map((angle) => {
        const theta = angle + now / 1800;
        const tickReach = radius * pulse;
        return (
          <Dot
            key={angle}
            cam={cam}
            at={{ x: at.x + Math.sin(theta) * tickReach, z: at.z + Math.cos(theta) * tickReach }}
            height={0.03}
            size={0.14}
            colour={colours.healCore}
            opacity={0.9}
          />
        );
      })}
      <View style={[styles.aimMist, { left: centre.x - corePip, top: centre.y - corePip * TILT, width: corePip * 2, height: corePip * 2 * TILT, borderRadius: corePip }]} />
      <View style={[styles.cross, { left: centre.x - cross / 2, top: centre.y - 1, width: cross, height: 2 }]} />
      <View style={[styles.cross, { left: centre.x - 1, top: centre.y - (cross * TILT) / 2, width: 2, height: cross * TILT }]} />
      <View style={[styles.aimCore, { left: centre.x - 3, top: centre.y - 3 * TILT, width: 6, height: 6 * TILT, borderRadius: 3 }]} />
    </View>
  );
};

const styles = StyleSheet.create({
  bubble: { position: "absolute", borderWidth: 2, borderColor: colours.shieldEdge, backgroundColor: colours.shieldGlow },
  shieldAura: { position: "absolute", backgroundColor: colours.shieldGlow, opacity: 0.55 },
  shieldInner: { ...EDGE_ONLY, position: "absolute", borderWidth: 1, borderColor: colours.burstCore, opacity: 0.45 },
  shine: { position: "absolute", backgroundColor: colours.shieldShine, transform: [{ rotate: "24deg" }] },
  shieldGleam: { position: "absolute", backgroundColor: colours.burstCore, opacity: 0.75 },
  shieldMote: { position: "absolute", backgroundColor: colours.burstCore },
  aimMist: { position: "absolute", backgroundColor: colours.healMist },
  aimCore: { position: "absolute", backgroundColor: colours.healCore },
  cross: { position: "absolute", borderRadius: 1, backgroundColor: colours.healCore },
});

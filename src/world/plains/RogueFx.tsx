import { StyleSheet, View } from "react-native";
import { flatQuad } from "../Shapes";
import { plains as colours } from "../palette";
import { ZONE_FADE_MS } from "./fieldEffects";
import { GroundRing, Streak } from "./fxParts";
import { TILT, type PlainsCamera } from "./plainsCamera";

type Spot = { x: number; z: number };
type Zone = { cam: PlainsCamera; at: Spot; size: number; lasts: number; age: number };

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const easeOut2 = (t: number) => 1 - (1 - t) * (1 - t);
const easeOut3 = (t: number) => 1 - (1 - t) * (1 - t) * (1 - t);

const Disc = ({ at, size, colour, opacity, squash = 1 }: { at: { x: number; y: number }; size: number; colour: string; opacity: number; squash?: number }) => {
  if (size <= 0 || opacity <= 0) return null;
  return (
    <View
      style={{
        position: "absolute",
        left: at.x - size / 2,
        top: at.y - size / 2,
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colour,
        opacity,
        transform: [{ scaleY: squash }],
      }}
    />
  );
};

const BLADE_HITS_MS = [150, 330, 510] as const;
const BLADE_ARCS = [
  { offset: 0, reach: 0.96, span: 1.55, height: 0.68, tilt: 0.14, outer: true },
  { offset: (2 * Math.PI) / 3, reach: 0.86, span: 1.45, height: 0.74, tilt: -0.12, outer: false },
  { offset: (4 * Math.PI) / 3, reach: 0.74, span: 1.35, height: 0.66, tilt: 0.1, outer: true },
] as const;
const ARC_SEGMENTS = 6;
const BLADE_GLINTS = Array.from({ length: 8 }, (_, n) => ({
  angle: (n * 2 * Math.PI) / 8,
  reach: 0.62 + (0.34 * ((n * 5) % 4)) / 3,
  height: 0.64 + (0.14 * ((n * 3) % 3)) / 2,
  phase: n * 0.9,
  bright: n % 2 === 0,
}));

/** Blade Storm: the Rogue spins with knives out, three sweeps all round within `size` units, flashing at each hit (Cyclone's five, `hits`). */
export const BladeStormFx = ({ cam, at, size, lasts, age, hits = BLADE_HITS_MS, testID = "plains-zone-bladestorm" }: Zone & { hits?: readonly number[]; testID?: string }) => {
  const fade = (0.35 + 0.65 * clamp01(age / 70)) * clamp01((lasts - age) / ZONE_FADE_MS);
  const open = 0.4 + 0.6 * easeOut3(clamp01(age / 120));
  const pulse = hits.reduce((best, t) => (age >= t ? Math.max(best, Math.exp(-(age - t) / 55)) : best), 0);
  const spin = age * 0.024;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: fade }]} testID={testID}>
      <GroundRing cam={cam} at={at} radius={Math.max(0.05, size * open)} fill={colours.bladeGlow} edge={colours.bladeShadow} opacity={0.5 + 0.4 * pulse} width={2.2 + 1.8 * pulse} />
      <GroundRing cam={cam} at={at} radius={Math.max(0.05, size * 0.56 * open)} fill="transparent" edge={colours.bladeGlow} opacity={0.3 + 0.4 * pulse} width={1.4} />
      {BLADE_HITS_MS.map((hitMs) => {
        if (age < hitMs || age - hitMs >= 180) return null;
        const u = (age - hitMs) / 180;
        return (
          <GroundRing
            key={hitMs}
            cam={cam}
            at={at}
            radius={Math.max(0.05, size * (0.42 + 0.64 * easeOut2(u)))}
            fill="transparent"
            edge={colours.knife}
            opacity={0.85 * (1 - u)}
            width={2.4 * (1 - 0.5 * u)}
          />
        );
      })}
      {BLADE_ARCS.map((arc) =>
        Array.from({ length: ARC_SEGMENTS }, (_, step) => {
          const t0 = step / ARC_SEGMENTS;
          const t1 = (step + 1) / ARC_SEGMENTS;
          const a0 = spin + arc.offset + t0 * arc.span;
          const a1 = spin + arc.offset + t1 * arc.span;
          const r0 = size * arc.reach * open * (0.86 + 0.14 * t0);
          const r1 = size * arc.reach * open * (0.86 + 0.14 * t1);
          const h0 = arc.height + arc.tilt * Math.sin(t0 * Math.PI);
          const h1 = arc.height + arc.tilt * Math.sin(t1 * Math.PI);
          const p0 = cam.project([at.x + Math.sin(a0) * r0, h0, at.z + Math.cos(a0) * r0]);
          const p1 = cam.project([at.x + Math.sin(a1) * r1, h1, at.z + Math.cos(a1) * r1]);
          const mid = (t0 + t1) / 2;
          const taper = 0.25 + 0.75 * Math.sin(Math.PI * Math.min(0.85, mid * 0.9 + 0.15));
          const trailFade = 0.2 + 0.8 * t1;
          return (
            <View key={`${arc.offset}-${step}`}>
              <Streak a={p0} b={p1} thick={Math.max(4, (arc.outer ? 0.26 : 0.2) * cam.k * taper)} colour={colours.bladeShadow} opacity={0.7 * trailFade} />
              <Streak a={p0} b={p1} thick={Math.max(2.5, (arc.outer ? 0.2 : 0.15) * cam.k * taper)} colour={colours.bladeGlow} opacity={0.55 * trailFade * (0.72 + 0.28 * pulse)} />
              <Streak a={p0} b={p1} thick={Math.max(1.5, 0.08 * cam.k * taper)} colour={colours.bladeArc} opacity={0.88 * trailFade * (0.75 + 0.25 * pulse)} />
              {step >= ARC_SEGMENTS - 2 ? <Streak a={p0} b={p1} thick={Math.max(1.2, 0.038 * cam.k)} colour={colours.knife} opacity={0.95 * (0.75 + 0.25 * pulse)} /> : null}
            </View>
          );
        }),
      )}
      {BLADE_GLINTS.map((g) => {
        const theta = spin * 0.92 + g.angle;
        const r = size * g.reach * open;
        const tipA = theta + 0.18;
        const tailA = theta - 0.12;
        const tip = cam.project([at.x + Math.sin(tipA) * r, g.height, at.z + Math.cos(tipA) * r]);
        const tail = cam.project([at.x + Math.sin(tailA) * r, g.height - 0.04, at.z + Math.cos(tailA) * r]);
        const shimmer = 0.55 + 0.45 * Math.sin(age / 32 + g.phase);
        return (
          <View key={g.angle}>
            <Streak a={tail} b={tip} thick={Math.max(3.5, 0.14 * cam.k)} colour={colours.bladeShadow} opacity={0.6 * shimmer} />
            <Streak a={tail} b={tip} thick={Math.max(2.5, 0.11 * cam.k)} colour={colours.bladeGlow} opacity={0.5 * shimmer} />
            <Streak a={tail} b={tip} thick={Math.max(1.5, 0.045 * cam.k)} colour={colours.knife} opacity={(g.bright ? 0.92 : 0.75) * shimmer} />
            <Disc at={tip} size={0.13 * cam.k * (0.75 + 0.35 * pulse)} colour={colours.knife} opacity={(0.65 + 0.35 * pulse) * shimmer} />
          </View>
        );
      })}
    </View>
  );
};

const VOLLEY_FLIGHT_MS = 200;
const VOLLEY_WEDGE_STEPS = 7;
const VOLLEY_DAGGERS = [
  { share: -1, far: 0.93, height: 0.68 },
  { share: -2 / 3, far: 0.97, height: 0.72 },
  { share: -1 / 3, far: 0.99, height: 0.75 },
  { share: 0, far: 1, height: 0.76 },
  { share: 1 / 3, far: 0.99, height: 0.75 },
  { share: 2 / 3, far: 0.97, height: 0.72 },
  { share: 1, far: 0.93, height: 0.68 },
] as const;

/** Dagger Volley: daggers thrown in a fan `size` units long, `half` radians either side of `heading`, over a faint ground wedge. */
export const DaggerVolleyFx = ({ cam, at, heading, half, size, lasts, age }: Zone & { heading: number; half: number }) => {
  const flight = clamp01(age / VOLLEY_FLIGHT_MS);
  const out = easeOut3(flight);
  const fadeStart = Math.min(VOLLEY_FLIGHT_MS, lasts * 0.5);
  const fade = clamp01((lasts - age) / Math.max(1, lasts - fadeStart));
  const wedgeReach = size * (0.28 + 0.72 * easeOut2(flight));
  const ground = (angle: number, length: number) => cam.project([at.x + Math.sin(angle) * length, 0.02, at.z + Math.cos(angle) * length]);
  const centre = ground(heading, 0);
  const leftEdge = ground(heading - half, wedgeReach);
  const rightEdge = ground(heading + half, wedgeReach);
  const release = Math.max(0, 1 - age / 110);
  const releaseSpot = cam.project([at.x, 0.72, at.z]);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: fade }]} testID="plains-zone-daggervolley">
      <View style={[StyleSheet.absoluteFill, { opacity: 0.55 * (1 - 0.3 * flight) }]}>
        {Array.from({ length: VOLLEY_WEDGE_STEPS }, (_, n) => {
          const a = heading - half + (2 * half * n) / VOLLEY_WEDGE_STEPS;
          const b = heading - half + (2 * half * (n + 1)) / VOLLEY_WEDGE_STEPS;
          const pA = ground(a, wedgeReach);
          const pB = ground(b, wedgeReach);
          return (
            <View key={`wedge-${n}`}>
              {flatQuad([centre, pA, pB, centre], colours.bladeGlow, `slice-${n}`)}
              <Streak a={pA} b={pB} thick={Math.max(1.5, 0.04 * cam.k)} colour={colours.bladeArc} opacity={0.65} />
            </View>
          );
        })}
        <Streak a={centre} b={leftEdge} thick={Math.max(1.5, 0.035 * cam.k)} colour={colours.bladeArc} opacity={0.5} />
        <Streak a={centre} b={rightEdge} thick={Math.max(1.5, 0.035 * cam.k)} colour={colours.bladeArc} opacity={0.5} />
      </View>
      {release > 0 ? (
        <>
          <Disc at={releaseSpot} size={0.75 * cam.k * (0.4 + 0.6 * flight)} colour={colours.bladeGlow} opacity={0.7 * release} />
          <Disc at={releaseSpot} size={0.34 * cam.k * (0.5 + 0.5 * flight)} colour={colours.knife} opacity={0.9 * release} />
        </>
      ) : null}
      {VOLLEY_DAGGERS.map((d) => {
        const angle = heading + half * d.share;
        const reach = 0.35 + (size * d.far - 0.35) * out;
        const blade = Math.min(0.55, reach * 0.6);
        const hiltReach = Math.max(0.12, reach - blade);
        const wakeReach = Math.max(0.12, reach - blade - (0.9 + 0.9 * out) * (1 - 0.35 * flight));
        const sinA = Math.sin(angle);
        const cosA = Math.cos(angle);
        const tip = cam.project([at.x + sinA * reach, d.height, at.z + cosA * reach]);
        const hilt = cam.project([at.x + sinA * hiltReach, d.height, at.z + cosA * hiltReach]);
        const wake = cam.project([at.x + sinA * wakeReach, d.height, at.z + cosA * wakeReach]);
        return (
          <View key={d.share}>
            <Streak a={wake} b={hilt} thick={Math.max(3, 0.1 * cam.k)} colour={colours.bladeGlow} opacity={0.38 * (1 - 0.35 * flight)} />
            <Streak a={wake} b={hilt} thick={Math.max(1.5, 0.036 * cam.k)} colour={colours.bladeArc} opacity={0.52 * (1 - 0.35 * flight)} />
            <Streak a={hilt} b={tip} thick={Math.max(4, 0.16 * cam.k)} colour={colours.bladeGlow} opacity={0.75} />
            <Streak a={hilt} b={tip} thick={Math.max(2, 0.065 * cam.k)} colour={colours.knife} opacity={1} />
            <Disc at={tip} size={0.14 * cam.k} colour={colours.knife} opacity={0.95} />
          </View>
        );
      })}
    </View>
  );
};

const SMOKE_BURST_MS = 250;
const SMOKE_PUFFS = [
  { angle: 0.4, reach: 0.42, height: 0.34, rise: 0.12, size: 0.72, period: 1350, phase: 0.2, tone: "shade" },
  { angle: 2.3, reach: 0.48, height: 0.38, rise: 0.14, size: 0.68, period: 1480, phase: 1.4, tone: "shade" },
  { angle: 4.1, reach: 0.44, height: 0.32, rise: 0.12, size: 0.74, period: 1290, phase: 2.8, tone: "shade" },
  { angle: 5.5, reach: 0.3, height: 0.46, rise: 0.16, size: 0.82, period: 1560, phase: 4.1, tone: "shade" },
  { angle: 0.0, reach: 0.08, height: 0.68, rise: 0.22, size: 0.95, period: 1600, phase: 0.7, tone: "fill" },
  { angle: 1.15, reach: 0.56, height: 0.54, rise: 0.18, size: 0.66, period: 1420, phase: 1.9, tone: "fill" },
  { angle: 2.95, reach: 0.62, height: 0.5, rise: 0.2, size: 0.64, period: 1510, phase: 3.1, tone: "fill" },
  { angle: 4.7, reach: 0.58, height: 0.58, rise: 0.18, size: 0.68, period: 1380, phase: 4.5, tone: "fill" },
  { angle: 5.9, reach: 0.52, height: 0.62, rise: 0.2, size: 0.7, period: 1460, phase: 5.2, tone: "fill" },
  { angle: 0.8, reach: 0.36, height: 0.94, rise: 0.26, size: 0.68, period: 1680, phase: 0.9, tone: "edge" },
  { angle: 2.1, reach: 0.46, height: 0.88, rise: 0.24, size: 0.62, period: 1540, phase: 2.3, tone: "edge" },
  { angle: 3.6, reach: 0.38, height: 1.04, rise: 0.28, size: 0.72, period: 1720, phase: 3.7, tone: "edge" },
  { angle: 5.05, reach: 0.24, height: 1.12, rise: 0.26, size: 0.66, period: 1620, phase: 5.0, tone: "edge" },
] as const;

/**
 * Smoke Bomb: a cloud of grey smoke puffs where the Rogue vanished, bursting out then billowing for `lasts` before
 * thinning over ZONE_FADE_MS. Smoke Screen's (`thins`) stays, and thins as its time runs out.
 */
export const SmokeBombFx = ({ cam, at, size, lasts, age, thins = false, testID = "plains-zone-smokebomb" }: Zone & { thins?: boolean; testID?: string }) => {
  const burst = easeOut3(clamp01(age / SMOKE_BURST_MS));
  const drift = clamp01(age / Math.max(1, lasts + ZONE_FADE_MS));
  const fade = clamp01((lasts + ZONE_FADE_MS - age) / ZONE_FADE_MS) * (thins ? 1 - 0.55 * drift : 1);
  const foot = cam.project([at.x, 0.02, at.z]);
  const pop = Math.max(0, 1 - age / 220);
  const grow = 0.32 + 0.68 * burst + 0.16 * drift;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: fade }]} testID={testID}>
      <Disc at={foot} size={2 * size * cam.k * (0.45 + 0.55 * burst + 0.08 * drift)} colour={colours.smokeShade} opacity={0.4} squash={TILT} />
      <Disc at={foot} size={1.25 * size * cam.k * (0.45 + 0.55 * burst)} colour={colours.smokeShade} opacity={0.35} squash={TILT} />
      <GroundRing cam={cam} at={at} radius={Math.max(0.05, size * (0.4 + 0.6 * burst))} fill={colours.smokeFill} edge={colours.smokeEdge} opacity={0.35} width={1.4} />
      {pop > 0 ? <GroundRing cam={cam} at={at} radius={Math.max(0.05, size * (0.3 + 0.78 * easeOut2(1 - pop)))} fill="transparent" edge={colours.smokeEdge} opacity={0.75 * pop} width={2.5 * pop} /> : null}
      {SMOKE_PUFFS.map((p) => {
        const reach = size * p.reach * grow;
        const swirl = p.angle + 0.14 * Math.sin(age / p.period + p.phase);
        const spot = cam.project([at.x + Math.sin(swirl) * reach, 0.3 + (p.height - 0.3) * burst + p.rise * drift, at.z + Math.cos(swirl) * reach]);
        const puffSize = p.size * size * cam.k * (0.42 + 0.58 * burst + 0.18 * drift) * (1 + 0.05 * Math.sin(age / p.period + p.phase));
        const colour = p.tone === "shade" ? colours.smokeShade : p.tone === "edge" ? colours.smokeEdge : colours.smokeFill;
        const opacity = p.tone === "shade" ? 0.55 : p.tone === "edge" ? 0.7 : 0.7;
        return <Disc key={`${p.tone}-${p.angle}`} at={spot} size={puffSize} colour={colour} opacity={opacity} />;
      })}
    </View>
  );
};

const PRIMED_MOTES = [
  { phase: 0, orbit: 0.34, size: 0.11, core: true },
  { phase: Math.PI / 2, orbit: 0.37, size: 0.09, core: false },
  { phase: Math.PI, orbit: 0.34, size: 0.11, core: true },
  { phase: (3 * Math.PI) / 2, orbit: 0.37, size: 0.09, core: false },
] as const;

/** Shadow Step's primed dagger: a pulsing violet glow with orbiting motes on the Rogue's hand (`hand`, screen points) for `left` ms. */
export const PrimedGlow = ({ cam, hand, now, left, stabs = 1 }: { cam: PlainsCamera; hand: { x: number; y: number }; now: number; left: number; /** Twin Shadows' two: a second glow up the blade, going out with the first stab. */ stabs?: number }) => {
  const fade = clamp01(left / 300);
  const box = 0.6 * cam.k;
  const center = { x: box / 2, y: box / 2 };
  const pulse = 0.5 + 0.5 * Math.sin(now / 110);
  const halo = box * (0.76 + 0.2 * pulse);
  const mid = box * (0.46 + 0.12 * pulse);
  const core = box * (0.24 + 0.08 * pulse);
  return (
    <View
      pointerEvents="none"
      testID="plains-primed-dagger"
      style={{ position: "absolute", left: hand.x - box / 2, top: hand.y - box / 2, width: box, height: box, opacity: fade }}
    >
      <Disc at={center} size={halo} colour={colours.primedGlow} opacity={0.62 + 0.28 * pulse} />
      <Disc at={center} size={mid} colour={colours.primedGlow} opacity={0.85} />
      <Disc at={center} size={core} colour={colours.primedCore} opacity={0.95} />
      {stabs > 1 ? (
        <View testID="plains-primed-second" style={StyleSheet.absoluteFill}>
          <Disc at={{ x: center.x + box * 0.3, y: center.y - box * 0.36 }} size={mid * 0.8} colour={colours.primedGlow} opacity={0.85} />
          <Disc at={{ x: center.x + box * 0.3, y: center.y - box * 0.36 }} size={core * 0.8} colour={colours.primedCore} opacity={0.95} />
        </View>
      ) : null}
      {PRIMED_MOTES.map((m) => {
        const theta = m.phase + now / 320;
        const reach = box * m.orbit;
        const at = { x: center.x + Math.cos(theta) * reach, y: center.y + Math.sin(theta) * reach * 0.85 };
        return <Disc key={m.phase} at={at} size={box * m.size} colour={m.core ? colours.primedCore : colours.primedGlow} opacity={0.7 + 0.3 * Math.sin(now / 150 + m.phase)} />;
      })}
    </View>
  );
};

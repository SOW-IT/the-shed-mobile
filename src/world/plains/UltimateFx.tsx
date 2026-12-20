import { Fragment } from "react";
import { StyleSheet, View } from "react-native";
import { BEAM, GALE } from "@shared/plainsUltimates";
import { flatQuad } from "../Shapes";
import { plains as plainsColours, ultimates as colours } from "../palette";
import type { PlainsCamera } from "./plainsCamera";

type Spot = { x: number; z: number };
type Point = { x: number; y: number };

const GALE_FADE_MS = 300;
const BEAM_IN_MS = 160;
const BEAM_OUT_MS = 300;
const BEAM_HAND = 0.82;
const BEAM_TIP = 0.75;
const BEAM_FROM = 0.8;
const BEAM_SPARKS = 9;
const WIND_ARCS = 4;
const WIND_STEPS = 8;
const EMBERS = 12;
const FLAMES = 6;
const SMOKE_PUFFS = 4;
const SMOKE_RISING = 7;
const VEIL_BURST_MS = 360;
const VEIL_BURST_DOTS = 6;
const GALE_SHAFT = 2.2;
const GALE_RISE = 0.62;
const GALE_STREAKS = 5;
const GALE_WAKE = 5.5;

const ahead = (at: Spot, heading: number, length: number, side = 0): Spot => ({ x: at.x + Math.sin(heading) * length + Math.cos(heading) * side, z: at.z + Math.cos(heading) * length - Math.sin(heading) * side });

const Streak = ({ a, b, thick, colour, opacity }: { a: Point; b: Point; thick: number; colour: string; opacity: number }) => {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (length < 0.5 || opacity <= 0) return null;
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

const Dot = ({ at, size, colour, opacity }: { at: Point; size: number; colour: string; opacity: number }) => (
  <View style={{ position: "absolute", left: at.x - size / 2, top: at.y - size / 2, width: size, height: size, borderRadius: size / 2, backgroundColor: colour, opacity }} />
);

const lane = (cam: PlainsCamera, from: Spot, heading: number, length: number, half: number, fill: string, key: string) =>
  flatQuad([ahead(from, heading, 0, -half), ahead(from, heading, 0, half), ahead(from, heading, length, half), ahead(from, heading, length, -half)].map((p) => cam.project([p.x, 0.02, p.z])), fill, key);

const beamShown = (age: number, left: number) => Math.max(0, Math.min(1, age / BEAM_IN_MS, left / BEAM_OUT_MS));

export const ArcaneBeam = ({ cam, at, heading, age, left, now }: { cam: PlainsCamera; at: Spot; heading: number; age: number; left: number; now: number }) => {
  const shown = beamShown(age, left);
  if (shown <= 0) return null;
  const pulse = 1 + 0.16 * Math.sin(now / 55) + 0.08 * Math.sin(now / 23);
  const start = ahead(at, heading, BEAM_FROM);
  const end = ahead(at, heading, BEAM.reach);
  const length = BEAM.reach - BEAM_FROM;
  const rise = (along: number) => BEAM_HAND + (BEAM_TIP - BEAM_HAND) * (along / length);
  const a = cam.project([start.x, BEAM_HAND, start.z]);
  const b = cam.project([end.x, BEAM_TIP, end.z]);
  const k = cam.k;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-arcane-beam">
      <View style={[StyleSheet.absoluteFill, { opacity: 0.3 * shown }]}>{lane(cam, start, heading, length, BEAM.halfWidth * 0.85, colours.beamGround, "beam-ground")}</View>
      <Streak a={a} b={b} thick={0.62 * k * pulse * shown} colour={colours.beamGlow} opacity={0.9 * shown} />
      <Streak a={a} b={b} thick={0.3 * k * pulse * shown} colour={colours.beam} opacity={0.95 * shown} />
      <Streak a={a} b={b} thick={0.11 * k * pulse * shown} colour={colours.beamCore} opacity={shown} />
      {Array.from({ length: BEAM_SPARKS }, (_, n) => {
        const dash = 0.45 + 0.25 * ((n * 7) % 3) / 2;
        const along = ((now / 260 + n / BEAM_SPARKS) % 1) * Math.max(0, length - dash);
        const sway = Math.sin(now / 90 + n * 1.7) * 0.16;
        const from = ahead(start, heading, along, sway);
        const to = ahead(start, heading, along + dash, sway);
        return <Streak key={n} a={cam.project([from.x, rise(along), from.z])} b={cam.project([to.x, rise(along + dash), to.z])} thick={(n % 2 === 0 ? 0.08 : 0.06) * k} colour={n % 2 === 0 ? colours.beamCore : colours.beamSpark} opacity={0.75 * shown} />;
      })}
      <Dot at={b} size={0.4 * k * pulse * shown} colour={colours.beamGlow} opacity={0.45 * shown} />
      <Dot at={b} size={0.14 * k * pulse * shown} colour={colours.beamCore} opacity={0.8 * shown} />
      <Dot at={a} size={0.55 * k * pulse * shown} colour={colours.beamGlow} opacity={0.75 * shown} />
      <Dot at={a} size={0.24 * k * pulse * shown} colour={colours.beamCore} opacity={shown} />
    </View>
  );
};

const RAIL_FROM = 0.3;
const CHEVRON_FROM = 0.8;
const CHEVRON_TIP = 0.55;

type LaneTint = { lane: string; edge: string };
const GALE_LANE: LaneTint = { lane: colours.galeLane, edge: colours.galeEdge };
/** Arcane Orb's held lane, in its orb's light. */
export const ORB_LANE: LaneTint = { lane: plainsColours.orbTrail, edge: plainsColours.orbGlow };
/** How far out to the side a chevron's arms reach, as a share of the lane's half width (Gale Arrow's 0.78 of 1.2). */
const CHEVRON_SPREAD = 0.65;

/** A held aim along a lane from you: Gale Arrow's, and Arcane Orb's (its own width and colours). */
export const LaneAim = ({ cam, at, heading, length, now, width = GALE.width, tint = GALE_LANE, testID = "plains-gale-aim" }: { cam: PlainsCamera; at: Spot; heading: number; length: number; now: number; width?: number; tint?: LaneTint; testID?: string }) => {
  const half = width / 2;
  const spread = half * CHEVRON_SPREAD;
  const edge = (side: number) => [cam.project([ahead(at, heading, RAIL_FROM, side).x, 0.02, ahead(at, heading, RAIL_FROM, side).z]), cam.project([ahead(at, heading, length, side).x, 0.02, ahead(at, heading, length, side).z])] as const;
  const [la, lb] = edge(-half);
  const [ra, rb] = edge(half);
  const chevronRoom = length - CHEVRON_FROM - CHEVRON_TIP;
  const chevrons = chevronRoom > 0 ? Math.max(1, Math.floor(length / 1.6)) : 0;
  const railed = length > RAIL_FROM;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID={testID}>
      {lane(cam, ahead(at, heading, 0.3), heading, Math.max(0, length - 0.3), half, tint.lane, "gale-lane")}
      {railed && <Streak a={la} b={lb} thick={Math.max(1.5, 0.05 * cam.k)} colour={tint.edge} opacity={0.8} />}
      {railed && <Streak a={ra} b={rb} thick={Math.max(1.5, 0.05 * cam.k)} colour={tint.edge} opacity={0.8} />}
      {Array.from({ length: chevrons }, (_, n) => {
        const along = CHEVRON_FROM + (((now / 900) + n / chevrons) % 1) * chevronRoom;
        const tip = cam.project([ahead(at, heading, along + CHEVRON_TIP).x, 0.02, ahead(at, heading, along + CHEVRON_TIP).z]);
        const left = cam.project([ahead(at, heading, along, -spread).x, 0.02, ahead(at, heading, along, -spread).z]);
        const right = cam.project([ahead(at, heading, along, spread).x, 0.02, ahead(at, heading, along, spread).z]);
        return (
          <Fragment key={n}>
            <Streak a={left} b={tip} thick={Math.max(2, 0.07 * cam.k)} colour={tint.edge} opacity={0.7} />
            <Streak a={right} b={tip} thick={Math.max(2, 0.07 * cam.k)} colour={tint.edge} opacity={0.7} />
          </Fragment>
        );
      })}
    </View>
  );
};

export const GaleGather = ({ cam, at, age }: { cam: PlainsCamera; at: Spot; age: number }) => {
  if (age < 0 || age > GALE.gatherMs + 120) return null;
  const grown = Math.min(1, age / GALE.gatherMs);
  const fade = age > GALE.gatherMs ? 1 - (age - GALE.gatherMs) / 120 : 1;
  const k = cam.k;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-gale-gather">
      {Array.from({ length: WIND_ARCS }, (_, arc) => {
        const radius = (1.85 - 1.15 * grown) * (0.85 + 0.1 * arc);
        const spin = age / (130 - 20 * grown) + (arc * Math.PI * 2) / WIND_ARCS;
        const height = 0.3 + 0.22 * arc;
        return Array.from({ length: WIND_STEPS }, (_, step) => {
          const a0 = spin + step * 0.2;
          const a1 = a0 + 0.25;
          const p0 = cam.project([at.x + Math.sin(a0) * radius, height + step * 0.03, at.z + Math.cos(a0) * radius]);
          const p1 = cam.project([at.x + Math.sin(a1) * radius, height + step * 0.03, at.z + Math.cos(a1) * radius]);
          return <Streak key={`${arc}-${step}`} a={p0} b={p1} thick={Math.max(2, (0.07 + 0.08 * grown) * k * (1 - step / (WIND_STEPS + 1)))} colour={step === 0 ? colours.wind : colours.windSoft} opacity={fade * (0.35 + 0.65 * grown)} />;
        });
      })}
      <Dot at={cam.project([at.x, 0.65, at.z])} size={(0.18 + 0.25 * grown) * k} colour={colours.windSoft} opacity={0.55 * fade * grown} />
    </View>
  );
};

const galeFlown = (age: number, length: number) => Math.min(length, Math.max(0, ((age - GALE.gatherMs) / 1000) * GALE.speed));
export const galeLastsMs = (length: number) => GALE.gatherMs + (length / GALE.speed) * 1000 + GALE_FADE_MS;

export const GaleArrowFx = ({ cam, from, heading, length, age }: { cam: PlainsCamera; from: Spot; heading: number; length: number; age: number }) => {
  if (age < GALE.gatherMs || age > galeLastsMs(length)) return null;
  const flown = galeFlown(age, length);
  const flying = flown < length;
  const fade = flying ? 1 : Math.max(0, 1 - (age - (galeLastsMs(length) - GALE_FADE_MS)) / GALE_FADE_MS);
  const k = cam.k;
  const point = (along: number, side = 0, rise = GALE_RISE) => {
    const spot = ahead(from, heading, along, side);
    return cam.project([spot.x, rise, spot.z]);
  };
  const tail = Math.max(0, flown - GALE_SHAFT);
  const head = point(flown);
  const wakeFrom = Math.max(0, flown - GALE_WAKE);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: fade }]} testID="plains-gale-arrow">
      <View style={[StyleSheet.absoluteFill, { opacity: 0.45 }]}>{lane(cam, ahead(from, heading, wakeFrom), heading, flown - wakeFrom, GALE.width / 2, colours.galeLane, "gale-wake")}</View>
      {Array.from({ length: GALE_STREAKS }, (_, n) => {
        const side = (n / (GALE_STREAKS - 1) - 0.5) * GALE.width * 0.9;
        const front = Math.max(0, flown - 0.35 - Math.abs(side) * 0.75);
        const back = Math.max(0, front - 3 - (n % 3) * 0.75);
        return <Streak key={n} a={point(back, side, GALE_RISE * 0.7)} b={point(front, side, GALE_RISE * 0.85)} thick={Math.max(2, (Math.abs(side) < 0.5 ? 0.09 : 0.05) * k)} colour={colours.wind} opacity={0.65} />;
      })}
      <Streak a={point(flown - 1.15, -1.05)} b={head} thick={0.16 * k} colour={colours.wind} opacity={0.65} />
      <Streak a={point(flown - 1.15, 1.05)} b={head} thick={0.16 * k} colour={colours.wind} opacity={0.65} />
      <Streak a={point(tail)} b={head} thick={0.55 * k} colour={colours.galeTrail} opacity={0.8} />
      <Streak a={point(tail)} b={head} thick={0.2 * k} colour={colours.galeShaft} opacity={1} />
      <Streak a={point(flown - 0.7, -0.55)} b={head} thick={0.18 * k} colour={colours.galeHead} opacity={1} />
      <Streak a={point(flown - 0.7, 0.55)} b={head} thick={0.18 * k} colour={colours.galeHead} opacity={1} />
      <Streak a={point(tail, -0.3)} b={point(tail + 0.6)} thick={0.1 * k} colour={colours.galeHead} opacity={0.9} />
      <Streak a={point(tail, 0.3)} b={point(tail + 0.6)} thick={0.1 * k} colour={colours.galeHead} opacity={0.9} />
    </View>
  );
};

export const RageAura = ({ cam, now, behind }: { cam: PlainsCamera; now: number; behind: boolean }) => {
  const k = cam.k;
  const pulse = 1 + 0.1 * Math.sin(now / 85) + 0.04 * Math.sin(now / 41);
  if (behind) {
    const foot = cam.project([0, 0.02, 0]);
    const body = cam.project([0, 0.65, 0]);
    const pool = { width: 1.65 * k * pulse, height: 0.65 * k * pulse };
    const core = { width: 1.1 * k * pulse, height: 0.42 * k * pulse };
    const glow = { width: 1.2 * k * pulse, height: 1.3 * k * pulse };
    return (
      <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-rage-aura">
        <View style={[styles.aura, { left: foot.x - pool.width / 2, top: foot.y - pool.height / 2, ...pool, borderRadius: pool.width / 2, opacity: 0.75 }]} />
        <View style={[styles.auraCore, { left: foot.x - core.width / 2, top: foot.y - core.height / 2, ...core, borderRadius: core.width / 2 }]} />
        {Array.from({ length: FLAMES }, (_, n) => {
          const x = -0.55 + (1.1 * n) / (FLAMES - 1);
          const top = 1.05 + 0.55 * (0.5 + 0.5 * Math.sin(now / 110 + n * 1.4));
          return <Streak key={n} a={cam.project([x, 0.15, 0])} b={cam.project([x * 0.8, top, 0])} thick={(0.22 + 0.1 * (n % 2)) * k} colour={n % 2 === 0 ? colours.rage : colours.rageEdge} opacity={0.65 + 0.2 * (n % 2)} />;
        })}
        <View style={[styles.aura, { left: body.x - glow.width / 2, top: body.y - glow.height / 2, ...glow, borderRadius: glow.width / 2, opacity: 0.45 }]} />
      </View>
    );
  }
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {Array.from({ length: EMBERS }, (_, n) => {
        const t = (now / 900 + n / EMBERS) % 1;
        const angle = n * 2.4 + now / 700;
        const spot = cam.project([Math.sin(angle) * 0.72, 0.2 + t * 1.9, Math.cos(angle) * 0.25]);
        return <Dot key={n} at={spot} size={Math.max(2, 0.16 * k * (1 - 0.6 * t))} colour={colours.ember} opacity={Math.min(1, (1 - t) * 1.8)} />;
      })}
    </View>
  );
};

export const VEIL_FADE = 0.44;

export const VeilSmoke = ({ cam, now, age }: { cam: PlainsCamera; now: number; age: number }) => {
  const k = cam.k;
  const halo = cam.project([0, 0.7, 0]);
  const burst = age >= 0 && age < VEIL_BURST_MS ? age / VEIL_BURST_MS : null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-shadow-veil">
      <Dot at={halo} size={1.05 * k} colour={colours.veilEdge} opacity={0.22} />
      {Array.from({ length: SMOKE_PUFFS }, (_, n) => {
        const angle = (n * Math.PI * 2) / SMOKE_PUFFS + now / 1300;
        return <Dot key={`base-${n}`} at={cam.project([Math.sin(angle) * 0.35, 0.08, Math.cos(angle) * 0.18])} size={(0.42 + 0.1 * (n % 2)) * k} colour={colours.veilSmoke} opacity={0.55} />;
      })}
      {Array.from({ length: SMOKE_RISING }, (_, n) => {
        const t = (now / 1400 + n / SMOKE_RISING) % 1;
        const angle = n * 1.6 + now / 1100;
        const spot = cam.project([Math.sin(angle) * 0.6, 0.15 + t * 1.2, Math.cos(angle) * 0.25]);
        const wisp = n % 2 === 1;
        return <Dot key={n} at={spot} size={(wisp ? 0.12 + 0.1 * t : 0.25 + 0.25 * t) * k} colour={wisp ? colours.veilWisp : colours.veilSmoke} opacity={(wisp ? 0.55 : 0.85) * Math.min(t / 0.15, 1) * (1 - t)} />;
      })}
      {burst === null
        ? null
        : Array.from({ length: VEIL_BURST_DOTS }, (_, n) => {
            const angle = (n * Math.PI * 2) / VEIL_BURST_DOTS;
            const reach = 0.1 + 0.85 * burst;
            return <Dot key={`burst-${n}`} at={cam.project([Math.sin(angle) * reach, 0.45, Math.cos(angle) * reach * 0.5])} size={(0.35 + 0.55 * burst) * k} colour={colours.veilSmoke} opacity={0.85 * (1 - burst)} />;
          })}
    </View>
  );
};

const styles = StyleSheet.create({
  aura: { position: "absolute", backgroundColor: colours.rage },
  auraCore: { position: "absolute", backgroundColor: colours.rageCore },
});

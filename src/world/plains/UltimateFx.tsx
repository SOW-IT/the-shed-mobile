import { Fragment } from "react";
import { StyleSheet, View } from "react-native";
import { BEAM, GALE } from "@shared/plainsUltimates";
import { flatQuad } from "../Shapes";
import { ultimates as colours } from "../palette";
import type { PlainsCamera } from "./plainsCamera";

type Spot = { x: number; z: number };
type Point = { x: number; y: number };

const GALE_FADE_MS = 300;
const BEAM_IN_MS = 160;
const BEAM_OUT_MS = 300;
const BEAM_HAND = 0.95;
const BEAM_FROM = 0.45;
const BEAM_SPARKS = 7;
const WIND_ARCS = 4;
const WIND_STEPS = 5;
const EMBERS = 6;
const GALE_SHAFT = 2.2;
const GALE_RISE = 0.85;
const GALE_STREAKS = 5;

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
  const pulse = 1 + 0.12 * Math.sin(now / 55) + 0.06 * Math.sin(now / 23);
  const start = ahead(at, heading, BEAM_FROM);
  const end = ahead(at, heading, BEAM.reach);
  const a = cam.project([start.x, BEAM_HAND, start.z]);
  const b = cam.project([end.x, BEAM_HAND * 0.9, end.z]);
  const k = cam.k;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-arcane-beam">
      <View style={[StyleSheet.absoluteFill, { opacity: 0.9 * shown }]}>{lane(cam, start, heading, BEAM.reach - BEAM_FROM, BEAM.halfWidth, colours.beamGround, "beam-ground")}</View>
      <Streak a={a} b={b} thick={0.62 * k * pulse * shown} colour={colours.beamGlow} opacity={0.9 * shown} />
      <Streak a={a} b={b} thick={0.3 * k * pulse * shown} colour={colours.beam} opacity={0.95 * shown} />
      <Streak a={a} b={b} thick={0.11 * k * shown} colour={colours.beamCore} opacity={shown} />
      {Array.from({ length: BEAM_SPARKS }, (_, n) => {
        const along = ((now / 420 + n / BEAM_SPARKS) % 1) * (BEAM.reach - BEAM_FROM);
        const sway = Math.sin(now / 90 + n * 1.7) * 0.18;
        const spot = ahead(start, heading, along, sway);
        return <Dot key={n} at={cam.project([spot.x, BEAM_HAND + Math.cos(now / 70 + n) * 0.12, spot.z])} size={0.12 * k} colour={colours.beamSpark} opacity={shown * (0.5 + 0.5 * Math.sin(now / 40 + n))} />;
      })}
      <Dot at={b} size={0.7 * k * pulse * shown} colour={colours.beamGlow} opacity={shown} />
      <Dot at={b} size={0.3 * k * pulse * shown} colour={colours.beamCore} opacity={shown} />
      <Dot at={a} size={0.45 * k * pulse * shown} colour={colours.beam} opacity={0.8 * shown} />
    </View>
  );
};

export const GaleAim = ({ cam, at, heading, length, now }: { cam: PlainsCamera; at: Spot; heading: number; length: number; now: number }) => {
  const half = GALE.width / 2;
  const edge = (side: number) => [cam.project([ahead(at, heading, 0.3, side).x, 0.02, ahead(at, heading, 0.3, side).z]), cam.project([ahead(at, heading, length, side).x, 0.02, ahead(at, heading, length, side).z])] as const;
  const [la, lb] = edge(-half);
  const [ra, rb] = edge(half);
  const chevrons = Math.max(1, Math.floor(length / 1.6));
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-gale-aim">
      {lane(cam, ahead(at, heading, 0.3), heading, Math.max(0, length - 0.3), half, colours.galeLane, "gale-lane")}
      <Streak a={la} b={lb} thick={Math.max(1.5, 0.05 * cam.k)} colour={colours.galeEdge} opacity={0.8} />
      <Streak a={ra} b={rb} thick={Math.max(1.5, 0.05 * cam.k)} colour={colours.galeEdge} opacity={0.8} />
      {Array.from({ length: chevrons }, (_, n) => {
        const along = 0.8 + (((now / 900) + n / chevrons) % 1) * (length - 1);
        const tip = cam.project([ahead(at, heading, along + 0.35).x, 0.02, ahead(at, heading, along + 0.35).z]);
        const left = cam.project([ahead(at, heading, along, -0.45).x, 0.02, ahead(at, heading, along, -0.45).z]);
        const right = cam.project([ahead(at, heading, along, 0.45).x, 0.02, ahead(at, heading, along, 0.45).z]);
        return (
          <Fragment key={n}>
            <Streak a={left} b={tip} thick={Math.max(2, 0.07 * cam.k)} colour={colours.galeEdge} opacity={0.7} />
            <Streak a={right} b={tip} thick={Math.max(2, 0.07 * cam.k)} colour={colours.galeEdge} opacity={0.7} />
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
        const radius = (1.25 - 0.6 * grown) * (0.8 + 0.12 * arc);
        const spin = age / (130 - 20 * grown) + (arc * Math.PI * 2) / WIND_ARCS;
        const height = 0.25 + 0.4 * arc;
        return Array.from({ length: WIND_STEPS }, (_, step) => {
          const a0 = spin + step * 0.22;
          const a1 = a0 + 0.2;
          const p0 = cam.project([at.x + Math.sin(a0) * radius, height + step * 0.03, at.z + Math.cos(a0) * radius]);
          const p1 = cam.project([at.x + Math.sin(a1) * radius, height + step * 0.03, at.z + Math.cos(a1) * radius]);
          return <Streak key={`${arc}-${step}`} a={p0} b={p1} thick={Math.max(2, (0.05 + 0.06 * grown) * k * (1 - step / (WIND_STEPS + 1)))} colour={step === 0 ? colours.wind : colours.windSoft} opacity={fade * (0.35 + 0.65 * grown)} />;
        });
      })}
      <Dot at={cam.project([at.x, 0.9, at.z])} size={(0.3 + 0.7 * grown) * k} colour={colours.windSoft} opacity={fade * grown} />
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
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: fade }]} testID="plains-gale-arrow">
      {lane(cam, from, heading, flown, GALE.width / 2, colours.galeLane, "gale-wake")}
      {Array.from({ length: GALE_STREAKS }, (_, n) => {
        const side = (n / (GALE_STREAKS - 1) - 0.5) * GALE.width * 0.9;
        const back = Math.max(0, flown - 3.5 - (n % 2) * 1.2);
        return <Streak key={n} a={point(back, side, GALE_RISE * 0.7)} b={point(Math.max(back, flown - 0.6), side, GALE_RISE * 0.8)} thick={Math.max(2, 0.06 * k)} colour={colours.wind} opacity={0.65} />;
      })}
      <Streak a={point(tail)} b={head} thick={0.55 * k} colour={colours.galeTrail} opacity={0.8} />
      <Streak a={point(tail)} b={head} thick={0.16 * k} colour={colours.galeShaft} opacity={1} />
      <Streak a={point(flown - 0.55, -0.35)} b={head} thick={0.14 * k} colour={colours.galeHead} opacity={1} />
      <Streak a={point(flown - 0.55, 0.35)} b={head} thick={0.14 * k} colour={colours.galeHead} opacity={1} />
      <Streak a={point(tail, -0.25)} b={point(tail + 0.5)} thick={0.08 * k} colour={colours.galeHead} opacity={0.9} />
      <Streak a={point(tail, 0.25)} b={point(tail + 0.5)} thick={0.08 * k} colour={colours.galeHead} opacity={0.9} />
      <Dot at={head} size={0.5 * k} colour={colours.wind} opacity={0.7} />
    </View>
  );
};

export const RageAura = ({ cam, now, behind }: { cam: PlainsCamera; now: number; behind: boolean }) => {
  const k = cam.k;
  const centre = cam.project([0, 0.85, 0]);
  const pulse = 1 + 0.07 * Math.sin(now / 90);
  const width = 1.45 * k * pulse;
  const height = 2.05 * k * pulse;
  if (behind) {
    return (
      <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-rage-aura">
        <View style={[styles.aura, { left: centre.x - width / 2, top: centre.y - height / 2, width, height, borderRadius: width / 2 }]} />
      </View>
    );
  }
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {Array.from({ length: EMBERS }, (_, n) => {
        const t = (now / 900 + n / EMBERS) % 1;
        const angle = n * 2.4 + now / 700;
        const spot = cam.project([Math.sin(angle) * 0.45, 0.2 + t * 1.9, Math.cos(angle) * 0.2]);
        return <Dot key={n} at={spot} size={Math.max(2, 0.1 * k * (1 - t))} colour={colours.ember} opacity={1 - t} />;
      })}
    </View>
  );
};

export const VEIL_FADE = 0.38;

export const VeilSmoke = ({ cam, now }: { cam: PlainsCamera; now: number }) => {
  const k = cam.k;
  const foot = cam.project([0, 0.02, 0]);
  const width = 1.3 * k * (1 + 0.05 * Math.sin(now / 160));
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-shadow-veil">
      <View style={[styles.smoke, { left: foot.x - width / 2, top: foot.y - (width * 0.4) / 2, width, height: width * 0.4, borderRadius: width / 2 }]} />
      {Array.from({ length: 4 }, (_, n) => {
        const t = (now / 1400 + n / 4) % 1;
        const angle = n * 1.6 + now / 1100;
        const spot = cam.project([Math.sin(angle) * 0.5, 0.15 + t * 1.2, Math.cos(angle) * 0.25]);
        return <Dot key={n} at={spot} size={(0.25 + 0.25 * t) * k} colour={colours.veilSmoke} opacity={0.8 * (1 - t)} />;
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  aura: { position: "absolute", backgroundColor: colours.rage, borderWidth: 2, borderColor: colours.rageEdge },
  smoke: { position: "absolute", backgroundColor: colours.veilSmoke, borderWidth: 1, borderColor: colours.veilEdge },
});

import { StyleSheet, View } from "react-native";
import Reanimated, { useAnimatedStyle, useReducedMotion, type SharedValue } from "react-native-reanimated";
import { PIERCE_CHARGE_MS, PORTAL_STAND_MS } from "@shared/plains";
import { flatQuad } from "../Shapes";
import { plains as colours } from "../palette";
import { TILT, type PlainsCamera } from "./plainsCamera";
import { blinkOf, trailMoveMs, wakeOf } from "./trailWake";
import type { TrailSkill } from "./usePlainsRoom";
import { EDGE_ONLY } from "./fxParts";

const TRAIL_COLOURS: Record<TrailSkill, { glow: string; core: string }> = {
  dash: { glow: colours.dash, core: colours.dashCore },
  pierce: { glow: colours.pierce, core: colours.pierceCore },
  twinstab: { glow: colours.pierce, core: colours.pierceCore },
  rush: { glow: colours.stompRing, core: colours.heavyTrail },
  blink: { glow: colours.blink, core: colours.blinkCore },
  dodge: { glow: colours.dodge, core: colours.dodgeCore },
  rollshot: { glow: colours.dodge, core: colours.dodgeCore },
};

export const TRAIL_MS = 800;
const GHOSTS = 7;

type Spot = { x: number; z: number };

const lerp = (from: Spot, to: Spot, share: number) => ({ x: from.x + (to.x - from.x) * share, z: from.z + (to.z - from.z) * share });

const BlinkRings = ({ cam, from, to, age }: { cam: PlainsCamera; from: Spot; to: Spot; age: number }) => {
  const blink = blinkOf(age);
  if (!blink) return null;
  const { out, inn } = blink;
  const ring = (at: Spot, radius: number, width: number, colour: string, opacity: number, key: string) => {
    const centre = cam.project([at.x, 0.02, at.z]);
    const w = 2 * radius * cam.k;
    const h = w * TILT;
    return <View key={key} style={[styles.blinkRing, { left: centre.x - w / 2, top: centre.y - h / 2, width: w, height: h, borderRadius: w / 2, borderWidth: width, borderColor: colour, opacity }]} />;
  };
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-trail-blink">
      {ring(from, 0.72 - 0.54 * (1 - (1 - out) * (1 - out)), 3 - 1.2 * out, colours.blink, 0.9 * (1 - out), "from")}
      {ring(to, 0.22 + 0.78 * (1 - Math.pow(1 - inn, 3)), Math.max(1.5, 3.5 - 1.75 * inn), colours.blink, 0.95 * (1 - inn), "to")}
      {ring(to, 0.15 + 0.55 * Math.min(1, age / 240), 2, colours.blinkCore, 0.9 * Math.max(0, 1 - age / 240), "core")}
    </View>
  );
};

const DUST_MS = 420;
const PUFFS = [-1, 0, 1] as const;

const DustPuff = ({ cam, at, away, age, size }: { cam: PlainsCamera; at: Spot; away: Spot; age: number; size: number }) => {
  if (age < 0 || age > DUST_MS) return null;
  const u = age / DUST_MS;
  const spread = 1 - (1 - u) * (1 - u);
  const length = Math.hypot(away.x, away.z) || 1;
  const back = { x: away.x / length, z: away.z / length };
  return (
    <>
      {PUFFS.map((n) => {
        const spot = { x: at.x + (back.x * 0.18 + back.z * n * 0.28) * spread, z: at.z + (back.z * 0.18 - back.x * n * 0.28) * spread };
        const centre = cam.project([spot.x, 0.08 + 0.18 * spread, spot.z]);
        const w = (0.24 + 0.34 * spread) * size * cam.k * (n === 0 ? 1.2 : 1);
        return <View key={n} style={[styles.dust, { left: centre.x - w / 2, top: centre.y - (w * 0.7) / 2, width: w, height: w * 0.7, borderRadius: w / 2, opacity: 0.95 * (1 - u * u) }]} />;
      })}
    </>
  );
};

export const SkillTrail = ({ cam, from, to, age, skill }: { cam: PlainsCamera; from: Spot; to: Spot; age: number; skill: TrailSkill }) => {
  if (skill === "blink") return <BlinkRings cam={cam} from={from} to={to} age={age} />;
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  const dust =
    skill === "rollshot" ? (
      <>
        <DustPuff cam={cam} at={from} away={{ x: from.x - to.x, z: from.z - to.z }} age={age} size={1} />
        <DustPuff cam={cam} at={to} away={{ x: to.x - from.x, z: to.z - from.z }} age={age - trailMoveMs(skill, length) * 0.75} size={0.8} />
      </>
    ) : null;
  const wake = wakeOf(skill, length, age, GHOSTS);
  if (!wake) return dust;
  const { glow, core } = TRAIL_COLOURS[skill];
  const point = (share: number) => {
    const at = lerp(from, to, share);
    return cam.project([at.x, 0.75, at.z]);
  };
  const a = point(wake.tail);
  const b = point(wake.head);
  const span = Math.hypot(b.x - a.x, b.y - a.y);
  const thick = Math.max(3, 0.3 * cam.k);
  const size = 0.56 * cam.k;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID={`plains-trail-${skill}`}>
      {dust}
      {span > 1 ? (
        <View
          style={{
            position: "absolute",
            left: (a.x + b.x) / 2 - span / 2,
            top: (a.y + b.y) / 2 - thick / 2,
            width: span,
            height: thick,
            borderRadius: thick / 2,
            backgroundColor: glow,
            opacity: 0.5,
            transform: [{ rotate: `${Math.atan2(b.y - a.y, b.x - a.x)}rad` }],
          }}
        />
      ) : null}
      {wake.ghosts.map(({ nth, share, fade }, n) => {
        const at = point(share);
        const ghost = size * (0.7 + 0.3 * fade);
        return <View key={nth} style={[styles.ghost, { left: at.x - ghost / 2, top: at.y - ghost / 2, width: ghost, height: ghost, borderRadius: ghost / 2, backgroundColor: n === wake.ghosts.length - 1 ? core : glow, opacity: fade * 0.7 }]} />;
      })}
    </View>
  );
};

export const ChargeGlow = ({ cam, at, since, now, fullMs = PIERCE_CHARGE_MS }: { cam: PlainsCamera; at: Spot; since: number; now: number; fullMs?: number }) => {
  const share = Math.min(1, Math.max(0, (now - since) / fullMs));
  const foot = cam.project([at.x, 0, at.z]);
  const full = share >= 1;
  const width = (0.5 + 0.9 * share) * cam.k * (full ? 1 + 0.06 * Math.sin(now / 70) : 1);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID={full ? "plains-charge-full" : "plains-charge"}>
      <View style={[styles.charge, { left: foot.x - width / 2, top: foot.y - width * 0.2, width, height: width * 0.4, borderRadius: width, opacity: full ? 0.95 : 0.4 + 0.5 * share, borderWidth: full ? 3 : 2 }]} />
    </View>
  );
};

const PORTAL_TALL = 2.3;
const SPARKS = 4;

/** How far the portal's aura has risen: 0 when they step on, 1 as they travel. */
const portalShare = (since: number, now: number) => Math.min(1, Math.max(0, (now - since) / PORTAL_STAND_MS));

/**
 * Standing on a portal (Daniel, 5 Dec: "a blue aura around the person that goes higher"): a blue glow at the feet
 * and a column of light behind the body that climbs as the bar fills, with a bright ring at its top and a few
 * sparks rising inside it. Drawn from the room's portalSince, so everyone sees anyone about to travel, and it goes
 * the moment they step off. Behind the body: the ring in front is an outline, so nothing hides the HP bars or
 * numbers. With Reduce Motion there are no sparks; the column still rises with the bar, as the bar fills.
 */
export const PortalAura = ({ cam, since, now }: { cam: PlainsCamera; since: number; now: number }) => {
  const still = useReducedMotion();
  const share = portalShare(since, now);
  const k = cam.k;
  const tall = (0.35 + (PORTAL_TALL - 0.35) * share) * k;
  const wide = 1.15 * k;
  const ground = 1.25 * k;
  const foot = cam.project([0, 0, 0]);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ translateX: foot.x }, { translateY: foot.y }] }]} testID="plains-portal-aura">
      <View style={[styles.portalGround, { left: -ground / 2, top: -ground * 0.2, width: ground, height: ground * 0.4, borderRadius: ground, opacity: 0.35 + 0.45 * share }]} />
      <View style={[styles.portalColumn, { left: -wide / 2, top: -tall, width: wide, height: tall + 0.12 * k, borderTopLeftRadius: wide / 2, borderTopRightRadius: wide / 2, opacity: 0.35 + 0.4 * share }]} />
      {(still ? [] : Array.from({ length: SPARKS }, (_, n) => n)).map((n) => {
        const phase = (now / 700 + n / SPARKS) % 1;
        const size = 0.09 * k;
        return (
          <View
            key={n}
            style={[styles.spark, { left: (n % 2 === 0 ? -0.28 : 0.22) * k + (n - 1.5) * 0.04 * k - size / 2, top: -phase * tall - size / 2, width: size, height: size, borderRadius: size, opacity: (1 - phase) * 0.9 }]}
          />
        );
      })}
    </View>
  );
};

/** The ring at the top of a portal's aura, in front of the body. */
export const PortalRing = ({ cam, since, now }: { cam: PlainsCamera; since: number; now: number }) => {
  const share = portalShare(since, now);
  const k = cam.k;
  const tall = (0.35 + (PORTAL_TALL - 0.35) * share) * k;
  const wide = (1.0 + 0.15 * share) * k;
  const foot = cam.project([0, 0, 0]);
  return (
    <View pointerEvents="none" style={[styles.portalRing, { left: foot.x - wide / 2, top: foot.y - tall - wide * 0.15, width: wide, height: wide * 0.3, borderRadius: wide, opacity: 0.5 + 0.5 * share }]} testID="plains-portal-ring" />
  );
};

const AIM_SHAFT = 0.42;
const AIM_HEAD = 0.95;
const AIM_HEAD_LENGTH = 0.7;

/**
 * Pierce's aim while you charge, on the ground from under you, like a League
 * of Legends skillshot (Daniel, 4 Dec): it grows with the charge to the full
 * lunge, then stops and brightens. Only your own phone draws it.
 */
export const PierceAim = ({ cam, at, heading, since, now, fullMs = PIERCE_CHARGE_MS, length }: { cam: PlainsCamera; at: Spot; heading: number; since: number; now: number; fullMs?: number; length: number }) => {
  const share = Math.min(1, Math.max(0, (now - since) / fullMs));
  const full = share >= 1;
  const dir = { x: Math.sin(heading), z: Math.cos(heading) };
  const side = { x: dir.z, z: -dir.x };
  const ground = (along: number, across: number) => cam.project([at.x + dir.x * along + side.x * across, 0.02, at.z + dir.z * along + side.z * across]);
  const start = 0.25;
  const head = Math.min(AIM_HEAD_LENGTH, length * 0.5);
  const neck = start + length - head;
  const tip = start + length;
  const shaft = [ground(start, -AIM_SHAFT / 2), ground(neck, -AIM_SHAFT / 2), ground(neck, AIM_SHAFT / 2), ground(start, AIM_SHAFT / 2)];
  const arrow = [ground(neck, -AIM_HEAD / 2), ground(tip, 0), ground(tip, 0), ground(neck, AIM_HEAD / 2)];
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: full ? 0.7 : 0.28 + 0.22 * share }]} testID={full ? "plains-pierce-aim-full" : "plains-pierce-aim"}>
      {flatQuad(shaft, full ? colours.pierceCore : colours.pierce, "shaft")}
      {flatQuad(arrow, full ? colours.pierceCore : colours.pierce, "head")}
    </View>
  );
};

export const CooldownPie = ({ size, share, colour = colours.cooldown }: { size: number; share: SharedValue<number>; colour?: string }) => {
  const half = size / 2;
  const disc = { width: half, height: size, backgroundColor: colour };
  const first = useAnimatedStyle(() => ({ transform: [{ rotate: `${Math.min(360 * Math.min(1, Math.max(0, share.value)), 180)}deg` }] }));
  const second = useAnimatedStyle(() => ({ transform: [{ rotate: `${Math.max(0, 360 * Math.min(1, Math.max(0, share.value)) - 180)}deg` }] }));
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.pie, { borderRadius: half }]} testID="plains-skill-cooldown">
      <View style={{ position: "absolute", left: half, top: 0, width: half, height: size, overflow: "hidden" }}>
        <Reanimated.View style={[{ position: "absolute", left: -half, top: 0, width: size, height: size }, first]}>
          <View style={[disc, { borderTopLeftRadius: half, borderBottomLeftRadius: half }]} />
        </Reanimated.View>
      </View>
      <View style={{ position: "absolute", left: 0, top: 0, width: half, height: size, overflow: "hidden" }}>
        <Reanimated.View style={[{ position: "absolute", left: 0, top: 0, width: size, height: size }, second]}>
          <View style={[disc, { marginLeft: half, borderTopRightRadius: half, borderBottomRightRadius: half }]} />
        </Reanimated.View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  ghost: { position: "absolute" },
  blinkRing: { ...EDGE_ONLY, position: "absolute" },
  dust: { position: "absolute", backgroundColor: colours.dust },
  portalGround: { ...EDGE_ONLY, position: "absolute", backgroundColor: colours.portalGlow, borderWidth: 2, borderColor: colours.portal },
  portalColumn: { position: "absolute", backgroundColor: colours.portalGlow },
  portalRing: { ...EDGE_ONLY, position: "absolute", borderWidth: 2.5, borderColor: colours.portalCore },
  spark: { position: "absolute", backgroundColor: colours.portalCore },
  charge: { ...EDGE_ONLY, position: "absolute", borderColor: colours.charge, backgroundColor: colours.burstGlow },
  pie: { overflow: "hidden", alignItems: "center", justifyContent: "center" },
});

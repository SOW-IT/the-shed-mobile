import { StyleSheet, View } from "react-native";
import { plains as colours } from "../palette";
import { WAR_CRY_MS, ZONE_FADE_MS } from "./fieldEffects";
import { EDGE_ONLY, GroundRing, Streak } from "./fxParts";
import type { PlainsCamera } from "./plainsCamera";

type Spot = { x: number; z: number };
type Zone = { cam: PlainsCamera; at: Spot; size: number; lasts: number; age: number };

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const easeOut2 = (t: number) => 1 - (1 - t) * (1 - t);

const Disc = ({ at, size, colour, opacity, squash = 1 }: { at: { x: number; y: number }; size: number; colour: string; opacity: number; squash?: number }) =>
  size <= 0 || opacity <= 0 ? null : (
    <View style={{ position: "absolute", left: at.x - size / 2, top: at.y - size / 2, width: size, height: size, borderRadius: size / 2, backgroundColor: colour, opacity, transform: [{ scaleY: squash }] }} />
  );

/** When Crushing Blow lands, from the release (its row's `hitsAtMs`). */
const CRUSH_HIT_MS = 250;
/** How far in front of the Warrior the blow is drawn landing. */
const CRUSH_AHEAD = 1.5;
const CRACKS = [-1.2, -0.55, 0.1, 0.7, 1.35, 2.6].map((turn, n) => ({ turn, length: 0.55 + 0.35 * ((n * 7) % 4) / 3 }));

/** Crushing Blow: the sword comes down overhead and lands in front, cracking the ground under a flash and a shockwave. */
export const CrushingBlowFx = ({ cam, at, heading, size, lasts, age }: Zone & { heading: number }) => {
  const reach = Math.min(size, CRUSH_AHEAD);
  const impact = { x: at.x + Math.sin(heading) * reach, z: at.z + Math.cos(heading) * reach };
  const after = age - CRUSH_HIT_MS;
  const fade = clamp01((lasts - age) / ZONE_FADE_MS);
  if (after < 0) {
    // The sword's path, from high over the Warrior's head down to where it will land.
    const u = clamp01(age / CRUSH_HIT_MS);
    const top = cam.project([at.x, 2.4, at.z]);
    const low = cam.project([at.x + (impact.x - at.x) * u, 2.4 - 2.3 * easeOut2(u), at.z + (impact.z - at.z) * u]);
    return (
      <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-zone-crushingblow">
        <Streak a={top} b={low} thick={Math.max(5, 0.24 * cam.k)} colour={colours.shockEdge} opacity={0.35 * u} />
        <Streak a={top} b={low} thick={Math.max(3, 0.14 * cam.k)} colour={colours.cleaveEdge} opacity={0.75 * u} />
      </View>
    );
  }
  const u = clamp01(after / 400);
  const centre = cam.project([impact.x, 0.02, impact.z]);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: fade }]} testID="plains-zone-crushingblow">
      <GroundRing cam={cam} at={impact} radius={0.3 + 1.1 * easeOut2(u)} fill={colours.cleaveFill} edge={colours.shockEdge} opacity={0.9 * (1 - u)} width={4 * (1 - 0.5 * u)} />
      {CRACKS.map(({ turn, length }) => {
        const angle = heading + turn;
        const grown = length * clamp01(after / 90);
        const bend = { x: impact.x + Math.sin(angle + 0.25) * grown * 0.5, z: impact.z + Math.cos(angle + 0.25) * grown * 0.5 };
        const tip = { x: impact.x + Math.sin(angle) * grown, z: impact.z + Math.cos(angle) * grown };
        const a = cam.project([impact.x, 0.02, impact.z]);
        const b = cam.project([bend.x, 0.02, bend.z]);
        const c = cam.project([tip.x, 0.02, tip.z]);
        return (
          <View key={turn}>
            <Streak a={a} b={b} thick={Math.max(3, 0.1 * cam.k)} colour={colours.crushCrack} opacity={0.95} />
            <Streak a={b} b={c} thick={Math.max(2, 0.06 * cam.k)} colour={colours.crushCrack} opacity={0.85} />
          </View>
        );
      })}
      <Disc at={centre} size={(0.9 + 0.6 * u) * cam.k} colour={colours.cleaveEdge} opacity={0.6 * (1 - u)} squash={0.55} />
      <Disc at={centre} size={(0.55 + 0.3 * u) * cam.k} colour={colours.crushFlash} opacity={0.95 * (1 - u) * (1 - u)} squash={0.55} />
    </View>
  );
};

/** When Whirlwind's swing lands, from the release. */
const WHIRL_HIT_MS = 200;
const WHIRL_SWEEP_MS = 350;
const WHIRL_SEGMENTS = 36;
// Each piece of the sweep runs a little into the next, so the arc reads as one stroke, not a string of beads.
const WHIRL_OVERLAP = 0.6;
/** The sweep's three strokes, back to front: its shadow, its glow and the steel's edge. */
const WHIRL_LAYERS = [
  { colour: colours.bladeShadow, opacity: 0.55, thick: 0.3, least: 5 },
  { colour: colours.bladeGlow, opacity: 0.7, thick: 0.2, least: 3 },
  { colour: colours.bladeArc, opacity: 0.95, thick: 0.08, least: 1.5 },
];

/** Whirlwind: one broad steel sweep all the way round the Warrior, out to `size`, the ground ring flashing as it lands. */
export const WhirlwindFx = ({ cam, at, size, lasts, age }: Zone) => {
  const fade = clamp01((lasts - age) / ZONE_FADE_MS);
  const sweep = clamp01(age / WHIRL_SWEEP_MS);
  const head = sweep * 2 * Math.PI;
  const flash = age >= WHIRL_HIT_MS ? Math.exp(-(age - WHIRL_HIT_MS) / 120) : 0;
  const reach = size * 0.92;
  const gone = 1 - clamp01((age - WHIRL_SWEEP_MS) / 200);
  // The tail trails most of a turn behind the sword's tip, thinning toward its end.
  const pieces = Array.from({ length: WHIRL_SEGMENTS }, (_, n) => {
    const t1 = (n + 1) / WHIRL_SEGMENTS;
    const a0 = head - (1 - n / WHIRL_SEGMENTS) * 1.6 * Math.PI;
    const a1 = head - (1 - t1) * 1.6 * Math.PI + (WHIRL_OVERLAP * 1.6 * Math.PI) / WHIRL_SEGMENTS;
    if (a1 < 0) return null;
    const a = cam.project([at.x + Math.sin(Math.max(0, a0)) * reach, 0.7, at.z + Math.cos(Math.max(0, a0)) * reach]);
    const b = cam.project([at.x + Math.sin(a1) * reach, 0.7, at.z + Math.cos(a1) * reach]);
    return { id: n, a, b, tail: 0.15 + 0.85 * t1 };
  }).filter((piece) => piece !== null);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: fade }]} testID="plains-zone-whirlwind">
      <GroundRing cam={cam} at={at} radius={size} fill={colours.bladeGlow} edge={colours.bladeShadow} opacity={0.35 + 0.5 * flash} width={2 + 2.5 * flash} />
      {age >= WHIRL_HIT_MS ? <GroundRing cam={cam} at={at} radius={size * (0.6 + 0.5 * easeOut2(clamp01((age - WHIRL_HIT_MS) / 300)))} fill="transparent" edge={colours.dust} opacity={0.7 * (1 - clamp01((age - WHIRL_HIT_MS) / 300))} width={3} /> : null}
      {WHIRL_LAYERS.map((layer) => (
        // Each layer fades as one, so where its pieces overlap they don't darken into beads.
        <View key={layer.colour} style={[StyleSheet.absoluteFill, { opacity: layer.opacity * gone }]}>
          {pieces.map((piece) => (
            <Streak key={piece.id} a={piece.a} b={piece.b} thick={Math.max(layer.least, layer.thick * cam.k * piece.tail)} colour={layer.colour} opacity={1} />
          ))}
        </View>
      ))}
    </View>
  );
};

/** Whirlwind's hold: the circle it will sweep, growing with the hold, as Cleave's wedge does. */
export const WhirlCharge = ({ cam, at, reach }: { cam: PlainsCamera; at: Spot; reach: number }) => (
  <GroundRing cam={cam} at={at} radius={reach} fill={colours.cleaveFill} edge={colours.cleaveEdge} opacity={0.8} testID="plains-whirlwind-area" />
);

const CRY_RINGS = [0, 150, 300];
const CRY_RING_MS = 500;
const CRY_LINES = 8;

/** War Cry: a shout from the Warrior's head, three rings rolling out over the ground to `size`, everyone in them guarded. */
export const WarCryFx = ({ cam, at, size, age, testID = "plains-zone-warcry" }: { cam: PlainsCamera; at: Spot; size: number; age: number; testID?: string }) => {
  if (age < 0 || age > WAR_CRY_MS) return null;
  const mouth = cam.project([at.x, 1.45, at.z]);
  const shout = clamp01(age / 300);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID={testID}>
      {CRY_RINGS.map((start) => {
        const u = clamp01((age - start) / CRY_RING_MS);
        if (age < start || u >= 1) return null;
        const radius = Math.max(0.1, size * easeOut2(u));
        return (
          <View key={start}>
            <GroundRing cam={cam} at={at} radius={radius} fill="transparent" edge={colours.warCryShade} opacity={0.7 * (1 - u)} width={6} />
            <GroundRing cam={cam} at={at} radius={radius} fill="transparent" edge={colours.warCry} opacity={0.95 * (1 - u)} width={3} />
          </View>
        );
      })}
      {shout < 1
        ? Array.from({ length: CRY_LINES }, (_, n) => {
            const angle = (n / CRY_LINES) * 2 * Math.PI;
            const near = (0.3 + 0.5 * shout) * cam.k;
            const far = (0.55 + 0.8 * shout) * cam.k;
            const a = { x: mouth.x + Math.cos(angle) * near, y: mouth.y + Math.sin(angle) * near * 0.8 };
            const b = { x: mouth.x + Math.cos(angle) * far, y: mouth.y + Math.sin(angle) * far * 0.8 };
            return <Streak key={n} a={a} b={b} thick={Math.max(2, 0.07 * cam.k)} colour={colours.warCry} opacity={0.9 * (1 - shout)} />;
          })
        : null}
    </View>
  );
};

/** Fortress on a fighter: a heavier shell than Iron Wall's, gold-edged, over a ring at the feet that says nothing moves them. */
export const FortressGlow = ({ cam, at, now }: { cam: PlainsCamera; at: Spot; now: number }) => {
  const centre = cam.project([at.x, 0.8, at.z]);
  const pulse = 0.5 + 0.5 * Math.sin(now / 200);
  const width = 1.4 * cam.k * (1 + 0.03 * pulse);
  const height = 2.05 * cam.k;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-fortress">
      <GroundRing cam={cam} at={at} radius={0.7} fill={colours.fortressRoot} edge={colours.fortressEdge} opacity={0.65 + 0.25 * pulse} width={3} />
      <View style={[styles.shell, { left: centre.x - width / 2, top: centre.y - height / 2, width, height, borderRadius: width / 2 }]} />
    </View>
  );
};

const STARS = 3;
const STAR_TURN_MS = 1000;
const STAR_FADE_MS = 300;
/** How far from the middle of its head the stars circle, in units. */
const STAR_ORBIT = 0.42;

/** A stunned monster: three stars circling over its head, fading out as the stun runs out. */
export const DazedStars = ({ cam, at, left, now, height }: { cam: PlainsCamera; at: Spot; left: number; now: number; height: number }) => {
  const fade = clamp01(left / STAR_FADE_MS);
  const size = Math.max(12, 0.36 * cam.k);
  const centre = cam.project([at.x, height, at.z]);
  const ring = cam.project([at.x + STAR_ORBIT, height, at.z]);
  const ringTop = cam.project([at.x, height, at.z + STAR_ORBIT]);
  const rx = Math.abs(ring.x - centre.x);
  const ry = Math.max(2, Math.abs(ringTop.y - centre.y));
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-dazed">
      <View style={[styles.orbit, { left: centre.x - rx, top: centre.y - ry, width: rx * 2, height: ry * 2, borderRadius: rx, opacity: 0.55 * fade }]} />
      {Array.from({ length: STARS }, (_, n) => {
        const angle = (now / STAR_TURN_MS) * 2 * Math.PI + (n * 2 * Math.PI) / STARS;
        const spot = cam.project([at.x + Math.sin(angle) * STAR_ORBIT, height, at.z + Math.cos(angle) * STAR_ORBIT]);
        // The stars behind its head are smaller and dimmer.
        const near = 0.75 + 0.25 * Math.cos(angle);
        const s = size * near;
        return (
          <View key={n} style={{ position: "absolute", left: spot.x - s / 2, top: spot.y - s / 2, width: s, height: s, opacity: fade * (0.6 + 0.4 * near), transform: [{ rotate: `${(now / 4) % 360}deg` }] }}>
            <View style={[styles.rayEdge, { width: s, height: s / 3, top: s / 3, borderRadius: s / 6 }]} />
            <View style={[styles.rayEdge, { width: s / 3, height: s, left: s / 3, borderRadius: s / 6 }]} />
            <View style={[styles.ray, { left: 1.5, width: s - 3, height: s / 3 - 3, top: s / 3 + 1.5, borderRadius: s / 6 }]} />
            <View style={[styles.ray, { top: 1.5, width: s / 3 - 3, height: s - 3, left: s / 3 + 1.5, borderRadius: s / 6 }]} />
            <View style={[styles.core, { left: s * 0.32, top: s * 0.32, width: s * 0.36, height: s * 0.36, borderRadius: s * 0.18 }]} />
          </View>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  shell: { ...EDGE_ONLY, position: "absolute", borderWidth: 3, borderColor: colours.fortressEdge, backgroundColor: colours.fortressGlow },
  ray: { position: "absolute", backgroundColor: colours.dazeStar },
  rayEdge: { position: "absolute", backgroundColor: colours.dazeEdge },
  orbit: { ...EDGE_ONLY, position: "absolute", borderWidth: 1.5, borderColor: colours.dazeStar },
  core: { position: "absolute", backgroundColor: colours.dazeCore },
});

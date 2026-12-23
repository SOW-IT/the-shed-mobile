import { StyleSheet, View } from "react-native";
import { plains as colours } from "../palette";
import { STAR_BURST_MS, ZONE_FADE_MS } from "./fieldEffects";
import { Disc, GroundRing, Streak } from "./fxParts";
import { TILT, type PlainsCamera } from "./plainsCamera";

type Spot = { x: number; z: number };
type Zone = { cam: PlainsCamera; at: Spot; size: number; lasts: number; age: number };

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const easeOut2 = (t: number) => 1 - (1 - t) * (1 - t);
const easeOut3 = (t: number) => 1 - (1 - t) * (1 - t) * (1 - t);
const wrap = (n: number) => ((n % 1) + 1) % 1;

const STORM_FIRST_MS = 300;
const STORM_EVERY_MS = 400;
const STORM_FALL_MS = 320;
/** How far the wind leans each arrow off straight down, in units over its fall. */
const STORM_LEAN = 0.55;
const STORM_HIGH = 3.2;
const STORM_ARROW = 0.62;
/** Where each arrow of the storm lands, as a share of the circle (golden-angle spiral), and when in the loop. */
const STORM_DROPS = Array.from({ length: 16 }, (_, n) => ({ angle: n * 2.39996, far: Math.sqrt((n + 0.5) / 16), phase: (n * 0.381966) % 1 }));
const STORM_GUSTS = [0, 0.5];

/**
 * Arrow Storm: Arrow Rain's circle, wider and darker, under a slanting downpour of arrows. Each volley (every
 * 400 ms) flashes its edge, and every arrow leaves a small splash of dust where it lands.
 */
export const ArrowStormFx = ({ cam, at, size, lasts, age }: Zone) => {
  const fade = clamp01(age / 140) * clamp01((lasts + ZONE_FADE_MS - age) / ZONE_FADE_MS);
  const raining = age < lasts;
  const beat = wrap((age - STORM_FIRST_MS) / STORM_EVERY_MS);
  const pulse = raining && age >= STORM_FIRST_MS - 40 ? Math.exp(-beat * 4) : 0;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: fade }]} testID="plains-zone-arrowstorm">
      <GroundRing cam={cam} at={at} radius={size} fill={colours.stormFill} edge={colours.stormEdge} opacity={0.9} width={2 + 1.4 * pulse} />
      <GroundRing cam={cam} at={at} radius={size * 0.62} fill={colours.stormShade} edge="transparent" opacity={0.55 + 0.25 * pulse} width={0} />
      {STORM_GUSTS.map((phase) => {
        const out = wrap(age / (STORM_EVERY_MS * 2) + phase);
        return <GroundRing key={phase} cam={cam} at={at} radius={Math.max(0.1, size * (0.2 + 0.8 * out))} fill="transparent" edge={colours.stormEdge} opacity={raining ? 0.55 * Math.sin(Math.PI * out) : 0} width={1.4} />;
      })}
      {raining
        ? STORM_DROPS.map(({ angle, far, phase }) => {
            const fall = wrap(age / STORM_FALL_MS + phase);
            const land = { x: at.x + Math.sin(angle) * size * far, z: at.z + Math.cos(angle) * size * far };
            const high = STORM_HIGH * (1 - fall);
            const head = cam.project([land.x + STORM_LEAN * (1 - fall), high, land.z]);
            const tail = cam.project([land.x + STORM_LEAN * (1 - fall) + (STORM_LEAN * STORM_ARROW) / STORM_HIGH, high + STORM_ARROW, land.z]);
            const foot = cam.project([land.x, 0.02, land.z]);
            // The last tenth of the fall is the arrow in the ground: a puff of dust spreads from where it struck.
            const struck = clamp01((fall - 0.86) / 0.14);
            const puff = 0.34 * cam.k * (0.4 + 0.6 * struck);
            return (
              <View key={angle}>
                {struck > 0 ? <Disc at={foot} size={puff} colour={colours.dust} opacity={0.6 * (1 - struck)} squash={TILT} /> : null}
                <Streak a={tail} b={head} thick={Math.max(2.5, 0.09 * cam.k)} colour={colours.arrowGlow} opacity={0.4} />
                <Streak a={tail} b={head} thick={Math.max(1.5, 0.045 * cam.k)} colour={colours.arrowShaft} opacity={0.95} />
              </View>
            );
          })
        : null}
    </View>
  );
};

const STAR_HIGH = 7;
const STAR_LEAN = 1.1;
const STAR_LENGTH = 1.5;
const STAR_TRAIL = [0.3, 0.6, 0.95, 1.35];
const STAR_SPARKS = [0.3, 1.1, 1.85, 2.6, 3.45, 4.2, 4.95, 5.75].map((angle, n) => ({ angle, far: 0.7 + 0.3 * ((n * 5) % 3) / 2, high: 0.5 + 0.45 * ((n * 3) % 3) / 2 }));
const STAR_TICKS = [0, 1, 2, 3];

/**
 * Falling Star: a gold mark on the ground that everyone sees from the moment the Archer lets go, closing in as the
 * arrow comes down (`lasts`, the time until it lands), then the arrow's strike: a flash, a ring as wide as the hit,
 * sparks thrown out and the shaft left standing in the ground for a moment.
 */
/** `meteor`: the Mage's Meteor Orb (and each of Meteor Shower's): the same fall, burning orange. */
/** `bare`: with a fall and a landing of its own under it (grand.ts), it goes without the arrow and the pale discs that would lie over those. */
export const FallingStarFx = ({ cam, at, size, lasts, age, meteor = false, bare = false }: Zone & { meteor?: boolean; bare?: boolean }) => {
  const glow = meteor ? colours.meteorGlow : colours.starGlow;
  const foot = cam.project([at.x, 0.02, at.z]);
  if (age < lasts) {
    const due = clamp01(age / Math.max(1, lasts));
    const shown = clamp01(age / 120);
    // It falls faster the lower it gets: most of the way is covered in the last third.
    const fallen = due * due * due;
    const high = STAR_HIGH * (1 - fallen);
    const lean = STAR_LEAN * (1 - fallen);
    const head = cam.project([at.x + lean, high, at.z]);
    const tailOf = (back: number) => cam.project([at.x + lean + (STAR_LEAN * back) / STAR_HIGH, high + back, at.z]);
    const blink = 0.75 + 0.25 * Math.sin(age / 45);
    const ball = 0.34 * cam.k;
    return (
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: shown }]} testID={meteor ? "plains-zone-meteor" : "plains-zone-fallingstar"}>
        <GroundRing cam={cam} at={at} radius={size} fill={colours.starFill} edge={colours.starMark} opacity={0.55 + 0.4 * due} width={2.5} />
        <GroundRing cam={cam} at={at} radius={Math.max(0.12, size * (1 - 0.82 * easeOut2(due)))} fill="transparent" edge={colours.starCore} opacity={blink} width={2} />
        {STAR_TICKS.map((n) => {
          const angle = (n * Math.PI) / 2 + age / 600;
          const a = cam.project([at.x + Math.sin(angle) * size * 0.82, 0.02, at.z + Math.cos(angle) * size * 0.82]);
          const b = cam.project([at.x + Math.sin(angle) * size * 1.12, 0.02, at.z + Math.cos(angle) * size * 1.12]);
          return <Streak key={n} a={a} b={b} thick={Math.max(2, 0.06 * cam.k)} colour={colours.starMark} opacity={0.95} />;
        })}
        <Disc at={foot} size={ball * (0.5 + 2.2 * fallen)} colour={colours.rainShade} opacity={0.2 + 0.5 * fallen} squash={TILT} />
        {bare ? null : (
          <>
            {STAR_TRAIL.map((back, n) => (
              <Disc key={back} at={tailOf(back)} size={ball * (0.8 - 0.14 * n)} colour={glow} opacity={(0.5 - 0.1 * n) * due} />
            ))}
            <Streak a={tailOf(STAR_LENGTH)} b={head} thick={Math.max(5, 0.2 * cam.k)} colour={glow} opacity={0.55} />
            <Streak a={tailOf(STAR_LENGTH)} b={head} thick={Math.max(2.5, 0.08 * cam.k)} colour={colours.arrowShaft} opacity={1} />
            <Disc at={head} size={ball * 1.5} colour={glow} opacity={0.5} />
            <Disc at={head} size={ball * 0.7} colour={colours.starCore} opacity={1} />
          </>
        )}
      </View>
    );
  }
  const u = clamp01((age - lasts) / STAR_BURST_MS);
  const out = easeOut3(u);
  const flash = Math.max(0, 1 - u * 3);
  const ring = 2 * size * cam.k * (0.25 + 0.75 * out);
  const stuck = cam.project([at.x + STAR_LEAN * 0.12, 0.9, at.z]);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-fallingstar-burst">
      {bare ? null : <Disc at={foot} size={ring} colour={colours.starFill} opacity={1 - u} squash={TILT} />}
      <GroundRing cam={cam} at={at} radius={size * (0.25 + 0.75 * out)} fill="transparent" edge={colours.starMark} opacity={0.95 * (1 - u * u)} width={3.5 * (1 - 0.5 * u)} />
      <GroundRing cam={cam} at={at} radius={size * 0.6 * out} fill="transparent" edge={colours.starCore} opacity={0.8 * (1 - u)} width={2} />
      {bare ? null : <Disc at={foot} size={size * cam.k * (0.7 + 0.7 * out)} colour={colours.dust} opacity={0.55 * (1 - u)} squash={TILT} />}
      {STAR_SPARKS.map(({ angle, far, high }) => {
        const reach = size * far * easeOut2(u);
        const lift = high * 4 * u * (1 - u);
        const a = cam.project([at.x + Math.sin(angle) * reach * 0.6, lift * 0.7, at.z + Math.cos(angle) * reach * 0.6]);
        const b = cam.project([at.x + Math.sin(angle) * reach, lift, at.z + Math.cos(angle) * reach]);
        return <Streak key={angle} a={a} b={b} thick={Math.max(2, 0.07 * cam.k * (1 - 0.6 * u))} colour={u < 0.5 ? colours.starCore : colours.starGlow} opacity={1 - u} />;
      })}
      {bare ? null : (
        <>
          <Streak a={stuck} b={foot} thick={Math.max(5, 0.18 * cam.k)} colour={glow} opacity={0.5 * (1 - u)} />
          <Streak a={stuck} b={foot} thick={Math.max(2.5, 0.08 * cam.k)} colour={colours.arrowShaft} opacity={1 - u * u} />
        </>
      )}
      <Disc at={foot} size={size * cam.k * (bare ? 0.5 : 0.6 + 1.3 * out)} colour={glow} opacity={0.75 * flash} squash={TILT} />
      <Disc at={foot} size={size * cam.k * (0.35 + 0.7 * out)} colour={colours.starCore} opacity={flash} squash={TILT} />
    </View>
  );
};

/** The mark a held Falling Star is aimed at, on the Archer's own screen: where the arrow will land, and how wide. */
export const StarAim = ({ cam, at, radius, now }: { cam: PlainsCamera; at: Spot; radius: number; now: number }) => {
  const beat = 0.5 + 0.5 * Math.sin(now / 140);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-star-aim">
      <GroundRing cam={cam} at={at} radius={radius + 2 / cam.k} fill="transparent" edge={colours.rainShade} opacity={0.7} width={5} />
      <GroundRing cam={cam} at={at} radius={radius} fill={colours.starFill} edge={colours.starMark} opacity={0.95} width={2.5} />
      <GroundRing cam={cam} at={at} radius={radius * (0.3 + 0.12 * beat)} fill="transparent" edge={colours.starCore} opacity={0.9} width={2} />
      {STAR_TICKS.map((n) => {
        const angle = (n * Math.PI) / 2;
        const a = cam.project([at.x + Math.sin(angle) * radius * 0.82, 0.02, at.z + Math.cos(angle) * radius * 0.82]);
        const b = cam.project([at.x + Math.sin(angle) * radius * 1.12, 0.02, at.z + Math.cos(angle) * radius * 1.12]);
        return <Streak key={n} a={a} b={b} thick={Math.max(2, 0.06 * cam.k)} colour={colours.starMark} opacity={0.95} />;
      })}
    </View>
  );
};

const PIN_IN_MS = 140;
const PIN_OUT_MS = 300;
const PIN_SHAFT = 0.95;

/**
 * A Pinning Shot's pin, drawn at a pinned monster's feet (`at`) for as long as it holds (`left` ms to go, `age`
 * since it was pinned): the arrow standing in the ground through it, and a tight ring it can't leave.
 */
export const PinMark = ({ cam, at, left, age }: { cam: PlainsCamera; at: Spot; left: number; age: number }) => {
  const shown = clamp01(age / PIN_IN_MS) * clamp01(left / PIN_OUT_MS);
  // The shaft quivers as it lands and settles within a third of a second.
  const quiver = 0.09 * Math.exp(-age / 110) * Math.sin(age / 22);
  const tip = cam.project([at.x, 0.03, at.z + 0.12]);
  const nock = cam.project([at.x + 0.32 + quiver, PIN_SHAFT, at.z + 0.12]);
  const along = (share: number) => ({ x: tip.x + (nock.x - tip.x) * share, y: tip.y + (nock.y - tip.y) * share });
  const feather = Math.max(4, 0.16 * cam.k);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: shown }]} testID="plains-pin">
      <GroundRing cam={cam} at={at} radius={0.5 + 0.04 * Math.sin(age / 160)} fill={colours.pinFill} edge={colours.pinEdge} opacity={0.95} width={2} />
      <Streak a={tip} b={nock} thick={Math.max(4, 0.13 * cam.k)} colour={colours.arrowGlow} opacity={0.55} />
      <Streak a={tip} b={nock} thick={Math.max(2, 0.055 * cam.k)} colour={colours.arrowShaft} opacity={1} />
      <Streak a={along(0.78)} b={{ x: along(1).x - feather * 0.5, y: along(1).y - feather * 0.2 }} thick={Math.max(2, 0.05 * cam.k)} colour={colours.pinEdge} opacity={1} />
      <Streak a={along(0.78)} b={{ x: along(1).x + feather * 0.5, y: along(1).y + feather * 0.1 }} thick={Math.max(2, 0.05 * cam.k)} colour={colours.pinEdge} opacity={1} />
    </View>
  );
};

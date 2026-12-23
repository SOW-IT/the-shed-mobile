import { StyleSheet, Text, View } from "react-native";
import { headingFromTo, JOB_SKILL_TABLE, starfall, starfallMarks } from "../../../shared/plainsJobs";
import { plains as colours } from "../palette";
import { FallingStarFx, StarAim } from "./ArcherFx";
import { isGrand } from "./grand";
import { ZONE_FADE_MS } from "./fieldEffects";
import { EDGE_ONLY, GroundRing, Streak } from "./fxParts";
import { TILT, type PlainsCamera } from "./plainsCamera";

// The Archer's layer 3 (docs/plains/plans/skills-layer3.md, section 3, "On screen"): each is its upgrade's effect with
// what is new on top, so an older phone, told the upgrade's name, still draws the right family.

type Spot = { x: number; z: number };

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const wrap = (n: number) => ((n % 1) + 1) % 1;

/** Storm Wall's depth, in units: its row's `radius` is half of it. */
const WALL_DEPTH = 2 * JOB_SKILL_TABLE.stormwall.radius[0];
const WALL_FIRST_MS = 300;
const WALL_EVERY_MS = 400;
const WALL_FALL_MS = 300;
const WALL_HIGH = 3;
const WALL_ARROW = 0.6;
/** Where the arrows of each volley land along the wall (share of its length, -0.5 to 0.5) and across it, and when in the loop. */
const WALL_DROPS = Array.from({ length: 12 }, (_, n) => ({ along: (n + 0.5) / 12 - 0.5, across: (((n * 7) % 5) / 4 - 0.5) * 0.8, phase: (n * 0.381966) % 1 }));
/** The lane's fill, as parallel streaks across its depth. */
const WALL_BANDS = [-0.375, -0.125, 0.125, 0.375];

/** A point on a wall `length` long across `heading` (the way from the Archer to `at`): `along` its length, `across` its depth. */
const onWall = (at: Spot, heading: number, along: number, across: number): Spot => ({
  x: at.x + Math.cos(heading) * along + Math.sin(heading) * across,
  z: at.z - Math.sin(heading) * along + Math.cos(heading) * across,
});

/** The lane itself: its outline and a light fill, square to `heading`. */
const Lane = ({ cam, at, heading, length, opacity, edge }: { cam: PlainsCamera; at: Spot; heading: number; length: number; opacity: number; edge: number }) => {
  const corner = (along: number, across: number) => cam.project([onWall(at, heading, along * length, across * WALL_DEPTH).x, 0.02, onWall(at, heading, along * length, across * WALL_DEPTH).z]);
  const band = Math.max(2, (WALL_DEPTH / WALL_BANDS.length) * cam.k * TILT);
  return (
    <>
      {WALL_BANDS.map((across) => (
        <Streak key={across} a={corner(-0.5, across)} b={corner(0.5, across)} thick={band} colour={colours.wallFill} opacity={opacity} />
      ))}
      <Streak a={corner(-0.5, -0.5)} b={corner(0.5, -0.5)} thick={edge} colour={colours.stormEdge} opacity={opacity} />
      <Streak a={corner(-0.5, 0.5)} b={corner(0.5, 0.5)} thick={edge} colour={colours.stormEdge} opacity={opacity} />
      <Streak a={corner(-0.5, -0.5)} b={corner(-0.5, 0.5)} thick={edge} colour={colours.stormEdge} opacity={opacity} />
      <Streak a={corner(0.5, -0.5)} b={corner(0.5, 0.5)} thick={edge} colour={colours.stormEdge} opacity={opacity} />
    </>
  );
};

/**
 * Storm Wall: Arrow Storm's colours on a lane `size` long across the aim (`heading`, the way from the Archer to its
 * middle), arrows falling all along it; its edges flash with each volley.
 */
export const StormWallFx = ({ cam, at, heading, size, lasts, age }: { cam: PlainsCamera; at: Spot; heading: number; size: number; lasts: number; age: number }) => {
  const fade = clamp01(age / 140) * clamp01((lasts + ZONE_FADE_MS - age) / ZONE_FADE_MS);
  const raining = age < lasts;
  const beat = wrap((age - WALL_FIRST_MS) / WALL_EVERY_MS);
  const pulse = raining && age >= WALL_FIRST_MS - 40 ? Math.exp(-beat * 4) : 0;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: fade }]} testID="plains-zone-stormwall">
      <Lane cam={cam} at={at} heading={heading} length={size} opacity={0.9} edge={2 + 1.4 * pulse} />
      {raining
        ? WALL_DROPS.map(({ along, across, phase }) => {
            const fall = wrap(age / WALL_FALL_MS + phase);
            const land = onWall(at, heading, along * size, across * WALL_DEPTH);
            const high = WALL_HIGH * (1 - fall);
            const head = cam.project([land.x, high, land.z]);
            const tail = cam.project([land.x, high + WALL_ARROW, land.z]);
            return (
              <View key={along}>
                <Streak a={tail} b={head} thick={Math.max(2.5, 0.09 * cam.k)} colour={colours.arrowGlow} opacity={0.4} />
                <Streak a={tail} b={head} thick={Math.max(1.5, 0.045 * cam.k)} colour={colours.arrowShaft} opacity={0.95} />
              </View>
            );
          })
        : null}
    </View>
  );
};

/**
 * A held Storm Wall's aim, on the Archer's own screen: the lane it will rain on, square to the way from them to it, or
 * to the way they face when it is on their own feet, as the room falls back (Fable on #1017).
 */
export const StormWallAim = ({ cam, from, at, length, now }: { cam: PlainsCamera; from: Spot & { heading: number }; at: Spot; length: number; now: number }) => {
  const beat = 0.5 + 0.5 * Math.sin(now / 140);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-wall-aim">
      <Lane cam={cam} at={at} heading={headingFromTo(from, at, from.heading)} length={length} opacity={0.7 + 0.25 * beat} edge={2.5} />
    </View>
  );
};

/** A mark's number, on the ground in its middle. */
const Numbered = ({ cam, at, n, opacity }: { cam: PlainsCamera; at: Spot; n: number; opacity: number }) => {
  const foot = cam.project([at.x, 0.02, at.z]);
  const size = Math.max(11, 0.36 * cam.k);
  return (
    <Text style={[styles.number, { left: foot.x - size, top: foot.y - size * 0.62, width: size * 2, fontSize: size, opacity }]} testID="plains-star-number">
      {n}
    </Text>
  );
};

/**
 * Starfall: three Falling Stars on three marks along the aim (`starfallMarks`), the first nearest the Archer, each
 * numbered and landing `gapMs` after the one before; `lasts` is when the last lands.
 */
export const StarfallFx = ({ cam, at, heading, size, lasts, age, skill = "starfall" }: { cam: PlainsCamera; at: Spot; heading: number; size: number; lasts: number; age: number; skill?: "starfall" | "meteorshower" }) => {
  const row = JOB_SKILL_TABLE[skill];
  const marks = starfallMarks(at, heading, row.pulses, starfall(1, skill).step);
  // Each lands `gapMs` after the one before; the last at `lasts`.
  const landsAt = (n: number) => lasts - (marks.length - 1 - n) * row.gapMs;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID={`plains-zone-${skill}`}>
      {marks.map((mark, n) => (
        <View key={`${mark.x},${mark.z}`} style={StyleSheet.absoluteFill}>
          <FallingStarFx cam={cam} at={mark} size={size} lasts={landsAt(n)} age={age} meteor={skill === "meteorshower"} bare={isGrand(skill)} />
          <Numbered cam={cam} at={mark} n={n + 1} opacity={clamp01(age / 120) * clamp01((landsAt(n) - age) / 120 + 1)} />
        </View>
      ))}
    </View>
  );
};

/** A held Starfall's aim, on the Archer's own screen: the three marks, numbered, along the way from them to the spot (or the way they face). */
export const StarfallAim = ({ cam, from, at, radius, now, skill = "starfall" }: { cam: PlainsCamera; from: Spot & { heading: number }; at: Spot; radius: number; now: number; skill?: "starfall" | "meteorshower" }) => (
  <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-starfall-aim">
    {/* Meteor Shower's three marks are closer together than Starfall's (`starfall(rank, id).step`). */}
    {starfallMarks(at, headingFromTo(from, at, from.heading), JOB_SKILL_TABLE[skill].pulses, starfall(1, skill).step).map((mark, n) => (
      <View key={`${mark.x},${mark.z}`} style={StyleSheet.absoluteFill}>
        <StarAim cam={cam} at={mark} radius={radius} now={now} />
        <Numbered cam={cam} at={mark} n={n + 1} opacity={1} />
      </View>
    ))}
  </View>
);

/** How long a stomp's wave (or a Ballista Bolt's shock ring) grows and fades. */
const STOMP_FX_MS = 400;

/** A stomp's wave, or a Ballista Bolt's shock ring where its first monster was hit: a ring that grows and fades. */
export const StompWave = ({ cam, at, radius, age }: { cam: PlainsCamera; at: Spot; radius: number; age: number }) => {
  if (age < 0 || age > STOMP_FX_MS) return null;
  const share = age / STOMP_FX_MS;
  const foot = cam.project([at.x, 0, at.z]);
  const w = radius * 2 * cam.k * (0.6 + 0.55 * share);
  const h = w * TILT;
  return <View pointerEvents="none" style={[styles.stompWave, { left: foot.x - w / 2, top: foot.y - h / 2, width: w, height: h, borderRadius: w / 2, opacity: 1 - share }]} testID="plains-stomp-wave" />;
};

const MARK_OUT_MS = 300;

/** Nailing Shot's red ring at a monster's feet while the Archer's hits on it do more (`left` ms to go). */
export const NailMark = ({ cam, at, left }: { cam: PlainsCamera; at: Spot; left: number }) => (
  <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: clamp01(left / MARK_OUT_MS) }]} testID="plains-nailed">
    <GroundRing cam={cam} at={at} radius={0.66} fill={colours.nailGlow} edge={colours.nailRing} opacity={0.95} width={2.5} />
  </View>
);

/** Suppressing Fire: a grey "!" struck through over a monster that can't start a move (`left` ms to go), `height` up. */
export const HushMark = ({ cam, at, left, height }: { cam: PlainsCamera; at: Spot; left: number; height: number }) => {
  const top = cam.project([at.x, height, at.z]);
  const size = Math.max(14, 0.5 * cam.k);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: clamp01(left / MARK_OUT_MS) }]} testID="plains-hushed">
      <Text style={[styles.hush, { left: top.x - size / 2, top: top.y - size, width: size, fontSize: size, lineHeight: size * 1.1 }]}>!</Text>
      <Streak a={{ x: top.x - size * 0.42, y: top.y - size * 0.2 }} b={{ x: top.x + size * 0.42, y: top.y - size * 0.85 }} thick={Math.max(2, size * 0.14)} colour={colours.hushStrike} opacity={0.95} />
    </View>
  );
};

const styles = StyleSheet.create({
  stompWave: { ...EDGE_ONLY, position: "absolute", borderWidth: 4, borderColor: colours.stompRing },
  number: { position: "absolute", textAlign: "center", fontWeight: "800", color: colours.starMark },
  hush: { position: "absolute", textAlign: "center", fontWeight: "900", color: colours.hushMark },
});

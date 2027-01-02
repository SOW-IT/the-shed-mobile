import { memo, type ReactNode } from "react";
import { Image, StyleSheet, Text, View, type ImageStyle, type ViewStyle } from "react-native";
import Reanimated, { useAnimatedStyle, useDerivedValue, type AnimatedStyle } from "react-native-reanimated";
import { HAWK_HIGH, isBossKind, MONSTERS, STOMP_RADIUS, stompBandOf, stompOf, pulseRise, tiltsForward, topHp, type MoveKind, isMiniKind } from "@shared/plains";
import type { SeenMonster } from "@shared/plainsRoom";
import { ANCHOR } from "../../lib/anchor";
import { garden, hud, plains as colours } from "../palette";
import { HurtFlush, LitBody, moodArtOf, useDusk, useMood } from "./Mood";
import { showsPain } from "./hurtLook";
import { warned } from "./warned";
import { useFootShade } from "./FootShade";
import { MONSTER_ART as ART, type EyeSpot } from "./plainsArt";
import { isCell, PART_STYLES } from "./litSheets";
import { TILT } from "./plainsCamera";
import { HpBar, LABEL_TO_HP_BAR } from "./HpBar";
import { StompBand } from "./StompBand";
import { RESTING_WINGS } from "./flyerLook";
import { type DiveStyle, diveStyleOf, movePoseOf } from "./monsterPose";
import { hpShare } from "./overheadHp";

type Gait = (typeof MONSTERS)[keyof typeof MONSTERS]["gait"];

export type MonsterMotion = { lift: number; glide: number; tilt: number; ring: number; high: number; flap: number; /** On a dark map: how solid its body is drawn, and its level and HP bar. */ seen?: number; named?: number; stomp?: number | null; windup?: number | null; flown?: number | null };

/** `moveKind` and `flightMs`: the pose of the move it is making, when that isn't its one move (a boss's, or a star's throw). */
type MonsterStill = { k: number; kind: SeenMonster["kind"]; right: boolean; hit: boolean; acting?: boolean; hp: number; /** Its top HP as the room sent it (`topHp` reads a room that sent none). */ top?: number; stomp: number | null; /** Its second beat in a row. */ stompAgain?: boolean; windup?: number | null; flown?: number | null; bare?: boolean; flying?: boolean; /** Its level in light letters, for a dark map. */ pale?: boolean; moveKind?: MoveKind; flightMs?: number; /** Drawn otherwise than standing (The Caverns' monsters). */ state?: MonsterState | null; /** Its id: its HP bar lends what it shows to its corpse's. */ barKey?: number; level?: number; /** A corpse's: `hp` is the share its bar shows this frame, drawn as given. */ barStill?: boolean };

/**
 * "buried": a mole under ground, drawn as its mound with no level or HP bar; "curled": a boulder bug rolled up for its
 * roll; "back": a boulder bug rolled out, on its back; "asleep": a pale newt sleeping in the light, with a "z" over it.
 */
export type MonsterState = "buried" | "curled" | "back" | "asleep" | "sealed";

const FLINCH = { lean: 7, wider: 0.09, lower: 0.12 };
const INCH_STRETCH = 0.2;
const INCH_SQUASH = 0.12;
const TWIRL_NARROW = 0.5;
const PULSE_SQUEEZE = 0.07;
const SLIDE_CENTRE = 0.3;

const flyingArt = (kind: SeenMonster["kind"], flying: boolean) => flying && ART[kind].flying !== undefined;

/**
 * The move it is posed for. A mole under ground is drawn as its mound, which stays where it is while the mole winds up
 * and tunnels: the sand worm's burrow pose (sinking flat, then bursting up) is for a body above ground, and squashed
 * the mound to a sliver just as it warned where the mole would come up.
 */
const posedMove = (still: Pick<MonsterStill, "kind" | "moveKind" | "state">) => (still.state === "buried" ? null : (still.moveKind ?? MONSTERS[still.kind].move?.kind ?? null));

const artWidth = (kind: SeenMonster["kind"], flying: boolean, k: number) => (flyingArt(kind, flying) ? (ART[kind].flyingWidth ?? ART[kind].width) : ART[kind].width) * k;

const poseOf = (gait: Gait, moveKind: MoveKind | null, flightMs: number, k: number, height: number, right: boolean, stompProp: number | null, windupProp: number | null, flownProp: number | null, flying: boolean, motion: MonsterMotion, dive: DiveStyle, hit: boolean) => {
  "worklet";
  const stomp = motion.stomp !== undefined ? motion.stomp : stompProp;
  const windup = motion.windup !== undefined ? motion.windup : windupProp;
  const flown = motion.flown !== undefined ? motion.flown : flownProp;
  const move = movePoseOf(moveKind, windup, flown, flightMs, stomp, dive);
  const posing = stomp !== null || (windup !== null && (windup < 1 || (flown !== null && flown < 1)));
  const face = right ? 1 : -1;
  const raised = motion.high * k;
  const gaitLiftNow = posing ? 0 : motion.lift;
  const inching = gait === "inch" && !posing;
  const gaitBob = posing || gait === "inch" ? 0 : gait === "glide" || gait === "slither" ? motion.glide * k : gaitLiftNow * (gait === "hop" || gait === "leap" || gait === "bound" || gait === "spring" || gait === "pogo" || gait === "slide" || gait === "lollop" || gait === "drift" || gait === "plod" || gait === "flap" || gait === "rattle" || gait === "lope" || gait === "pounce" || gait === "flop" || gait === "scamper" || gait === "sneak" ? 0.45 : 0.16) * k;
  const bob = raised + gaitBob + move.lift * k;
  const bounce = gait === "bounce" && !posing ? 0.14 * (1 - gaitLiftNow) : 0;
  const diving = (moveKind === "dive" || moveKind === "charge") && flown !== null && flown > 0 && flown < 1;
  // `flap`: how tall the body is drawn as the wings beat (its own rhythm for each flier, flyerLook.ts).
  const flapScale = flying && !diving ? motion.flap : 1;
  // An inch: long and low as it reaches forward, back to its own shape as it pulls its tail up.
  const twirling = gait === "twirl" ? 1 - TWIRL_NARROW * gaitLiftNow : 1;
  const squeeze = gait === "pulse" && !posing && gaitLiftNow > 0 ? PULSE_SQUEEZE * pulseRise(gaitLiftNow) : 0;
  const flinch = hit && !posing ? 1 : 0;
  const sx = (1 + FLINCH.wider * flinch) * (1 + bounce) * twirling * (1 - squeeze) * (inching ? 1 + INCH_STRETCH * gaitLiftNow : 1) * move.sx;
  const sy = (1 - FLINCH.lower * flinch) * (1 - bounce) * (1 + squeeze) * (inching ? 1 - INCH_SQUASH * gaitLiftNow : 1) * move.sy * flapScale;
  const angle = (posing ? 0 : tiltsForward(gait) ? face * motion.tilt : motion.tilt) + face * (move.lean - FLINCH.lean * flinch);
  const rad = (angle * Math.PI) / 180;
  const pivotX = (height / 2) * sy * Math.sin(rad);
  const pivotY = (height / 2) * (1 - sy * Math.cos(rad));
  const liftShare = Math.min(1, (motion.high + move.lift) / HAWK_HIGH);
  const labelLift = raised + (stomp !== null ? move.lift * k : 0);
  const centred = gait === "slide" ? -face * SLIDE_CENTRE * gaitLiftNow * k : 0;
  const { seen, named } = motion;
  const bodyShape = [{ translateX: face * move.shiftX * k + centred + pivotX }, { translateY: -bob + pivotY }, { rotate: `${angle}deg` }, { scaleX: -face * sx }, { scaleY: sy }];
  return {
    body: { ...(seen === undefined ? null : { opacity: seen }), transform: bodyShape },
    seen,
    named,
    shadowSize: (1 - 0.3 * gaitLiftNow) * (1 - 0.5 * liftShare),
    labelLift,
    ring: { transform: [{ translateY: -raised }, { scale: motion.ring }] },
    arrow: { transform: [{ translateY: -(motion.ring - 1) * 60 - raised }] },
    // The body's own shape (lean, stretch, the stomp's crouch), so the eyes stay on its face; their own strength.
    eyes: { opacity: 1 - (named ?? 1), transform: bodyShape },
  };
};

const shadowStyle = (size: number, seen: number | undefined) => {
  "worklet";
  return { ...(seen === undefined ? null : { opacity: seen }), transform: [{ scale: size }] };
};

const labelStyle = (lift: number, named: number | undefined) => {
  "worklet";
  return { ...(named === undefined ? null : { opacity: named }), transform: [{ translateY: -lift }] };
};

export const MonsterArt = memo(function MonsterArt({ lift, glide, tilt = 0, high = 0, flap = RESTING_WINGS, ring, ...still }: MonsterStill & { lift: number; glide: number; tilt?: number; high?: number; flap?: number; ring: number | null }) {
  const spec = MONSTERS[still.kind];
  const flying = flyingArt(still.kind, still.flying ?? false);
  const width = artWidth(still.kind, flying, still.k);
  const height = width * ART[still.kind].aspect;
  const pose = poseOf(spec.gait, posedMove(still), still.flightMs ?? spec.move?.flightMs ?? 0, still.k, height, still.right, still.stomp, still.windup ?? null, still.flown ?? null, flying, { lift, glide, tilt, ring: ring ?? 1, high, flap }, diveStyleOf(spec.move), still.hit);
  return <MonsterBody {...still} target={ring !== null ? <Target width={width} height={height} pose={pose} /> : null} pose={{ body: pose.body, frame: pose.body, shadow: shadowStyle(pose.shadowSize, pose.seen), label: labelStyle(pose.labelLift, pose.named) }} />;
});

const SOME_EYES: EyeSpot = { x: 0.5, y: 0.38, gap: 0.08 };

/**
 * A monster's eyes on a dark map, at full strength while the rest of it is a faint shape, gone once it is lit. They sit
 * in a box laid out as the body's picture is and posed as it is, so they lean and stretch with it.
 */
const DarkEyes = ({ k, width, height, spot, posed }: { k: number; width: number; height: number; spot: EyeSpot; posed: { readonly value: ReturnType<typeof poseOf> } }) => {
  const size = Math.max(4, 0.11 * k);
  const shining = useAnimatedStyle(() => posed.value.eyes);
  return (
    <Reanimated.View style={[styles.eyes, { left: -width / 2, top: -height, width, height }, shining]} testID="plains-dark-eyes">
      {(spot.gap === 0 ? [0] : [-1, 1]).map((side) => (
        <View key={side} style={[styles.eye, { left: width * (spot.x + side * spot.gap) - size / 2, top: height * spot.y - size / 2, width: size, height: size, borderRadius: size / 2 }]} />
      ))}
    </Reanimated.View>
  );
};

export const MovingMonsterArt = memo(function MovingMonsterArt({ motion, locked, eyes = false, ...still }: MonsterStill & { locked: boolean; eyes?: boolean; motion: { readonly value: MonsterMotion } }) {
  const spec = MONSTERS[still.kind];
  const { gait } = spec;
  const moveKind = posedMove(still);
  const flightMs = still.flightMs ?? spec.move?.flightMs ?? 0;
  const { k, right, stomp, hit } = still;
  const windup = still.windup ?? null;
  const flown = still.flown ?? null;
  const flying = flyingArt(still.kind, still.flying ?? false);
  const height = artWidth(still.kind, flying, k) * ART[still.kind].aspect;
  const dive = diveStyleOf(spec.move);
  // One pose a tick, read by the five styles (each worked out the whole pose before).
  const posed = useDerivedValue(() => poseOf(gait, moveKind, flightMs, k, height, right, stomp, windup, flown, flying, motion.value, dive, hit), [gait, moveKind, flightMs, k, height, right, stomp, windup, flown, flying, motion, dive, hit]);
  const body = useAnimatedStyle(() => posed.value.body);
  // As plain numbers, so the shadow and the label of a monster whose own haven't changed are left alone: Reanimated
  // compares a style's transform by reference, and would place both again for every step of its body.
  const seen = useDerivedValue(() => posed.value.seen);
  const named = useDerivedValue(() => posed.value.named);
  const shadowSize = useDerivedValue(() => posed.value.shadowSize);
  const labelLift = useDerivedValue(() => posed.value.labelLift);
  const shadow = useAnimatedStyle(() => shadowStyle(shadowSize.value, seen.value));
  const label = useAnimatedStyle(() => labelStyle(labelLift.value, named.value));
  return (
    <>
      <MonsterBody {...still} target={locked ? <MovingTarget width={artWidth(still.kind, flying, k)} height={height} posed={posed} /> : null} pose={{ body, frame: body, shadow, label }}/>
      {/* Under ground a mole has no eyes to see, only its mound. */}
      {eyes && still.state !== "buried" ? <DarkEyes k={k} width={artWidth(still.kind, flying, k)} height={height} spot={ART[still.kind].eyes ?? SOME_EYES} posed={posed} /> : null}
    </>
  );
});

type Moved = { body: AnimatedStyle<ImageStyle>; /** The same, for a view round the picture. */ frame: AnimatedStyle<ViewStyle>; shadow: AnimatedStyle<ImageStyle>; label: AnimatedStyle<ViewStyle> };

type TargetSize = { width: number; height: number };

const Target = ({ width, height, pose }: TargetSize & { pose: { ring: AnimatedStyle<ViewStyle>; arrow: AnimatedStyle<ViewStyle> } }) => (
  <>
    <Reanimated.View style={[styles.lockRing, { left: -width * 0.75, top: -height * 0.5 - width * 0.55, width: width * 1.5, height: width * 1.1, borderRadius: width }, pose.ring]} testID="plains-lock-ring" />
    {/* A target arrow over the level tag, bobbing with the ring, so the lock reads at a glance. */}
    <Reanimated.View style={[styles.lockArrow, { left: -9, top: -height - 52 }, pose.arrow]} testID="plains-lock-arrow" />
  </>
);

// Only the selected monster needs to subscribe to the ring and arrow on every tick.
const MovingTarget = ({ width, height, posed }: TargetSize & { posed: { readonly value: ReturnType<typeof poseOf> } }) => {
  const ring = useAnimatedStyle(() => posed.value.ring);
  const arrow = useAnimatedStyle(() => posed.value.arrow);
  return <Target width={width} height={height} pose={{ ring, arrow }} />;
};

const stateArt = (kind: SeenMonster["kind"], state: MonsterState | null) => {
  const art = ART[kind];
  if (state === "buried") return art.buried ?? art.source;
  if (state === "sealed") return art.sealed ?? art.source;
  if (state === "curled") return art.curled ?? art.source;
  return state === "back" ? art.dying : art.source;
};

const MonsterBody = ({ k, kind, level, right, hit, acting = false, hp, top, stomp, stompAgain = false, bare = false, flying = false, pale = false, state = null, barKey, barStill = false, target, pose }: Omit<MonsterStill, "moveKind" | "flightMs"> & { target: ReactNode; pose: Moved }) => {
  const spec = MONSTERS[kind];
  const art = ART[kind];
  const winged = flyingArt(kind, flying);
  const mood = useMood();
  const dusk = useDusk();
  const shade = useFootShade();
  const posed = stateArt(kind, state);
  const upright = posed === art.source;
  const lit = upright || state === "back" ? moodArtOf(mood, kind) : undefined;
  const pained = hit && !acting && lit !== undefined && upright && !winged && showsPain(kind);
  const picture = winged ? (art.flying ?? art.source) : posed;
  const seen = { right, flying: winged, dying: pained || state === "back" };
  const boss = isBossKind(kind);
  const named = boss || isMiniKind(kind);
  const title = named ? `${spec.name} Lv. ${level ?? spec.level}` : `Lv. ${level ?? spec.level}`;
  const width = artWidth(kind, flying, k);
  const height = width * art.aspect;
  const band = stompBandOf(kind, stompAgain);
  const stompWidth = (band?.outer ?? stompOf(kind)?.radius ?? STOMP_RADIUS) * 2 * k;
  const stompHeight = stompWidth * TILT;
  return (
    <>
      {stomp !== null && band ? <StompBand k={k} inner={band.inner} outer={band.outer} stomp={stomp} /> : null}
      {stomp !== null && !band ? (
        <View
          style={[
            styles.stompRing,
            warned.edge,
            {
              left: -stompWidth / 2,
              top: -stompHeight / 2,
              width: stompWidth,
              height: stompHeight,
              borderRadius: stompWidth / 2,
            },
          ]}
          testID="plains-stomp-telegraph"
        >
          <View
            style={[
              styles.stompFill,
              warned.fill,
              {
                width: stompWidth * Math.max(0.1, stomp),
                height: stompHeight * Math.max(0.1, stomp),
                borderRadius: stompWidth / 2,
              },
            ]}
          />
          <View style={[warned.line, { borderRadius: stompWidth / 2 }]} />
        </View>
      ) : null}
      {target}
      <Reanimated.Image testID="plains-monster-shadow" source={shade.source} resizeMode="stretch" style={[shade.under(width), pose.shadow]} />
      {lit ? (
        <Reanimated.View shouldRasterizeIOS style={[styles.sheet, { left: -width / 2, top: -height, width, height }, pose.frame]}>
          <LitBody art={lit} {...seen} />
          {hit ? <HurtFlush source={picture} lit={lit} {...seen} /> : null}
        </Reanimated.View>
      ) : (
        <>
          {isCell(picture) ? (
            <Reanimated.View style={[{ position: "absolute", left: -width / 2, top: -height, width, height, overflow: "hidden" }, pose.frame]}>
              <Image source={picture.sheet} style={PART_STYLES[picture.part]} resizeMode="stretch" />
            </Reanimated.View>
          ) : (
            <Reanimated.Image source={picture} style={[{ position: "absolute", left: -width / 2, top: -height, width, height }, pose.body]} />
          )}
          {hit ? (
            <Reanimated.View style={[{ position: "absolute", left: -width / 2, top: -height, width, height }, pose.frame]}>
              <HurtFlush source={picture} lit={undefined} {...seen} />
            </Reanimated.View>
          ) : null}
        </>
      )}
      {state === "asleep" ? (
        <Text style={[styles.sleep, pale && styles.pale, { left: width * 0.1, top: -height - 14 }]} testID="plains-monster-asleep">
          z z
        </Text>
      ) : null}
      {bare || state === "buried" ? null : (
        <Reanimated.View style={[styles.label, pose.label]}>
          {dusk ? (
            <View style={[styles.plated, { left: named ? -106 : -40, top: -height - 30, width: named ? 212 : 80 }]}>
              <Text style={[styles.plate, named && styles.bossPlate]} numberOfLines={1}>{title}</Text>
            </View>
          ) : (
            <Text style={[styles.monsterLevel, named && styles.bossLevel, pale && styles.pale, { left: named ? -100 : -40, top: -height - 30 }]}>{title}</Text>
          )}
          {state === "sealed" && hp >= topHp(kind, top) ? null : <HpBar k={k} top={-height - 30 + LABEL_TO_HP_BAR} share={hpShare(hp, topHp(kind, top))} boss={boss} mini={isMiniKind(kind)} monster={barKey} still={barStill} />}
        </Reanimated.View>
      )}
    </>
  );
};

const styles = StyleSheet.create({
  sheet: { position: "absolute", overflow: "hidden" },
  stompRing: { position: "absolute", borderWidth: 2.5, borderColor: colours.stompRing, backgroundColor: colours.stompFill, alignItems: "center", justifyContent: "center" },
  stompFill: { backgroundColor: colours.stompFill },
  lockRing: { position: "absolute", borderWidth: 3.5, borderColor: colours.lock, backgroundColor: colours.lockGlow },
  lockArrow: { position: "absolute", width: 0, height: 0, borderLeftWidth: 9, borderRightWidth: 9, borderTopWidth: 12, borderLeftColor: "transparent", borderRightColor: "transparent", borderTopColor: colours.lock },
  monsterLevel: { position: "absolute", width: 80, textAlign: "center", color: garden.ink, fontSize: 10, fontWeight: "900", textShadowColor: colours.labelLight, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 1 },
  pale: { color: hud.card, textShadowColor: colours.textShadow, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },
  // As wide as `bossLevel` and the plate's own padding, so the longest name is on one line here too.
  plated: { position: "absolute", alignItems: "center" },
  plate: { overflow: "hidden", paddingHorizontal: 4, borderRadius: 5, color: hud.card, backgroundColor: colours.moodPlate, fontSize: 10, fontWeight: "900" },
  bossPlate: { fontSize: 11 },
  // Wide enough for "Big Horned Mushroom Lv. 12" on one line: a second would be under the HP bar. Not `numberOfLines`,
  // which on web is no wider than its parent, and that has no width.
  bossLevel: { width: 200, fontSize: 11 },
  label: ANCHOR,
  eyes: { position: "absolute" },
  eye: { position: "absolute", backgroundColor: colours.darkEyes },
  sleep: { position: "absolute", width: 40, color: garden.ink, fontSize: 13, fontWeight: "900", fontStyle: "italic" },
});

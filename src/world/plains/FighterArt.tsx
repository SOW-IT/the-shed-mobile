import { memo, useMemo, useState } from "react";
import { Platform, StyleSheet, Text } from "react-native";
import { ANCHOR } from "../../lib/anchor";
import { BareView as View } from "../BareView";
import { castLasts, chargeNeeds, HIT_AT_MS, PIERCE_CHARGE_MS, PIERCE_MS, SWING_MS } from "@shared/plains";
import { healCircle, heldSwing, tempestOf, isJobSkillId, isLeapSkill, isLungeStab, isRushSkill, jobDistance, jobSkillRow, rankFromOld, type CastSkill } from "@shared/plainsJobs";
import { gearSeen } from "@shared/plainsGear";
import type { SeenFighter } from "@shared/plainsRoom";
import type { Look } from "@shared/world";
import { Avatar, avatarLayers, bodyPoint, figureFor, stepSwings, useAvatarLayers, type Doing } from "../Person";
import { garden, hud, plains as colours } from "../palette";
import { bodyLean, headLean, leanShift } from "./lean";
import type { PlainsCamera } from "./plainsCamera";
import { lungeAimLength, pierceAimLength, thrustPose } from "./thrust";
import { BLINK_MS, samePose } from "./artClock";
import { gearedLook, weaponLook, type WeaponLook } from "./gearLook";
import { Bow, CleaveCharge, HealCharge, IronWallGlow, RushAura, StompDust, Weapon } from "./ClassFx";
import { ShieldBubble } from "./MageFx";
import { WardWings } from "./MageLayer3Fx";
import { PrimedGlow } from "./RogueFx";
import { RallyBanner, SureSwingGlow, TempestRings, ThornSpikes } from "./WarriorLayer3Fx";
import { PersonShade } from "./FootShade";
import { ShadowFigure, shadowLook, shadowSpots } from "./RogueFourthFx";
import { FortressGlow, WhirlCharge } from "./WarriorFx";
import { useDusk } from "./Mood";
import { AT_REST, bowPose, mixPose, motionOf, stompDrop, stompSquash, type BowDraw, type Pose } from "./classPoses";
import { HpBar, LABEL_TO_HP_BAR } from "./HpBar";
import { fighterHpShare } from "./overheadHp";
import { ChargeGlow, PierceAim, PortalAura, PortalRing } from "./SkillFx";
import { RageAura, VEIL_FADE, VeilSmoke } from "./UltimateFx";

const FALL_MS = 700;
const HERE = { x: 0, z: 0 };

export type FighterArtProps = { cam: PlainsCamera; fighter: SeenFighter; look: Look; now: number; name: string | null; rank?: number; aim?: number; stepped?: boolean; bare?: boolean; mate?: boolean; /** Their name in light letters, for a dark map. */ pale?: boolean };


export const sameFighterArt = (a: FighterArtProps, b: FighterArtProps) =>
  a.cam === b.cam &&
  a.look === b.look &&
  samePose(a, b) &&
  a.name === b.name &&
  a.mate === b.mate &&
  a.pale === b.pale &&
  a.fighter.walking === b.fighter.walking &&
  a.fighter.dead === b.fighter.dead &&
  a.fighter.hp === b.fighter.hp &&
  a.fighter.level === b.fighter.level &&
  a.fighter.swingAt === b.fighter.swingAt &&
  a.fighter.guardUntil === b.fighter.guardUntil &&
  a.fighter.charging === b.fighter.charging &&
  a.fighter.charged === b.fighter.charged &&
  a.fighter.chargedRank === b.fighter.chargedRank &&
  a.fighter.wallUntil === b.fighter.wallUntil &&
  a.fighter.steady === b.fighter.steady &&
  a.fighter.shieldUntil === b.fighter.shieldUntil &&
  a.fighter.wardUntil === b.fighter.wardUntil &&
  a.fighter.primedUntil === b.fighter.primedUntil &&
  a.fighter.primedStabs === b.fighter.primedStabs &&
  a.fighter.thorny === b.fighter.thorny &&
  a.fighter.sureUntil === b.fighter.sureUntil &&
  a.fighter.rallyUntil === b.fighter.rallyUntil &&
  a.fighter.shadows?.skill === b.fighter.shadows?.skill &&
  a.fighter.shadows?.until === b.fighter.shadows?.until &&
  a.fighter.ultimate?.skill === b.fighter.ultimate?.skill &&
  a.fighter.ultimate?.until === b.fighter.ultimate?.until &&
  a.rank === b.rank &&
  a.aim === b.aim &&
  a.bare === b.bare &&
  a.fighter.portalSince === b.fighter.portalSince &&
  a.fighter.gear === b.fighter.gear &&
  a.fighter.job === b.fighter.job &&
  a.fighter.cast?.at === b.fighter.cast?.at &&
  a.fighter.cast?.skill === b.fighter.cast?.skill &&
  a.fighter.cast?.heading === b.fighter.cast?.heading &&
  a.fighter.cast?.moveMs === b.fighter.cast?.moveMs;

export const FighterArt = memo(function FighterArt({ cam, fighter, look: plainLook, now, name, rank: myRank, aim, bare = false, mate = false, pale = false }: FighterArtProps) {
  const dusk = useDusk();
  const rank = myRank ?? (fighter.chargedRank === undefined ? 1 : rankFromOld(fighter.chargedRank));
  const gear = gearSeen(fighter.gear);
  const { look, capColour } = useMemo(() => gearedLook(plainLook, { body: gear.body, helmet: gear.helmet }), [plainLook, gear.body, gear.helmet]);
  const [deadAt, setDeadAt] = useState<number | null>(() => (fighter.dead ? now - FALL_MS : null));
  const [anchor, setAnchor] = useState<{ swingAt: number; side: number; aim: number | null } | null>(null);
  if (fighter.dead && deadAt === null) setDeadAt(now);
  if (!fighter.dead && deadAt !== null) setDeadAt(null);
  const stride = { stridePhase: fighter.walking ? now / 1000 : 0, strideAmp: fighter.walking ? 1 : 0 };
  const pose = { ...HERE, walking: fighter.walking, heading: fighter.heading, arrivesAt: 0 };
  const figure = figureFor(cam, { ...pose, ...stride });
  const fall = deadAt === null ? 0 : Math.min(1, Math.max(0, now - deadAt) / FALL_MS);
  const pierce = fighter.cast && fighter.cast.skill === "pierce" && now >= fighter.cast.at && now < fighter.cast.at + PIERCE_MS ? fighter.cast : null;
  const motion = fighter.dead || pierce ? null : motionOf(fighter, now);
  const swinging = motion?.kind === "swing" ? motion : null;
  const bow = motion?.kind === "bow" ? motion.bow : null;
  const swingAt = swinging ? swinging.at : null;
  const hitShare = swinging ? swinging.hitShare : HIT_SHARE;
  const side = Math.sin(pierce ? pierce.heading : fighter.heading) < -0.2 ? -1 : 1;
  const swing = swinging ? Math.min(1, (now - swinging.at) / swinging.ms) : null;
  const hurt = now < fighter.guardUntil && Math.floor(now / BLINK_MS) % 2 === 0;
  const aimNow = sweepAim(cam, { ...HERE, heading: fighter.heading });
  const anchored = anchor !== null && anchor.swingAt === swingAt ? anchor : null;
  const swingAim = anchored ? anchored.aim : aimNow;
  const swingSide = anchored ? anchored.side : side;
  const sweeping = swing !== null && swingAim !== null;
  const posed = pierce ? thrustPose(now - pierce.at, AT_REST) : motion?.kind === "pose" ? motion.pose : bow ? bowPose(bow) : swordPose(swing, hitShare);
  const held = sweeping ? { ...posed, lunge: 0 } : posed;
  const bladeAngle = sweeping ? sweepAngle(swing, swingAim, swingSide, hitShare) : side * held.angle;
  const towardCamera = Math.cos(fighter.heading) >= 0;
  const doing: Doing = fighter.dead ? null : { kind: "hold", hand: side > 0 ? 1 : -1, at: [side * held.hand[0], held.hand[1]], front: towardCamera, lean: side * held.lean };
  const lunge = side * held.lunge * cam.k;
  const hand = bodyPoint(figure, look, side * held.hand[0], held.hand[1], side * held.lean);
  if (swingAt !== null && anchor?.swingAt !== swingAt) setAnchor({ swingAt, side, aim: aimNow });
  const swoosh = fighter.dead || !anchor || anchor.swingAt !== swingAt ? null : anchor.aim === null ? swooshOf(swing, anchor.side, hitShare) : sweepSwooshOf(swing, anchor.aim, anchor.side, hitShare);
  const pivot = swoosh && anchor ? swooshPivot(cam, look, { ...HERE, side: anchor.side }, fighter.heading) : null;
  const weapon = weaponLook(gear.sword);
  const sword = fighter.dead ? null : weapon.kind === "sword" ? <Sword cam={cam} hand={hand} angle={bladeAngle} look={weapon} /> : weapon.kind === "bow" ? <Bow cam={cam} hand={hand} angle={bowAngle(cam, fighter.heading, side, bow)} look={weapon} draw={bow?.draw ?? 0} nocked={bow?.nocked ?? false} /> : <Weapon cam={cam} hand={hand} angle={bladeAngle} kind={weapon.kind} look={weapon} />;
  const charging = fighter.charging !== undefined && fighter.charging !== null && !fighter.dead ? fighter.charging : null;
  const charged: CastSkill = fighter.charged ?? "pierce";
  const chargeFull = isJobSkillId(charged) ? (jobSkillRow(charged).fullMs ?? PIERCE_CHARGE_MS) : PIERCE_CHARGE_MS;
  const heldFor = charging === null ? 0 : now - charging;
  const walled = fighter.wallUntil !== undefined && now < fighter.wallUntil && !fighter.dead;
  const shielded = fighter.shieldUntil !== undefined && now < fighter.shieldUntil && !fighter.dead ? fighter.shieldUntil - now : null;
  const warded = fighter.wardUntil !== undefined && now < fighter.wardUntil && !fighter.dead ? fighter.wardUntil - now : null;
  const primed = fighter.primedUntil !== undefined && now < fighter.primedUntil && !fighter.dead ? fighter.primedUntil - now : null;
  const sure = fighter.sureUntil !== undefined && now < fighter.sureUntil && !fighter.dead ? fighter.sureUntil - now : null;
  const rallied = fighter.rallyUntil !== undefined && now < fighter.rallyUntil && !fighter.dead ? fighter.rallyUntil - now : null;
  // Their shadows (Shadow Clone or an upgrade), beside them, moving as they do.
  const shadows = fighter.shadows && now < fighter.shadows.until && !fighter.dead ? fighter.shadows : null;
  const ultimate = fighter.ultimate && now < fighter.ultimate.until && !fighter.dead ? fighter.ultimate.skill : null;
  // Awakening, the Warrior's ultimate: the stronger form stands taller, from the feet.
  const awake = ultimate === "rage";
  const portal = fighter.portalSince !== null && !fighter.dead ? fighter.portalSince : null;
  const previewHeading = aim ?? fighter.heading;
  const roll = motion?.kind === "bow" ? (motion.roll ?? null) : null;
  const drop = (swinging?.stomp ? stompDrop(now - swinging.at, swinging.hitShare * swinging.ms, swinging.ms) : roll ? roll.tuck * ROLL_DROP : 0) * cam.k;
  const leaping = !fighter.dead && fighter.cast && isLeapSkill(fighter.cast.skill) && now >= fighter.cast.at && now < fighter.cast.at + castLasts(fighter.cast.skill) ? (now - fighter.cast.at) / castLasts(fighter.cast.skill) : null;
  const lift = leaping === null ? 0 : -Math.sin(Math.PI * leaping) * LEAP_LIFT * cam.k;
  const stomp = swinging?.stomp ? { age: now - swinging.at, hitMs: swinging.hitShare * swinging.ms } : null;
  const aloft = leaping === null ? 0 : Math.sin(Math.PI * leaping);
  const squash = stomp ? stompSquash(stomp.age, stomp.hitMs) : 0;
  const body = roll ? [{ translateY: -ROLL_HIP * cam.k }, { rotate: `${-side * 360 * roll.spin}deg` }, { scaleY: 1 - ROLL_SQUASH * roll.tuck }, { translateY: ROLL_HIP * cam.k }] : squash > 0 ? [{ scaleX: 1 + STOMP_WIDEN * squash }, { scaleY: 1 - STOMP_SQUASH * squash }] : NO_TRANSFORM;
  const hpLeft = !bare && name ? fighterHpShare(fighter) : null;
  const rushing = !fighter.dead && fighter.cast !== undefined && fighter.cast !== null && isRushSkill(fighter.cast.skill) ? fighter.cast : null;
  const rush = rushing && now < rushing.at + castLasts(rushing.skill) ? (now - rushing.at) / castLasts(rushing.skill) : null;
  return (
    <View pointerEvents="none" style={[styles.origin, { opacity: (hurt ? 0.6 : 1) * (1 - fall * 0.6) * (ultimate === "shadowveil" ? VEIL_FADE : 1), transformOrigin: "0px 0px", transform: [{ rotate: `${fall * 90 * side}deg` }] }]}>
      {fighter.dead ? null : <PersonShade k={cam.k} x={figure.foot.x + lunge} y={figure.foot.y} share={(awake ? AWAKE_SCALE : 1) * (1 - 0.35 * aloft)} />}
      {portal !== null ? <PortalAura cam={cam} since={portal} now={now} /> : null}
      {charging !== null && charged === "groupheal" ? <HealCharge cam={cam} at={HERE} radius={healCircle(rank, heldFor).radius} full={heldFor >= chargeFull} now={now} /> : null}
      {charging !== null && (charged === "cleave" || charged === "crushingblow" || charged === "staggerblow") ? <CleaveCharge cam={cam} at={HERE} heading={previewHeading} reach={heldSwing(charged, rank, heldFor).reach} /> : null}
      {charging !== null && charged === "whirlwind" ? <WhirlCharge cam={cam} at={HERE} reach={heldSwing(charged, rank, heldFor).reach} /> : null}
      {charging !== null && charged === "tempest" ? <TempestRings cam={cam} at={HERE} radius={tempestOf(rank).radius} held={heldFor} everyMs={tempestOf(rank).everyMs} hits={tempestOf(rank).hits} /> : null}
      {charging !== null ? <ChargeGlow cam={cam} at={HERE} since={charging} now={now} fullMs={chargeFull} /> : null}
      {!name && charging !== null && charged === "pierce" ? <PierceAim cam={cam} at={HERE} heading={previewHeading} since={charging} now={now} length={pierceAimLength(heldFor)} /> : null}
      {!name && charging !== null && isLungeStab(charged) ? <PierceAim cam={cam} at={HERE} heading={previewHeading} since={charging} now={now} fullMs={chargeFull} length={lungeAimLength(heldFor, chargeNeeds(charged), jobDistance(charged, rank), jobDistance(charged, rank))} /> : null}
      {walled ? fighter.steady ? <FortressGlow cam={cam} at={HERE} now={now} /> : <IronWallGlow cam={cam} at={HERE} now={now} /> : null}
      {walled && fighter.thorny ? <ThornSpikes cam={cam} at={HERE} now={now} /> : null}
      {rallied !== null ? <RallyBanner cam={cam} at={HERE} left={rallied} /> : null}
      {shielded !== null ? <ShieldBubble cam={cam} at={HERE} now={now} left={shielded} /> : null}
      {warded !== null ? <WardWings cam={cam} at={HERE} now={now} left={warded} /> : null}
      {ultimate === "rage" ? <RageAura cam={cam} now={now} behind /> : null}
      {ultimate === "shadowveil" ? <VeilSmoke cam={cam} now={now} age={now - (fighter.ultimate?.at ?? now)} /> : null}
      {rush !== null ? <RushAura cam={cam} share={rush} now={now} side={side} /> : null}
      {stomp ? <StompDust cam={cam} at={HERE} age={stomp.age - stomp.hitMs} front={false} /> : null}
      {shadows !== null && doing !== null ? <Shadows cam={cam} shadows={shadows} now={now} figure={figure} pose={pose} look={look} stride={stride} doing={doing} /> : null}
      <View pointerEvents="none" style={[styles.origin, { transform: [{ translateX: lunge }, { translateY: drop + lift }] }]}>
        <View pointerEvents="none" style={[styles.origin, { transform: body }]}>
          <View pointerEvents="none" style={[styles.origin, awake ? { transformOrigin: `${figure.foot.x}px ${figure.foot.y}px`, transform: [{ scale: AWAKE_SCALE }] } : null]} testID={awake ? "plains-awakened" : undefined}>
            {towardCamera ? null : sword}
            {doing !== null && SPLIT_HOLD ? <HoldAvatar figure={figure} pose={pose} look={look} stride={stride} doing={doing} capColour={capColour} /> : <Avatar figure={figure} pose={pose} look={look} t={0} seed={1} stride={stride} doing={doing} capColour={capColour} shadow={false} />}
            {towardCamera ? sword : null}
            {primed !== null ? <PrimedGlow cam={cam} hand={hand} now={now} left={primed} stabs={fighter.primedStabs ?? 1} /> : null}
            {sure !== null ? <SureSwingGlow cam={cam} hand={hand} now={now} left={sure} /> : null}
          </View>
        </View>
        {!bare && name ? (
          <NameTag x={figure.foot.x} y={figure.foot.y - 1.9 * cam.k} name={name} mate={mate} pale={pale} plated={dusk} />
        ) : null}
        {hpLeft !== null ? (
          <HpBar k={cam.k} x={figure.foot.x} top={figure.foot.y - 1.9 * cam.k + LABEL_TO_HP_BAR} share={hpLeft} testID="plains-fighter-hp" />
        ) : null}
      </View>
      {stomp ? <StompDust cam={cam} at={HERE} age={stomp.age - stomp.hitMs} front /> : null}
      {ultimate === "rage" ? <RageAura cam={cam} now={now} behind={false} /> : null}
      {portal !== null ? <PortalRing cam={cam} since={portal} now={now} /> : null}
      {swoosh && pivot && anchor ? <Swoosh cam={cam} hand={pivot} from={swoosh.from} to={swoosh.to} fade={swoosh.fade} big={swinging?.big ?? false} /> : null}
    </View>
  );
}, sameFighterArt);

type SwordPose = Pose;

const HIT_SHARE = HIT_AT_MS / SWING_MS;
export const ROLL_HIP = 0.5;
const NO_TRANSFORM: never[] = [];
export const ROLL_DROP = 0.2;
export const ROLL_SQUASH = 0.3;
// How high a Warrior's Leap carries them at the top of its arc, in units.
const LEAP_LIFT = 0.9;
const STOMP_SQUASH = 0.14;
const STOMP_WIDEN = 0.08;
/** How much bigger the Warrior is drawn while Awakening lasts. */
const AWAKE_SCALE = 1.15;

const screenAim = (cam: PlainsCamera, heading: number) => {
  const from = cam.project([0, 0, 0]);
  const to = cam.project([Math.sin(heading), 0, Math.cos(heading)]);
  return (Math.atan2(to.x - from.x, -(to.y - from.y)) * 180) / Math.PI;
};

const bowAngle = (cam: PlainsCamera, heading: number, side: number, bow: BowDraw | null) => {
  const rest = side > 0 ? -12 : 192;
  if (!bow) return rest;
  const target = (bow.sky ? side * 45 : screenAim(cam, heading)) - 90;
  return rest + (nearest(target, rest) - rest) * bow.raise;
};

const SPLIT_HOLD = Platform.OS !== "android";
const NO_STRIDE = { stridePhase: 0, strideAmp: 0 };
const STILL_HOLD: Extract<Doing, { kind: "hold" }> = { kind: "hold", hand: 1, at: [AT_REST.hand[0], AT_REST.hand[1]], front: true, lean: 0 };

type AvatarInputs = Parameters<typeof avatarLayers>[0];

type HeldFigure = Pick<AvatarInputs, "figure" | "pose" | "look" | "stride" | "capColour"> & { doing: Extract<Doing, { kind: "hold" }> };

/** Someone holding something, drawn in pieces: what `HoldAvatar` shows, once for a fighter or once for all their shadows. */
const useHeldFigure = ({ figure, pose, look, stride, doing, capColour, shadow = false }: HeldFigure & { shadow?: boolean }) => {
  const same = { pose, look, t: 0, seed: 1, capColour };
  const level = { ...figure, bob: 0 };
  const shift = leanShift(level, look, doing.lean);
  const down = -figure.bob * figure.up;
  // The body and head are built once, upright and level, then leant and bobbed as they are; a step or a swing builds only the shadow, feet and arms.
  const body = useAvatarLayers({ ...same, figure: level, stride: stepSwings(look) ? stride : NO_STRIDE, doing: STILL_HOLD });
  const limbs = useAvatarLayers({ ...same, figure, stride, doing, layer: "limbs", shadow });
  return (
    <>
      <View pointerEvents="none" style={[styles.origin, bodyLean(leanShift(figure, look, doing.lean))]}>
        {limbs.ground}
      </View>
      {body.behind.length > 0 ? (
        <View pointerEvents="none" style={[styles.origin, bodyLean(shift, down)]}>
          {body.behind}
        </View>
      ) : null}
      {limbs.backArm}
      <View pointerEvents="none" style={[styles.origin, bodyLean(shift, down)]}>
        {body.torso}
      </View>
      {limbs.frontArm}
      <View pointerEvents="none" style={[styles.origin, headLean(shift, down)]}>
        {body.head}
      </View>
      {limbs.overArm}
    </>
  );
};

const HoldAvatar = (props: HeldFigure) => useHeldFigure(props);

/** Their shadows (Shadow Clone or an upgrade), beside them, moving as they do: one figure built for all of them. */
const Shadows = ({ cam, shadows, now, look, ...held }: Omit<HeldFigure, "capColour"> & { cam: PlainsCamera; shadows: NonNullable<SeenFighter["shadows"]>; now: number }) => {
  const dark = useMemo(() => shadowLook(look), [look]);
  const drawn = useHeldFigure({ ...held, look: dark, capColour: colours.shadowSmudge, shadow: true });
  return shadowSpots(cam, shadows.skill).map((spot) => (
    <ShadowFigure key={spot.key} spot={spot} foot={held.figure.foot} at={shadows.at} until={shadows.until} now={now}>
      {SPLIT_HOLD ? drawn : <Avatar {...held} look={dark} t={0} seed={1} capColour={colours.shadowSmudge} />}
    </ShadowFigure>
  ));
};

/** Another fighter's name over their head. It stays put over them while they move, so walking doesn't draw it again. */
const NameTag = memo(function NameTag({ x, y, name, mate, pale, plated }: { x: number; y: number; name: string; mate: boolean; pale: boolean; plated: boolean }) {
  return (
    <View style={[styles.fighterTag, { left: x - 60, top: y }]} testID={mate ? "plains-mate-tag" : "plains-fighter-tag"}>
      <Text style={[styles.fighterName, pale && styles.paleName, plated && styles.platedName, mate && styles.mateName]} numberOfLines={1}>
        {name}
      </Text>
    </View>
  );
});
const RAISED: SwordPose = { hand: [0.62, 1.08], angle: -70, lean: -0.14, lunge: -0.06 };
const CHOPPED: SwordPose = { hand: [0.56, 0.3], angle: 150, lean: 0.2, lunge: 0.2 };


const blend = mixPose;

const easeInOut = (k: number) => k * k * (3 - 2 * k);

const swordPose = (swing: number | null, hitShare: number): SwordPose => {
  if (swing === null) return AT_REST;
  const raiseShare = hitShare * 0.7;
  if (swing < raiseShare) return blend(AT_REST, RAISED, easeInOut(swing / raiseShare));
  if (swing < hitShare) {
    const k = (swing - raiseShare) / (hitShare - raiseShare);
    return blend(RAISED, CHOPPED, k * k);
  }
  const back = Math.min(1, (swing - hitShare) / ((1 - hitShare) * 0.75));
  return blend(CHOPPED, AT_REST, easeInOut(back));
};

/** Straight pieces in a trail's curve: with 16 they stray from it by half a point at most, too little to see, and each is a view to place while it grows. */
const SWOOSH_POINTS = 16;
const SWOOSH_WIDTH = 0.12;
const SWOOSH_FADE = 0.3;
const BLADE = 0.74;
const GRIP = 0.16;

const swooshOf = (swing: number | null, side: number, hitShare: number) => {
  if (swing === null) return null;
  const startShare = hitShare * 0.7;
  if (swing < startShare || swing > hitShare + SWOOSH_FADE) return null;
  const to = swing < hitShare ? swordPose(swing, hitShare).angle : CHOPPED.angle;
  const fade = swing <= hitShare ? 1 : 1 - (swing - hitShare) / SWOOSH_FADE;
  return { from: side * RAISED.angle, to: side * to, fade };
};

const SWEEP = 75;
const SIDEWAYS_SHARE = 0.35;

const sweepAim = (cam: PlainsCamera, fighter: { x: number; z: number; heading: number }) => {
  const from = cam.project([fighter.x, 0, fighter.z]);
  const to = cam.project([fighter.x + Math.sin(fighter.heading), 0, fighter.z + Math.cos(fighter.heading)]);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length === 0 || Math.abs(dy) < SIDEWAYS_SHARE * length) return null;
  return (Math.atan2(dx, -dy) * 180) / Math.PI;
};

const nearest = (angle: number, to: number) => angle + 360 * Math.round((to - angle) / 360);

const sweepEnds = (aim: number, side: number) => {
  const rest = side * AT_REST.angle;
  const start = nearest(aim - SWEEP * side, rest);
  const end = start + 2 * SWEEP * side;
  return { rest, start, end, back: nearest(rest, end) };
};

const sweepAngle = (swing: number, aim: number, side: number, hitShare: number) => {
  const { rest, start, end, back } = sweepEnds(aim, side);
  const raiseShare = hitShare * 0.7;
  if (swing < raiseShare) return rest + (start - rest) * easeInOut(swing / raiseShare);
  if (swing < hitShare) {
    const k = (swing - raiseShare) / (hitShare - raiseShare);
    return start + (end - start) * k * k;
  }
  return end + (back - end) * easeInOut(Math.min(1, (swing - hitShare) / ((1 - hitShare) * 0.75)));
};

const sweepSwooshOf = (swing: number | null, aim: number, side: number, hitShare: number) => {
  if (swing === null) return null;
  const startShare = hitShare * 0.7;
  if (swing < startShare || swing > hitShare + SWOOSH_FADE) return null;
  const { start, end } = sweepEnds(aim, side);
  const fade = swing <= hitShare ? 1 : 1 - (swing - hitShare) / SWOOSH_FADE;
  return { from: start, to: swing < hitShare ? sweepAngle(swing, aim, side, hitShare) : end, fade };
};

const swooshPivot = (cam: PlainsCamera, look: Look, at: { x: number; z: number; side: number }, heading: number) => {
  const still = figureFor(cam, { x: at.x, z: at.z, walking: false, heading, arrivesAt: 0, stridePhase: 0, strideAmp: 0 });
  const mid = blend(RAISED, CHOPPED, 0.5);
  const lunged = { ...still, foot: { ...still.foot, x: still.foot.x + at.side * mid.lunge * cam.k } };
  return bodyPoint(lunged, look, at.side * mid.hand[0], mid.hand[1], at.side * mid.lean);
};

const taper = (share: number) => Math.pow(Math.sin(Math.PI * Math.min(1, share * 1.05)), 0.7) * (0.3 + 0.7 * share);

const HEAVY_REACH_SCALE = 1.55;
const HEAVY_THICK_SCALE = 1.8;

const SWOOSH_SHARES = Array.from({ length: SWOOSH_POINTS }, (_, n) => n / SWOOSH_POINTS);

/** The trail's pieces, built again only as the blade moves on: while it fades, React has this one thing to pass over, not every piece. */
const SwooshArc = memo(function SwooshArc({ k, x, y, from, to, big }: { k: number; x: number; y: number; from: number; to: number; big: boolean }) {
  const reach = (BLADE + GRIP / 2) * k * (big ? HEAVY_REACH_SCALE : 1);
  const point = (share: number) => {
    const angle = ((from + (to - from) * share) * Math.PI) / 180;
    return { x: x + Math.sin(angle) * reach, y: y - Math.cos(angle) * reach };
  };
  return (
    <>
      {SWOOSH_SHARES.map((share) => {
        const a = point(share);
        const b = point(share + 1 / SWOOSH_POINTS);
        const length = Math.hypot(b.x - a.x, b.y - a.y) + 1.5;
        const thick = Math.max(1, SWOOSH_WIDTH * k * taper(share) * (big ? HEAVY_THICK_SCALE : 1));
        return (
          <View
            key={share}
            style={{
              position: "absolute",
              left: (a.x + b.x) / 2 - length / 2,
              top: (a.y + b.y) / 2 - thick / 2,
              width: length,
              height: thick,
              backgroundColor: big ? colours.heavyTrail : colours.trail,
              opacity: 0.9 * (0.3 + 0.7 * share),
              transform: [{ rotate: `${Math.atan2(b.y - a.y, b.x - a.x)}rad` }],
            }}
          />
        );
      })}
    </>
  );
});

const Swoosh = ({ cam, hand, from, to, fade, big }: { cam: PlainsCamera; hand: { x: number; y: number }; from: number; to: number; fade: number; big: boolean }) => (
  <View pointerEvents="none" style={[styles.origin, { opacity: fade }]} testID={big ? "plains-swoosh-heavy" : "plains-swoosh"}>
    <SwooshArc k={cam.k} x={hand.x} y={hand.y} from={from} to={to} big={big} />
  </View>
);

const SwordArt = memo(function SwordArt({ k, look }: { k: number; look: WeaponLook }) {
  const long = BLADE * k * look.size;
  const width = 0.07 * k * look.size;
  return (
    <>
      <View style={{ width, height: long - 0.05 * k, backgroundColor: look.main, borderColor: garden.ink, borderWidth: 1.2, borderTopLeftRadius: 0.04 * k, borderTopRightRadius: 0.04 * k }} />
      <View style={{ width: 0.24 * k * look.size, height: 0.05 * k, backgroundColor: look.guard, borderColor: garden.ink, borderWidth: 1, borderRadius: 2 }} />
      <View style={{ width: 0.05 * k, height: GRIP * k, backgroundColor: colours.grip }} />
    </>
  );
});

const Sword = ({ cam, hand, angle, look }: { cam: PlainsCamera; hand: { x: number; y: number }; angle: number; look: WeaponLook }) => {
  const k = cam.k;
  const blade = BLADE * k * look.size;
  const grip = GRIP * k;
  return (
    <View
      style={{
        position: "absolute",
        left: hand.x - 0.05 * k,
        top: hand.y - blade - grip / 2,
        width: 0.1 * k,
        height: blade + grip,
        transformOrigin: `${0.05 * k}px ${blade + grip / 2}px`,
        transform: [{ rotate: `${angle}deg` }],
        alignItems: "center",
      }}
    >
      <SwordArt k={k} look={look} />
    </View>
  );
};

const styles = StyleSheet.create({
  origin: ANCHOR,
  fighterTag: { position: "absolute", width: 120, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 3 },
  fighterName: { color: garden.ink, fontSize: 11, fontWeight: "800" },
  platedName: { backgroundColor: colours.moodPlate, paddingHorizontal: 4, borderRadius: 6, overflow: "hidden" },
  paleName: { color: hud.card, textShadowColor: colours.textShadow, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },
  mateName: { color: colours.mate, backgroundColor: colours.mateTag, paddingHorizontal: 4, borderRadius: 6, overflow: "hidden" },
});

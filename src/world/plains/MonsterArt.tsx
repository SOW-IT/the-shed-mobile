import { memo } from "react";
import { StyleSheet, Text, View, type ImageStyle, type ViewStyle } from "react-native";
import Reanimated, { useAnimatedStyle, type AnimatedStyle } from "react-native-reanimated";
import { HAWK_HIGH, isBossKind, MONSTERS, STOMP_RADIUS } from "@shared/plains";
import type { SeenMonster } from "@shared/plainsRoom";
import { garden, plains as colours } from "../palette";
import { MONSTER_ART as ART } from "./plainsArt";
import { TILT } from "./plainsCamera";
import { HpBar, LABEL_TO_HP_BAR } from "./HpBar";
import { hpShare } from "./overheadHp";

type Gait = (typeof MONSTERS)[keyof typeof MONSTERS]["gait"];

type MonsterMotion = { lift: number; glide: number; tilt: number; ring: number; high: number; flap: number };

type MonsterStill = { k: number; kind: SeenMonster["kind"]; right: boolean; hit: boolean; hp: number; stomp: number | null; windup?: number | null; bare?: boolean; flying?: boolean };

const flyingArt = (kind: SeenMonster["kind"], flying: boolean) => flying && ART[kind].flying !== undefined;

const artWidth = (kind: SeenMonster["kind"], flying: boolean, k: number) => (flyingArt(kind, flying) ? (ART[kind].flyingWidth ?? ART[kind].width) : ART[kind].width) * k;

const poseOf = (gait: Gait, k: number, height: number, right: boolean, stomp: number | null, windup: number | null, flying: boolean, motion: MonsterMotion) => {
  "worklet";
  const windLift = stomp !== null ? Math.sin(Math.min(1, stomp) * Math.PI * 0.85) * 0.28 * k : 0;
  const raised = motion.high * k;
  const bob = raised + (gait === "glide" || gait === "slither" ? motion.glide * k : motion.lift * (gait === "hop" || gait === "leap" || gait === "bound" ? 0.45 : 0.16) * k) + windLift;
  const squash = gait === "bounce" ? 0.14 * (1 - motion.lift) : windup !== null && windup < 1 && motion.high === 0 ? 0.1 * windup : 0;
  const flapScale = flying ? 0.925 + 0.075 * Math.sin(motion.flap) : 1;
  const shake = windup !== null && windup < 1 ? Math.sin(windup * 38) * 0.05 * k * windup : 0;
  return {
    body: { transform: [{ translateX: shake }, { translateY: -bob + (height * squash) / 2 }, { rotate: `${motion.tilt}deg` }, { scaleX: (right ? -1 : 1) * (1 + squash) }, { scaleY: (1 - squash) * flapScale }] },
    shadow: { transform: [{ scale: (1 - 0.3 * motion.lift) * (1 - 0.5 * Math.min(1, motion.high / HAWK_HIGH)) }] },
    ring: { transform: [{ translateY: -raised }, { scale: motion.ring }] },
    arrow: { transform: [{ translateY: -(motion.ring - 1) * 60 - raised }] },
    label: { transform: [{ translateY: -raised }] },
  };
};

export const MonsterArt = memo(function MonsterArt({ lift, glide, tilt = 0, high = 0, flap = 0, ring, ...still }: MonsterStill & { lift: number; glide: number; tilt?: number; high?: number; flap?: number; ring: number | null }) {
  const spec = MONSTERS[still.kind];
  const flying = flyingArt(still.kind, still.flying ?? false);
  const height = artWidth(still.kind, flying, still.k) * ART[still.kind].aspect;
  const pose = poseOf(spec.gait, still.k, height, still.right, still.stomp, still.windup ?? null, flying, { lift, glide, tilt, ring: ring ?? 1, high, flap });
  return <MonsterBody {...still} locked={ring !== null} pose={pose} />;
});

export const MovingMonsterArt = memo(function MovingMonsterArt({ motion, locked, ...still }: MonsterStill & { locked: boolean; motion: { readonly value: MonsterMotion } }) {
  const { gait } = MONSTERS[still.kind];
  const { k, right, stomp } = still;
  const windup = still.windup ?? null;
  const flying = flyingArt(still.kind, still.flying ?? false);
  const height = artWidth(still.kind, flying, k) * ART[still.kind].aspect;
  const body = useAnimatedStyle(() => poseOf(gait, k, height, right, stomp, windup, flying, motion.value).body);
  const shadow = useAnimatedStyle(() => poseOf(gait, k, height, right, stomp, windup, flying, motion.value).shadow);
  const ring = useAnimatedStyle(() => poseOf(gait, k, height, right, stomp, windup, flying, motion.value).ring);
  const arrow = useAnimatedStyle(() => poseOf(gait, k, height, right, stomp, windup, flying, motion.value).arrow);
  const label = useAnimatedStyle(() => poseOf(gait, k, height, right, stomp, windup, flying, motion.value).label);
  return <MonsterBody {...still} locked={locked} pose={{ body, shadow, ring, arrow, label }} />;
});

type Moved = { body: AnimatedStyle<ImageStyle>; shadow: AnimatedStyle<ViewStyle>; ring: AnimatedStyle<ViewStyle>; arrow: AnimatedStyle<ViewStyle>; label: AnimatedStyle<ViewStyle> };

const MonsterBody = ({ k, kind, hit, hp, stomp, bare = false, flying = false, locked, pose }: MonsterStill & { locked: boolean; pose: Moved }) => {
  const spec = MONSTERS[kind];
  const art = ART[kind];
  const winged = flyingArt(kind, flying);
  const source = winged ? (art.flying ?? art.source) : art.source;
  const boss = isBossKind(kind);
  const width = artWidth(kind, flying, k);
  const height = width * art.aspect;
  const stompWidth = STOMP_RADIUS * 2 * k;
  const stompHeight = stompWidth * TILT;
  return (
    <>
      {stomp !== null ? (
        <View
          style={[
            styles.stompRing,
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
              {
                width: stompWidth * Math.max(0.1, stomp),
                height: stompHeight * Math.max(0.1, stomp),
                borderRadius: stompWidth / 2,
              },
            ]}
          />
        </View>
      ) : null}
      {locked ? (
        <>
          <Reanimated.View style={[styles.lockRing, { left: -width * 0.75, top: -height * 0.5 - width * 0.55, width: width * 1.5, height: width * 1.1, borderRadius: width }, pose.ring]} testID="plains-lock-ring" />
          {/* A target arrow over the level tag, bobbing with the ring, so the lock reads at a glance. */}
          <Reanimated.View style={[styles.lockArrow, { left: -9, top: -height - 52 }, pose.arrow]} testID="plains-lock-arrow" />
        </>
      ) : null}
      <Reanimated.View style={[styles.shadow, { left: -width * 0.4, top: -width * 0.08, width: width * 0.8, height: width * 0.16, borderRadius: width }, pose.shadow]} />
      <Reanimated.Image source={source} style={[{ position: "absolute", left: -width / 2, top: -height, width, height, opacity: hit ? 0.55 : 1 }, pose.body]} />
      {bare ? null : (
        <Reanimated.View style={[styles.label, pose.label]}>
          <Text style={[styles.monsterLevel, boss && styles.bossLevel, { left: boss ? -70 : -40, top: -height - 30 }]}>{boss ? `${spec.name} Lv. ${spec.level}` : `Lv. ${spec.level}`}</Text>
          <HpBar k={k} top={-height - 30 + LABEL_TO_HP_BAR} share={hpShare(hp, spec.hp)} boss={boss} />
        </Reanimated.View>
      )}
    </>
  );
};

const styles = StyleSheet.create({
  stompRing: { position: "absolute", borderWidth: 2.5, borderColor: colours.stompRing, backgroundColor: colours.stompFill, alignItems: "center", justifyContent: "center" },
  stompFill: { backgroundColor: colours.stompFill },
  lockRing: { position: "absolute", borderWidth: 3.5, borderColor: colours.lock },
  lockArrow: { position: "absolute", width: 0, height: 0, borderLeftWidth: 9, borderRightWidth: 9, borderTopWidth: 12, borderLeftColor: "transparent", borderRightColor: "transparent", borderTopColor: colours.lock },
  monsterLevel: { position: "absolute", width: 80, textAlign: "center", color: garden.ink, fontSize: 10, fontWeight: "800" },
  bossLevel: { width: 140, fontSize: 11 },
  shadow: { position: "absolute", backgroundColor: garden.shadow },
  label: { position: "absolute", left: 0, top: 0 },
});

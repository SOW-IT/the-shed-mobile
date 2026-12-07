import { memo } from "react";
import { StyleSheet, Text, View, type ImageStyle, type ViewStyle } from "react-native";
import Reanimated, { useAnimatedStyle, type AnimatedStyle } from "react-native-reanimated";
import { isBossKind, MONSTERS, STOMP_RADIUS } from "@shared/plains";
import type { SeenMonster } from "@shared/plainsRoom";
import { garden, plains as colours } from "../palette";
import { MONSTER_ART as ART } from "./plainsArt";
import { TILT } from "./plainsCamera";
import { HpBar, LABEL_TO_HP_BAR } from "./HpBar";
import { hpShare } from "./overheadHp";

type Gait = (typeof MONSTERS)[keyof typeof MONSTERS]["gait"];

type MonsterMotion = { lift: number; glide: number; tilt: number; ring: number };

type MonsterStill = { k: number; kind: SeenMonster["kind"]; right: boolean; hit: boolean; hp: number; stomp: number | null; windup?: number | null; bare?: boolean };

const poseOf = (gait: Gait, k: number, height: number, right: boolean, stomp: number | null, windup: number | null, motion: MonsterMotion) => {
  "worklet";
  const windLift = stomp !== null ? Math.sin(Math.min(1, stomp) * Math.PI * 0.85) * 0.28 * k : 0;
  const bob = (gait === "glide" || gait === "slither" ? motion.glide * k : motion.lift * (gait === "hop" || gait === "leap" ? 0.45 : 0.16) * k) + windLift;
  const squash = gait === "bounce" ? 0.14 * (1 - motion.lift) : windup !== null && windup < 1 ? 0.1 * windup : 0;
  const shake = windup !== null && windup < 1 ? Math.sin(windup * 38) * 0.05 * k * windup : 0;
  return {
    body: { transform: [{ translateX: shake }, { translateY: -bob + (height * squash) / 2 }, { rotate: `${motion.tilt}deg` }, { scaleX: (right ? -1 : 1) * (1 + squash) }, { scaleY: 1 - squash }] },
    shadow: { transform: [{ scale: 1 - 0.3 * motion.lift }] },
    ring: { transform: [{ scale: motion.ring }] },
    arrow: { transform: [{ translateY: -(motion.ring - 1) * 60 }] },
  };
};

export const MonsterArt = memo(function MonsterArt({ lift, glide, tilt = 0, ring, ...still }: MonsterStill & { lift: number; glide: number; tilt?: number; ring: number | null }) {
  const spec = MONSTERS[still.kind];
  const height = ART[still.kind].width * still.k * ART[still.kind].aspect;
  const pose = poseOf(spec.gait, still.k, height, still.right, still.stomp, still.windup ?? null, { lift, glide, tilt, ring: ring ?? 1 });
  return <MonsterBody {...still} locked={ring !== null} pose={pose} />;
});

export const MovingMonsterArt = memo(function MovingMonsterArt({ motion, locked, ...still }: MonsterStill & { locked: boolean; motion: { readonly value: MonsterMotion } }) {
  const { gait } = MONSTERS[still.kind];
  const { k, right, stomp } = still;
  const windup = still.windup ?? null;
  const height = ART[still.kind].width * k * ART[still.kind].aspect;
  const body = useAnimatedStyle(() => poseOf(gait, k, height, right, stomp, windup, motion.value).body, [gait, k, height, right, stomp, windup]);
  const shadow = useAnimatedStyle(() => poseOf(gait, k, height, right, stomp, windup, motion.value).shadow, [gait, k, height, right, stomp, windup]);
  const ring = useAnimatedStyle(() => poseOf(gait, k, height, right, stomp, windup, motion.value).ring, [gait, k, height, right, stomp, windup]);
  const arrow = useAnimatedStyle(() => poseOf(gait, k, height, right, stomp, windup, motion.value).arrow, [gait, k, height, right, stomp, windup]);
  return <MonsterBody {...still} locked={locked} pose={{ body, shadow, ring, arrow }} />;
});

type Moved = { body: AnimatedStyle<ImageStyle>; shadow: AnimatedStyle<ViewStyle>; ring: AnimatedStyle<ViewStyle>; arrow: AnimatedStyle<ViewStyle> };

const MonsterBody = ({ k, kind, hit, hp, stomp, bare = false, locked, pose }: MonsterStill & { locked: boolean; pose: Moved }) => {
  const spec = MONSTERS[kind];
  const art = ART[kind];
  const boss = isBossKind(kind);
  const width = art.width * k;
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
      <Reanimated.Image source={art.source} style={[{ position: "absolute", left: -width / 2, top: -height, width, height, opacity: hit ? 0.55 : 1 }, pose.body]} />
      {bare ? null : (
        <>
          <Text style={[styles.monsterLevel, boss && styles.bossLevel, { left: boss ? -70 : -40, top: -height - 30 }]}>{boss ? `${spec.name} Lv. ${spec.level}` : `Lv. ${spec.level}`}</Text>
          <HpBar k={k} top={-height - 30 + LABEL_TO_HP_BAR} share={hpShare(hp, spec.hp)} boss={boss} />
        </>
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
});

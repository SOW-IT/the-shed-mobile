import { memo } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { isBossKind, MONSTERS, STOMP_RADIUS } from "@shared/plains";
import type { SeenMonster } from "@shared/plainsRoom";
import { garden, plains as colours } from "../palette";
import { MONSTER_ART as ART } from "./plainsArt";
import { TILT } from "./plainsCamera";

export const MonsterArt = memo(function MonsterArt({ k, kind, right, hit, lift, glide, hp, ring, stomp, windup = null, bare = false }: { k: number; kind: SeenMonster["kind"]; right: boolean; hit: boolean; lift: number; glide: number; hp: number; ring: number | null; stomp: number | null; windup?: number | null; bare?: boolean }) {
  const spec = MONSTERS[kind];
  const art = ART[kind];
  const boss = isBossKind(kind);
  const width = art.width * k;
  const height = width * art.aspect;
  const windLift = stomp !== null ? Math.sin(Math.min(1, stomp) * Math.PI * 0.85) * 0.28 * k : 0;
  const bob = (spec.gait === "glide" || spec.gait === "slither" ? glide * k : lift * (spec.gait === "hop" || spec.gait === "leap" ? 0.45 : 0.16) * k) + windLift;
  // A special move's wind-up: it crouches and shakes, faster as the move nears (Q84).
  const squash = spec.gait === "bounce" ? 0.14 * (1 - lift) : windup !== null && windup < 1 ? 0.1 * windup : 0;
  const shake = windup !== null && windup < 1 ? Math.sin(windup * 38) * 0.05 * k * windup : 0;
  const stompWidth = STOMP_RADIUS * 2 * k;
  const stompHeight = stompWidth * TILT;
  const trackWidth = (boss ? 1.3 : 0.7) * k;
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
      {ring !== null ? (
        <>
          <View style={[styles.lockRing, { left: -width * 0.75, top: -height * 0.5 - width * 0.55, width: width * 1.5, height: width * 1.1, borderRadius: width, transform: [{ scale: ring }] }]} testID="plains-lock-ring" />
          {/* A target arrow over the level tag, bobbing with the ring, so the lock reads at a glance. */}
          <View style={[styles.lockArrow, { left: -9, top: -height - 52 - (ring - 1) * 60 }]} testID="plains-lock-arrow" />
        </>
      ) : null}
      <View style={[styles.shadow, { left: -width * 0.4, top: -width * 0.08, width: width * 0.8, height: width * 0.16, borderRadius: width, transform: [{ scale: 1 - 0.3 * lift }] }]} />
      <Image
        source={art.source}
        style={{
          position: "absolute",
          left: -width / 2 + shake,
          top: -height - bob + (height * squash) / 2,
          width,
          height,
          opacity: hit ? 0.55 : 1,
          transform: [{ scaleX: (right ? -1 : 1) * (1 + squash) }, { scaleY: 1 - squash }],
        }}
      />
      {bare ? null : (
        <>
          <Text style={[styles.monsterLevel, boss && styles.bossLevel, { left: boss ? -70 : -40, top: -height - 30 }]}>{boss ? `${spec.name} Lv. ${spec.level}` : `Lv. ${spec.level}`}</Text>
          <View style={[styles.monsterTrack, { left: -trackWidth / 2, top: -height - 12, width: trackWidth }]}>
            <View style={[styles.monsterFill, { width: `${(100 * Math.max(0, hp)) / spec.hp}%` }]} />
          </View>
        </>
      )}
    </>
  );
});

const styles = StyleSheet.create({
  stompRing: { position: "absolute", borderWidth: 2.5, borderColor: colours.stompRing, backgroundColor: colours.stompFill, alignItems: "center", justifyContent: "center" },
  stompFill: { backgroundColor: colours.stompFill },
  lockRing: { position: "absolute", borderWidth: 3.5, borderColor: colours.lock },
  lockArrow: { position: "absolute", width: 0, height: 0, borderLeftWidth: 9, borderRightWidth: 9, borderTopWidth: 12, borderLeftColor: "transparent", borderRightColor: "transparent", borderTopColor: colours.lock },
  monsterLevel: { position: "absolute", width: 80, textAlign: "center", color: garden.ink, fontSize: 10, fontWeight: "800" },
  bossLevel: { width: 140, fontSize: 11 },
  monsterTrack: { position: "absolute", height: 4, borderRadius: 2, backgroundColor: colours.monsterTrack, overflow: "hidden" },
  monsterFill: { height: "100%", backgroundColor: colours.hp },
  shadow: { position: "absolute", backgroundColor: garden.shadow },
});

import { memo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { DUNGEON_COPY } from "@shared/plainsDungeonCopy";
import { dungeonFrom, type Look } from "@shared/world";
import { ANCHOR } from "../../lib/anchor";
import { Avatar, figureFor } from "../Person";
import { garden, plains as colours } from "../palette";
import { PersonShade } from "./FootShade";
import { depthOf, type PlainsCamera } from "./plainsCamera";

type Keeper = { id: string; name: string; place: string; x: number; z: number; heading: number; look: Look };

const STILL = { stridePhase: 0, strideAmp: 0 };

export const KEEPER_TAP = 0.9;

export const KeeperArt = memo(function KeeperArt({ cam, keeper }: { cam: PlainsCamera; keeper: Keeper }) {
  const dungeon = dungeonFrom(keeper.place);
  const pose = { x: keeper.x, z: keeper.z, heading: keeper.heading, walking: false, arrivesAt: 0 };
  const figure = figureFor(cam, { ...pose, ...STILL });
  const k = cam.k;
  return (
    <View pointerEvents="none" style={[styles.origin, { zIndex: depthOf(keeper.z) }]} testID={`plains-keeper-${keeper.id.replace("npc:", "")}`}>
      <PersonShade k={k} x={figure.foot.x} y={figure.foot.y} />
      <Avatar figure={figure} pose={pose} look={keeper.look} t={0} seed={1} stride={STILL} doing={null} shadow={false} />
      <View style={[styles.body, { left: figure.foot.x - 1, top: figure.foot.y - 0.75 * k - 1 }]} testID={`plains-keeper-body-${keeper.id.replace("npc:", "")}`} />
      <View style={[styles.tag, { left: figure.foot.x - 80, top: figure.foot.y - 2.05 * k }]}>
        <Text style={styles.tagText} numberOfLines={1}>
          {dungeon ? `🛒 ${keeper.name} (${DUNGEON_COPY[dungeon].tab})` : `🛒 ${keeper.name}`}
        </Text>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  origin: ANCHOR,
  tag: { position: "absolute", width: 160, alignItems: "center" },
  body: { position: "absolute", width: 2, height: 2 },
  tagText: { color: garden.ink, fontSize: 12, fontWeight: "800", backgroundColor: colours.signBoard, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, overflow: "hidden" },
});

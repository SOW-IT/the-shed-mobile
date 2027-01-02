import { StyleSheet, View } from "react-native";
import type { Look } from "@shared/world";
import { ANCHOR } from "../../lib/anchor";
import { bodyPoint, figureFor } from "../Person";
import { ArrowShot, bowTipReach } from "./ClassFx";
import { bowPose } from "./classPoses";
import { ROLL_DROP, ROLL_HIP, ROLL_SQUASH } from "./FighterArt";
import { depthOf, type PlainsCamera } from "./plainsCamera";

const LOOSED = bowPose({ raise: 1, draw: 1, nocked: true, sky: false });

export const FlyingArrow = ({ cam, from, to, rise, age, look, size, kneel, heavy = false, gold = false }: { cam: PlainsCamera; from: { x: number; z: number }; to: { x: number; z: number }; rise: number; age: number; look: Look | null; size: number; kneel: number; heavy?: boolean; gold?: boolean }) => {
  const heading = Math.atan2(to.x - from.x, to.z - from.z);
  const side = Math.sin(heading) < -0.2 ? -1 : 1;
  const figure = figureFor(cam, { ...from, walking: false, heading, arrivesAt: 0, stridePhase: 0, strideAmp: 0 });
  const upright = look ? bodyPoint(figure, look, side * LOOSED.hand[0], LOOSED.hand[1], side * LOOSED.lean) : { x: figure.foot.x + side * LOOSED.hand[0] * figure.s, y: figure.foot.y - LOOSED.hand[1] * figure.up };
  const hip = figure.foot.y - ROLL_HIP * cam.k;
  const hand = { x: upright.x, y: hip + (upright.y - hip) * (1 - ROLL_SQUASH * kneel) + kneel * ROLL_DROP * cam.k };
  const ahead = cam.project([from.x + Math.sin(heading), 0, from.z + Math.cos(heading)]);
  const aim = Math.hypot(ahead.x - figure.foot.x, ahead.y - figure.foot.y) || 1;
  const reach = bowTipReach(cam.k, size);
  const start = { x: hand.x + side * LOOSED.lunge * cam.k + ((ahead.x - figure.foot.x) / aim) * reach, y: hand.y + ((ahead.y - figure.foot.y) / aim) * reach };
  const away = Math.cos(heading) < 0;
  return (
    <View pointerEvents="none" style={[styles.origin, { zIndex: away ? depthOf(from.z) - 1 : depthOf(Math.max(from.z, to.z)) + 1 }]}>
      <ArrowShot cam={cam} start={start} to={to} rise={rise} age={age} heavy={heavy} gold={gold} />
    </View>
  );
};

const styles = StyleSheet.create({
  origin: ANCHOR,
});

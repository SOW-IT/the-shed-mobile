import { Image, StyleSheet, View, type ImageSourcePropType } from "react-native";
import { MONSTERS, type Move } from "@shared/plains";
import { plains as colours } from "../palette";
import { depthOf, TILT, type PlainsCamera } from "./plainsCamera";

const COCONUT = require("../../../assets/images/plains/coconut.png") as ImageSourcePropType;
const COCONUT_SIZE = 0.5;
/** Leaves the monkey's hand this high and lands on the ground; the arc's peak grows with the throw, up to COCONUT_ARC. */
const COCONUT_HAND = 0.9;
const COCONUT_ARC = 1.3;

/** How far through its wind-up (0 to 1) and its flight (0 to 1) a move is at `now`, on the phone's shown clock. */
export const moveProgress = (move: Move, windupMs: number, flightMs: number, now: number) => ({
  wound: Math.max(0, Math.min(1, (now - move.at) / windupMs)),
  flown: Math.max(0, Math.min(1, (now - move.at - windupMs) / flightMs)),
});

/**
 * The red mark a monster's special move puts on the ground from the start of its wind-up until it lands (Daniel,
 * 6 Dec, Q84: "wind-up + ground mark"): a lane for a lunge, a ring for a throw. It fills as the wind-up runs.
 */
export const MoveMark = ({ cam, kind, move, now }: { cam: PlainsCamera; kind: keyof typeof MONSTERS; move: Move; now: number }) => {
  const spec = MONSTERS[kind].move;
  if (!spec) return null;
  const { wound, flown } = moveProgress(move, spec.windupMs, spec.flightMs, now);
  if (flown >= 1) return null;
  const fill = Math.max(0.12, wound);
  if (move.kind === "throw") {
    const at = cam.project([move.to.x, 0, move.to.z]);
    const width = spec.radius * 2 * cam.k;
    const height = width * TILT;
    return (
      <View pointerEvents="none" style={[styles.ring, { left: at.x - width / 2, top: at.y - height / 2, width, height, borderRadius: width / 2 }]} testID="plains-move-mark">
        <View style={{ width: width * fill, height: height * fill, borderRadius: width / 2, backgroundColor: colours.stompFill }} />
      </View>
    );
  }
  const a = cam.project([move.from.x, 0, move.from.z]);
  const b = cam.project([move.to.x, 0, move.to.z]);
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const thick = spec.radius * 2 * cam.k * (TILT + (1 - TILT) * Math.abs((b.x - a.x) / (length || 1)));
  return (
    <View
      pointerEvents="none"
      style={[styles.lane, { left: (a.x + b.x) / 2 - (length + thick) / 2, top: (a.y + b.y) / 2 - thick / 2, width: length + thick, height: thick, borderRadius: thick / 2, transform: [{ rotate: `${Math.atan2(b.y - a.y, b.x - a.x)}rad` }] }]}
      testID="plains-move-mark"
    >
      <View style={{ width: (length + thick) * fill, height: thick, borderRadius: thick / 2, backgroundColor: colours.stompFill }} />
    </View>
  );
};

/** A thrown coconut in the air, from the monkey's hand to the middle of its mark, in an arc. */
export const MoveShot = ({ cam, kind, move, now }: { cam: PlainsCamera; kind: keyof typeof MONSTERS; move: Move; now: number }) => {
  const spec = MONSTERS[kind].move;
  if (!spec || move.kind !== "throw") return null;
  const { flown } = moveProgress(move, spec.windupMs, spec.flightMs, now);
  if (flown <= 0 || flown >= 1) return null;
  const x = move.from.x + (move.to.x - move.from.x) * flown;
  const z = move.from.z + (move.to.z - move.from.z) * flown;
  const arc = Math.min(COCONUT_ARC, 0.4 + 0.25 * Math.hypot(move.to.x - move.from.x, move.to.z - move.from.z));
  const at = cam.project([x, COCONUT_HAND * (1 - flown) + arc * Math.sin(Math.PI * flown), z]);
  const size = COCONUT_SIZE * cam.k;
  return (
    <View pointerEvents="none" style={[styles.shot, { zIndex: depthOf(z) + 1 }]} testID="plains-move-shot">
      <Image source={COCONUT} style={{ position: "absolute", left: at.x - size / 2, top: at.y - size / 2, width: size, height: size, transform: [{ rotate: `${flown * 4 * Math.PI}rad` }] }} />
    </View>
  );
};

const styles = StyleSheet.create({
  ring: { position: "absolute", borderWidth: 2.5, borderColor: colours.stompRing, alignItems: "center", justifyContent: "center" },
  lane: { position: "absolute", borderWidth: 2.5, borderColor: colours.stompRing, justifyContent: "center", overflow: "hidden" },
  shot: { position: "absolute", left: 0, top: 0 },
});

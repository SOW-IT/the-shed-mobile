import { Image, StyleSheet, View, type ImageSourcePropType } from "react-native";
import { markShape, MONSTERS, type Move } from "@shared/plains";
import { plains as colours } from "../palette";
import { depthOf, laneOnScreen, TILT, type PlainsCamera } from "./plainsCamera";

const COCONUT = require("../../../assets/images/plains/coconut.png") as ImageSourcePropType;
const COCONUT_SIZE = 0.38;
/** Leaves the monkey's hand this high and lands on the ground; the arc's peak grows with the throw, up to COCONUT_ARC. */
const COCONUT_HAND = 0.97;
const COCONUT_SIDE = 0.54;
const COCONUT_ARC = 1.3;
const RELEASE_SPECK_UNTIL = 0.3;
const RELEASE_SPECKS = [
  { id: "a", vx: 0.38, vy: 0.3, size: 0.18, leaf: false },
  { id: "b", vx: 0.24, vy: -0.18, size: 0.14, leaf: false },
  { id: "c", vx: 0.46, vy: 0.08, size: 0.16, leaf: true },
] as const;

const coconutSpot = (move: Pick<Move, "from" | "to">, flown: number) => {
  const side = move.to.x > move.from.x ? 1 : -1;
  const fromX = move.from.x + side * COCONUT_SIDE;
  const arc = Math.min(COCONUT_ARC, 0.4 + 0.25 * Math.hypot(move.to.x - fromX, move.to.z - move.from.z));
  return {
    side,
    fromX,
    x: fromX + (move.to.x - fromX) * flown,
    y: COCONUT_HAND * (1 - flown) + arc * Math.sin(Math.PI * flown),
    z: move.from.z + (move.to.z - move.from.z) * flown,
  };
};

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
  if (markShape(move.kind) === "ring") {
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
  const { long, thick, angle } = laneOnScreen(a, b, spec.radius, cam.k);
  return (
    <View
      pointerEvents="none"
      style={[styles.lane, { left: (a.x + b.x) / 2 - long / 2, top: (a.y + b.y) / 2 - thick / 2, width: long, height: thick, borderRadius: thick / 2, transform: [{ rotate: `${angle}rad` }] }]}
      testID="plains-move-mark"
    >
      <View style={{ width: long * fill, height: thick, borderRadius: thick / 2, backgroundColor: colours.stompFill }} />
    </View>
  );
};

/** A thrown coconut in the air, from the monkey's hand to the middle of its mark, in an arc. */
export const MoveShot = ({ cam, kind, move, now }: { cam: PlainsCamera; kind: keyof typeof MONSTERS; move: Move; now: number }) => {
  const spec = MONSTERS[kind].move;
  if (!spec || move.kind !== "throw") return null;
  const { flown } = moveProgress(move, spec.windupMs, spec.flightMs, now);
  if (flown <= 0 || flown >= 1) return null;
  const spot = coconutSpot(move, flown);
  const at = cam.project([spot.x, spot.y, spot.z]);
  const prev = coconutSpot(move, Math.max(0, flown - 0.09));
  const tail = cam.project([prev.x, prev.y, prev.z]);
  const size = COCONUT_SIZE * cam.k;
  const dx = at.x - tail.x;
  const dy = at.y - tail.y;
  const streakLen = Math.hypot(dx, dy);
  const streakThick = size * 0.3;
  const burst = flown < RELEASE_SPECK_UNTIL ? flown / RELEASE_SPECK_UNTIL : null;
  const origin = burst !== null ? cam.project([spot.fromX, COCONUT_HAND, move.from.z]) : null;
  return (
    <View pointerEvents="none" style={[styles.shot, { zIndex: depthOf(spot.z) + 1 }]} testID="plains-move-shot">
      {origin !== null && burst !== null
        ? RELEASE_SPECKS.map((s) => {
            const r = s.size * cam.k * (1 - 0.35 * burst);
            const px = origin.x + spot.side * s.vx * cam.k * burst;
            const py = origin.y - s.vy * cam.k * burst + 0.08 * cam.k * burst * burst;
            return (
              <View
                key={s.id}
                style={{
                  position: "absolute",
                  left: px - (s.leaf ? r * 0.65 : r / 2),
                  top: py - (s.leaf ? r * 0.4 : r / 2),
                  width: s.leaf ? r * 1.3 : r,
                  height: s.leaf ? r * 0.8 : r,
                  borderRadius: r / 2,
                  backgroundColor: s.leaf ? colours.leafLight : colours.dust,
                  opacity: 0.85 * (1 - burst),
                }}
              />
            );
          })
        : null}
      {streakLen > 2 ? (
        <View
          style={{
            position: "absolute",
            left: (at.x + tail.x) / 2 - streakLen / 2,
            top: (at.y + tail.y) / 2 - streakThick / 2,
            width: streakLen,
            height: streakThick,
            borderRadius: streakThick / 2,
            backgroundColor: colours.trail,
            opacity: 0.55 * (1 - flown * 0.75),
            transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
          }}
        />
      ) : null}
      <Image source={COCONUT} style={{ position: "absolute", left: at.x - size / 2, top: at.y - size / 2, width: size, height: size, transform: [{ rotate: `${spot.side * flown * 4 * Math.PI}rad` }] }} />
    </View>
  );
};

const styles = StyleSheet.create({
  ring: { position: "absolute", borderWidth: 2.5, borderColor: colours.stompRing, alignItems: "center", justifyContent: "center" },
  lane: { position: "absolute", borderWidth: 2.5, borderColor: colours.stompRing, justifyContent: "center", overflow: "hidden" },
  shot: { position: "absolute", left: 0, top: 0 },
});

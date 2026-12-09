import { Image, StyleSheet, View, type ImageSourcePropType } from "react-native";
import { avalancheLanes, BOULDER_RADIUS, boulderZ, FIELD_TOP, MAP_ART, markShape, moveSpecOf, shotAt, starMarks, windupOf, type MonsterKind, type Move, type MoveKind, type MoveSpec } from "@shared/plains";
import { plains as colours } from "../palette";
import { THROW_FOLLOW_MS } from "./monsterPose";
import { MONSTER_ART } from "./plainsArt";
import { depthOf, laneOnScreen, TILT, type PlainsCamera } from "./plainsCamera";

type Spot = { x: number; z: number };

const COCONUT = require("../../../assets/images/plains/coconut.png") as ImageSourcePropType;
const COCONUT_SIZE = 0.38;
const BOULDER = require("../../../assets/images/plains/boulder.png") as ImageSourcePropType;
const SAND_CLUMP = require("../../../assets/images/plains/sand-clump.png") as ImageSourcePropType;
/** What a monster throws: a coconut, or (the Golem King) a boulder, or (the Sand Wyrm) a clump of sand, with dust off its hand instead of a leaf. */
type ShotArt = { source: ImageSourcePropType; size: number; leaf: boolean };
const COCONUT_SHOT: ShotArt = { source: COCONUT, size: COCONUT_SIZE, leaf: true };
const SHOT_ART: Partial<Record<MonsterKind, ShotArt>> = { "golem-king": { source: BOULDER, size: 0.62, leaf: false }, "sand-wyrm": { source: SAND_CLUMP, size: 0.6, leaf: false } };
const shotArtOf = (kind: MonsterKind) => SHOT_ART[kind] ?? COCONUT_SHOT;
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

/** How much bigger than a monkey this monster is drawn: its hand, and so where a coconut leaves from, scales with it. */
const handScale = (kind: MonsterKind) => MONSTER_ART[kind].width / MONSTER_ART.monkey.width;

const coconutSpot = (move: Pick<Move, "from" | "to">, flown: number, scale = 1) => {
  const side = move.to.x > move.from.x ? 1 : -1;
  const fromX = move.from.x + side * COCONUT_SIDE * scale;
  const hand = COCONUT_HAND * scale;
  const arc = Math.min(COCONUT_ARC * scale, 0.4 + 0.25 * Math.hypot(move.to.x - fromX, move.to.z - move.from.z));
  return {
    side,
    fromX,
    hand,
    x: fromX + (move.to.x - fromX) * flown,
    y: hand * (1 - flown) + arc * Math.sin(Math.PI * flown),
    z: move.from.z + (move.to.z - move.from.z) * flown,
  };
};

/** How far through its wind-up (0 to 1) and its flight (0 to 1) a move is at `now`, on the phone's shown clock. */
const moveProgress = (move: Move, windupMs: number, flightMs: number, now: number) => ({
  wound: Math.max(0, Math.min(1, (now - move.at) / windupMs)),
  flown: Math.max(0, Math.min(1, (now - move.at - windupMs) / flightMs)),
});

/** One coconut of a barrage in the air or about to land: thrown at `shot.at`, landing `flightMs` later. */
const shotsInFlight = (spec: MoveSpec, move: Move, now: number) => (move.shots ?? []).filter((shot) => now < shot.at + spec.flightMs);

/**
 * What a move's pose plays at `now`: the kind of pose (a star or a barrage throws), how far through its wind-up and its
 * flight. A barrage winds up once, then throws each coconut in turn: a quick follow-through and a quick cock between.
 */
export const poseClock = (monsterKind: MonsterKind, move: Move, now: number): { kind: MoveKind; windup: number; flown: number; flightMs: number } | null => {
  const spec = moveSpecOf(monsterKind, move.kind);
  if (!spec) return null;
  if (spec.kind === "barrage" && spec.shots) {
    const since = now - move.at - spec.windupMs;
    if (since < 0) return { kind: "throw", windup: Math.max(0, (now - move.at) / spec.windupMs), flown: 0, flightMs: spec.flightMs };
    const n = Math.min(spec.shots.count - 1, Math.floor(since / spec.shots.everyMs));
    const after = now - shotAt(spec, move, n);
    const last = n === spec.shots.count - 1;
    if (last || after < THROW_FOLLOW_MS) return { kind: "throw", windup: 1, flown: Math.min(1, after / spec.flightMs), flightMs: spec.flightMs };
    return { kind: "throw", windup: Math.min(0.99, (after - THROW_FOLLOW_MS) / (spec.shots.everyMs - THROW_FOLLOW_MS)), flown: 0, flightMs: spec.flightMs };
  }
  const { wound, flown } = moveProgress(move, windupOf(spec, move), spec.flightMs, now);
  return { kind: spec.kind === "star" ? "throw" : spec.kind, windup: wound, flown, flightMs: spec.flightMs };
};

/** Where a monster mid-move looks: where its latest coconut goes, or where the move lands. */
export const moveAim = (move: Move): Spot => move.shots?.at(-1)?.to ?? move.to;

const Ring = ({ cam, at: spot, radius, fill }: { cam: PlainsCamera; at: Spot; radius: number; fill: number }) => {
  const at = cam.project([spot.x, 0, spot.z]);
  const width = radius * 2 * cam.k;
  const height = width * TILT;
  return (
    <View pointerEvents="none" style={[styles.ring, { left: at.x - width / 2, top: at.y - height / 2, width, height, borderRadius: width / 2 }]} testID="plains-move-mark">
      <View style={{ width: width * fill, height: height * fill, borderRadius: width / 2, backgroundColor: colours.stompFill }} />
    </View>
  );
};

/**
 * The red mark a monster's special move puts on the ground from the start of its wind-up until it lands (Daniel,
 * 6 Dec, Q84: "wind-up + ground mark"): a lane for a lunge, a ring for a throw. It fills as the wind-up runs. A star
 * has a ring for each of its coconuts, and a barrage one for each coconut from when it is thrown until it lands.
 */
export const MoveMark = ({ cam, kind, move, now }: { cam: PlainsCamera; kind: MonsterKind; move: Move; now: number }) => {
  const spec = moveSpecOf(kind, move.kind);
  if (!spec) return null;
  if (spec.kind === "barrage") {
    const flying = shotsInFlight(spec, move, now);
    return flying.length === 0 ? null : (
      <>
        {flying.map((shot) => (
          <Ring key={shot.at} cam={cam} at={shot.to} radius={spec.radius} fill={Math.max(0.12, Math.min(1, (now - shot.at) / spec.flightMs))} />
        ))}
      </>
    );
  }
  const { wound, flown } = moveProgress(move, windupOf(spec, move), spec.flightMs, now);
  if (flown >= 1) return null;
  const fill = Math.max(0.12, wound);
  if (spec.kind === "star") {
    return (
      <>
        {starMarks(spec, move).map((mark) => (
          <Ring key={`${mark.x},${mark.z}`} cam={cam} at={mark} radius={spec.radius} fill={fill} />
        ))}
      </>
    );
  }
  const shape = markShape(move.kind);
  if (shape === "ring") return <Ring cam={cam} at={move.to} radius={spec.radius} fill={fill} />;
  if (shape === "cone") return <Cone cam={cam} move={move} spec={spec} fill={fill} />;
  if (shape === "lanes") {
    return (
      <>
        {avalancheLanes(spec, move).map((x) => (
          <Lane key={x} cam={cam} from={{ x, z: FIELD_TOP }} to={{ x, z: MAP_ART.maxZ }} radius={spec.radius} fill={fill} />
        ))}
      </>
    );
  }
  return <Lane cam={cam} from={move.from} to={move.to} radius={spec.radius} fill={fill} />;
};

const Lane = ({ cam, from, to, radius, fill }: { cam: PlainsCamera; from: Spot; to: Spot; radius: number; fill: number }) => {
  const a = cam.project([from.x, 0, from.z]);
  const b = cam.project([to.x, 0, to.z]);
  const { long, thick, angle } = laneOnScreen(a, b, radius, cam.k);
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

/**
 * A breath's cone on the ground (the Great Yeti's ice breath): a wedge from the monster out to its reach, drawn as a
 * triangle (a View's right border, its top and bottom borders clear), with a second one growing inside as it winds up.
 */
const Cone = ({ cam, move, spec, fill }: { cam: PlainsCamera; move: Move; spec: MoveSpec; fill: number }) => {
  const a = cam.project([move.from.x, 0, move.from.z]);
  const b = cam.project([move.to.x, 0, move.to.z]);
  const { thick, angle } = laneOnScreen(a, b, spec.reach * Math.sin(spec.cone ?? 0), cam.k);
  const long = Math.hypot(b.x - a.x, b.y - a.y);
  const wedge = (share: number, colour: string) => {
    const length = long * share;
    const half = (thick / 2) * share;
    const cx = a.x + Math.cos(angle) * (length / 2);
    const cy = a.y + Math.sin(angle) * (length / 2);
    return (
      <View
        style={{
          position: "absolute",
          left: cx - length / 2,
          top: cy - half,
          width: 0,
          height: 0,
          borderTopWidth: half,
          borderBottomWidth: half,
          borderRightWidth: length,
          borderTopColor: "transparent",
          borderBottomColor: "transparent",
          borderRightColor: colour,
          transform: [{ rotate: `${angle}rad` }],
        }}
      />
    );
  };
  return (
    <View pointerEvents="none" style={styles.shot} testID="plains-move-mark">
      {wedge(1, colours.stompFill)}
      {wedge(fill, colours.stompFill)}
    </View>
  );
};

/**
 * Thrown coconuts in the air, from the monkey's hand to the middle of their marks, in an arc: one for a throw, one for
 * each of a star's rings, and each of a barrage's that is in the air.
 */
export const MoveShot = ({ cam, kind, move, now }: { cam: PlainsCamera; kind: MonsterKind; move: Move; now: number }) => {
  const spec = moveSpecOf(kind, move.kind);
  if (!spec) return null;
  const scale = handScale(kind);
  const art = shotArtOf(kind);
  if (spec.kind === "barrage") {
    return (
      <>
        {shotsInFlight(spec, move, now).map((shot) => (
          <Coconut key={shot.at} cam={cam} from={move.from} to={shot.to} flown={(now - shot.at) / spec.flightMs} scale={scale} art={art} />
        ))}
      </>
    );
  }
  if (spec.kind === "avalanche") return <Boulders cam={cam} move={move} spec={spec} now={now} />;
  if (spec.kind !== "throw" && spec.kind !== "star") return null;
  const { flown } = moveProgress(move, windupOf(spec, move), spec.flightMs, now);
  if (spec.kind === "star") {
    return (
      <>
        {starMarks(spec, move).map((mark) => (
          <Coconut key={`${mark.x},${mark.z}`} cam={cam} from={move.from} to={mark} flown={flown} scale={scale} art={art} />
        ))}
      </>
    );
  }
  return <Coconut cam={cam} from={move.from} to={move.to} flown={flown} scale={scale} art={art} />;
};

/** An avalanche's boulders, one a lane, rolling down the field from the fence once its wind-up is over. */
const Boulders = ({ cam, move, spec, now }: { cam: PlainsCamera; move: Move; spec: MoveSpec; now: number }) => {
  const { flown } = moveProgress(move, windupOf(spec, move), spec.flightMs, now);
  if (flown <= 0 || flown >= 1) return null;
  const z = boulderZ(flown);
  const size = BOULDER_RADIUS * 2 * cam.k;
  return (
    <>
      {avalancheLanes(spec, move).map((x) => {
        const at = cam.project([x, BOULDER_RADIUS, z]);
        return (
          <View key={x} pointerEvents="none" style={[styles.shot, { zIndex: depthOf(z) + 1 }]} testID="plains-move-shot">
            <Image source={BOULDER} style={{ position: "absolute", left: at.x - size / 2, top: at.y - size / 2, width: size, height: size, transform: [{ rotate: `${flown * 6 * Math.PI}rad` }] }} />
          </View>
        );
      })}
    </>
  );
};

const Coconut = ({ cam, from, to, flown, scale, art }: { cam: PlainsCamera; from: Spot; to: Spot; flown: number; scale: number; art: ShotArt }) => {
  if (flown <= 0 || flown >= 1) return null;
  const move = { from, to };
  const spot = coconutSpot(move, flown, scale);
  const at = cam.project([spot.x, spot.y, spot.z]);
  const prev = coconutSpot(move, Math.max(0, flown - 0.09), scale);
  const tail = cam.project([prev.x, prev.y, prev.z]);
  const size = art.size * cam.k;
  const dx = at.x - tail.x;
  const dy = at.y - tail.y;
  const streakLen = Math.hypot(dx, dy);
  const streakThick = size * 0.3;
  const burst = flown < RELEASE_SPECK_UNTIL ? flown / RELEASE_SPECK_UNTIL : null;
  const origin = burst !== null ? cam.project([spot.fromX, spot.hand, move.from.z]) : null;
  return (
    <View pointerEvents="none" style={[styles.shot, { zIndex: depthOf(spot.z) + 1 }]} testID="plains-move-shot">
      {origin !== null && burst !== null
        ? RELEASE_SPECKS.map((s) => {
            const leaf = s.leaf && art.leaf;
            const r = s.size * cam.k * (1 - 0.35 * burst);
            const px = origin.x + spot.side * s.vx * cam.k * burst;
            const py = origin.y - s.vy * cam.k * burst + 0.08 * cam.k * burst * burst;
            return (
              <View
                key={s.id}
                style={{
                  position: "absolute",
                  left: px - (leaf ? r * 0.65 : r / 2),
                  top: py - (leaf ? r * 0.4 : r / 2),
                  width: leaf ? r * 1.3 : r,
                  height: leaf ? r * 0.8 : r,
                  borderRadius: r / 2,
                  backgroundColor: leaf ? colours.leafLight : colours.dust,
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
      <Image source={art.source} style={{ position: "absolute", left: at.x - size / 2, top: at.y - size / 2, width: size, height: size, transform: [{ rotate: `${spot.side * flown * 4 * Math.PI}rad` }] }} />
    </View>
  );
};

const styles = StyleSheet.create({
  ring: { position: "absolute", borderWidth: 2.5, borderColor: colours.stompRing, alignItems: "center", justifyContent: "center" },
  lane: { position: "absolute", borderWidth: 2.5, borderColor: colours.stompRing, justifyContent: "center", overflow: "hidden" },
  shot: { position: "absolute", left: 0, top: 0 },
});

import { Fragment } from "react";
import { Image, Platform, StyleSheet, View, type ImageSourcePropType } from "react-native";
import { ribbonPath, crossLanes, fanMarks, sweepAim, avalancheLanes, BOULDER_RADIUS, flightOf, flyHigh, MOTH_DUST_CORE, breathMarkCorners, boulderZ, edgesOf, artOf, markShape, moveSpecFor, shotAt, starMarks, windupOf, type MonsterKind, type Move, type MoveKind, type MoveSpec, type PlainsMap, type Shot, isMiniKind, plainKind } from "@shared/plains";
import { plains as colours } from "../palette";
import { bandEdges, roundEnds } from "./bandEdges";
import { THROW_FOLLOW_MS } from "./monsterPose";
import { inPlainRed } from "./plainRed";
import { MONSTER_ART, SPOIL_ART, SUGAR_CUBE, LIT_LAMP } from "./plainsArt";
import { depthOf, laneOnScreen, TILT, type PlainsCamera } from "./plainsCamera";
import { EDGE_ONLY, Streak } from "./fxParts";
import { warned } from "./warned";

type Spot = { x: number; z: number };

const COCONUT = require("../../../assets/images/plains/coconut.png") as ImageSourcePropType;
const COCONUT_SIZE = 0.38;
const BOULDER = require("../../../assets/images/plains/boulder.png") as ImageSourcePropType;
const SAND_CLUMP = require("../../../assets/images/plains/sand-clump.png") as ImageSourcePropType;
const GUST = require("../../../assets/images/plains/gust.png") as ImageSourcePropType;
const RAINDROP = require("../../../assets/images/plains/raindrop.png") as ImageSourcePropType;
const SNOWBALL = require("../../../assets/images/plains/snowball.png") as ImageSourcePropType;
const BOLT = require("../../../assets/images/plains/bolt.png") as ImageSourcePropType;
/** What a monster throws: a coconut, or one of SHOT_ART, with dust off its hand instead of a leaf. */
type ShotArt = { source: ImageSourcePropType; size: number; leaf: boolean };
const COCONUT_SHOT: ShotArt = { source: COCONUT, size: COCONUT_SIZE, leaf: true };
const SHOT_ART: Partial<Record<MonsterKind, ShotArt>> = {
  "golem-king": { source: BOULDER, size: 0.62, leaf: false },
  "sand-wyrm": { source: SAND_CLUMP, size: 0.6, leaf: false },
  spiderling: { source: SPOIL_ART["spider-silk"], size: 0.44, leaf: false },
  "crystal-spider": { source: SPOIL_ART["spider-silk"], size: 0.72, leaf: false },
  "runaway-engine": { source: SPOIL_ART["wisp-ember"], size: 0.6, leaf: false },
  "canopic-jar": { source: SAND_CLUMP, size: 0.4, leaf: false },
  "giant-snail": { source: SPOIL_ART["slime-gel"], size: 0.5, leaf: false },
  "giant-bull": { source: BOULDER, size: 0.5, leaf: false },
  skeleton: { source: SPOIL_ART["old-bone"], size: 0.45, leaf: false },
  "glow-worm": { source: SPOIL_ART["glow-sac"], size: 0.4, leaf: false },
  "tile-gecko": { source: SPOIL_ART["roof-tile"], size: 0.5, leaf: false },
  "paper-parasol": { source: RAINDROP, size: 0.42, leaf: false },
  "mop-bucket": { source: RAINDROP, size: 0.4, leaf: false },
  snowman: { source: SNOWBALL, size: 0.46, leaf: false },
  thistle: { source: SPOIL_ART["thistle-burr"], size: 0.4, leaf: false },
  glowcap: { source: SPOIL_ART["glow-spores"], size: 0.44, leaf: false },
  "prickly-pear": { source: SPOIL_ART["cactus-fruit"], size: 0.42, leaf: false },
  "quartz-tortoise": { source: SPOIL_ART.amethyst, size: 0.42, leaf: false },
  cairn: { source: SPOIL_ART["mossy-pebble"], size: 0.42, leaf: false },
  "idol-fire": { source: SPOIL_ART["wisp-ember"], size: 0.6, leaf: false },
  "temple-idol": { source: BOULDER, size: 0.62, leaf: false },
  "cellar-kettle": { source: SUGAR_CUBE, size: 0.42, leaf: false },
  "quarry-lantern": { source: LIT_LAMP, size: 0.62, leaf: false },
  "quarry-lantern-blue": { source: LIT_LAMP, size: 0.7, leaf: false },
  "temple-idol-angry": { source: SPOIL_ART["wisp-ember"], size: 0.75, leaf: false },
  "fuse-sprite": { source: SPOIL_ART["wisp-ember"], size: 0.36, leaf: false },
  "suitcase-mimic": { source: SPOIL_ART["odd-boot"], size: 0.6, leaf: false },
  "sky-ray": { source: GUST, size: 0.8, leaf: false },
  thunderhead: { source: BOLT, size: 0.55, leaf: false },
  "paper-dragon": { source: SPOIL_ART["wisp-ember"], size: 0.5, leaf: false },
};
const shotArtOf = (kind: MonsterKind) => {
  const art = SHOT_ART[plainKind(kind)] ?? COCONUT_SHOT;
  return isMiniKind(kind) ? { ...art, size: (art.size * MONSTER_ART[kind].width) / MONSTER_ART[plainKind(kind)].width } : art;
};
export const throwsCoconuts = (kind: MonsterKind) => SHOT_ART[plainKind(kind)] === undefined;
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
  const spec = moveSpecFor(monsterKind, move);
  if (!spec) return null;
  // The vulture lets its bones go as it glides: no throw, its wings held as they are (`hawkHeight` brings it down).
  if (spec.kind === "barrage" && spec.high !== undefined) return { kind: "drop", windup: Math.max(0, Math.min(1, (now - move.at) / spec.windupMs)), flown: 0, flightMs: spec.flightMs };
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
  return { kind: spec.kind === "star" || spec.kind === "fan" ? "throw" : spec.kind, windup: wound, flown, flightMs: spec.flightMs };
};

/** Where a monster mid-move looks: where its latest coconut goes, or where the move lands. */
export const moveAim = (move: Move): Spot => move.shots?.at(-1)?.to ?? move.to;

// Keep the outside edge on the room's hit radius. The symbols sit near the rim so
// a fighter standing in the middle cannot hide the warning, even with the bird offscreen.
const FlyerWarning = ({ kind, r, k, fill }: { kind: MonsterKind; r: number; k: number; fill: number }) => {
  if (kind === "bat") {
    return (
      <View style={styles.centre}>
        {[-1, 1].map((side) => (
          <View key={side} style={{ position: "absolute", left: r * (side * 0.48 - 0.12), top: -r * TILT * 0.86, borderLeftWidth: r * 0.12, borderRightWidth: r * 0.12, borderTopWidth: r * (0.27 + fill * 0.18), borderColor: "transparent", borderTopColor: colours.stompRing }} />
        ))}
      </View>
    );
  }
  if (plainKind(kind) === "lamp-moth") {
    const inner = k * MOTH_DUST_CORE;
    return <View style={{ position: "absolute", width: inner * 2, height: inner * 2 * TILT, borderRadius: inner, borderWidth: 2, borderColor: colours.starCore, backgroundColor: colours.starFill }} />;
  }
  if (kind !== "cave-wisp") return null;
  return (
    <View style={styles.centre}>
      {[0, 1, 2, 3].map((i) => {
        const a = (i + fill) * Math.PI / 2;
        return <View key={i} style={{ position: "absolute", left: (Math.cos(a) * 0.8 - 0.09) * r, top: (Math.sin(a) * 0.8 * TILT - 0.09) * r, width: r * 0.18, height: r * 0.18, borderRadius: r, backgroundColor: colours.glow }} />;
      })}
    </View>
  );
};

/** The rim of a bird's circle at dusk (`dusk` in mapMoods.ts): thicker than the 2.5 it has elsewhere. */
const DUSK_RIM = 4;

const Ring = ({ cam, at: spot, radius, fill, owner, kind, plain = false, dusk = false, follows = false }: { kind?: MonsterKind; /** Red alone: a bird's. */ plain?: boolean; /** At dusk, where a bird's red is brighter. */ dusk?: boolean; follows?: boolean; cam: PlainsCamera; at: Spot; radius: number; fill: number; owner: number }) => {
  const at = cam.project([spot.x, 0, spot.z]);
  const width = radius * 2 * cam.k;
  const height = width * TILT;
  const dark = plain && dusk;
  // Within the rim, so a full circle's fill doesn't dull it.
  const rim = dark ? DUSK_RIM * 2 : 0;
  const corner = { x: at.x - width / 2, y: at.y - height / 2 };
  const place = follows ? { left: 0, top: 0, transform: [{ translateX: corner.x }, { translateY: corner.y }] } : { left: corner.x, top: corner.y };
  return (
    <View pointerEvents="none" style={[styles.ring, plain ? null : warned.edge, dark ? styles.dusk : null, place, { width, height, borderRadius: width / 2 }]} testID={markId(owner)}>
      <View style={{ width: (width - rim) * fill, height: (height - rim) * fill, borderRadius: width / 2, backgroundColor: dark ? colours.duskFill : plain ? colours.stompFill : colours.warnFill }} />
      {plain ? null : <View style={[warned.line, { borderRadius: width / 2 }]} />}
      {kind ? <FlyerWarning kind={kind} r={width / 2} k={cam.k} fill={fill} /> : null}
    </View>
  );
};

/** A move mark's test ID, with its monster's id: a check can tell one monster's marks from another's (CodeRabbit on #880). */
const markId = (owner: number) => `plains-move-mark-${owner}`;

/**
 * The red mark a monster's special move puts on the ground from the start of its wind-up until it lands (Daniel,
 * 6 Dec, Q84: "wind-up + ground mark"): a lane for a lunge, a ring for a throw. It fills as the wind-up runs. A star
 * has a ring for each of its coconuts, and a barrage one for each coconut from when it is thrown until it lands.
 * `dusk`: the map is lit as dusk (mapMoods.ts), where a bird's red is brighter.
 */
export const MoveMark = ({ cam, map, kind, move, now, owner, dusk = false }: { dusk?: boolean; cam: PlainsCamera; map: PlainsMap; kind: MonsterKind; move: Move; now: number; owner: number }) => {
  const spec = moveSpecFor(kind, move);
  if (!spec) return null;
  const plain = inPlainRed(kind);
  if (spec.kind === "barrage") {
    const flying = shotsInFlight(spec, move, now);
    // A flier's (the vulture's) first bone is marked from the start of its wind-up, where it will fall: the mark follows
    // whoever it chases until the bone is let go (Fable on #984).
    if (flying.length === 0 && flightOf(kind) === spec && !move.shots?.length && now < shotAt(spec, move, 0)) {
      return <Ring cam={cam} at={move.to} radius={spec.radius} fill={Math.max(0.12, Math.min(1, (now - move.at) / spec.windupMs))} owner={owner} plain={plain} dusk={dusk} follows />;
    }
    return flying.length === 0 ? null : (
      <>
        {flying.map((shot) => (
          <Ring key={shot.at} cam={cam} at={shot.to} radius={spec.radius} fill={Math.max(0.12, Math.min(1, (now - shot.at) / spec.flightMs))} owner={owner} plain={plain} dusk={dusk} />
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
        {starMarks(spec, move, map).map((mark) => (
          <Ring key={`${mark.x},${mark.z}`} cam={cam} at={mark} radius={spec.radius} fill={fill} owner={owner} />
        ))}
      </>
    );
  }
  // The flame's mark turns with it, all the way round to where it stops.
  if (spec.kind === "sweep") return <Cone cam={cam} move={{ from: move.from, to: sweepAim(move, spec, now) }} spec={spec} fill={fill} owner={owner} />;
  if (spec.kind === "fan") {
    return (
      <>
        {fanMarks(spec, move, map).map((mark) => (
          <Ring key={`${mark.x},${mark.z}`} cam={cam} at={mark} radius={spec.radius} fill={fill} owner={owner} />
        ))}
      </>
    );
  }
  if (spec.kind === "cross") {
    return (
      <>
        {crossLanes(spec, move).map((cut) => (
          <Lane key={`${cut.from.x},${cut.from.z}`} cam={cam} from={cut.from} to={cut.to} radius={spec.radius} fill={fill} owner={owner} />
        ))}
      </>
    );
  }
  const shape = markShape(move.kind);
  if (shape === "none") return null;
  if (shape === "ring") return <Ring kind={kind} cam={cam} at={move.to} radius={spec.radius} fill={fill} owner={owner} plain={plain} dusk={dusk} />;
  if (shape === "cone") return <Cone cam={cam} move={move} spec={spec} fill={fill} owner={owner} />;
  if (shape === "ribbon") return <Ribbon cam={cam} path={ribbonPath(spec, move, map)} radius={spec.radius} fill={fill} owner={owner} />;
  if (shape === "coil") return <Coil cam={cam} at={move.to} inner={spec.inner ?? 0} outer={spec.radius} fill={fill} owner={owner} />;
  if (shape === "lanes") {
    return (
      <>
        {avalancheLanes(spec, move, map).map((x) => (
          <Lane key={x} cam={cam} from={{ x, z: edgesOf(map).minZ }} to={{ x, z: artOf(map).maxZ }} radius={spec.radius} fill={fill} owner={owner} />
        ))}
      </>
    );
  }
  return (
    <>
      <Lane cam={cam} from={move.from} to={move.to} radius={spec.radius} fill={fill} owner={owner} plain={plain} dusk={dusk} />
      {spec.high !== undefined ? <StrafeArrows cam={cam} move={move} radius={spec.radius} fill={fill} dusk={dusk} /> : null}
    </>
  );
};

/** The hawk's strafe: chevrons down its lane, the way it will come, brighter as the wind-up runs. */
const StrafeArrows = ({ cam, move, radius, fill, dusk }: { dusk: boolean; cam: PlainsCamera; move: Move; radius: number; fill: number }) => {
  const a = cam.project([move.from.x, 0, move.from.z]);
  const b = cam.project([move.to.x, 0, move.to.z]);
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const size = radius * cam.k * 0.7;
  return (
    <View pointerEvents="none" style={styles.shot} testID="plains-strafe-arrows">
      {[0.3, 0.5, 0.7, 0.9].map((part) => (
        <View
          key={part}
          style={{ position: "absolute", left: a.x + (b.x - a.x) * part - size / 2, top: a.y + (b.y - a.y) * part - size / 2, width: size, height: size, borderTopWidth: 3, borderRightWidth: 3, borderColor: dusk ? colours.duskRing : colours.stompRing, opacity: 0.3 + 0.7 * fill, transform: [{ rotate: `${angle + Math.PI / 4}rad` }] }}
        />
      ))}
    </View>
  );
};

const POST_TALL = 0.9;
/** The stray kite's post, and its string up to the kite: how far it can come after you. */
export const KiteString = ({ cam, post, kite, high }: { cam: PlainsCamera; post: Spot; kite: Spot; high: number }) => {
  const foot = cam.project([post.x, 0, post.z]);
  const top = cam.project([post.x, POST_TALL, post.z]);
  const end = cam.project([kite.x, high + 0.4, kite.z]);
  const long = Math.hypot(end.x - top.x, end.y - top.y);
  const thick = Math.max(3, cam.k * 0.12);
  return (
    <View pointerEvents="none" style={styles.shot} testID="plains-kite-string">
      <View style={{ position: "absolute", left: foot.x - thick / 2, top: top.y, width: thick, height: foot.y - top.y, borderRadius: thick / 2, backgroundColor: colours.kitePost }} />
      <View style={{ position: "absolute", left: (top.x + end.x) / 2 - long / 2, top: (top.y + end.y) / 2 - 1, width: long, height: 2, backgroundColor: colours.kiteString, transform: [{ rotate: `${Math.atan2(end.y - top.y, end.x - top.x)}rad` }] }} />
    </View>
  );
};

/** A lane on the ground, filling from its start as `fill` goes to 1: a monster's lunge, or a train's warning on The Metro (`testID` its own). */
export const Lane = ({ cam, from, to, radius, fill, owner, plain = false, dusk = false, testID = markId(owner) }: { /** Red alone: a bird's. */ plain?: boolean; /** At dusk, where a bird's red is brighter. */ dusk?: boolean; cam: PlainsCamera; from: Spot; to: Spot; radius: number; fill: number; owner: number; testID?: string }) => {
  const a = cam.project([from.x, 0, from.z]);
  const b = cam.project([to.x, 0, to.z]);
  const { long, thick, angle } = laneOnScreen(a, b, radius, cam.k);
  return (
    <View
      pointerEvents="none"
      style={[styles.lane, plain ? null : warned.edge, plain && dusk ? styles.duskLane : null, { left: (a.x + b.x) / 2 - long / 2, top: (a.y + b.y) / 2 - thick / 2, width: long, height: thick, borderRadius: thick / 2, transform: [{ rotate: `${angle}rad` }] }]}
      testID={testID}
    >
      <View style={{ width: long * fill, height: thick, borderRadius: thick / 2, backgroundColor: plain ? colours.stompFill : colours.warnFill }} />
      {plain ? null : <View style={[warned.line, { borderRadius: thick / 2 }]} />}
    </View>
  );
};

/**
 * A breath's cone on the ground (the Great Yeti's ice breath), with a second one growing inside it as it winds up:
 * the triangle `breathMarkCorners` gives, projected corner by corner, so it stays true to the ground on a slant.
 */
const Cone = ({ cam, move, spec, fill, owner }: { cam: PlainsCamera; move: Pick<Move, "from" | "to">; spec: MoveSpec; fill: number; owner: number }) => {
  const onScreen = (share: number) => breathMarkCorners(move, spec, share).map((p) => cam.project([p.x, 0, p.z]));
  return (
    <View pointerEvents="none" style={styles.shot} testID={markId(owner)}>
      <ScreenTriangle corners={onScreen(1)} colour={colours.warnFill} />
      <ScreenTriangle corners={onScreen(Math.max(0.12, fill))} colour={colours.warnFill} />
      <Outline corners={onScreen(1)} />
    </View>
  );
};

type ScreenSpot = { x: number; y: number };

/** A curved band on the ground (the Paper Dragon's S), filling from its start as it winds up. */
const Ribbon = ({ cam, path, radius, fill, owner }: { cam: PlainsCamera; path: readonly Spot[]; radius: number; fill: number; owner: number }) => {
  const [left, right] = bandEdges(path, radius).map((edge) => edge.map((p) => cam.project([p.x, 0, p.z])));
  const parts = path.slice(1).map((_, i) => i);
  const last = path.length - 1;
  const quads = parts.map((i) => ({ at: `${path[i].x},${path[i].z}`, corners: [left[i], left[i + 1], right[i], right[i + 1]] as const }));
  const caps = roundEnds(path, radius).map((arc, end) => {
    const middle = path[end * last];
    const spots = arc.map((p) => cam.project([p.x, 0, p.z]));
    return { at: `cap${end}`, full: end, middle: cam.project([middle.x, 0, middle.z]), sides: spots.slice(1).map((b, i) => [spots[i], b] as const) };
  });
  const rim: (readonly [ScreenSpot, ScreenSpot])[] = [...parts.flatMap((i) => [[left[i], left[i + 1]], [right[i], right[i + 1]]] as const), ...caps.flatMap(({ sides }) => sides)];
  return (
    <View pointerEvents="none" style={styles.shot} testID={markId(owner)}>
      {(["band", "filled"] as const).map((coat) =>
        quads.slice(0, coat === "band" ? last : Math.ceil(fill * last)).map(({ at, corners: [a, b, c, d] }) => (
          <Fragment key={`${coat}:${at}`}>
            <ScreenTriangle corners={[a, b, c]} colour={colours.warnFill} />
            <ScreenTriangle corners={[c, d, b]} colour={colours.warnFill} />
          </Fragment>
        )),
      )}
      {(["band", "filled"] as const).map((coat) =>
        caps.filter(({ full }) => coat === "band" || fill >= full).map(({ at, middle, sides }) => sides.map(([a, b]) => <ScreenTriangle key={`${coat}:${at}:${a.x},${a.y}`} corners={[middle, a, b]} colour={colours.warnFill} />)),
      )}
      {OUTLINE.map(({ colour, thick }) => rim.filter(([a, b]) => Math.hypot(b.x - a.x, b.y - a.y) > 0.01).map(([a, b]) => <Streak key={`${colour}${a.x},${a.y},${b.x},${b.y}`} a={a} b={b} thick={thick} colour={colour} opacity={1} />))}
    </View>
  );
};

/** A ring of fire with a safe middle (the Paper Dragon's coil): its band fills inwards as it winds up. */
const Coil = ({ cam, at, inner, outer, fill, owner }: { cam: PlainsCamera; at: Spot; inner: number; outer: number; fill: number; owner: number }) => {
  const middle = cam.project([at.x, 0, at.z]);
  const oval = (to: number, thick: number, colour: string, key: string) => (
    <View key={key} style={{ ...EDGE_ONLY, position: "absolute", left: middle.x - to * cam.k, top: middle.y - to * cam.k, width: 2 * to * cam.k, height: 2 * to * cam.k, borderRadius: to * cam.k, borderWidth: thick, borderColor: colour, transform: [{ scaleY: TILT }] }} />
  );
  return (
    <View pointerEvents="none" style={styles.shot} testID={markId(owner)}>
      {oval(outer, (outer - inner) * cam.k, colours.warnFill, "band")}
      {oval(outer, Math.max(0.12, fill) * (outer - inner) * cam.k, colours.warnFill, "filled")}
      {OUTLINE.map(({ colour, thick }) => [oval(outer, thick, colour, `${colour}outer`), oval(inner, thick, colour, `${colour}inner`)])}
    </View>
  );
};

const SIDES = [[0, 1], [1, 2], [2, 0]] as const;
const OUTLINE = [
  { colour: colours.warnDeep, thick: 6.5 },
  { colour: colours.warnLight, thick: 2 },
];
/** The cone's edge, as its fill alone can be too near the ground: the light line of `warned`, in its dark one. */
const Outline = ({ corners }: { corners: readonly ScreenSpot[] }) => (
  <>
    {OUTLINE.map(({ colour, thick }) => SIDES.map(([a, b]) => <Streak key={`${colour}${a}`} a={corners[a]} b={corners[b]} thick={thick} colour={colour} opacity={1} />))}
  </>
);

/**
 * A triangle on screen through three points, as two right triangles: split by the height from the corner with the
 * widest angle, whose foot always lies on the side across from it. Each half is a View's coloured bottom border with
 * a clear side border, rotated into place round its right angle.
 */
const ScreenTriangle = ({ corners, colour }: { corners: readonly ScreenSpot[]; colour: string }) => {
  const sides = [0, 1, 2].map((i) => {
    const [a, b] = [corners[(i + 1) % 3], corners[(i + 2) % 3]];
    return Math.hypot(b.x - a.x, b.y - a.y);
  });
  const top = sides.indexOf(Math.max(...sides));
  const apex = corners[top];
  const [b, c] = [corners[(top + 1) % 3], corners[(top + 2) % 3]];
  const bc = { x: c.x - b.x, y: c.y - b.y };
  const across = bc.x * bc.x + bc.y * bc.y;
  if (across < 1e-6) return null;
  const t = ((apex.x - b.x) * bc.x + (apex.y - b.y) * bc.y) / across;
  const foot = { x: b.x + bc.x * t, y: b.y + bc.y * t };
  return (
    <>
      <RightTriangle corner={foot} up={apex} along={b} colour={colour} />
      <RightTriangle corner={foot} up={apex} along={c} colour={colour} />
    </>
  );
};

/** A right triangle on screen: its right angle at `corner`, one leg out to `up`, the other out to `along`. */
const RightTriangle = ({ corner, up, along, colour }: { corner: ScreenSpot; up: ScreenSpot; along: ScreenSpot; colour: string }) => {
  const toUp = { x: up.x - corner.x, y: up.y - corner.y };
  const toAlong = { x: along.x - corner.x, y: along.y - corner.y };
  const tall = Math.hypot(toUp.x, toUp.y);
  const wide = Math.hypot(toAlong.x, toAlong.y);
  if (tall < 0.5 || wide < 0.5) return null;
  // Unrotated, the leg to `up` points up the screen; turned by `angle`, (0, -1) becomes the way to `up`.
  const angle = Math.atan2(toUp.x, -toUp.y);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  // Which way the other leg runs before turning: left (the right angle at the box's bottom right) or right.
  const left = -cos * toAlong.x - sin * toAlong.y > 0;
  const offset = { x: left ? wide / 2 : -wide / 2, y: tall / 2 };
  const middle = { x: corner.x - (offset.x * cos - offset.y * sin), y: corner.y - (offset.x * sin + offset.y * cos) };
  const box = { position: "absolute", left: middle.x - wide / 2, top: middle.y - tall / 2, transform: [{ rotate: `${angle}rad` }] } as const;
  if (Platform.OS === "ios") {
    const slope = Math.hypot(wide, tall);
    const deep = (wide * tall) / slope + 1;
    const inward = { x: ((left ? tall : -tall) / slope) * (deep / 2), y: (wide / slope) * (deep / 2) };
    return (
      <View style={{ ...box, width: wide, height: tall, overflow: "hidden" }}>
        <View style={{ position: "absolute", left: wide / 2 + inward.x - slope / 2, top: tall / 2 + inward.y - deep / 2, width: slope, height: deep, backgroundColor: colour, transform: [{ rotate: `${Math.atan2(left ? -tall : tall, wide)}rad` }] }} />
      </View>
    );
  }
  return (
    <View
      style={{
        ...box,
        width: 0,
        height: 0,
        borderBottomWidth: tall,
        borderBottomColor: colour,
        ...(left ? { borderLeftWidth: wide, borderLeftColor: "transparent" } : { borderRightWidth: wide, borderRightColor: "transparent" }),
      }}
    />
  );
};

/**
 * Thrown coconuts in the air, from the monkey's hand to the middle of their marks, in an arc: one for a throw, one for
 * each of a star's rings, and each of a barrage's that is in the air.
 */
export const MoveShot = ({ cam, map, kind, move, now }: { cam: PlainsCamera; map: PlainsMap; kind: MonsterKind; move: Move; now: number }) => {
  const spec = moveSpecFor(kind, move);
  if (!spec) return null;
  const scale = handScale(kind);
  const art = shotArtOf(kind);
  if (spec.kind === "barrage") {
    return (
      <>
        {shotsInFlight(spec, move, now).map((shot) =>
          shot.from ? (
            <FallingBone key={shot.at} cam={cam} shot={shot} from={shot.from} high={flyHigh(kind)} flown={(now - shot.at) / spec.flightMs} />
          ) : (
            <Coconut key={shot.at} cam={cam} from={move.from} to={shot.to} flown={(now - shot.at) / spec.flightMs} scale={scale} art={art} />
          ),
        )}
      </>
    );
  }
  if (spec.kind === "avalanche") return <Boulders cam={cam} map={map} move={move} spec={spec} now={now} />;
  if (spec.kind !== "throw" && spec.kind !== "star" && spec.kind !== "fan") return null;
  const { flown } = moveProgress(move, windupOf(spec, move), spec.flightMs, now);
  if (spec.kind === "star" || spec.kind === "fan") {
    return (
      <>
        {(spec.kind === "fan" ? fanMarks : starMarks)(spec, move, map).map((mark) => (
          <Coconut key={`${mark.x},${mark.z}`} cam={cam} from={move.from} to={mark} flown={flown} scale={scale} art={art} />
        ))}
      </>
    );
  }
  if (kind === "cave-wisp" || plainKind(kind) === "lamp-moth") {
    if (flown <= 0 || flown >= 1) return null;
    const x = move.from.x + (move.to.x - move.from.x) * flown;
    const z = move.from.z + (move.to.z - move.from.z) * flown;
    const at = cam.project([x, (1 - flown) * 0.95, z]);
    const k = cam.k;
    return (
      <View pointerEvents="none" testID="plains-move-shot" style={[styles.centre, { left: at.x, top: at.y, zIndex: depthOf(z) + 1 }]}>
        {kind === "cave-wisp" ? (
          <Image source={SPOIL_ART["wisp-ember"]} style={{ position: "absolute", left: -0.28 * k, top: -0.28 * k, width: 0.56 * k, height: 0.56 * k }} />
        ) : (
          [0, 1, 2, 3, 4, 5, 6].map((i) => {
            const angle = i * 2.4;
            const d = k * spec.radius * flown * Math.sqrt(i / 7);
            const size = k * (0.12 + 0.12 * flown);
            return <View key={i} style={{ position: "absolute", left: Math.cos(angle) * d - size / 2, top: Math.sin(angle) * d * TILT - size / 2, width: size, height: size, borderRadius: size, backgroundColor: i % 2 ? colours.starGlow : colours.starCore }} />;
          })
        )}
      </View>
    );
  }
  return <Coconut cam={cam} from={move.from} to={move.to} flown={flown} scale={scale} art={art} />;
};

const BONE = SPOIL_ART["old-bone"];
const BONE_SIZE = 0.5;
/** One of the vulture's bones: let go from where it glided, at its height, it falls tumbling onto its ring. */
const FallingBone = ({ cam, shot, from, high, flown }: { cam: PlainsCamera; shot: Shot; from: Spot; high: number; flown: number }) => {
  if (flown <= 0 || flown >= 1) return null;
  const x = from.x + (shot.to.x - from.x) * flown;
  const z = from.z + (shot.to.z - from.z) * flown;
  const at = cam.project([x, high * (1 - flown * flown), z]);
  const size = BONE_SIZE * cam.k;
  return (
    <View pointerEvents="none" style={[styles.shot, { zIndex: depthOf(z) + 1 }]} testID="plains-move-shot">
      <Image source={BONE} style={{ position: "absolute", left: at.x - size / 2, top: at.y - size / 2, width: size, height: size, transform: [{ rotate: `${flown * 3 * Math.PI}rad` }] }} />
    </View>
  );
};

/** An avalanche's boulders, one a lane, rolling down the field from the fence once its wind-up is over. */
const Boulders = ({ cam, map, move, spec, now }: { cam: PlainsCamera; map: PlainsMap; move: Move; spec: MoveSpec; now: number }) => {
  const { flown } = moveProgress(move, windupOf(spec, move), spec.flightMs, now);
  if (flown <= 0 || flown >= 1) return null;
  const z = boulderZ(flown, map);
  const size = BOULDER_RADIUS * 2 * cam.k;
  return (
    <>
      {avalancheLanes(spec, move, map).map((x) => {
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
  centre: { position: "absolute", width: 0, height: 0 },
  ring: { position: "absolute", borderWidth: 2.5, borderColor: colours.stompRing, alignItems: "center", justifyContent: "center" },
  lane: { position: "absolute", borderWidth: 2.5, borderColor: colours.stompRing, justifyContent: "center", overflow: "hidden" },
  dusk: { borderWidth: DUSK_RIM, borderColor: colours.duskRing, backgroundColor: colours.duskDisc },
  duskLane: { borderColor: colours.duskRing },
  shot: { position: "absolute", left: 0, top: 0 },
});

// Slicer's board: the Garden's sky over its hedge and lawn, the produce in
// the air, the halves of what's been cut, the juice, the blade's trail and
// the lives. The game loads it on demand, so the World's drawing stays out
// of the app's startup.
//
// The run's state is mutated in place each frame, so the board reads every
// slot of every pool afresh ("use no memo"), and each slot is drawn by a
// small memoised view with plain-number props: a slot that didn't move
// doesn't render again, and an empty slot draws nothing.

import Ionicons from "@expo/vector-icons/Ionicons";
import { fonts } from "@/theme";
import { memo, type ReactNode } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { SLICER, TRAIL_POINTS, trailOf, type CalloutTone, type ItemKind, type SlicerState } from "@/lib/games/slicer";
import { slicer as sc } from "./palette";
import { useBatterySaver } from "./settings";
import { useBoardReach } from "@/components/games/boardReach";
import { Preload, usePicture } from "@/components/games/Sprite";

/** With less animation on, one juice drop in this many is drawn. */
const CALM_DROP_SHARE = 3;

const tone = (kind: ItemKind) => sc.produce[kind];

const SKY = require("../../assets/images/arcade/slicer-sky.png") as number;
const CLOUD = require("../../assets/images/arcade/stack-cloud.png") as number;

/** Each piece whole, and the face it shows once cut. The can, the hive and the gnome just come apart. */
const PICTURES: Record<ItemKind, { whole: number; cut: number }> = {
  lettuce: { whole: require("../../assets/images/arcade/slicer-lettuce.png") as number, cut: require("../../assets/images/arcade/slicer-lettuce-cut.png") as number },
  tomato: { whole: require("../../assets/images/arcade/slicer-tomato.png") as number, cut: require("../../assets/images/arcade/slicer-tomato-cut.png") as number },
  carrot: { whole: require("../../assets/images/arcade/slicer-carrot.png") as number, cut: require("../../assets/images/arcade/slicer-carrot-cut.png") as number },
  strawberry: { whole: require("../../assets/images/arcade/slicer-strawberry.png") as number, cut: require("../../assets/images/arcade/slicer-strawberry-cut.png") as number },
  pumpkin: { whole: require("../../assets/images/arcade/slicer-pumpkin.png") as number, cut: require("../../assets/images/arcade/slicer-pumpkin-cut.png") as number },
  watermelon: { whole: require("../../assets/images/arcade/slicer-watermelon.png") as number, cut: require("../../assets/images/arcade/slicer-watermelon-cut.png") as number },
  golden: { whole: require("../../assets/images/arcade/slicer-golden.png") as number, cut: require("../../assets/images/arcade/slicer-golden-cut.png") as number },
  can: { whole: require("../../assets/images/arcade/slicer-can.png") as number, cut: require("../../assets/images/arcade/slicer-can.png") as number },
  hive: { whole: require("../../assets/images/arcade/slicer-hive.png") as number, cut: require("../../assets/images/arcade/slicer-hive.png") as number },
  gnome: { whole: require("../../assets/images/arcade/slicer-gnome.png") as number, cut: require("../../assets/images/arcade/slicer-gnome.png") as number },
};

const ALL_PICTURES = Object.values(PICTURES).flatMap(({ whole, cut }) => (whole === cut ? [whole] : [whole, cut]));

/** One piece's picture: three radii wide round the 2r box, since tops stick out of it. A plain ball until it loads. */
const Art = memo(function Art({ kind, r }: { kind: ItemKind; r: number }) {
  const source = PICTURES[kind].whole;
  const { ready, onLoad } = usePicture(source);
  return (
    <>
      {ready ? null : <View style={{ width: r * 2, height: r * 2, borderRadius: r, backgroundColor: tone(kind).flesh }} />}
      <Image source={source} fadeDuration={0} onLoad={onLoad} style={{ position: "absolute", left: -r / 2, top: -r / 2, width: r * 3, height: r * 3 }} />
    </>
  );
});

const Bee = ({ x, y, size }: { x: number; y: number; size: number }) => (
  <View style={{ position: "absolute", left: x - size / 2, top: y - size * 0.35, width: size, height: size * 0.7 }}>
    <View style={{ position: "absolute", left: size * 0.2, top: -size * 0.35, width: size * 0.45, height: size * 0.45, borderRadius: size * 0.25, backgroundColor: sc.beeWing }} />
    <View style={{ width: size, height: size * 0.7, borderRadius: size * 0.35, backgroundColor: sc.beeBand, borderWidth: size * 0.12, borderColor: sc.bee }} />
  </View>
);

const BEE_PHASES = [
  { key: "a", at: 0, size: 0.34 },
  { key: "b", at: (Math.PI * 2) / 3, size: 0.3 },
  { key: "c", at: (Math.PI * 4) / 3, size: 0.32 },
];

/** Three bees circling a hive, a third of a turn apart; still with less animation on. */
const Bees = memo(function Bees({ r, t }: { r: number; t: number }) {
  return (
    <>
      {BEE_PHASES.map((bee) => {
        const a = bee.at + t * 2.4;
        return <Bee key={bee.key} x={r + Math.cos(a) * r * 1.45} y={r + Math.sin(a) * r * 1.2} size={r * bee.size * 1.8} />;
      })}
    </>
  );
});

const Piece = memo(function Piece({ kind, r, x, y, angle, bees, testID }: { kind: ItemKind; r: number; x: number; y: number; angle: number; bees?: number; testID?: string }) {
  return (
    <View testID={testID} pointerEvents="none" style={[styles.piece, { width: r * 2, height: r * 2, transform: [{ translateX: x - r }, { translateY: y - r }, { rotate: `${angle}deg` }] }]}>
      <Art key={kind} kind={kind} r={r} />
      {bees === undefined ? null : <Bees r={r} t={bees} />}
    </View>
  );
});

/** One half of a cut piece, its inside showing. */
const HalfPiece = memo(function HalfPiece({ kind, r, x, y, angle, side, life }: { kind: ItemKind; r: number; x: number; y: number; angle: number; side: 0 | 1; life: number }) {
  const d = r * 2;
  return (
    <View pointerEvents="none" style={[styles.piece, { width: d, height: d, opacity: Math.max(0, Math.min(1, life * 2)), transform: [{ translateX: x - r }, { translateY: y - r }, { rotate: `${angle}deg` }] }]}>
      <View style={{ position: "absolute", left: -r / 2, top: side === 0 ? -r / 2 : r, width: r * 3, height: r * 1.5, overflow: "hidden" }}>
        <Image source={PICTURES[kind].cut} fadeDuration={0} style={{ position: "absolute", left: 0, top: side === 0 ? 0 : -r * 1.5, width: r * 3, height: r * 3 }} />
      </View>
    </View>
  );
});

const Drop = memo(function Drop({ kind, x, y, size, life }: { kind: ItemKind; x: number; y: number; size: number; life: number }) {
  return (
    <View
      pointerEvents="none"
      style={[styles.drop, { width: size, height: size, borderRadius: size / 2, backgroundColor: tone(kind).flesh, opacity: Math.max(0, Math.min(1, life * 1.5)), transform: [{ translateX: x - size / 2 }, { translateY: y - size / 2 }] }]}
    />
  );
});

const Segment = memo(function Segment({ ax, ay, bx, by, width, edge }: { ax: number; ay: number; bx: number; by: number; width: number; edge: boolean }) {
  const length = Math.hypot(bx - ax, by - ay) + width;
  const angle = Math.atan2(by - ay, bx - ax);
  return (
    <View
      pointerEvents="none"
      style={[
        styles.segment,
        {
          width: length,
          height: width,
          borderRadius: width / 2,
          backgroundColor: edge ? sc.bladeEdge : sc.blade,
          transform: [{ translateX: (ax + bx) / 2 - length / 2 }, { translateY: (ay + by) / 2 - width / 2 }, { rotate: `${angle}rad` }],
        },
      ]}
    />
  );
});

// Scratch room for one stroke's trail, made once.
const TRAIL_SCRATCH = Array.from({ length: TRAIL_POINTS }, () => ({ x: 0, y: 0, fade: 0 }));
const SEGMENT_KEYS = Array.from({ length: TRAIL_POINTS }, (_, i) => `seg-${i}`);

const Trail = ({ state, stroke }: { state: SlicerState; stroke: SlicerState["strokes"][number] }) => {
  "use no memo";
  const n = trailOf(state, stroke, TRAIL_SCRATCH);
  if (n < 2) return null;
  const out: ReactNode[] = [];
  for (let i = 1; i < n; i++) {
    const a = TRAIL_SCRATCH[i - 1];
    const b = TRAIL_SCRATCH[i];
    const width = 3 + 9 * b.fade;
    out.push(<Segment key={`${stroke.key}-${SEGMENT_KEYS[i]}-edge`} ax={a.x} ay={a.y} bx={b.x} by={b.y} width={width + 6} edge />);
    out.push(<Segment key={`${stroke.key}-${SEGMENT_KEYS[i]}`} ax={a.x} ay={a.y} bx={b.x} by={b.y} width={width} edge={false} />);
  }
  return <>{out}</>;
};

const Callout = memo(function Callout({ text, tone: kind, x, y, life }: { text: string; tone: CalloutTone; x: number; y: number; life: number }) {
  const colours = sc.callout[kind];
  const grow = 0.85 + 0.15 * Math.min(1, (1 - life) * 6);
  return (
    <View pointerEvents="none" style={[styles.callout, { opacity: Math.min(1, life * 2.5), transform: [{ translateX: x - 110 }, { translateY: y - 18 }, { scale: grow }] }]} testID={`slicer-callout-${kind}`}>
      <View style={[styles.calloutPill, { backgroundColor: colours.bg }]}>
        <Text style={[styles.calloutText, { color: colours.text }]} numberOfLines={1}>
          {text}
        </Text>
      </View>
    </View>
  );
});

const LIFE_KEYS = Array.from({ length: SLICER.lives }, (_, i) => `life-${i}`);

const Lives = memo(function Lives({ lives }: { lives: number }) {
  return (
    <View style={styles.lives} pointerEvents="none" testID="slicer-lives" accessibilityLabel={`${lives} ${lives === 1 ? "life" : "lives"} left`}>
      {LIFE_KEYS.map((key, i) => (
        <View key={key} style={styles.life} testID={i < lives ? "slicer-life" : "slicer-life-lost"}>
          <Ionicons name={i < lives ? "leaf" : "leaf-outline"} size={20} color={i < lives ? sc.life : sc.lifeLost} />
        </View>
      ))}
    </View>
  );
});

// Clouds in two layers: far ones small and faint, near ones bigger. Each
// drifts slowly rightward and wraps; still with less animation on. Shares of
// the sky's width and height, and a speed in sky widths a second.
const CLOUDS = [
  { key: "f1", x: 0.06, y: 0.1, w: 0.1, near: false, speed: 0.004 },
  { key: "f2", x: 0.38, y: 0.06, w: 0.08, near: false, speed: 0.004 },
  { key: "f3", x: 0.7, y: 0.14, w: 0.11, near: false, speed: 0.004 },
  { key: "n1", x: 0.18, y: 0.24, w: 0.16, near: true, speed: 0.009 },
  { key: "n2", x: 0.56, y: 0.32, w: 0.19, near: true, speed: 0.009 },
  { key: "n3", x: 0.88, y: 0.2, w: 0.14, near: true, speed: 0.009 },
];
const Cloud = ({ left, top, width, near }: { left: number; top: number; width: number; near: boolean }) => (
  <Image source={CLOUD} fadeDuration={0} style={{ position: "absolute", left, top, width, height: (width * 8) / 15, opacity: near ? 0.95 : 0.6 }} />
);

/** The drifting clouds, on a sky `width` wide from `left`. `t` is seconds of drift. */
const Clouds = memo(function Clouds({ left, width, height, t }: { left: number; width: number; height: number; t: number }) {
  return (
    <>
      {CLOUDS.map((cloud) => {
        const w = cloud.w * width;
        // Wraps round, off one side and back on the other.
        const span = width + w;
        const x = ((((cloud.x * width + cloud.speed * width * t) % span) + span) % span) - w;
        return <Cloud key={cloud.key} left={left + x} top={cloud.y * height} width={w} near={cloud.near} />;
      })}
    </>
  );
});

/**
 * The sky behind it all, out to the screen's sides and bottom (the board's
 * reach), with no ground: painted from a deeper blue overhead to a pale
 * horizon, far treetops low on it, and the clouds. Pieces toss up from below
 * the bottom edge and fall off it.
 *
 * It starts at the board's top, not the screen's: the score bar and Back sit
 * above the board, drawn before it, so a sky reaching up over them hid them
 * (#662 on an iPhone). Above the board, GameFrame's scenery is the same flat
 * colour as the top of the painting, so the sky still runs to the top edge.
 */
const Backdrop = memo(function Backdrop({ width, height, reach }: { width: number; height: number; reach: { left: number; top: number; right: number; bottom: number } }) {
  const left = -reach.left;
  const top = 0;
  const w = width + reach.left + reach.right;
  const h = height + reach.bottom;
  return (
    <View pointerEvents="none" style={[styles.sky, { left, top, width: w, height: h }]}>
      <Image source={SKY} fadeDuration={0} resizeMode="stretch" style={{ width: w, height: h }} />
    </View>
  );
});

/** The board for this moment of a run. */
export const SlicerStage = ({ state, width, height }: { state: SlicerState; width: number; height: number }) => {
  // The pools are the same arrays every frame, changed in place, so the
  // React Compiler mustn't keep last frame's list of them.
  "use no memo";
  const calm = useBatterySaver();
  const reach = useBoardReach();
  return (
    <View pointerEvents="none" style={[styles.board, { width, height }]} testID="slicer-board">
      <Preload sources={ALL_PICTURES} />
      <Backdrop width={width} height={height} reach={reach} />
      {/* Clouds too keep below the score bar. */}
      <View pointerEvents="none" style={[styles.sky, { left: -reach.left, top: 0, width: width + reach.left + reach.right, height: height + reach.bottom }]}>
        <Clouds left={0} width={width + reach.left + reach.right} height={height} t={calm ? 0 : Math.round(state.time * 20) / 20} />
      </View>
      {/* What's in play stays on the board. */}
      <View style={[styles.play, { width, height }]}>
      {state.halves.map((half) =>
        half.active ? <HalfPiece key={half.key} kind={half.kind} r={half.r} x={half.x} y={half.y} angle={half.angle} side={half.side} life={half.life} /> : null
      )}
      {state.items.map((item) =>
        item.active ? (
          <Piece
            key={item.key}
            testID={`slicer-piece-${item.kind}`}
            kind={item.kind}
            r={item.r}
            x={item.x}
            y={item.y}
            angle={item.angle}
            bees={item.kind === "hive" && !item.hit ? (calm ? 0 : state.time) : undefined}
          />
        ) : null
      )}
      {state.drops.map((drop, i) =>
        drop.active && (!calm || i % CALM_DROP_SHARE === 0) ? <Drop key={drop.key} kind={drop.kind} x={drop.x} y={drop.y} size={drop.size} life={drop.life} /> : null
      )}
      {state.strokes.map((stroke) => (
        <Trail key={stroke.key} state={state} stroke={stroke} />
      ))}
      {state.callouts.map((callout) =>
        callout.active ? <Callout key={callout.key} text={callout.text} tone={callout.tone} x={callout.x} y={callout.y} life={callout.life} /> : null
      )}
      </View>
      <Lives lives={state.lives} />
    </View>
  );
};

const styles = StyleSheet.create({
  board: { position: "absolute", left: 0, top: 0 },
  sky: { position: "absolute", overflow: "hidden" },
  play: { position: "absolute", left: 0, top: 0, overflow: "hidden" },
  piece: { position: "absolute", left: 0, top: 0 },
  drop: { position: "absolute", left: 0, top: 0 },
  segment: { position: "absolute", left: 0, top: 0 },
  callout: { position: "absolute", left: 0, top: 0, width: 220, alignItems: "center" },
  calloutPill: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 4 },
  calloutText: { fontFamily: fonts.display, fontSize: 18 },
  lives: { position: "absolute", left: 8, top: 8, flexDirection: "row", gap: 4, padding: 4, borderRadius: 16, backgroundColor: sc.lifeRing },
  life: { width: 22, height: 22, alignItems: "center", justifyContent: "center" },
});

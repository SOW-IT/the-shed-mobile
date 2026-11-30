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
import { StyleSheet, Text, View } from "react-native";
import { SLICER, TRAIL_POINTS, trailOf, type CalloutTone, type ItemKind, type SlicerState } from "@/lib/games/slicer";
import { mix, slicer as sc } from "./palette";
import { useBatterySaver } from "./settings";
import { useBoardReach } from "@/components/games/boardReach";

/** With less animation on, one juice drop in this many is drawn. */
const CALM_DROP_SHARE = 3;

const tone = (kind: ItemKind) => sc.produce[kind];

const Circle = ({ size, colour, left, top, children }: { size: number; colour: string; left: number; top: number; children?: ReactNode }) => (
  <View style={{ position: "absolute", left, top, width: size, height: size, borderRadius: size / 2, backgroundColor: colour, overflow: "hidden" }}>{children}</View>
);

const Oval = ({ w, h, colour, left, top, rotate = 0 }: { w: number; h: number; colour: string; left: number; top: number; rotate?: number }) => (
  <View style={{ position: "absolute", left, top, width: w, height: h, borderRadius: Math.min(w, h) / 2, backgroundColor: colour, transform: [{ rotate: `${rotate}deg` }] }} />
);

/** A leafy top: a stem and two leaves, centred at (cx, top). */
const Leaves = ({ cx, top, size }: { cx: number; top: number; size: number }) => (
  <>
    <Oval w={size * 0.9} h={size * 0.42} colour={sc.leaf} left={cx - size * 0.85} top={top} rotate={-24} />
    <Oval w={size * 0.9} h={size * 0.42} colour={sc.leafLight} left={cx - size * 0.05} top={top} rotate={24} />
    <View style={{ position: "absolute", left: cx - size * 0.08, top: top - size * 0.35, width: size * 0.16, height: size * 0.5, borderRadius: size * 0.08, backgroundColor: sc.stem }} />
  </>
);

/** One piece, drawn in a 2r box (a carrot pokes out top and bottom). */
const Art = memo(function Art({ kind, r }: { kind: ItemKind; r: number }) {
  const d = r * 2;
  const t = tone(kind);
  switch (kind) {
    case "tomato":
      return (
        <>
          <Circle size={d} colour={t.fruit} left={0} top={0}>
            <Circle size={r * 0.6} colour={t.light} left={r * 0.35} top={r * 0.35} />
          </Circle>
          <Leaves cx={r} top={-r * 0.08} size={r * 0.7} />
        </>
      );
    case "strawberry":
      return (
        <>
          <View style={{ position: "absolute", left: r * 0.1, top: r * 0.05, width: r * 1.8, height: r * 2, borderTopLeftRadius: r * 0.9, borderTopRightRadius: r * 0.9, borderBottomLeftRadius: r * 0.9, borderBottomRightRadius: r * 0.9, backgroundColor: t.fruit, overflow: "hidden" }}>
            <Circle size={r * 0.5} colour={t.light} left={r * 0.3} top={r * 0.35} />
            {SEED_SPOTS.map((spot) => (
              <View key={spot.key} style={{ position: "absolute", left: spot.x * r, top: spot.y * r, width: r * 0.16, height: r * 0.22, borderRadius: r * 0.08, backgroundColor: sc.seeds }} />
            ))}
          </View>
          <Leaves cx={r} top={-r * 0.2} size={r * 0.8} />
        </>
      );
    case "lettuce":
      return (
        <Circle size={d} colour={t.dark} left={0} top={0}>
          <Circle size={d * 0.82} colour={t.fruit} left={r * 0.18} top={r * 0.1} />
          <Circle size={d * 0.5} colour={t.light} left={r * 0.5} top={r * 0.3} />
          <Oval w={r * 0.18} h={r * 1.2} colour={t.light} left={r * 0.91} top={r * 0.75} />
        </Circle>
      );
    case "carrot":
      return (
        <>
          <View style={{ position: "absolute", left: r * 0.45, top: -r * 0.2, width: r * 1.1, height: r * 2.3, borderTopLeftRadius: r * 0.55, borderTopRightRadius: r * 0.55, borderBottomLeftRadius: r * 0.5, borderBottomRightRadius: r * 0.5, backgroundColor: t.fruit, overflow: "hidden" }}>
            <View style={{ position: "absolute", left: r * 0.15, top: r * 0.7, width: r * 0.45, height: r * 0.08, backgroundColor: t.dark }} />
            <View style={{ position: "absolute", left: r * 0.5, top: r * 1.3, width: r * 0.45, height: r * 0.08, backgroundColor: t.dark }} />
            <View style={{ position: "absolute", left: r * 0.12, top: r * 0.2, width: r * 0.22, height: r * 1.6, borderRadius: r * 0.11, backgroundColor: t.light }} />
          </View>
          <Oval w={r * 0.3} h={r * 0.9} colour={sc.leaf} left={r * 0.62} top={-r * 0.95} rotate={-20} />
          <Oval w={r * 0.3} h={r * 0.9} colour={sc.leafLight} left={r * 0.85} top={-r * 1.05} rotate={0} />
          <Oval w={r * 0.3} h={r * 0.9} colour={sc.leaf} left={r * 1.08} top={-r * 0.95} rotate={20} />
        </>
      );
    case "pumpkin":
    case "golden":
      return (
        <>
          <View style={{ position: "absolute", left: -r * 0.08, top: r * 0.12, width: d * 1.04, height: d * 0.88, borderRadius: r * 0.88, backgroundColor: t.fruit, overflow: "hidden" }}>
            <Oval w={r * 0.7} h={d * 0.88} colour={t.dark} left={r * 0.12} top={0} />
            <Oval w={r * 0.7} h={d * 0.88} colour={t.dark} left={r * 1.3} top={0} />
            <Oval w={r * 0.9} h={d * 0.88} colour={t.fruit} left={r * 0.6} top={0} />
            <Oval w={r * 0.25} h={r * 0.7} colour={t.light} left={r * 0.72} top={r * 0.25} />
          </View>
          <View style={{ position: "absolute", left: r * 0.86, top: -r * 0.05, width: r * 0.28, height: r * 0.4, borderRadius: r * 0.08, backgroundColor: kind === "golden" ? t.dark : sc.stem }} />
          {kind === "golden" ? (
            <>
              <Circle size={r * 0.3} colour={sc.sparkle} left={-r * 0.15} top={0} />
              <Circle size={r * 0.22} colour={sc.sparkle} left={d * 0.95} top={r * 0.5} />
              <Circle size={r * 0.18} colour={sc.sparkle} left={r * 0.4} top={d * 0.95} />
            </>
          ) : null}
        </>
      );
    case "watermelon":
      return (
        <Circle size={d} colour={t.fruit} left={0} top={0}>
          {MELON_STRIPES.map((stripe) => (
            <Oval key={stripe.key} w={r * 0.32} h={d * 1.1} colour={sc.stripe1} left={stripe.x * r} top={-r * 0.05} rotate={stripe.tilt} />
          ))}
          <Circle size={r * 0.55} colour={t.light} left={r * 0.35} top={r * 0.3} />
        </Circle>
      );
    case "can":
      return (
        <>
          <View style={{ position: "absolute", left: r * 0.85, top: r * 0.55, width: r * 1.2, height: r * 0.22, borderRadius: r * 0.11, backgroundColor: t.dark, transform: [{ rotate: "-35deg" }] }} />
          <Circle size={r * 0.5} colour={t.dark} left={r * 1.7} top={r * 0.05} />
          <View style={{ position: "absolute", left: r * 0.15, top: r * 0.05, width: r * 1.0, height: r * 0.9, borderRadius: r * 0.45, borderWidth: r * 0.16, borderColor: t.dark }} />
          <View style={{ position: "absolute", left: 0, top: r * 0.5, width: r * 1.35, height: r * 1.35, borderRadius: r * 0.25, backgroundColor: t.fruit }}>
            <View style={{ position: "absolute", left: r * 0.15, top: r * 0.15, width: r * 0.25, height: r * 1.0, borderRadius: r * 0.12, backgroundColor: t.light }} />
          </View>
        </>
      );
    case "hive":
      return (
        <>
          {HIVE_BANDS.map((band) => (
            <View
              key={band.key}
              style={{ position: "absolute", left: r * (1 - band.w), top: band.y * r, width: band.w * d, height: r * 0.5, borderRadius: r * 0.25, backgroundColor: band.light ? t.light : t.fruit, borderWidth: Math.max(1.5, r * 0.05), borderColor: t.dark }}
            />
          ))}
          <View style={{ position: "absolute", left: r * 0.72, top: r * 1.45, width: r * 0.56, height: r * 0.4, borderTopLeftRadius: r * 0.28, borderTopRightRadius: r * 0.28, backgroundColor: sc.hiveDoor }} />
        </>
      );
    case "gnome":
      return (
        <>
          <View style={{ position: "absolute", left: r * 0.3, top: r * 1.45, width: r * 1.4, height: r * 0.6, borderRadius: r * 0.25, backgroundColor: tone("gnome").fruit }} />
          <View style={{ position: "absolute", left: r * 0.45, top: -r * 0.45, width: 0, height: 0, borderLeftWidth: r * 0.55, borderRightWidth: r * 0.55, borderBottomWidth: r * 1.15, borderLeftColor: "transparent", borderRightColor: "transparent", borderBottomColor: sc.gnomeHat }} />
          <Circle size={r * 0.85} colour={sc.gnomeSkin} left={r * 0.58} top={r * 0.55} />
          <Circle size={r * 0.24} colour={sc.gnomeHat} left={r * 0.88} top={r * 0.9} />
          <View style={{ position: "absolute", left: r * 0.4, top: r * 1.0, width: r * 1.2, height: r * 0.75, borderBottomLeftRadius: r * 0.6, borderBottomRightRadius: r * 0.6, backgroundColor: sc.gnomeBeard }} />
        </>
      );
  }
});

const SEED_SPOTS = [
  { key: "a", x: 0.4, y: 0.95 },
  { key: "b", x: 0.95, y: 0.8 },
  { key: "c", x: 1.3, y: 1.15 },
  { key: "d", x: 0.75, y: 1.45 },
  { key: "e", x: 1.15, y: 0.45 },
];
const MELON_STRIPES = [
  { key: "a", x: 0.15, tilt: 18 },
  { key: "b", x: 0.85, tilt: 0 },
  { key: "c", x: 1.5, tilt: -18 },
];
const HIVE_BANDS = [
  { key: "a", y: 1.4, w: 0.95, light: false },
  { key: "b", y: 1.0, w: 0.88, light: true },
  { key: "c", y: 0.6, w: 0.74, light: false },
  { key: "d", y: 0.22, w: 0.54, light: true },
];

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
      <Art kind={kind} r={r} />
      {bees === undefined ? null : <Bees r={r} t={bees} />}
    </View>
  );
});

/** One half of a cut piece: its skin round the outside, its inside showing. */
const HalfPiece = memo(function HalfPiece({ kind, r, x, y, angle, side, life }: { kind: ItemKind; r: number; x: number; y: number; angle: number; side: 0 | 1; life: number }) {
  const t = tone(kind);
  const d = r * 2;
  return (
    <View pointerEvents="none" style={[styles.piece, { width: d, height: d, opacity: Math.max(0, Math.min(1, life * 2)), transform: [{ translateX: x - r }, { translateY: y - r }, { rotate: `${angle}deg` }] }]}>
      <View style={{ position: "absolute", left: 0, top: side === 0 ? 0 : r, width: d, height: r, overflow: "hidden" }}>
        <Circle size={d} colour={t.fruit} left={0} top={side === 0 ? 0 : -r}>
          <Circle size={d * 0.82} colour={t.flesh} left={r * 0.18} top={r * 0.18} />
          {kind === "watermelon" ? (
            <>
              <Oval w={r * 0.12} h={r * 0.2} colour={sc.melonSeed} left={r * 0.6} top={side === 0 ? r * 0.6 : r * 1.25} />
              <Oval w={r * 0.12} h={r * 0.2} colour={sc.melonSeed} left={r * 1.3} top={side === 0 ? r * 0.55 : r * 1.3} />
            </>
          ) : null}
        </Circle>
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
// The sky's gradient, in bands fine enough not to show as stripes.
const SKY_BANDS = Array.from({ length: 16 }, (_, i) => ({ key: `sky-${i}`, colour: mix(sc.skyTop, sc.skyHorizon, i / 15) }));

// Far-off treetops along the horizon: soft bumps, low and pale.
const TREETOPS = Array.from({ length: 18 }, (_, i) => ({ key: `tree-${i}`, x: i / 18 + ((i * 7) % 5) * 0.004, size: 0.07 + ((i * 5) % 4) * 0.018, near: i % 3 === 0 }));

const Cloud = ({ left, top, width, near }: { left: number; top: number; width: number; near: boolean }) => {
  const h = width * 0.32;
  return (
    <View style={{ position: "absolute", left, top, width, height: h * 1.6 }}>
      <View style={{ position: "absolute", left: 0, top: h * 0.6, width, height: h, borderRadius: h / 2, backgroundColor: near ? sc.cloudShade : sc.cloudFar }} />
      <View style={{ position: "absolute", left: width * 0.05, top: h * 0.45, width: width * 0.9, height: h, borderRadius: h / 2, backgroundColor: near ? sc.cloud : sc.cloudFar }} />
      <View style={{ position: "absolute", left: width * 0.22, top: 0, width: width * 0.42, height: width * 0.42 * 0.8, borderRadius: width * 0.21, backgroundColor: near ? sc.cloud : sc.cloudFar }} />
      <View style={{ position: "absolute", left: width * 0.5, top: h * 0.2, width: width * 0.3, height: width * 0.3 * 0.8, borderRadius: width * 0.15, backgroundColor: near ? sc.cloud : sc.cloudFar }} />
    </View>
  );
};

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
 * reach), with no ground: bands from a deeper blue overhead to a pale
 * horizon, far treetops low on it, and the clouds. Pieces toss up from below
 * the bottom edge and fall off it.
 *
 * It starts at the board's top, not the screen's: the score bar and Back sit
 * above the board, drawn before it, so a sky reaching up over them hid them
 * (#662 on an iPhone). Above the board, GameFrame's scenery is the same flat
 * colour as the top band, so the sky still runs to the top edge.
 */
const Backdrop = memo(function Backdrop({ width, height, reach }: { width: number; height: number; reach: { left: number; top: number; right: number; bottom: number } }) {
  const left = -reach.left;
  const top = 0;
  const w = width + reach.left + reach.right;
  const h = height + reach.bottom;
  const band = h / SKY_BANDS.length;
  const horizon = top + h;
  return (
    <View pointerEvents="none" style={[styles.sky, { left, top, width: w, height: h }]}>
      {SKY_BANDS.map((sky, i) => (
        <View key={sky.key} style={{ position: "absolute", left: 0, right: 0, top: i * band, height: band + 1, backgroundColor: sky.colour }} />
      ))}
      {TREETOPS.map((tree) => {
        const size = tree.size * height;
        return (
          <View
            key={tree.key}
            style={{ position: "absolute", left: tree.x * w - size / 2, top: horizon - top - size * (tree.near ? 0.55 : 0.75), width: size * 1.5, height: size, borderRadius: size / 2, backgroundColor: tree.near ? sc.treesNear : sc.treesFar }}
          />
        );
      })}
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

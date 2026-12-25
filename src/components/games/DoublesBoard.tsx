import { gridOf, type DoublesState, type Tile } from "@/lib/games/doubles";
import { DOUBLES } from "@/lib/games/doublesTuning";
import { fonts } from "@/theme";
import { worldColours } from "@/worldColours";
import { memo, useEffect, useMemo, useState } from "react";
import { Image, Platform, StyleSheet, Text, View } from "react-native";
import { BENCH_BOTTOM, BENCH_TOP, TRAY } from "./doublesArt";
import { usePicture } from "./Sprite";
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from "react-native-reanimated";

const c = worldColours.doubles;
/** The pictures of what lies on the bench above and below the tray, where there's room for them. */
const ON_BENCH = { width: 390, height: 170 };
const SIZE = DOUBLES.size;
const SLIDE_MS = 90;
const POP_MS = 80;
const GROW_MS = 120;
const MAX_SIDE = 372;
const MARGIN = 9;
const FRAME_SIDES = 8;
const FRAME_TOP = 4;
const FRAME_BOTTOM = 8;

type BoardGeometry = { side: number; pad: number; gap: number; cell: number };

/** GameFrame gives every screen a board 390 wide and scales it whole, so a side is always 364: the size the tray is painted for. */
const boardGeometry = (width: number, height: number): BoardGeometry => {
  const side = Math.max(120, Math.min(MAX_SIDE, width - MARGIN * 2 - FRAME_SIDES, height - MARGIN * 2 - FRAME_TOP - FRAME_BOTTOM));
  const pad = Math.round(side * 0.035);
  const gap = Math.round(side * 0.027);
  const cell = (side - pad * 2 - gap * (SIZE - 1)) / SIZE;
  return { side, pad, gap, cell };
};

const spot = (cell: number, geo: BoardGeometry) => ({
  x: geo.pad + (cell % SIZE) * (geo.cell + geo.gap),
  y: geo.pad + Math.floor(cell / SIZE) * (geo.cell + geo.gap),
});

const look = (value: number) => c.tiles.find((tile) => tile.value === value) ?? c.beyond;

const fontFor = (value: number, cell: number) => {
  const digits = String(value).length;
  const share = digits <= 2 ? 0.46 : digits === 3 ? 0.38 : digits === 4 ? 0.3 : 0.24;
  return Math.round(cell * share);
};

const TileView = memo(function TileView({ tile, ghost, geo, calm }: { tile: Tile; ghost: boolean; geo: BoardGeometry; calm: boolean }) {
  const at = spot(tile.cell, geo);
  const x = useSharedValue(at.x);
  const y = useSharedValue(at.y);
  // A merged tile is full size from the start and only hidden until the slide lands, so the cell
  // it lands on is never blank: the ghosts stay drawn under it until its pop is over.
  const scale = useSharedValue(tile.born === "spawn" && !calm ? 0 : 1);
  const opacity = useSharedValue(tile.born === "merge" && !calm ? 0 : 1);
  useEffect(() => {
    x.set(calm ? at.x : withTiming(at.x, { duration: SLIDE_MS }));
    y.set(calm ? at.y : withTiming(at.y, { duration: SLIDE_MS }));
  }, [at.x, at.y, calm, x, y]);
  useEffect(() => {
    if (!tile.born) return;
    if (calm) {
      scale.set(1);
      opacity.set(1);
      return;
    }
    if (tile.born === "merge") {
      opacity.set(withDelay(SLIDE_MS, withTiming(1, { duration: 0 })));
      scale.set(withDelay(SLIDE_MS, withSequence(withTiming(1.12, { duration: POP_MS }), withTiming(1, { duration: POP_MS }))));
      return;
    }
    scale.set(withDelay(SLIDE_MS, withTiming(1, { duration: GROW_MS })));
  }, [tile.born, calm, scale, opacity]);
  useEffect(() => {
    if (!ghost) return;
    opacity.set(calm ? 0 : withDelay(SLIDE_MS + POP_MS * 2, withTiming(0, { duration: 0 })));
  }, [ghost, calm, opacity]);
  const moving = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: scale.get() }],
  }));
  const colours = look(tile.value);
  const big = tile.value >= DOUBLES.goal;
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.tile, { width: geo.cell, height: geo.cell, backgroundColor: colours.bg, borderBottomColor: colours.lip }, big && styles.goal, moving]}
      testID={ghost ? `doubles-ghost-${tile.cell}` : `doubles-cell-${tile.cell}`}
    >
      <View style={styles.shine} />
      <View style={[styles.leaf, { backgroundColor: colours.lip }]} />
      <Text style={[styles.value, { color: colours.text, fontSize: fontFor(tile.value, geo.cell) }]} numberOfLines={1}>
        {tile.value}
      </Text>
    </Animated.View>
  );
});

/** The tray and its empty cells, drawn once: the plain cells only until the picture can be seen. */
const Tray = memo(function Tray({ geo }: { geo: BoardGeometry }) {
  const { ready, onLoad } = usePicture(TRAY);
  // A phone counts a picture as ready before it has decoded it, so there the tray says when it has loaded.
  const [decoded, setDecoded] = useState(Platform.OS === "web");
  return (
    <>
      {ready && decoded
        ? null
        : Array.from({ length: SIZE * SIZE }, (_, cell) => {
            const at = spot(cell, geo);
            return <View key={cell} style={[styles.slot, { left: at.x, top: at.y, width: geo.cell, height: geo.cell }]} />;
          })}
      <View style={styles.tray}>
        <Image source={TRAY} resizeMode="stretch" fadeDuration={0} style={styles.fill} onLoad={decoded ? onLoad : () => setDecoded(true)} />
      </View>
    </>
  );
});

const rowsLabel = (grid: readonly number[]) =>
  Array.from({ length: SIZE }, (_, row) =>
    `Row ${row + 1}: ${grid.slice(row * SIZE, row * SIZE + SIZE).map((value) => (value > 0 ? String(value) : "empty")).join(", ")}`
  ).join(". ");

export const DoublesBoard = ({ state, width, height, calm }: { state: DoublesState; width: number; height: number; calm: boolean }) => {
  const geo = useMemo(() => boardGeometry(width, height), [width, height]);
  const tray = geo.side + FRAME_TOP + FRAME_BOTTOM;
  const spare = (height - tray) / 2;
  return (
    <View style={[styles.room, { width, height }]} pointerEvents="box-none">
      {spare > ON_BENCH.height * 0.75 ? (
        <View style={[styles.fill, styles.clip]}>
          <Image source={BENCH_TOP} fadeDuration={0} style={[styles.onBench, { bottom: spare + tray + 6 }]} />
          <Image source={BENCH_BOTTOM} fadeDuration={0} style={[styles.onBench, { top: spare + tray + 10 }]} />
        </View>
      ) : null}
      <View
        style={[styles.frame, { width: geo.side + FRAME_SIDES, height: geo.side + FRAME_TOP + FRAME_BOTTOM }]}
        testID="doubles-board"
        accessible
        accessibilityLabel={rowsLabel(gridOf(state))}
      >
        <Tray geo={geo} />
        {/* One keyed list, so a tile that merges away keeps its view and slides from where it was;
            the ghosts come first, so the merged tile draws over them. */}
        {[...state.gone.map((tile) => ({ tile, ghost: true })), ...state.tiles.map((tile) => ({ tile, ghost: false }))].map(({ tile, ghost }) => (
          <TileView key={tile.id} tile={tile} ghost={ghost} geo={geo} calm={calm} />
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  room: { alignItems: "center", justifyContent: "center" },
  frame: {
    borderRadius: 18,
    backgroundColor: c.bed,
    borderWidth: FRAME_SIDES / 2,
    borderTopWidth: FRAME_TOP,
    borderColor: c.frame,
    borderBottomWidth: FRAME_BOTTOM,
    borderBottomColor: c.frameLip,
  },
  slot: { position: "absolute", borderRadius: 10, backgroundColor: c.slot, borderTopWidth: 2, borderTopColor: c.slotEdge },
  tile: {
    position: "absolute",
    left: 0,
    top: 0,
    borderRadius: 10,
    borderBottomWidth: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  goal: { borderWidth: 2, borderColor: c.shine },
  shine: { position: "absolute", left: 6, right: 6, top: 4, height: 4, borderRadius: 2, backgroundColor: c.shine },
  // A tile's one small touch: a leaf in its bottom corner, clear of the number.
  leaf: { position: "absolute", right: 6, bottom: 5, width: 12, height: 12, borderTopLeftRadius: 11, borderBottomRightRadius: 11 },
  fill: { position: "absolute", left: 0, top: 0, width: "100%", height: "100%" },
  clip: { overflow: "hidden" },
  onBench: { position: "absolute", left: 0, ...ON_BENCH },
  // Over the frame's own borders too: what's in it is measured from inside them.
  tray: { position: "absolute", left: -FRAME_SIDES / 2, right: -FRAME_SIDES / 2, top: -FRAME_TOP, bottom: -FRAME_BOTTOM },
  value: { fontFamily: fonts.display, letterSpacing: -0.5 },
});

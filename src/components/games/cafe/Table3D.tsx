// The café's 3D table: a wooden board with solid pieces on it, lit from the
// left, that turns a quarter at a time. It knows squares and solids and no
// game's rules: a game says what stands where, what each square is called,
// and what to do when one is tapped. Stacks work by giving a piece a `z`.

import { nearness, project, QUARTER_TURN, REST_YAW, RIM, RISE, SHADOW, shadowTip, SLAB, SQUASH, squareAt, squareCentre, tableFor, type Solid, type Table } from "@/lib/games/table3d";
import { worldColours } from "@/worldColours";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View, type ViewStyle } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from "react-native-reanimated";
import { BoardTouch } from "./BoardTouch";
import { useCafeTheme } from "./cafeTheme";
import { Solid3D } from "./Solid3D";

const colours = worldColours.table3d;
const TURN_MS = 420;
const FALL_MS = 240;
/** How far above its square a piece drops from, in squares. */
const DROP_FROM = 1.2;
const DIM = 0.35;
const MIN_TARGET = 44;

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);

/** The board's turn: `left` and `right` send it a quarter round, and `yaw` follows (at once under less motion). */
export const useTableTurn = (calm: boolean) => {
  const [quarters, setQuarters] = useState(0);
  const target = REST_YAW + quarters * QUARTER_TURN;
  const [yaw, setYaw] = useState(target);
  const shown = useRef(yaw);
  useEffect(() => {
    const from = shown.current;
    if (from === target) return;
    const startedAt = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = calm ? 1 : Math.min(1, Math.max(0, (now - startedAt) / TURN_MS));
      shown.current = t === 1 ? target : from + (target - from) * easeInOut(t);
      setYaw(shown.current);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, calm]);
  return { yaw, turning: yaw !== target, left: () => setQuarters((q) => q - 1), right: () => setQuarters((q) => q + 1) };
};

type Piece3D = {
  key: string;
  /** Where its middle stands, in squares from the board's middle (`squareCentre`), and what it stands on. */
  x: number;
  y: number;
  z?: number;
  solid: Solid;
  /** Faded back, behind a winning line. */
  dim?: boolean;
};

/** 0 above the square, 1 landed, with the smallest of bounces. */
const useDrop = (play: boolean, calm: boolean) => {
  const landed = useSharedValue(play && !calm ? 0 : 1);
  const first = useRef(play && !calm);
  useEffect(() => {
    if (!first.current) return;
    first.current = false;
    landed.set(
      withSequence(
        withTiming(1, { duration: FALL_MS, easing: Easing.in(Easing.quad) }),
        withTiming(0.95, { duration: 60, easing: Easing.out(Easing.quad) }),
        withTiming(1, { duration: 70, easing: Easing.in(Easing.quad) })
      )
    );
  }, [landed]);
  return landed;
};

/** Everything is laid out once, at its size at rest; a turn only moves and scales it, so each frame is cheap. */
const placed = (table: Table, at: { x: number; y: number }) => [{ translateX: at.x }, { translateY: at.y }, { scale: table.cell / table.rest }];

const Standing = ({ piece, table, order, drop, calm }: { piece: Piece3D; table: Table; order: number; drop: boolean; calm: boolean }) => {
  const at = project(table, piece.x, piece.y, piece.z);
  const landed = useDrop(drop, calm);
  const from = table.rest * DROP_FROM;
  const fall = useAnimatedStyle(() => ({ opacity: Math.min(1, landed.get() * 4), transform: [{ translateY: (landed.get() - 1) * from }] }));
  return (
    <View pointerEvents="none" style={[styles.spot, { zIndex: order, opacity: piece.dim ? DIM : 1, transform: placed(table, at) }]} testID={`table3d-piece-${piece.key}`}>
      <Animated.View style={[styles.spot, fall]}>
        <Solid3D solid={piece.solid} cell={table.rest} yaw={table.yaw} />
      </Animated.View>
    </View>
  );
};

const Shadow = ({ piece, table, drop, calm }: { piece: Piece3D; table: Table; drop: boolean; calm: boolean }) => {
  const { rest: cell, yaw } = table;
  const { solid } = piece;
  // A piece up a stack throws its shadow further out, where the stack's own ends.
  const z = piece.z ?? 0;
  const foot = project(table, piece.x, piece.y);
  const at = { x: foot.x + SHADOW.x * z * table.cell, y: foot.y + SHADOW.y * z * SQUASH * table.cell };
  const angle = solid.shape === "round" ? 0 : yaw + (solid.turn ?? 0);
  const tip = shadowTip(solid, angle);
  const [x, y] = [tip.x * cell, tip.y * cell];
  const w = solid.w * cell;
  const d = (solid.shape === "round" ? solid.w : (solid.d ?? solid.w)) * cell;
  const show = useSharedValue(drop && !calm ? 0 : 1);
  const first = useRef(drop && !calm);
  useEffect(() => {
    if (first.current) show.set(withDelay(FALL_MS / 2, withTiming(1, { duration: FALL_MS / 2 })));
    first.current = false;
  }, [show]);
  const fade = useAnimatedStyle(() => ({ opacity: show.get() }));
  const ink = (key: string, atX: number, atY: number, width: number, height: number, transform: ViewStyle["transform"] = []) => (
    <View key={key} style={[styles.ink, { left: atX - width / 2, top: atY - height / 2, width, height, borderRadius: solid.shape === "round" && key !== "sweep" ? w / 2 : 0, transform }]} />
  );
  return (
    // Flattened onto the table, so inside it's drawn as if from straight above.
    <Animated.View style={[styles.spot, { transform: [...placed(table, at), { scaleY: SQUASH }, { rotate: `${angle}rad` }] }, fade]}>
      {ink("foot", 0, 0, w + 2, d + 2)}
      {ink("tip", x, y, w, d)}
      {solid.shape === "round" ? (
        ink("sweep", x / 2, y / 2, Math.hypot(x, y), w, [{ rotate: `${Math.atan2(y, x)}rad` }])
      ) : (
        // What two of its edges sweep over on the way from foot to tip.
        <>
          {Math.abs(x) < 0.5 ? null : ink("across", Math.sign(x) * (w / 2) + x / 2, y / 2, Math.abs(x), d, [{ skewY: `${Math.atan2(y, x)}rad` }])}
          {Math.abs(y) < 0.5 ? null : ink("down", x / 2, Math.sign(y) * (d / 2) + y / 2, w, Math.abs(y), [{ skewX: `${Math.atan2(x, y)}rad` }])}
        </>
      )}
    </Animated.View>
  );
};

type Props = {
  /** Squares along each side, and the points across the board has. */
  n: number;
  width: number;
  yaw: number;
  pieces: readonly Piece3D[];
  /** The height of the tallest thing that can stand on it, in squares. */
  tallest: number;
  /** The piece that has just been put down: it drops onto its square. */
  dropped?: string;
  /** Squares lit up (a winning line), and the one last played. */
  lit?: readonly number[];
  last?: number;
  /** Squares to mark with a dot over whatever stands on them, where a tap belongs. */
  marks?: readonly number[];
  enabled: boolean;
  /** Whether a tap on this square does something. */
  open: (square: number) => boolean;
  onSquare: (square: number) => void;
  label: (square: number) => string;
  /** The piece a finger shows on the square it's over, before letting go, what it would stand on, and the squares it shows on (all of them, left out). */
  ghost?: { solid: Solid; z?: (square: number) => number; on?: (square: number) => boolean };
  calm: boolean;
  testID: string;
};

export const Table3D = ({ n, width, yaw, pieces, tallest, dropped, lit = [], last, marks = [], enabled, open, onSquare, label, ghost, calm, testID }: Props) => {
  const c = useCafeTheme();
  const table = tableFor(n, width, yaw, tallest);
  const { rest: cell, height, cx, cy } = table;
  const across = (n + RIM * 2) * cell;
  const squares = Array.from({ length: n * n }, (_, square) => square);
  const order = new Map([...pieces].sort((p, q) => nearness(yaw, p.x, p.y, p.z) - nearness(yaw, q.x, q.y, q.z)).map((piece, i) => [piece.key, i + 1]));
  const pick = (x: number, y: number) => {
    const square = squareAt(table, x, y);
    return square !== null && open(square) ? square : null;
  };
  // Everything lying on the board is laid out flat and turned and squashed as one.
  const flat = (children: ReactNode) => (
    <View pointerEvents="none" style={[styles.flat, { left: cx - across / 2, top: cy - across / 2, width: across, height: across, transform: [{ scaleY: SQUASH }, { rotate: `${yaw}rad` }, { scale: table.cell / cell }] }]}>
      {children}
    </View>
  );
  const spot = (square: number) => ({ left: ((square % n) + RIM) * cell, top: (Math.floor(square / n) + RIM) * cell, width: cell, height: cell });
  return (
    <BoardTouch
      enabled={enabled}
      pick={pick}
      onMove={onSquare}
      style={[styles.table, { width, height }]}
      testID={testID}
      preview={(square) => {
        const { x, y } = squareCentre(n, square);
        const at = project(table, x, y, ghost?.z?.(square));
        return (
          <>
            {flat(<View style={[styles.square, spot(square), { borderWidth: cell * 0.07, borderColor: colours.hover, borderRadius: cell * 0.16 }]} />)}
            {ghost && (ghost.on?.(square) ?? true) ? (
              <View style={[styles.spot, styles.ghost, { transform: placed(table, at) }]}>
                <Solid3D solid={ghost.solid} cell={cell} yaw={yaw} />
              </View>
            ) : null}
          </>
        );
      }}
    >
      <View pointerEvents="none" style={[styles.spot, { transform: placed(table, { x: cx, y: cy + SLAB * RISE * table.cell }) }]}>
        <Solid3D solid={{ shape: "square", w: n + RIM * 2, h: SLAB, wood: "board" }} cell={cell} yaw={yaw} />
      </View>
      {flat(
        squares.map((square) => (
          <View key={square} style={[styles.square, spot(square)]}>
            <View
              style={[
                styles.inset,
                { margin: cell * 0.04, borderRadius: cell * 0.13, borderWidth: cell * 0.03, backgroundColor: colours.square, borderColor: colours.squareEdge },
                square === last && { borderColor: c.last, borderWidth: cell * 0.05 },
                lit.includes(square) && { backgroundColor: c.win, borderColor: c.crest, borderWidth: cell * 0.05 },
              ]}
            />
          </View>
        ))
      )}
      <View pointerEvents="none" style={styles.shadows} needsOffscreenAlphaCompositing>
        {pieces.map((piece) => (
          <Shadow key={piece.key} piece={piece} table={table} drop={piece.key === dropped} calm={calm} />
        ))}
      </View>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {pieces.map((piece) => (
          <Standing key={piece.key} piece={piece} table={table} order={order.get(piece.key) ?? 0} drop={piece.key === dropped} calm={calm} />
        ))}
      </View>
      {marks.map((square) => {
        const { x, y } = squareCentre(n, square);
        return (
          <View key={square} pointerEvents="none" style={[styles.spot, { transform: placed(table, project(table, x, y)) }]} testID={`${testID}-mark-${square}`}>
            <View style={[styles.mark, { left: -cell * 0.17, top: -cell * 0.17, width: cell * 0.34, height: cell * 0.34, borderRadius: cell * 0.17, borderWidth: cell * 0.05 }]} />
          </View>
        );
      })}
      {squares.map((square) => {
        const { x, y } = squareCentre(n, square);
        const at = project(table, x, y);
        const w = Math.max(MIN_TARGET, cell * 0.9);
        const h = Math.max(MIN_TARGET, cell * SQUASH * 0.9);
        return (
          <Pressable
            key={square}
            onPress={() => onSquare(square)}
            disabled={!enabled || !open(square)}
            accessibilityRole="button"
            accessibilityLabel={label(square)}
            testID={`${testID}-square-${square}`}
            style={[styles.target, { left: at.x - w / 2, top: at.y - h / 2, width: w, height: h }]}
          />
        );
      })}
    </BoardTouch>
  );
};

/** The two buttons that turn the board, with a game's own words or piece between them. */
export const TurnRow = ({ onLeft, onRight, children, testID }: { onLeft: () => void; onRight: () => void; children?: ReactNode; testID: string }) => {
  const c = useCafeTheme();
  const button = (id: "left" | "right", onPress: () => void) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Turn the board ${id}`}
      testID={`${testID}-turn-${id}`}
      style={({ pressed }) => [styles.turn, { backgroundColor: pressed ? c.tilePressed : c.tile, borderColor: c.tileEdge }]}
    >
      <Ionicons name={id === "left" ? "arrow-undo" : "arrow-redo"} size={19} color={c.text} />
    </Pressable>
  );
  return (
    <View style={styles.turnRow}>
      {button("left", onLeft)}
      <View style={styles.between}>{children}</View>
      {button("right", onRight)}
    </View>
  );
};

const styles = StyleSheet.create({
  table: { alignSelf: "center" },
  spot: { position: "absolute", left: 0, top: 0, width: 0, height: 0 },
  flat: { position: "absolute" },
  square: { position: "absolute" },
  inset: { flex: 1 },
  ink: { position: "absolute", backgroundColor: colours.shadow },
  shadows: { position: "absolute", left: 0, top: 0, right: 0, bottom: 0, opacity: 0.34 },
  ghost: { opacity: 0.72 },
  mark: { position: "absolute", backgroundColor: colours.hover, borderColor: colours.shadow, transform: [{ scaleY: SQUASH }] },
  target: { position: "absolute" },
  turnRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  turn: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  between: { flex: 1, minWidth: 0 },
});

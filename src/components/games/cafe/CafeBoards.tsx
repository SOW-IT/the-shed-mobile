import { boxEdges, DOTS_BOXES, DOTS_LINES, dotLine, dropRow, type CafeBoard, type CafeGameKind, type Side, type Winner } from "@shared/cafeGames";
import { lastSowing, ownsPit, playMancala, storeOf } from "@shared/cafeMancala";
import { MEMORY_COLS, MEMORY_PICTURES, openCard } from "@shared/cafeMemory";
import { flipsFor, legalMoves } from "@shared/cafeReversi";
import {
  crossOf,
  dotsLayout,
  fiveLayout,
  fourLayout,
  layoutFor,
  mancalaLayout,
  mancalaSpot,
  MEMORY_PEEK_MS,
  memoryLayout,
  mismatchShown,
  moveAt,
  reversiLayout,
  sowStepMs,
  ticTacToeLayout,
  TRAY_BORDER,
  type MancalaLayout,
} from "@/lib/games/cafePick";
import { fonts } from "@/theme";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming, type SharedValue } from "react-native-reanimated";
import { Alike } from "./Alike";
import { BoardTouch } from "./BoardTouch";
import { useCafeTheme } from "./cafeTheme";
import { Tac } from "./Tac";

export type BoardProps = {
  board: CafeBoard;
  side: Side;
  canMove: boolean;
  onMove: (move: number) => void;
  size: number;
  calm: boolean;
  winner: Winner | null;
  names?: Record<Side, string>;
  /** Tac: the other player's name, for its opening ("Place a stone for Ben"). */
  rival?: string;
  /** Mancala: whose pits run down the left, nearest the viewer (their name is on the left too). */
  near?: Side;
  /** Memory Match, Quarti and Tac: the height the screen has for the board, so it fits a small phone. */
  room?: number;
};

type Point = { x: number; z: number };

const sideOfMark = (mark: number): Side | null => (mark === 1 ? "a" : mark === 2 ? "b" : null);
const spots = (cells: readonly number[]) => cells.map((mark, index) => ({ mark, index }));
const ownerOf = (who: Side | null, side: Side, names?: Record<Side, string>) =>
  who === null ? "empty" : names ? names[who] : who === side ? "yours" : "theirs";
const owner = (mark: number, side: Side, names?: Record<Side, string>) => ownerOf(sideOfMark(mark), side, names);

const DIM = 0.42;
const HALO_STEP_MS = 45;

const useEntrance = (play: boolean, calm: boolean, run: (progress: SharedValue<number>) => void) => {
  const progress = useSharedValue(play && !calm ? 0 : 1);
  const latest = useRef(run);
  useEffect(() => {
    latest.current = run;
  });
  useEffect(() => {
    if (play && !calm) latest.current(progress);
  }, [play, calm, progress]);
  return progress;
};

const useDim = (dim: boolean, calm: boolean) => {
  const opacity = useSharedValue(dim ? DIM : 1);
  useEffect(() => {
    const to = dim ? DIM : 1;
    opacity.set(calm ? to : withTiming(to, { duration: 220, easing: Easing.out(Easing.quad) }));
  }, [dim, calm, opacity]);
  return useAnimatedStyle(() => ({ opacity: opacity.get() }));
};

const Emblem = ({ side, size, colour }: { side: Side; size: number; colour: string }) =>
  side === "a" ? (
    <View style={{ width: size * 0.34, height: size * 0.34, borderRadius: size, borderWidth: Math.max(1.6, size * 0.065), borderColor: colour }} />
  ) : (
    <View style={{ width: size * 0.24, height: size * 0.24, borderRadius: 1, backgroundColor: colour, transform: [{ rotate: "45deg" }] }} />
  );

export const CafePiece = ({ side, size }: { side: Side; size: number }) => {
  const tone = useCafeTheme()[side];
  return (
    <View style={[styles.piece, { width: size, height: size, borderRadius: size / 2, backgroundColor: tone.shade }]}>
      <View style={[styles.pieceTop, { width: size - 2, height: size - 2, borderRadius: size / 2, backgroundColor: tone.fill, top: 0, left: 1 }]} />
      <View style={[styles.shine, { width: size * 0.26, height: size * 0.16, borderRadius: size, top: size * 0.13, right: size * 0.15, backgroundColor: tone.hi, transform: [{ rotate: "-24deg" }] }]} />
      <Emblem side={side} size={size} colour={tone.mark} />
    </View>
  );
};

const Halo = ({ order, calm, size, square }: { order: number; calm: boolean; size: number; square?: boolean }) => {
  const c = useCafeTheme();
  const k = useSharedValue(calm ? 1 : 0);
  useEffect(() => {
    if (!calm) k.set(withDelay(order * HALO_STEP_MS, withSequence(withTiming(1.06, { duration: 120 }), withTiming(1, { duration: 80 }))));
  }, [calm, order, k]);
  const style = useAnimatedStyle(() => ({ opacity: Math.min(1, k.get() / 0.92), transform: [{ scale: 0.92 + 0.08 * Math.min(1, k.get()) + (k.get() > 1 ? k.get() - 1 : 0) }] }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.halo,
        { width: size, height: size, borderRadius: square ? 12 : size / 2, marginLeft: -size / 2, marginTop: -size / 2, borderColor: c.win },
        style,
      ]}
    />
  );
};

const LastRing = ({ size }: { size: number }) => {
  const c = useCafeTheme();
  return <View pointerEvents="none" style={[styles.lastRing, { width: size, height: size, borderRadius: size / 2, marginLeft: -size / 2, marginTop: -size / 2, borderColor: c.last }]} />;
};

const WinStroke = ({ from, to, calm, thick }: { from: Point; to: Point; calm: boolean; thick: number }) => {
  const c = useCafeTheme();
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  const angle = Math.atan2(to.z - from.z, to.x - from.x);
  const grow = useSharedValue(calm ? 1 : 0);
  useEffect(() => {
    if (!calm) grow.set(withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic) }));
  }, [calm, grow]);
  const style = useAnimatedStyle(() => ({ width: length * grow.get() }));
  return (
    <View pointerEvents="none" style={[styles.strokeAnchor, { left: from.x, top: from.z, transform: [{ rotate: `${angle}rad` }] }]}>
      <Animated.View style={[styles.stroke, { top: -thick / 2, height: thick, borderRadius: thick / 2, backgroundColor: c.win, opacity: thick > 7 ? 0.45 : 0.95 }, style]} />
    </View>
  );
};

const winStroke = (line: readonly number[] | undefined, centre: (index: number) => Point, calm: boolean, thick: number) =>
  line && line.length > 1 ? <WinStroke from={centre(line[0])} to={centre(line[line.length - 1])} calm={calm} thick={thick} /> : null;

const DroppingDisc = ({ side, size, fall, play, calm }: { side: Side; size: number; fall: number; play: boolean; calm: boolean }) => {
  const y = useEntrance(play, calm, (p) =>
    p.set(
      withSequence(
        withTiming(1, { duration: 110 + (fall / size) * 28, easing: Easing.in(Easing.quad) }),
        withTiming(1.03, { duration: 55, easing: Easing.out(Easing.quad) }),
        withTiming(1, { duration: 55, easing: Easing.in(Easing.quad) })
      )
    )
  );
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: (y.get() - 1) * fall }, { scaleY: y.get() >= 1 ? 1 - Math.min(0.06, (y.get() - 1) * 2) : 1 }],
  }));
  return (
    <Animated.View style={style}>
      <CafePiece side={side} size={size} />
    </Animated.View>
  );
};

const Dimmed = ({ dim, calm, children, style }: { dim: boolean; calm: boolean; children: ReactNode; style?: object }) => {
  const fade = useDim(dim, calm);
  return <Animated.View style={[style, fade]}>{children}</Animated.View>;
};

const Wood = ({ radius, top, base }: { radius: number; top: string; base: string }) => (
  <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, backgroundColor: base, overflow: "hidden" }]}>
    <View style={[styles.woodTop, { backgroundColor: top }]} />
    <View style={[styles.woodMid, { backgroundColor: top }]} />
  </View>
);

const pickerFor = (kind: Exclude<CafeGameKind, "alike" | "stones">, board: CafeBoard, size: number) => {
  const shape = layoutFor(kind, size);
  return (x: number, y: number) => moveAt(shape, board, x, y);
};

const Ghost = ({ left, top, size, children }: { left: number; top: number; size: number; children: ReactNode }) => (
  <View style={[styles.ghost, { left: left - size / 2, top: top - size / 2, width: size, height: size }]}>{children}</View>
);

const FourInARow = ({ board, side, canMove, onMove, size, calm }: BoardProps) => {
  const c = useCafeTheme();
  const { pad, cell, disc, width, height } = fourLayout(size);
  const pick = pickerFor("fourInARow", board, size);
  const won = board.line ?? [];
  const over = won.length > 0;
  const centre = (index: number) => ({ x: pad + (index % width) * cell + cell / 2, z: pad + Math.floor(index / width) * cell + cell / 2 });
  return (
    <BoardTouch
      enabled={canMove}
      pick={pick}
      onMove={onMove}
      style={[styles.tray, styles.row, { padding: pad, borderColor: c.rim }]}
      testID="cafe-board-fourInARow"
      preview={(col) => {
        const landing = (dropRow(board.cells, col) ?? 0) * width + col;
        return (
          <>
            <View style={[styles.lane, { left: pad + col * cell, top: pad, width: cell, height: height * cell, backgroundColor: c[side].fill }]} />
            <Ghost left={centre(landing).x} top={centre(landing).z} size={disc}>
              <CafePiece side={side} size={disc} />
            </Ghost>
          </>
        );
      }}
    >
      <Wood radius={16} top={c.woodTop} base={c.wood} />
      {winStroke(board.line, centre, calm, 10)}
      {Array.from({ length: width }, (_, col) => {
        const open = dropRow(board.cells, col) !== null;
        return (
          <Pressable
            key={col}
            onPress={() => onMove(col)}
            disabled={!canMove || !open}
            accessibilityRole="button"
            accessibilityLabel={`Column ${col + 1}${open ? "" : ", full"}`}
            testID={`cafe-col-${col}`}
            style={({ pressed }) => [{ width: cell }, styles.column, pressed && { backgroundColor: c.pressed }]}
          >
            {Array.from({ length: height }, (__, row) => {
              const index = row * width + col;
              const side = sideOfMark(board.cells[index]);
              return (
                <View key={row} style={[styles.slot, { width: cell, height: cell }]}>
                  <View style={[styles.well, { width: disc, height: disc, borderRadius: disc / 2, backgroundColor: c.hole, borderColor: c.holeShadow }]} />
                  {side ? (
                    <Dimmed dim={over && !won.includes(index)} calm={calm} style={[StyleSheet.absoluteFill, styles.centre]}>
                      <DroppingDisc side={side} size={disc} fall={(row + 1) * cell} play={board.last === index} calm={calm} />
                    </Dimmed>
                  ) : null}
                </View>
              );
            })}
          </Pressable>
        );
      })}
      {won.map((index, order) => (
        <View key={`halo-${index}`} pointerEvents="none" style={[styles.at, { left: centre(index).x, top: centre(index).z }]}>
          <Halo order={order} calm={calm} size={disc + 6} />
        </View>
      ))}
      {!over && board.last !== undefined ? (
        <View pointerEvents="none" style={[styles.at, { left: centre(board.last).x, top: centre(board.last).z }]}>
          <LastRing size={disc + 5} />
        </View>
      ) : null}
    </BoardTouch>
  );
};

const Pop = ({ play, calm, children }: { play: boolean; calm: boolean; children: ReactNode }) => {
  const p = useEntrance(play, calm, (v) => v.set(withSpring(1, { damping: 16, stiffness: 280 })));
  const style = useAnimatedStyle(() => ({ opacity: Math.min(1, p.get() * 3), transform: [{ scale: 0.72 + 0.28 * p.get() }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
};

const MarkGlyph = ({ side, size }: { side: Side; size: number }) => {
  const ink = useCafeTheme()[side].fill;
  const stroke = 9;
  if (side === "b") return <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: stroke, borderColor: ink }} />;
  return (
    <View style={{ width: size, height: size }}>
      {[45, -45].map((turn) => (
        <View
          key={turn}
          style={[styles.crossBar, { width: size * 1.25, height: stroke, borderRadius: stroke, backgroundColor: ink, top: size / 2 - stroke / 2, left: -size * 0.125, transform: [{ rotate: `${turn}deg` }] }]}
        />
      ))}
    </View>
  );
};

const TTT_GAP = 10;

const TicTacToe = ({ board, side, canMove, onMove, size, calm, names }: BoardProps) => {
  const c = useCafeTheme();
  const { pad, cell, pitch } = ticTacToeLayout(size);
  const pick = pickerFor("ticTacToe", board, size);
  const won = board.line ?? [];
  const over = won.length > 0;
  const centre = (index: number) => ({ x: pad + (index % 3) * pitch + cell / 2, z: pad + Math.floor(index / 3) * pitch + cell / 2 });
  return (
    <BoardTouch
      enabled={canMove}
      pick={pick}
      onMove={onMove}
      style={[styles.tray, { padding: pad, backgroundColor: c.tttBoard, borderColor: c.rim }]}
      testID="cafe-board-ticTacToe"
      preview={(index) => (
        <View style={[styles.square, styles.tttHover, { left: pad + (index % 3) * pitch, top: pad + Math.floor(index / 3) * pitch, width: cell, height: cell, borderColor: c[side].fill }]}>
          <View style={styles.ghostMark}>
            <MarkGlyph side={side} size={cell * 0.46} />
          </View>
        </View>
      )}
    >
      <View style={[styles.grid, { width: cell * 3 + TTT_GAP * 2, gap: TTT_GAP }]}>
        {spots(board.cells).map(({ mark, index }) => {
          const who = sideOfMark(mark);
          return (
            <Pressable
              key={index}
              onPress={() => onMove(index)}
              disabled={!canMove || mark !== 0}
              accessibilityRole="button"
              accessibilityLabel={`Row ${Math.floor(index / 3) + 1}, column ${(index % 3) + 1}, ${owner(mark, side, names)}`}
              testID={`cafe-cell-${index}`}
              style={({ pressed }) => [
                styles.square,
                { width: cell, height: cell, backgroundColor: won.includes(index) ? c.tttWin : c.tttTile, borderColor: won.includes(index) ? c.win : c.tttTileEdge },
                won.includes(index) && styles.squareWon,
                pressed && { opacity: 0.8 },
              ]}
            >
              {who ? (
                <Dimmed dim={over && !won.includes(index)} calm={calm}>
                  <Pop play={board.last === index} calm={calm}>
                    <MarkGlyph side={who} size={cell * 0.46} />
                  </Pop>
                </Dimmed>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      {won.map((index, order) => (
        <View key={`halo-${index}`} pointerEvents="none" style={[styles.at, { left: centre(index).x, top: centre(index).z }]}>
          <Halo order={order} calm={calm} size={cell + 2} square />
        </View>
      ))}
      {winStroke(board.line, centre, calm, 6)}
    </BoardTouch>
  );
};

const PEG = 10.8;
const HIT = 28;
const BAR = 5.5;
const GHOST_BAR = BAR + 1.5;

const Line = ({ side, across, length, play, calm }: { side: Side; across: boolean; length: number; play: boolean; calm: boolean }) => {
  const c = useCafeTheme();
  const grow = useEntrance(play, calm, (p) => p.set(withTiming(1, { duration: 150, easing: Easing.out(Easing.cubic) })));
  const style = useAnimatedStyle(() => (across ? { width: length * grow.get() } : { height: length * grow.get() }));
  return (
    <View style={[across ? { width: length, height: BAR } : { width: BAR, height: length }, styles.lineSlot]}>
      <Animated.View style={[across ? { height: BAR } : { width: BAR }, styles.bar, { backgroundColor: c[side].fill }, style]} />
    </View>
  );
};

const Box = ({ side, size, play, calm, gold, order, dim }: { side: Side; size: number; play: boolean; calm: boolean; gold: boolean; order: number; dim: boolean }) => {
  const c = useCafeTheme();
  const fill = useEntrance(play, calm, (p) => p.set(withDelay(150 + 70, withTiming(1, { duration: 190, easing: Easing.out(Easing.back(1.3)) }))));
  const style = useAnimatedStyle(() => ({ opacity: fill.get(), transform: [{ scale: 0.82 + 0.18 * fill.get() }] }));
  const fade = useDim(dim, calm);
  const k = useSharedValue(gold && !calm ? 0 : 1);
  useEffect(() => {
    if (gold && !calm) k.set(withDelay(Math.min(220, order * 25), withSequence(withTiming(1.02, { duration: 120 }), withTiming(1, { duration: 80 }))));
  }, [gold, calm, order, k]);
  const glow = useAnimatedStyle(() => ({ opacity: gold ? Math.min(1, k.get()) : 0, transform: [{ scale: 0.96 + 0.04 * k.get() }] }));
  return (
    <Animated.View style={fade}>
      <Animated.View style={[styles.box, { width: size, height: size, backgroundColor: c[side].box }, style]}>
        <Emblem side={side} size={size * 0.62} colour={c[side].fill} />
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.boxGold, { borderColor: c.win }, glow]} />
      </Animated.View>
    </Animated.View>
  );
};

const boxesTouching = (line: number) => {
  const found: number[] = [];
  for (let box = 0; box < DOTS_BOXES * DOTS_BOXES; box++) if (boxEdges(box).includes(line)) found.push(box);
  return found;
};

const DotsAndBoxes = ({ board, side, canMove, onMove, size, calm, winner, names }: BoardProps) => {
  const c = useCafeTheme();
  const { pad, step, span } = dotsLayout(size);
  const pick = pickerFor("dotsAndBoxes", board, size);
  const justClosed = board.last === undefined ? [] : boxesTouching(board.last);
  const winMark = winner === "a" ? 1 : winner === "b" ? 2 : 0;
  let goldOrder = 0;
  return (
    <BoardTouch
      enabled={canMove}
      pick={pick}
      onMove={onMove}
      style={[styles.tray, { width: span + TRAY_BORDER * 2, height: span + TRAY_BORDER * 2, backgroundColor: c.linen, borderColor: c.rim }]}
      testID="cafe-board-dotsAndBoxes"
      preview={(index) => {
        const { dir, row, col } = dotLine(index);
        const length = step - PEG;
        const frame =
          dir === "h"
            ? { left: pad + col * step + PEG / 2, top: pad + row * step - GHOST_BAR / 2, width: length, height: GHOST_BAR }
            : { left: pad + col * step - GHOST_BAR / 2, top: pad + row * step + PEG / 2, width: GHOST_BAR, height: length };
        return <View style={[styles.ghostBar, frame, { backgroundColor: c[side].fill }]} />;
      }}
    >
      {spots(board.boxes).map(({ mark, index: box }) => {
        const who = sideOfMark(mark);
        if (!who) return null;
        const [top] = boxEdges(box);
        const { row, col } = dotLine(top);
        const gold = winMark !== 0 && mark === winMark;
        return (
          <View key={`box-${box}`} style={[styles.boxSpot, { left: pad + col * step, top: pad + row * step, width: step, height: step }]} accessibilityLabel={`Box ${owner(mark, side, names)}`}>
            <Box side={who} size={step - 14} play={justClosed.includes(box)} calm={calm} gold={gold} order={gold ? goldOrder++ : 0} dim={winMark !== 0 && !gold} />
          </View>
        );
      })}
      {Array.from({ length: DOTS_LINES }, (_, index) => {
        const { dir, row, col } = dotLine(index);
        const who = sideOfMark(board.cells[index]);
        const across = dir === "h";
        const length = step - PEG;
        const frame = across
          ? { left: pad + col * step + PEG / 2, top: pad + row * step - HIT / 2, width: length, height: HIT }
          : { left: pad + col * step - HIT / 2, top: pad + row * step + PEG / 2, width: HIT, height: length };
        return (
          <Pressable
            key={`line-${index}`}
            onPress={() => onMove(index)}
            disabled={!canMove || who !== null}
            accessibilityRole="button"
            accessibilityLabel={`${across ? "Across" : "Down"}, row ${row + 1}, column ${col + 1}, ${ownerOf(who, side, names)}`}
            testID={`cafe-line-${index}`}
            style={({ pressed }) => [styles.lineHit, frame, pressed && { opacity: 0.6 }]}
          >
            {who ? (
              <>
                {board.last === index && winMark === 0 ? <View style={[styles.lastLine, { backgroundColor: c.win }, across ? { width: length + 4, height: BAR + 5 } : { width: BAR + 5, height: length + 4 }]} /> : null}
                <Line side={who} across={across} length={length} play={board.last === index} calm={calm} />
              </>
            ) : (
              <View style={[across ? { width: length, height: 2 } : { width: 2, height: length }, { backgroundColor: c.emptyEdge }]} />
            )}
          </Pressable>
        );
      })}
      {Array.from({ length: (DOTS_BOXES + 1) * (DOTS_BOXES + 1) }, (_, i) => (
        <View
          key={`peg-${i}`}
          pointerEvents="none"
          style={[styles.peg, { backgroundColor: c.peg, left: pad + (i % (DOTS_BOXES + 1)) * step - PEG / 2, top: pad + Math.floor(i / (DOTS_BOXES + 1)) * step - PEG / 2 }]}
        >
          <View style={[styles.glint, { backgroundColor: c.glint }]} />
        </View>
      ))}
    </BoardTouch>
  );
};

const STAR_POINTS = [
  [3, 3],
  [3, 9],
  [6, 6],
  [9, 3],
  [9, 9],
] as const;

const FiveInARow = ({ board, side, canMove, onMove, size, calm, names }: BoardProps) => {
  const c = useCafeTheme();
  const { pad, cell, n, span, stone } = fiveLayout(size);
  const pick = pickerFor("fiveInARow", board, size);
  const won = board.line ?? [];
  const over = won.length > 0;
  const centre = (index: number) => ({ x: pad + (index % n) * cell + cell / 2, z: pad + Math.floor(index / n) * cell + cell / 2 });
  return (
    <BoardTouch
      enabled={canMove}
      pick={pick}
      onMove={onMove}
      style={[styles.tray, { padding: pad, backgroundColor: c.rim, borderColor: c.rim }]}
      testID="cafe-board-fiveInARow"
      preview={(index) => {
        const { row, col } = crossOf(index, n);
        return (
          <>
            <View style={[styles.lane, styles.fiveLane, { left: pad, top: pad + row * cell, width: span, height: cell, backgroundColor: c[side].fill }]} />
            <View style={[styles.lane, styles.fiveLane, { left: pad + col * cell, top: pad, width: cell, height: span, backgroundColor: c[side].fill }]} />
            <Ghost left={centre(index).x} top={centre(index).z} size={stone}>
              <CafePiece side={side} size={stone} />
            </Ghost>
          </>
        );
      }}
    >
      <View pointerEvents="none" style={styles.fiveInset}>
        <Wood radius={15} top={c.fiveWoodTop} base={c.fiveWood} />
      </View>
      {winStroke(board.line, centre, calm, 9)}
      <View style={{ width: span, height: span }}>
        {Array.from({ length: n }, (_, i) => (
          <View key={`h-${i}`} pointerEvents="none" style={[styles.gridLine, { backgroundColor: c.fiveGrid, left: cell / 2, right: cell / 2, top: i * cell + cell / 2 - 0.5, height: 1 }]} />
        ))}
        {Array.from({ length: n }, (_, i) => (
          <View key={`v-${i}`} pointerEvents="none" style={[styles.gridLine, { backgroundColor: c.fiveGrid, top: cell / 2, bottom: cell / 2, left: i * cell + cell / 2 - 0.5, width: 1 }]} />
        ))}
        {STAR_POINTS.map(([row, col]) => (
          <View key={`star-${row}-${col}`} pointerEvents="none" style={[styles.star, { backgroundColor: c.fiveGrid, left: col * cell + cell / 2 - 2.6, top: row * cell + cell / 2 - 2.6 }]} />
        ))}
        {spots(board.cells).map(({ mark, index }) => {
          const who = sideOfMark(mark);
          return (
            <Pressable
              key={index}
              onPress={() => onMove(index)}
              disabled={!canMove || mark !== 0}
              accessibilityRole="button"
              accessibilityLabel={`Row ${Math.floor(index / n) + 1}, column ${(index % n) + 1}, ${owner(mark, side, names)}`}
              testID={`cafe-point-${index}`}
              style={[styles.point, { left: (index % n) * cell, top: Math.floor(index / n) * cell, width: cell, height: cell }]}
            >
              {who ? (
                <Dimmed dim={over && !won.includes(index)} calm={calm}>
                  <Pop play={board.last === index} calm={calm}>
                    <CafePiece side={who} size={stone} />
                  </Pop>
                </Dimmed>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      {won.map((index, order) => (
        <View key={`halo-${index}`} pointerEvents="none" style={[styles.at, { left: centre(index).x, top: centre(index).z }]}>
          <Halo order={order} calm={calm} size={stone + 5} />
        </View>
      ))}
      {!over && board.last !== undefined ? (
        <View pointerEvents="none" style={[styles.at, { left: centre(board.last).x, top: centre(board.last).z }]}>
          <LastRing size={stone + 4} />
        </View>
      ) : null}
    </BoardTouch>
  );
};

const FLIP_MS = 240;
const FLIP_STEP_MS = 55;

/**
 * A disc turning over: it narrows to its edge showing the old colour, and
 * widens again showing the new one. Further discs turn a beat later, so the
 * flip runs out from the disc just played. Under less motion it's just the
 * new colour.
 */
const FlipDisc = ({ side, size, order, play, calm }: { side: Side; size: number; order: number; play: boolean; calm: boolean }) => {
  const p = useEntrance(play, calm, (v) => v.set(withDelay(90 + order * FLIP_STEP_MS, withTiming(1, { duration: FLIP_MS, easing: Easing.inOut(Easing.quad) }))));
  const turn = useAnimatedStyle(() => ({ transform: [{ scaleX: Math.max(0.06, Math.abs(1 - 2 * p.get())) }] }));
  const before = useAnimatedStyle(() => ({ opacity: p.get() < 0.5 ? 1 : 0 }));
  const after = useAnimatedStyle(() => ({ opacity: p.get() < 0.5 ? 0 : 1 }));
  if (!play || calm) return <CafePiece side={side} size={size} />;
  return (
    <Animated.View style={[{ width: size, height: size }, turn]}>
      <Animated.View style={[StyleSheet.absoluteFill, before]}>
        <CafePiece side={side === "a" ? "b" : "a"} size={size} />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, after]}>
        <CafePiece side={side} size={size} />
      </Animated.View>
    </Animated.View>
  );
};

/** The disc just played: a short, timed pop (a spring takes over a second to come to rest). */
const PlaceDisc = ({ side, size, calm }: { side: Side; size: number; calm: boolean }) => {
  const p = useEntrance(true, calm, (v) => v.set(withSequence(withTiming(1.08, { duration: 150, easing: Easing.out(Easing.quad) }), withTiming(1, { duration: 90, easing: Easing.in(Easing.quad) }))));
  const style = useAnimatedStyle(() => ({ opacity: Math.min(1, p.get() * 2), transform: [{ scale: p.get() }] }));
  return (
    <Animated.View style={style}>
      <CafePiece side={side} size={size} />
    </Animated.View>
  );
};

const markOfSide = (side: Side) => (side === "a" ? 1 : 2);
const REVERSI_DOTS = [
  [2, 2],
  [2, 6],
  [6, 2],
  [6, 6],
] as const;

const Reversi = ({ board, side, canMove, onMove, size, calm, winner, names }: BoardProps) => {
  const c = useCafeTheme();
  const { pad, cell, n, span, disc } = reversiLayout(size);
  const pick = pickerFor("reversi", board, size);
  const legal = canMove ? new Set(legalMoves(board.cells, markOfSide(board.turn))) : new Set<number>();
  const flipped = board.flipped ?? [];
  const last = board.last;
  const away = (index: number) => (last === undefined ? 0 : Math.max(Math.abs((index % n) - (last % n)), Math.abs(Math.floor(index / n) - Math.floor(last / n))));
  const winMark = winner === "a" ? 1 : winner === "b" ? 2 : 0;
  const centre = (index: number) => ({ x: pad + (index % n) * cell + cell / 2, z: pad + Math.floor(index / n) * cell + cell / 2 });
  return (
    <BoardTouch
      enabled={canMove}
      pick={pick}
      onMove={onMove}
      style={[styles.tray, { padding: pad, backgroundColor: c.rim, borderColor: c.rim }]}
      testID="cafe-board-reversi"
      preview={(index) => (
        <>
          <View style={[styles.reversiHover, { left: pad + (index % n) * cell, top: pad + Math.floor(index / n) * cell, width: cell, height: cell, borderColor: c[board.turn].fill }]} />
          <Ghost left={centre(index).x} top={centre(index).z} size={disc}>
            <CafePiece side={board.turn} size={disc} />
          </Ghost>
          {flipsFor(board.cells, index, markOfSide(board.turn)).map((spot) => (
            <View key={`turns-${spot}`} style={[styles.at, { left: centre(spot).x, top: centre(spot).z }]}>
              <View style={[styles.turnsRing, { width: disc + 4, height: disc + 4, borderRadius: disc, marginLeft: -(disc + 4) / 2, marginTop: -(disc + 4) / 2, borderColor: c[board.turn].fill }]} />
            </View>
          ))}
        </>
      )}
    >
      <View pointerEvents="none" style={styles.fiveInset}>
        <Wood radius={15} top={c.fiveWoodTop} base={c.fiveWood} />
      </View>
      <View style={{ width: span, height: span }}>
        {Array.from({ length: n - 1 }, (_, i) => (
          <View key={`h-${i}`} pointerEvents="none" style={[styles.gridLine, { backgroundColor: c.fiveGrid, left: 0, right: 0, top: (i + 1) * cell - 0.5, height: 1 }]} />
        ))}
        {Array.from({ length: n - 1 }, (_, i) => (
          <View key={`v-${i}`} pointerEvents="none" style={[styles.gridLine, { backgroundColor: c.fiveGrid, top: 0, bottom: 0, left: (i + 1) * cell - 0.5, width: 1 }]} />
        ))}
        {REVERSI_DOTS.map(([row, col]) => (
          <View key={`dot-${row}-${col}`} pointerEvents="none" style={[styles.star, { backgroundColor: c.fiveGrid, left: col * cell - 2.6, top: row * cell - 2.6 }]} />
        ))}
        {spots(board.cells).map(({ mark, index }) => {
          const who = sideOfMark(mark);
          const open = legal.has(index);
          return (
            <Pressable
              key={index}
              onPress={() => onMove(index)}
              disabled={!open}
              accessibilityRole="button"
              accessibilityLabel={`Row ${Math.floor(index / n) + 1}, column ${(index % n) + 1}, ${owner(mark, side, names)}${open ? ", you can play here" : ""}`}
              testID={`cafe-square-${index}`}
              style={[styles.point, { left: (index % n) * cell, top: Math.floor(index / n) * cell, width: cell, height: cell }]}
            >
              {who ? (
                <Dimmed dim={winMark !== 0 && mark !== winMark} calm={calm}>
                  {index === last ? (
                    <PlaceDisc side={who} size={disc} calm={calm} />
                  ) : (
                    <FlipDisc key={last} side={who} size={disc} order={away(index)} play={flipped.includes(index)} calm={calm} />
                  )}
                </Dimmed>
              ) : open ? (
                <View style={[styles.hint, { width: cell * 0.26, height: cell * 0.26, borderRadius: cell, backgroundColor: c[board.turn].fill }]} testID={`cafe-hint-${index}`} />
              ) : null}
            </Pressable>
          );
        })}
      </View>
      {winMark === 0 && last !== undefined ? (
        <View pointerEvents="none" style={[styles.at, { left: centre(last).x, top: centre(last).z }]}>
          <LastRing size={disc + 4} />
        </View>
      ) : null}
    </BoardTouch>
  );
};

// Mancala: the stones are glass beads in the café's colours, scattered in a
// fixed pattern so a pit's stones don't jump about as it fills.
const PIT_STONES_SHOWN = 12;
const STORE_STONES_SHOWN = 30;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

const Stones = ({ count, w, h, size, cap, seed, room }: { count: number; w: number; h: number; size: number; cap: number; seed: number; room: { left: number; right: number } }) => {
  const c = useCafeTheme();
  const palette = [c.a.hi, c.b.hi, c.win, c.glint, c.a.fill, c.b.fill];
  const shown = Math.min(count, cap);
  // The stones gather in the middle of the free part of the well (the count sits at one end).
  const cx = room.left + (w - room.left - room.right) / 2;
  const rx = Math.min((w - room.left - room.right) / 2 - size * 0.6, h * (shown > 12 ? 2.2 : 1.05));
  const ry = h / 2 - size * 0.7;
  return (
    <>
      {Array.from({ length: shown }, (_, k) => {
        const r = shown === 1 ? 0 : Math.sqrt((k + 0.5) / Math.max(shown, 5));
        const angle = k * GOLDEN + seed;
        return (
          <View
            key={k}
            pointerEvents="none"
            style={[
              styles.stone,
              {
                width: size,
                height: size,
                borderRadius: size / 2,
                left: cx + Math.cos(angle) * r * rx - size / 2,
                top: h / 2 + Math.sin(angle) * r * ry - size / 2,
                backgroundColor: palette[(k * 5 + seed) % palette.length],
                borderColor: c.holeShadow,
              },
            ]}
          />
        );
      })}
    </>
  );
};

/**
 * Plays the last sowing a stone at a time: the board before it with the pit
 * emptied, then the board after each stone, then after a capture or the end
 * sweep. A board seen first (opening the sheet, a seeded preview) and less
 * motion show the end straight away.
 */
const useSowing = (board: CafeBoard, calm: boolean) => {
  const play = lastSowing(board);
  const key = `${board.last ?? ""}:${board.cells.join(",")}:${board.before?.join(",") ?? ""}`;
  const frames = play?.frames.length ?? 0;
  const [seen, setSeen] = useState({ key, step: Infinity });
  if (seen.key !== key) setSeen({ key, step: calm || !play ? Infinity : 0 });
  // Turning on less motion part way through shows the end at once, and the
  // effect below then drops the pending step.
  const step = calm || seen.key !== key ? Infinity : seen.step;
  useEffect(() => {
    if (step >= frames) return;
    const id = setTimeout(() => setSeen((now) => (now.key === key ? { key, step: now.step + 1 } : now)), sowStepMs(frames));
    return () => clearTimeout(id);
  }, [step, frames, key]);
  if (!play || step >= frames) return { cells: board.cells, landing: null as number | null, sowing: false };
  const cells = step === 0 ? board.before!.map((count, i) => (i === board.last ? 0 : count)) : play.frames[step - 1];
  const landing = step === 0 ? null : step <= play.path.length ? play.path[step - 1] : storeOf(play.mover);
  return { cells, landing, sowing: true };
};

const isStore = (index: number) => index === storeOf(1) || index === storeOf(2);

type WellProps = { layout: MancalaLayout; index: number; count: number; owner: Side; landing: boolean; legal: boolean; turn: Side; cap: number; dim: boolean; calm: boolean };

const PitWell = ({ layout, index, count, owner, landing, legal, turn, cap, dim, calm }: WellProps) => {
  const c = useCafeTheme();
  const fade = useDim(dim, calm);
  const spot = mancalaSpot(layout, index);
  const store = isStore(index);
  const stone = Math.max(9, Math.min(14, Math.round(layout.pitH * 0.25)));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        fade,
        styles.pit,
        {
          left: spot.x,
          top: spot.y,
          width: spot.w,
          height: spot.h,
          borderRadius: spot.h / 2,
          backgroundColor: c.hole,
          borderColor: landing ? c.last : legal ? c[turn].fill : store ? c[owner].fill : c.holeShadow,
          borderWidth: landing || legal ? 2.5 : store ? 2 : 1.5,
          // A deeper lip along the top, so each pit reads as a hollow in the wood.
          borderTopWidth: landing || legal ? 2.5 : 3.5,
        },
        landing && styles.pitLit,
      ]}
    >
      <Stones count={count} w={spot.w} h={spot.h} size={stone} cap={cap} seed={index * 3} room={store ? { left: 12, right: 52 } : { left: 30, right: 6 }} />
      <View style={[store ? styles.storeCount : styles.pitCount, { backgroundColor: c.sheet, borderColor: c[owner].fill }]}>
        <Text style={[store ? styles.storeCountText : styles.pitCountText, { color: c.text }]} testID={`cafe-count-${index}`}>
          {count}
        </Text>
      </View>
    </Animated.View>
  );
};

const Mancala = ({ board, side, canMove: allowed, onMove, size, calm, winner, names, near = "a" }: BoardProps) => {
  const c = useCafeTheme();
  const layout = mancalaLayout(size, near);
  const shape = layoutFor("mancala", size, near);
  const pick = (x: number, y: number) => moveAt(shape, board, x, y);
  const { cells, landing, sowing } = useSowing(board, calm);
  // No move while the last sowing is still being shown: the counts on the
  // board must be the ones the move will sow.
  const canMove = allowed && !sowing;
  const turnMark = board.turn === "a" ? 1 : 2;
  const inner = layout.pad;
  const ownerOfIndex = (index: number): Side => (index <= storeOf(1) ? "a" : "b");
  const winMark = winner === "a" ? 1 : winner === "b" ? 2 : 0;
  const legal = (index: number) => canMove && ownsPit(turnMark, index) && board.cells[index] > 0;
  const label = (index: number) => {
    const who = ownerOfIndex(index);
    const whose = names ? `${names[who]}'s` : who === side ? "Your" : "Their";
    const place = isStore(index) ? "store" : `pit ${(index % 7) + 1}`;
    return `${whose} ${place}, ${cells[index]} ${cells[index] === 1 ? "stone" : "stones"}`;
  };
  return (
    <BoardTouch
      enabled={canMove}
      pick={pick}
      onMove={onMove}
      style={[styles.tray, { padding: inner, borderColor: c.rim }]}
      testID="cafe-board-mancala"
      preview={(pit) => {
        const play = playMancala(board.cells, pit, turnMark);
        if (!play) return null;
        const drops = new Map<number, number>();
        for (const at of play.path) drops.set(at, (drops.get(at) ?? 0) + 1);
        const end = play.path[play.path.length - 1];
        const from = mancalaSpot(layout, pit);
        return (
          <>
            <View style={[styles.pitHover, { left: inner + from.x, top: inner + from.y, width: from.w, height: from.h, borderRadius: from.h / 2, borderColor: c[board.turn].fill }]} />
            {[...drops].map(([at, n]) => {
              const spot = mancalaSpot(layout, at);
              return (
                <View key={`drop-${at}`} style={[styles.drop, { left: inner + spot.x + spot.w - (isStore(at) ? 84 : 30), top: inner + spot.y + 3, backgroundColor: at === end ? c[board.turn].fill : c.sheet, borderColor: c[board.turn].fill }]}>
                  <Text style={[styles.dropText, { color: at === end ? c.onPrimary : c[board.turn].fill }]}>{`+${n}`}</Text>
                </View>
              );
            })}
          </>
        );
      }}
    >
      <Wood radius={16} top={c.woodTop} base={c.wood} />
      <View style={{ width: layout.width, height: layout.height }}>
        {spots(cells).map(({ mark: count, index }) => {
          const owner = ownerOfIndex(index);
          const store = isStore(index);
          return (
            <PitWell
              key={`well-${index}`}
              layout={layout}
              index={index}
              count={count}
              owner={owner}
              landing={landing === index}
              legal={legal(index)}
              turn={board.turn}
              cap={store ? STORE_STONES_SHOWN : PIT_STONES_SHOWN}
              dim={winMark !== 0 && owner !== sideOfMark(winMark)}
              calm={calm}
            />
          );
        })}
        {spots(cells).map(({ index }) => {
          const spot = mancalaSpot(layout, index);
          const place = { left: spot.x, top: spot.y, width: spot.w, height: spot.h };
          if (isStore(index)) return <View key={`hit-${index}`} accessible accessibilityLabel={label(index)} testID={`cafe-store-${ownerOfIndex(index)}`} style={[styles.pitHit, place]} />;
          const open = legal(index);
          return (
            <Pressable
              key={`hit-${index}`}
              onPress={() => onMove(index)}
              disabled={!open}
              accessibilityRole="button"
              accessibilityLabel={`${label(index)}${open ? ", you can sow it" : ""}`}
              testID={`cafe-pit-${index}`}
              style={[styles.pitHit, place]}
            />
          );
        })}
      </View>
    </BoardTouch>
  );
};


// Memory Match: cards on a wooden tray. A card shows its picture while it's
// face up (a pair someone took, the first card of a turn, or two that didn't
// match, for a moment before they turn back).
const CARD_FLIP_MS = 260;

/**
 * Two cards that didn't match stay face up for MEMORY_PEEK_MS (under less
 * motion too: it's what there is to remember), and no card can be turned
 * meanwhile. A board seen first (opening the sheet, a seeded preview) shows
 * them turned back already.
 */
const useMemoryPeek = (board: CafeBoard) => {
  const missed = mismatchShown(board);
  const key = missed ? `${board.flipped!.join(",")}:${board.faces!.join(",")}:${board.turn}` : "";
  const [seen, setSeen] = useState({ key, peeking: false });
  if (seen.key !== key) setSeen({ key, peeking: missed });
  const peeking = seen.key === key ? seen.peeking : missed;
  useEffect(() => {
    if (!peeking) return;
    const id = setTimeout(() => setSeen((now) => (now.key === key ? { key, peeking: false } : now)), MEMORY_PEEK_MS);
    return () => clearTimeout(id);
  }, [peeking, key]);
  if (!peeking) return { cells: board.cells, peeking: false };
  const cells = [...board.cells];
  board.flipped!.forEach((card, i) => (cells[card] = board.faces![i]));
  return { cells, peeking: true };
};

type CardProps = { picture: number; w: number; h: number; owner: Side | null; open: boolean; missed: boolean; calm: boolean; dim: boolean };

const MemoryCard = ({ picture, w, h, owner, open, missed, calm, dim }: CardProps) => {
  const c = useCafeTheme();
  const fade = useDim(dim, calm);
  const up = picture !== 0;
  const turn = useSharedValue(up ? 1 : 0);
  // Keep the picture while the card turns back down, so it doesn't go blank mid-turn.
  const [shown, setShown] = useState(picture);
  if (up && shown !== picture) setShown(picture);
  useEffect(() => {
    turn.set(calm ? (up ? 1 : 0) : withTiming(up ? 1 : 0, { duration: CARD_FLIP_MS, easing: Easing.inOut(Easing.quad) }));
  }, [up, calm, turn]);
  const spin = useAnimatedStyle(() => ({ transform: [{ scaleX: Math.max(0.04, Math.abs(1 - 2 * turn.get())) }] }));
  const back = useAnimatedStyle(() => ({ opacity: turn.get() < 0.5 ? 1 : 0 }));
  const front = useAnimatedStyle(() => ({ opacity: turn.get() < 0.5 ? 0 : 1 }));
  const face = MEMORY_PICTURES[(up ? picture : shown) - 1];
  const edge = owner ? c[owner].fill : open ? c.win : missed ? c.lowTime : c.tttTileEdge;
  return (
    <Animated.View pointerEvents="none" style={[{ width: w, height: h }, fade, spin]}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.cardBack, { backgroundColor: c.rim, borderColor: c.peg }, back]}>
        <View style={[styles.cardInlay, { borderColor: c.glint }]}>
          <View style={[styles.cardDiamond, { backgroundColor: c.glint, width: Math.min(w, h) * 0.2, height: Math.min(w, h) * 0.2 }]} />
        </View>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, styles.cardFace, { backgroundColor: owner ? c[owner].box : c.tttTile, borderColor: edge, borderWidth: owner || open || missed ? 2.5 : 1.5 }, front]}>
        {face ? <Text style={[styles.cardEmoji, { fontSize: Math.round(Math.min(w, h) * 0.5) }]}>{face.emoji}</Text> : null}
        {owner ? (
          <View style={styles.cardOwner}>
            <CafePiece side={owner} size={12} />
          </View>
        ) : null}
      </Animated.View>
    </Animated.View>
  );
};

const MemoryMatch = ({ board, side, canMove: allowed, onMove, size, calm, winner, names, room }: BoardProps) => {
  const c = useCafeTheme();
  const { pad, gap, cardW, cardH, width, height } = memoryLayout(size, room);
  const shape = layoutFor("memoryMatch", size, "a", room);
  const { cells, peeking } = useMemoryPeek(board);
  // No card while two that didn't match are still showing.
  const canMove = allowed && !peeking;
  const open = openCard(board.cells, board.boxes);
  const winMark = winner === "a" ? 1 : winner === "b" ? 2 : 0;
  const spot = (card: number) => ({ left: (card % MEMORY_COLS) * (cardW + gap), top: Math.floor(card / MEMORY_COLS) * (cardH + gap) });
  const label = (card: number) => {
    const where = `Row ${Math.floor(card / MEMORY_COLS) + 1}, card ${(card % MEMORY_COLS) + 1}`;
    const picture = cells[card];
    if (picture === 0) return `${where}, face down${canMove ? ", you can turn it over" : ""}`;
    const name = MEMORY_PICTURES[picture - 1].name;
    const who = sideOfMark(board.boxes[card] ?? 0);
    if (who) return `${where}, ${name}, ${names ? `${names[who]}'s` : who === side ? "your" : "their"} pair`;
    return `${where}, ${name}, ${card === open ? "turned over" : "no match"}`;
  };
  return (
    <BoardTouch
      enabled={canMove}
      pick={(x, y) => moveAt(shape, board, x, y)}
      onMove={onMove}
      style={[styles.tray, { padding: pad, borderColor: c.rim }]}
      testID="cafe-board-memory"
      preview={(card) => (
        <View style={[styles.cardHover, { left: pad + spot(card).left - 3, top: pad + spot(card).top - 3, width: cardW + 6, height: cardH + 6, borderColor: c[board.turn].fill }]} />
      )}
    >
      <Wood radius={16} top={c.woodTop} base={c.wood} />
      <View style={{ width, height }}>
        {spots(cells).map(({ mark: picture, index: card }) => {
          const owner = sideOfMark(board.boxes[card] ?? 0);
          return (
            <Pressable
              key={card}
              onPress={() => onMove(card)}
              disabled={!canMove || picture !== 0}
              accessibilityRole="button"
              accessibilityLabel={label(card)}
              testID={`cafe-card-${card}`}
              style={[styles.point, spot(card), { width: cardW, height: cardH }]}
            >
              <MemoryCard
                picture={picture}
                w={cardW}
                h={cardH}
                owner={owner}
                open={card === open}
                missed={peeking && board.flipped!.includes(card)}
                calm={calm}
                dim={winMark !== 0 && owner !== null && board.boxes[card] !== winMark}
              />
            </Pressable>
          );
        })}
      </View>
    </BoardTouch>
  );
};

const BOARDS: Record<CafeGameKind, (props: BoardProps) => React.JSX.Element> = {
  fourInARow: FourInARow,
  ticTacToe: TicTacToe,
  dotsAndBoxes: DotsAndBoxes,
  fiveInARow: FiveInARow,
  reversi: Reversi,
  mancala: Mancala,
  memoryMatch: MemoryMatch,
  alike: Alike,
  stones: Tac,
};

export const CafeBoardView = ({ kind, ...props }: BoardProps & { kind: CafeGameKind }) => {
  const Board = BOARDS[kind];
  return <Board {...props} />;
};

const styles = StyleSheet.create({
  tray: { alignSelf: "center", borderRadius: 18, borderWidth: TRAY_BORDER, overflow: "hidden" },
  lane: { position: "absolute", borderRadius: 12, opacity: 0.2 },
  fiveLane: { borderRadius: 4, opacity: 0.16 },
  ghost: { position: "absolute", alignItems: "center", justifyContent: "center", opacity: 0.55 },
  ghostMark: { opacity: 0.42 },
  ghostBar: { position: "absolute", borderRadius: GHOST_BAR / 2, opacity: 0.5 },
  tttHover: { position: "absolute", borderWidth: 3 },
  row: { flexDirection: "row" },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  centre: { alignItems: "center", justifyContent: "center" },
  at: { position: "absolute", width: 0, height: 0 },
  woodTop: { position: "absolute", left: 0, right: 0, top: 0, height: "38%", opacity: 0.9 },
  woodMid: { position: "absolute", left: 0, right: 0, top: "38%", height: "24%", opacity: 0.45 },
  fiveInset: { position: "absolute", left: 3, top: 3, right: 3, bottom: 3, borderRadius: 15, overflow: "hidden" },
  column: { borderRadius: 12 },
  slot: { alignItems: "center", justifyContent: "center" },
  well: { borderTopWidth: 2 },
  piece: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
  pieceTop: { position: "absolute" },
  shine: { position: "absolute", opacity: 0.55 },
  halo: { position: "absolute", left: 0, top: 0, borderWidth: 3 },
  lastRing: { position: "absolute", left: 0, top: 0, borderWidth: 2.2 },
  strokeAnchor: { position: "absolute", width: 0, height: 0, transformOrigin: "0% 50%" },
  stroke: { position: "absolute", left: 0 },
  square: { alignItems: "center", justifyContent: "center", borderRadius: 12, borderWidth: 1.5 },
  squareWon: { borderWidth: 2.5 },
  crossBar: { position: "absolute" },
  boxSpot: { position: "absolute", alignItems: "center", justifyContent: "center" },
  box: { borderRadius: 10, alignItems: "center", justifyContent: "center" },
  boxGold: { borderRadius: 10, borderWidth: 2.5 },
  lineHit: { position: "absolute", alignItems: "center", justifyContent: "center" },
  lineSlot: { overflow: "hidden", borderRadius: BAR / 2 },
  lastLine: { position: "absolute", borderRadius: 6, opacity: 0.45 },
  bar: { borderRadius: BAR / 2 },
  peg: { position: "absolute", width: PEG, height: PEG, borderRadius: PEG / 2 },
  glint: { position: "absolute", width: 3, height: 3, borderRadius: 1.5, right: 2, top: 2, opacity: 0.55 },
  gridLine: { position: "absolute" },
  star: { position: "absolute", width: 5.2, height: 5.2, borderRadius: 2.6 },
  point: { position: "absolute", alignItems: "center", justifyContent: "center" },
  hint: { opacity: 0.3 },
  reversiHover: { position: "absolute", borderWidth: 2.5, borderRadius: 6, opacity: 0.7 },
  turnsRing: { position: "absolute", left: 0, top: 0, borderWidth: 2, opacity: 0.8 },
  pit: { position: "absolute", overflow: "hidden" },
  pitLit: { transform: [{ scale: 1.03 }] },
  pitHit: { position: "absolute" },
  pitHover: { position: "absolute", borderWidth: 3, opacity: 0.9 },
  stone: { position: "absolute", borderWidth: 0.75 },
  pitCount: { position: "absolute", left: 6, top: "50%", marginTop: -9, minWidth: 20, height: 18, paddingHorizontal: 4, borderRadius: 9, borderWidth: 1, alignItems: "center", justifyContent: "center", opacity: 0.94 },
  pitCountText: { fontSize: 12, fontWeight: "800", fontVariant: ["tabular-nums"] },
  storeCount: { position: "absolute", right: 10, top: "50%", marginTop: -13, minWidth: 30, height: 26, paddingHorizontal: 6, borderRadius: 13, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  storeCountText: { fontFamily: fonts.display, fontSize: 15, fontVariant: ["tabular-nums"] },
  drop: { position: "absolute", minWidth: 26, height: 18, paddingHorizontal: 4, borderRadius: 9, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  dropText: { fontSize: 11, fontWeight: "900" },
  cardBack: { borderRadius: 10, borderWidth: 1.5, padding: 4 },
  cardInlay: { flex: 1, borderRadius: 7, borderWidth: 1.5, opacity: 0.7, alignItems: "center", justifyContent: "center" },
  cardDiamond: { borderRadius: 2, transform: [{ rotate: "45deg" }] },
  cardFace: { borderRadius: 10, alignItems: "center", justifyContent: "center" },
  cardEmoji: { textAlign: "center" },
  cardOwner: { position: "absolute", right: 3, top: 3 },
  cardHover: { position: "absolute", borderWidth: 3, borderRadius: 13, opacity: 0.9 },
});

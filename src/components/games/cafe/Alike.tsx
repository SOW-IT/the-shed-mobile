// Quarti's board: the 3D table (Table3D), the piece in hand, and the tray of
// pieces left. Picking is a tap on the tray. Placing is two on the table:
// the first shows the piece on a square, the second puts it down.

import { ALIKE_PIECES, ALIKE_SIZE, alikeLeft, alikeName, alikePick, alikeTraits, alikeWinWords } from "@shared/cafeAlike";
import { REST_YAW, squareCentre, type Solid } from "@/lib/games/table3d";
import { fonts } from "@/theme";
import { worldColours } from "@/worldColours";
import { useEffect, useState } from "react";
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { BoardTouch } from "./BoardTouch";
import type { BoardProps } from "./CafeBoards";
import { Solid3D, solidReach } from "./Solid3D";
import { Table3D, TurnRow, useTableView } from "./Table3D";

const colours = worldColours.table3d;
const TALL = 0.98;
const SHORT = 0.34;
/** The board and tray run a little past the sheet's padding, so a piece is still 44pt wide to tap on an iPhone SE. */
const BLEED = 8;
const MIN_WIDTH = 276;
const TRAY_COLUMNS = 6;
const TRAY_ROWS = Math.ceil(ALIKE_PIECES / TRAY_COLUMNS);
const GAP = 8;
const HAND_HEIGHT = 62;

const solidOf = (piece: number): Solid => {
  const { dark, tall, square, hollow } = alikeTraits(piece);
  return { shape: square ? "square" : "round", w: square ? 0.6 : 0.68, h: tall ? TALL : SHORT, hollow, wood: dark ? "dark" : "light" };
};

/** A piece drawn to fit a box, standing near its foot, so short ones look short beside tall ones. */
const InBox = ({ piece, width, height }: { piece: number; width: number; height: number }) => {
  const tallest = solidReach({ shape: "round", w: 0.68, h: TALL, wood: "light" });
  const cell = Math.min(height / (tallest.up + tallest.down), width / 0.86);
  return (
    <View style={[styles.foot, { left: width / 2, top: height - tallest.down * cell }]}>
      <Solid3D solid={solidOf(piece)} cell={cell} yaw={REST_YAW} />
    </View>
  );
};

/** The piece in hand, lifted: it rises out of the tray when it's picked. */
const Lifted = ({ piece, calm }: { piece: number; calm: boolean }) => {
  const up = useSharedValue(calm ? 1 : 0);
  useEffect(() => {
    up.set(calm ? 1 : withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic) }));
  }, [calm, up]);
  const rise = useAnimatedStyle(() => ({ opacity: up.get(), transform: [{ translateY: (1 - up.get()) * 34 }] }));
  return (
    <View style={styles.hand} accessible accessibilityLabel={`In hand: ${alikeName(piece)}`} testID={`cafe-alike-hand-${piece}`}>
      <View style={styles.handShadow} />
      <Animated.View style={[StyleSheet.absoluteFill, rise]}>
        <InBox piece={piece} width={52} height={HAND_HEIGHT - 10} />
      </Animated.View>
    </View>
  );
};

const Tray = ({ left, width, slotHeight, canPick, onPick }: { left: readonly number[]; width: number; slotHeight: number; canPick: boolean; onPick: (piece: number) => void }) => {
  const slotWidth = width / TRAY_COLUMNS;
  const spot = (piece: number) => {
    const row = Math.floor((piece - 1) / TRAY_COLUMNS);
    const inRow = Math.min(TRAY_COLUMNS, ALIKE_PIECES - row * TRAY_COLUMNS);
    return { left: (((piece - 1) % TRAY_COLUMNS) + (TRAY_COLUMNS - inRow) / 2) * slotWidth, top: row * slotHeight };
  };
  const pieces = Array.from({ length: ALIKE_PIECES }, (_, i) => i + 1);
  const pieceAt = (x: number, y: number) =>
    left.find((piece) => {
      const at = spot(piece);
      return x >= at.left && x < at.left + slotWidth && y >= at.top && y < at.top + slotHeight;
    }) ?? null;
  return (
    <BoardTouch
      enabled={canPick}
      pick={pieceAt}
      onMove={onPick}
      style={[styles.tray, { width, height: slotHeight * TRAY_ROWS }]}
      testID="cafe-alike-tray"
      preview={(piece) => <View style={[styles.slotHover, spot(piece), { width: slotWidth, height: slotHeight }]} />}
    >
      {pieces.map((piece) => {
        const here = left.includes(piece);
        return (
          <Pressable
            key={piece}
            onPress={() => onPick(piece)}
            disabled={!canPick || !here}
            accessibilityRole="button"
            accessibilityLabel={here ? alikeName(piece) : `${alikeName(piece)}, taken`}
            testID={`cafe-alike-piece-${piece}`}
            style={[styles.slot, spot(piece), { width: slotWidth, height: slotHeight }]}
          >
            {here ? <InBox piece={piece} width={slotWidth} height={slotHeight - 6} /> : <View style={styles.gone} />}
          </Pressable>
        );
      })}
    </BoardTouch>
  );
};

export const Alike = ({ board, side, canMove, onMove, size, calm, winner, names, room = Infinity }: BoardProps) => {
  const view = useTableView(calm);
  const [aim, setAim] = useState<{ square: number; hand: number; by: "tap" | "mouse" } | null>(null);
  const { cells, hand, line, last } = board;
  const across = size + BLEED * 2;
  const slotHeight = Math.max(45, Math.min(52, Math.round((across / TRAY_COLUMNS) * 0.94)));
  // The board's height is about 0.95 of its width; on a short phone it gives way until it's as small as its squares can be.
  const width = Math.min(across, Math.max(MIN_WIDTH, (room + 60 - HAND_HEIGHT - slotHeight * TRAY_ROWS - GAP * 2) / 0.95));
  const left = alikeLeft(cells, hand);
  const mine = names === undefined && board.turn === side;
  const over = winner !== null || left.length + (hand === undefined ? 0 : 1) === 0;
  const canPlace = canMove && hand !== undefined;
  // A square is aimed at with the piece in hand then, so it's forgotten with the piece.
  const aimed = canPlace && aim?.hand === hand && cells[aim.square] === 0 ? aim : null;
  const words = over
    ? line
      ? alikeWinWords(cells, line)
      : "No four in a line are alike."
    : hand === undefined
      ? mine
        ? "Pick the piece they place next"
        : "Picking a piece"
      : mine
        ? aimed?.by === "tap"
          ? "Tap again to place it"
          : "Place this piece"
        : "Placing this piece";
  const said = hand === undefined || over ? words : `${words}: ${alikeName(hand)}`;
  // The live region covers Android and the web; iOS needs telling.
  useEffect(() => {
    if (said && Platform.OS === "ios") AccessibilityInfo.announceForAccessibilityWithOptions(said, { queue: true });
  }, [said]);
  const label = (square: number) => {
    const where = `Row ${Math.floor(square / ALIKE_SIZE) + 1}, column ${(square % ALIKE_SIZE) + 1}`;
    const piece = cells[square];
    return piece === 0 ? `${where}, empty` : `${where}, ${alikeName(piece)}${line?.includes(square) ? ", in the winning line" : ""}`;
  };
  return (
    <View style={[styles.game, { marginHorizontal: -BLEED }]} testID="cafe-board-alike">
      <Table3D
        n={ALIKE_SIZE}
        width={width}
        view={view}
        tallest={TALL}
        pieces={cells.flatMap((piece, square) => (piece === 0 ? [] : [{ key: `${piece}`, ...squareCentre(ALIKE_SIZE, square), solid: solidOf(piece), dim: line !== undefined && !line.includes(square) }]))}
        dropped={last === undefined ? undefined : `${cells[last]}`}
        lit={line}
        last={last}
        enabled={canPlace}
        open={(square) => cells[square] === 0}
        onSquare={onMove}
        label={label}
        ghost={hand === undefined ? undefined : { solid: solidOf(hand) }}
        aimed={aimed?.square ?? null}
        onAim={(square, by) => setAim(square === null || hand === undefined ? null : { square, hand, by })}
        calm={calm}
        testID="cafe-alike-table"
      />
      <TurnRow onLeft={view.left} onRight={view.right} testID="cafe-alike">
        <View style={styles.bar}>
          {hand !== undefined && !over ? <Lifted key={hand} piece={hand} calm={calm} /> : null}
          <Text style={styles.words} numberOfLines={2} accessibilityLiveRegion="polite" testID="cafe-alike-words">
            {words}
          </Text>
        </View>
      </TurnRow>
      {over ? null : <Tray left={left} width={across} slotHeight={slotHeight} canPick={canMove && hand === undefined} onPick={(piece) => onMove(alikePick(piece))} />}
    </View>
  );
};

const styles = StyleSheet.create({
  game: { gap: GAP, alignItems: "stretch" },
  foot: { position: "absolute", width: 0, height: 0 },
  bar: { height: HAND_HEIGHT, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 10, borderRadius: 18, backgroundColor: colours.square },
  words: { flexShrink: 1, fontFamily: fonts.display, fontSize: 15, color: colours.shadow, textAlign: "center" },
  hand: { width: 52, height: HAND_HEIGHT },
  handShadow: { position: "absolute", left: 11, bottom: 3, width: 34, height: 10, borderRadius: 17, backgroundColor: colours.shadow, opacity: 0.3 },
  tray: { alignSelf: "center", borderRadius: 16, backgroundColor: colours.square },
  slot: { position: "absolute" },
  slotHover: { position: "absolute", borderWidth: 3, borderRadius: 12, borderColor: colours.hover },
  gone: { position: "absolute", left: "36%", bottom: 9, width: "28%", height: 7, borderRadius: 6, backgroundColor: colours.squareEdge, opacity: 0.4 },
});

// Quarti's board: the 3D table (Table3D), the piece you've chosen, the tray of
// your pieces and a strip of the other player's. Choosing is a tap on the
// tray, and can be changed until the piece is down. Placing is two on the
// table: the first shows the piece on a square, the second puts it down.

import { ALIKE_PIECES, ALIKE_SIZE, alikeColour, alikeLeft, alikeName, alikeOwner, alikePlace, alikeTraits, alikeWinWords } from "@shared/cafeAlike";
import { otherSide, type Side } from "@shared/cafeGames";
import { REST_YAW, squareCentre, type Solid } from "@/lib/games/table3d";
import { spokenState } from "@/components/ui/spokenState";
import { fonts } from "@/theme";
import { worldColours } from "@/worldColours";
import { useEffect, useState } from "react";
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { BoardTouch } from "./BoardTouch";
import type { BoardProps } from "./CafeBoards";
import { Solid3D, solidReach } from "./Solid3D";
import { Table3D, TurnRow, useTableView } from "./Table3D";
import { ANCHOR } from "../../../lib/anchor";

const colours = worldColours.table3d;
const TALL = 0.98;
const SHORT = 0.34;
/** The board and trays run a little past the sheet's padding, so a piece is still 44pt wide to tap on an iPhone SE. */
const BLEED = 8;
const MIN_WIDTH = 276;
/** Your eight pieces: filled ones over the same ones hollow. */
const TRAY_COLUMNS = 4;
const TRAY_ROWS = 2;
/** The other player's, in one row to look at. */
const STRIP_HEIGHT = 38;
const STRIP_WORDS = 62;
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

/** The piece you've chosen, lifted: it rises out of the tray. */
const Lifted = ({ piece, calm }: { piece: number; calm: boolean }) => {
  const up = useSharedValue(calm ? 1 : 0);
  useEffect(() => {
    up.set(calm ? 1 : withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic) }));
  }, [calm, up]);
  const rise = useAnimatedStyle(() => ({ opacity: up.get(), transform: [{ translateY: (1 - up.get()) * 34 }] }));
  return (
    <View style={styles.hand} accessible accessibilityLabel={`Chosen: ${alikeName(piece)}`} testID={`cafe-alike-hand-${piece}`}>
      <View style={styles.handShadow} />
      <Animated.View style={[StyleSheet.absoluteFill, rise]}>
        <InBox piece={piece} width={52} height={HAND_HEIGHT - 10} />
      </Animated.View>
    </View>
  );
};

const ofSide = (side: Side) => Array.from({ length: ALIKE_PIECES }, (_, i) => i + 1).filter((piece) => alikeOwner(piece) === side);

type TrayProps = { side: Side; left: readonly number[]; chosen: number | null; width: number; slotHeight: number; canChoose: boolean; waiting: boolean; onChoose: (piece: number) => void };

const Tray = ({ side, left, chosen, width, slotHeight, canChoose, waiting, onChoose }: TrayProps) => {
  const slotWidth = width / TRAY_COLUMNS;
  const pieces = ofSide(side);
  const spot = (piece: number) => {
    const at = pieces.indexOf(piece);
    return { left: (at % TRAY_COLUMNS) * slotWidth, top: Math.floor(at / TRAY_COLUMNS) * slotHeight };
  };
  const pieceAt = (x: number, y: number) =>
    left.find((piece) => {
      const at = spot(piece);
      return x >= at.left && x < at.left + slotWidth && y >= at.top && y < at.top + slotHeight;
    }) ?? null;
  return (
    <BoardTouch
      enabled={canChoose}
      pick={pieceAt}
      onMove={onChoose}
      style={[styles.tray, { width, height: slotHeight * TRAY_ROWS }]}
      testID="cafe-alike-tray"
      preview={(piece) => <View style={[styles.slotRing, spot(piece), { width: slotWidth, height: slotHeight }]} />}
    >
      {chosen === null ? null : <View style={[styles.slotRing, styles.slotChosen, spot(chosen), { width: slotWidth, height: slotHeight }]} testID={`cafe-alike-chosen-${chosen}`} />}
      {pieces.map((piece) => {
        const here = left.includes(piece);
        return (
          <Pressable
            key={piece}
            onPress={() => onChoose(piece)}
            disabled={!canChoose || !here}
            accessibilityRole="button"
            {...spokenState({ pressed: piece === chosen, disabled: !canChoose || !here })}
            accessibilityLabel={`${alikeName(piece)}${!here ? ", on the board" : piece === chosen ? ", chosen" : ""}`}
            testID={`cafe-alike-piece-${piece}`}
            style={[styles.slot, spot(piece), { width: slotWidth, height: slotHeight }, waiting && styles.waiting]}
          >
            {here ? <InBox piece={piece} width={slotWidth} height={slotHeight - 6} /> : <View style={styles.gone} />}
          </Pressable>
        );
      })}
    </BoardTouch>
  );
};

/** What the other player has left, to look at and not to touch. */
const Strip = ({ side, left, words, width }: { side: Side; left: readonly number[]; words: string; width: number }) => {
  const slot = (width - STRIP_WORDS - 8) / (ALIKE_PIECES / 2);
  return (
    <View style={[styles.strip, { width }]} accessible accessibilityLabel={`${words}: ${left.length === 0 ? "none left" : left.map(alikeName).join("; ")}`} testID="cafe-alike-strip">
      <Text style={styles.stripWords} numberOfLines={1}>
        {words}
      </Text>
      {ofSide(side).map((piece) => (
        <View key={piece} style={{ width: slot, height: STRIP_HEIGHT - 6 }} testID={left.includes(piece) ? `cafe-alike-theirs-${piece}` : undefined}>
          {left.includes(piece) ? <InBox piece={piece} width={slot} height={STRIP_HEIGHT - 6} /> : <View style={styles.gone} />}
        </View>
      ))}
    </View>
  );
};

export const Alike = ({ board, side, canMove, onMove, size, calm, winner, names, room = Infinity }: BoardProps) => {
  const view = useTableView(calm);
  const { cells, turn, line, last } = board;
  // What's chosen and aimed at is only for this turn: it's forgotten once the number of pieces down changes.
  const down = cells.filter((piece) => piece !== 0).length;
  const [choice, setChoice] = useState<{ piece: number; down: number } | null>(null);
  const [aim, setAim] = useState<{ square: number; down: number; by: "tap" | "mouse" } | null>(null);
  const across = size + BLEED * 2;
  const slotHeight = Math.max(45, Math.min(52, Math.round((across / 6) * 0.94)));
  const under = HAND_HEIGHT + slotHeight * TRAY_ROWS + STRIP_HEIGHT + GAP * 3;
  // The board's height is about 0.95 of its width; on a short phone it gives way until it's as small as its squares can be.
  const width = Math.min(across, Math.max(MIN_WIDTH, (room + 60 - under) / 0.95));
  const left = alikeLeft(cells, side);
  const far = otherSide(side);
  const watching = names !== undefined;
  const mine = !watching && turn === side;
  const over = winner !== null || down === cells.length;
  const chosen = canMove && choice?.down === down && left.includes(choice.piece) ? choice.piece : null;
  const aimed = chosen !== null && aim?.down === down && cells[aim.square] === 0 ? aim : null;
  const words = over
    ? line
      ? alikeWinWords(cells, line)
      : "No four in a line are alike."
    : watching
      ? `${names[turn]} has the ${alikeColour(turn)} pieces`
      : !mine
        ? `Their turn. Your pieces are ${alikeColour(side)}.`
        : chosen === null
          ? `Choose one of your ${alikeColour(side)} pieces`
          : aimed?.by === "tap"
            ? "Tap again to place it"
            : "Tap a square to place it";
  // The live region covers Android and the web; iOS needs telling.
  useEffect(() => {
    if (words && Platform.OS === "ios") AccessibilityInfo.announceForAccessibilityWithOptions(words, { queue: true });
  }, [words]);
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
        enabled={chosen !== null}
        open={(square) => cells[square] === 0}
        onSquare={(square) => {
          if (chosen !== null) onMove(alikePlace(chosen, square));
        }}
        label={label}
        ghost={chosen === null ? undefined : { solid: solidOf(chosen) }}
        aimed={aimed?.square ?? null}
        onAim={(square, by) => setAim(square === null ? null : { square, down, by })}
        calm={calm}
        testID="cafe-alike-table"
      />
      <TurnRow onLeft={view.left} onRight={view.right} testID="cafe-alike">
        <View style={styles.bar}>
          {chosen !== null && !over ? <Lifted key={chosen} piece={chosen} calm={calm} /> : null}
          <Text style={styles.words} numberOfLines={2} accessibilityLiveRegion="polite" testID="cafe-alike-words">
            {words}
          </Text>
        </View>
      </TurnRow>
      {over ? null : (
        <>
          <Tray side={side} left={left} chosen={chosen} width={across} slotHeight={slotHeight} canChoose={canMove} waiting={!watching && !mine} onChoose={(piece) => setChoice({ piece, down })} />
          <Strip side={far} left={alikeLeft(cells, far)} words={watching ? names[far] : "Theirs"} width={across} />
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  game: { gap: GAP, alignItems: "stretch" },
  foot: ANCHOR,
  bar: { height: HAND_HEIGHT, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 10, borderRadius: 18, backgroundColor: colours.square },
  words: { flexShrink: 1, fontFamily: fonts.display, fontSize: 15, color: colours.shadow, textAlign: "center" },
  hand: { width: 52, height: HAND_HEIGHT },
  handShadow: { position: "absolute", left: 11, bottom: 3, width: 34, height: 10, borderRadius: 17, backgroundColor: colours.shadow, opacity: 0.3 },
  tray: { alignSelf: "center", borderRadius: 16, backgroundColor: colours.square },
  slot: { position: "absolute" },
  slotRing: { position: "absolute", borderWidth: 3, borderRadius: 12, borderColor: colours.hover },
  slotChosen: { backgroundColor: colours.squareEdge },
  waiting: { opacity: 0.6 },
  strip: { alignSelf: "center", height: STRIP_HEIGHT, flexDirection: "row", alignItems: "center", paddingHorizontal: 4, borderRadius: 12, backgroundColor: colours.square },
  stripWords: { width: STRIP_WORDS, paddingLeft: 6, fontFamily: fonts.display, fontSize: 13, color: colours.shadow },
  gone: { position: "absolute", left: "36%", bottom: 9, width: "28%", height: 7, borderRadius: 6, backgroundColor: colours.squareEdge, opacity: 0.4 },
});

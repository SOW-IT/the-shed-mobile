// Tac's board: the 3D table (Table3D) with stacks on it, what each
// player has left, and the panel under it. With nothing picked up, a tap on an
// empty square shows the chosen piece there and a second places it. A tap on
// your own stack picks it up: then each tap on a marked square drops one
// piece, and nothing is sent until Done. A tap on any other stack lists
// what's in it.

import {
  carriesOf,
  carryBoard,
  carrySquares,
  dropOn,
  finishCarry,
  flatsOnTop,
  mostCarried,
  moveEnds,
  ownerOf,
  packStoneMove,
  pickUp,
  stackOf,
  STONE_KINDS,
  stoneColour,
  stonePlacedFor,
  STONES_QUIET_LIMIT,
  STONES_SIZE,
  stonesLeft,
  stonesOpening,
  stonesWhy,
  type StoneCarry,
  type StoneKind,
  type StoneMark,
  type StoneStack,
} from "@shared/cafeStones";
import { otherSide, type Side } from "@shared/cafeGames";
import { readStored, writeStored } from "@/lib/deviceStorage";
import { domNode } from "@/lib/webOnly";
import { REST_YAW, squareCentre, type Solid } from "@/lib/games/table3d";
import { fonts } from "@/theme";
import { worldColours } from "@/worldColours";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { AccessibilityInfo, Platform, Pressable, ScrollView, StyleSheet, Text, View, type ViewInstance } from "react-native";
import type { BoardProps } from "./CafeBoards";
import { useCafeTheme } from "./cafeTheme";
import { Solid3D, solidReach } from "./Solid3D";
import { Table3D, TurnRow, useTableView } from "./Table3D";
import { ANCHOR } from "../../../lib/anchor";

const colours = worldColours.table3d;
/** The board runs a little past the sheet's padding, so its squares are as big as a small phone allows. */
const BLEED = 10;
const MIN_WIDTH = 276;
/** The height of everything under the board: the turn row, the words and the buttons, with their gaps. */
const UNDER = 44 + 46 + 50 + 8 * 3;
/** A stone lying flat, and how high a stack can stand before its stones are drawn thinner to fit. */
const LAYER = 0.17;
const STACK_TOP = 2;
/** How far above its square a picked up stack is held. */
const HELD_LIFT = 0.32;
/** How long each square of the other player's move shows. */
const STEP_MS = 320;

const sideOf = (mark: StoneMark): Side => (mark === 1 ? "a" : "b");
const markOf = (side: Side): StoneMark => (side === "a" ? 1 : 2);
const stoneOf = (mark: StoneMark) => stoneColour(sideOf(mark));

const KIND_NAMES: Record<StoneKind, { button: string; name: string }> = {
  flat: { button: "Flat", name: "flat stone" },
  standing: { button: "Standing", name: "standing stone" },
  cap: { button: "Capstone", name: "capstone" },
};

const solidFor = (kind: StoneKind, mark: StoneMark, layer = LAYER, level = 0): Solid => {
  const wood = stoneOf(mark);
  if (kind === "cap") return { shape: "round", w: 0.5, h: 0.66, wood };
  if (kind === "standing") return { shape: "square", w: 0.7, d: 0.19, h: 0.66, wood, turn: 0.42 };
  // Hand stacked: no two stones quite in line, so each one's edge shows.
  return { shape: "square", w: 0.72, h: layer, wood, turn: (((level * 7) % 5) - 2) * 0.02 };
};

const layerOf = (height: number) => Math.min(LAYER, STACK_TOP / Math.max(1, height));

/** The 3D pieces of one stack, from the square (or from `base` pieces up it). */
const standing = (key: string, square: number, stack: StoneStack, dim: boolean, layer = layerOf(stack.owners.length), lift = 0) =>
  stack.owners.map((mark, level) => ({
    key: `${key}-${level}`,
    ...squareCentre(STONES_SIZE, square),
    z: lift + level * layer,
    solid: solidFor(level === stack.owners.length - 1 ? stack.top : "flat", mark, layer, level),
    dim,
  }));

/** A piece drawn to fit a small box. */
const MiniPiece = ({ kind, mark, width, height }: { kind: StoneKind; mark: StoneMark; width: number; height: number }) => {
  const solid = solidFor(kind, mark);
  const reach = solidReach(solid);
  const cell = Math.min(height / (reach.up + reach.down), width / (kind === "cap" ? 0.5 : 0.86));
  return (
    <View style={{ width, height }}>
      <View style={[styles.foot, { left: width / 2, top: height / 2 + ((reach.up - reach.down) / 2) * cell }]}>
        <Solid3D solid={solid} cell={cell} yaw={REST_YAW} />
      </View>
    </View>
  );
};

const Left = ({ cells, side, whose, end }: { cells: readonly number[]; side: Side; whose: string; end: boolean }) => {
  const { stones, cap } = stonesLeft(cells, markOf(side));
  return (
    <View style={[styles.left, end && styles.leftEnd]} accessible accessibilityLabel={`${whose} left to place: ${stones} ${stones === 1 ? "stone" : "stones"}, ${cap === 0 ? "no capstone" : "1 capstone"}`} testID={`cafe-stones-left-${side}`}>
      <MiniPiece kind="flat" mark={markOf(side)} width={26} height={24} />
      <Text style={styles.leftCount}>{stones}</Text>
      <View style={cap === 0 ? styles.gone : null}>
        <MiniPiece kind="cap" mark={markOf(side)} width={18} height={30} />
      </View>
    </View>
  );
};

/** A stack's pieces in a row, top first; the ones in hand stand a little higher. */
const StackList = ({ stack, held, words }: { stack: StoneStack; held: number; words: string }) => {
  const c = useCafeTheme();
  const height = stack.owners.length;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.list} contentContainerStyle={styles.listRow} accessible accessibilityLabel={words} testID="cafe-stones-stack">
      <Text style={[styles.listEnd, { color: c.muted }]}>Top</Text>
      {[...stack.owners].reverse().map((mark, i) => {
        const kind = i === 0 ? stack.top : "flat";
        const level = height - i;
        const material = colours[stoneOf(mark)];
        return (
          <View key={level} style={[styles.token, i < held && styles.tokenHeld]}>
            <View style={[kind === "flat" ? styles.tokenFlat : kind === "cap" ? styles.tokenCap : styles.tokenStanding, { backgroundColor: material.top, borderColor: material.side }]} />
          </View>
        );
      })}
      <Text style={[styles.listEnd, { color: c.muted }]}>Bottom</Text>
    </ScrollView>
  );
};

const Action = ({ label, onPress, disabled, primary, chosen, testID, children, accessibilityLabel, ref }: { ref?: Ref<ViewInstance>; label?: string; onPress: () => void; disabled?: boolean; primary?: boolean; chosen?: boolean; testID: string; children?: ReactNode; accessibilityLabel?: string }) => {
  const c = useCafeTheme();
  return (
    <Pressable
      ref={ref}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={chosen === undefined ? "button" : "radio"}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: disabled === true, ...(chosen === undefined ? {} : { checked: chosen }) }}
      testID={testID}
      style={({ pressed }) => [
        styles.action,
        { backgroundColor: primary ? c.primary : chosen ? c.activeBg : c.tile, borderColor: primary ? c.primary : chosen ? c.primary : c.tileEdge },
        pressed && styles.pressed,
        disabled && styles.off,
      ]}
    >
      {children}
      {label ? (
        <Text style={[children ? styles.actionSmall : styles.actionText, { color: primary ? c.onPrimary : c.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
          {label}
        </Text>
      ) : null}
    </Pressable>
  );
};

const HOW_TO: readonly { id: string; kind: StoneKind; words: string }[] = [
  { id: "goal", kind: "flat", words: "Join two opposite sides of the board with a path of your stones. Squares join along their edges, not at corners." },
  { id: "first", kind: "flat", words: "On your very first go, place one of the other player's stones, flat, on any empty square. After that, you play your own." },
  { id: "kinds", kind: "standing", words: "On your go, place one piece. A flat stone is part of your path. A standing stone isn't, but it blocks the way." },
  { id: "cap", kind: "cap", words: "Your one capstone is part of your path too, and nothing can go on top of it. Moving by itself, it can flatten a standing stone." },
  { id: "move", kind: "flat", words: "Or move a stack with your piece on top. Take up to five, go in a straight line, and drop at least one on each square. The bottom ones drop first." },
  { id: "end", kind: "flat", words: "If the board fills up, or someone has placed every piece, the most flat stones on top wins." },
];

const HowTo = ({ onClose, mark }: { onClose: () => void; mark: StoneMark }) => {
  const c = useCafeTheme();
  const close = useRef<ViewInstance | null>(null);
  useEffect(() => {
    if (Platform.OS === "web") close.current?.focus();
  }, []);
  return (
    <View style={[styles.howTo, { backgroundColor: c.sheet, borderColor: c.tileEdge }]} accessibilityViewIsModal testID="cafe-stones-how-to">
      <Text style={[styles.howTitle, { color: c.text }]} accessibilityRole="header">
        How to play
      </Text>
      <ScrollView style={styles.howScroll} contentContainerStyle={styles.howRows}>
        {HOW_TO.map(({ id, kind, words }) => (
          <View key={id} style={styles.howRow}>
            <MiniPiece kind={kind} mark={mark} width={30} height={30} />
            <Text style={[styles.howWords, { color: c.text }]}>{words}</Text>
          </View>
        ))}
      </ScrollView>
      <View style={styles.actions}>
        <Action ref={close} label="Got it" primary onPress={onClose} testID="cafe-stones-how-to-close" />
      </View>
    </View>
  );
};

const HOW_TO_KEY = "cafeStonesHowTo";

/** The how-to opens by itself on this device's first new game, and from its button after that. */
const useHowTo = (firstGo: boolean) => {
  const [open, setOpen] = useState(false);
  const [start] = useState(firstGo);
  useEffect(() => {
    if (!start) return;
    let gone = false;
    void readStored(HOW_TO_KEY).then((seen) => {
      if (!gone && seen === null) setOpen(true);
    });
    return () => {
      gone = true;
    };
  }, [start]);
  const close = () => {
    setOpen(false);
    void writeStored(HOW_TO_KEY, "seen");
  };
  return { open, show: () => setOpen(true), close };
};

type Hand =
  /** Pieces picked up, and each tap since, for Undo. */
  | { type: "carry"; steps: readonly StoneCarry[] }
  /** A stack being looked through. */
  | { type: "look"; square: number };

type Table = {
  /** The board all of this belongs to: a new one starts it afresh. */
  key: string;
  hand: Hand | null;
  /** The empty square the chosen piece shows on, before it's placed. */
  aim: { square: number; by: "tap" | "mouse" } | null;
  /** The other player's move, shown a square at a time from `before`. */
  replay: { before: readonly number[]; steps: readonly StoneCarry[]; at: number } | null;
  /** The last move made on this screen, which has been seen already. */
  mine?: number;
};

const keyOf = (cells: readonly number[]) => cells.join(",");

/** What's in hand, what's being looked at and what's being replayed, all of it dropped as soon as the board changes. */
const useStonesTable = (board: BoardProps["board"], calm: boolean) => {
  const key = keyOf(board.cells);
  const [table, setTable] = useState<Table>({ key, hand: null, aim: null, replay: null });
  if (table.key !== key) {
    const steps = calm || board.last === undefined || board.last === table.mine ? [] : carriesOf(board.last);
    const shown = board.before && steps.length > 0 && keyOf(board.before) === table.key ? { before: board.before, steps, at: 0 } : null;
    setTable({ key, hand: null, aim: null, replay: shown });
  }
  const { replay } = table;
  useEffect(() => {
    if (!replay) return;
    const id = setTimeout(() => setTable((now) => (now.replay === replay ? { ...now, replay: replay.at + 1 < replay.steps.length ? { ...replay, at: replay.at + 1 } : null } : now)), STEP_MS);
    return () => clearTimeout(id);
  }, [replay]);
  return {
    hand: table.hand,
    aim: table.aim,
    replay,
    setHand: (hand: Hand | null) => setTable((now) => ({ ...now, hand, aim: null })),
    // A mouse passing over the board leaves the stack being looked at open.
    setAim: (aim: Table["aim"]) => setTable((now) => ({ ...now, aim, hand: aim?.by === "tap" ? null : now.hand })),
    sent: (move: number) => setTable((now) => ({ ...now, mine: move })),
  };
};

const WHY = {
  path: "The path reaches the other side.",
  full: "The board is full.",
  placed: "Someone ran out of pieces.",
  quiet: `${STONES_QUIET_LIMIT} moves, nothing placed.`,
} as const;

export const Tac = ({ board, side, canMove, onMove, size, calm, winner, names, rival, near = "a", room = Infinity }: BoardProps) => {
  const c = useCafeTheme();
  const view = useTableView(calm);
  const { cells, line, last } = board;
  const { hand, aim, replay, setHand, setAim, sent } = useStonesTable(board, calm);
  const [chosen, setChosen] = useState<StoneKind>("flat");
  const me = markOf(side);
  const howTo = useHowTo(names === undefined && cells.filter((cell) => cell !== 0).length < 2);

  // On the web the game behind the how-to is inert, so Tab and Enter can't place a piece under it; when it closes, focus goes to its button.
  const game = useRef<ViewInstance | null>(null);
  const help = useRef<ViewInstance | null>(null);
  const hadHowTo = useRef(false);
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const node = domNode(game.current);
    if (howTo.open) node?.setAttribute("inert", "");
    else node?.removeAttribute("inert");
    if (!howTo.open && hadHowTo.current) help.current?.focus();
    hadHowTo.current = howTo.open;
  }, [howTo.open]);

  const why = stonesWhy(cells, line, board.quiet);
  const over = winner !== null || why !== null;
  // The opening: this player's first stone is the other player's, and lies flat.
  // Only on your own go: a player waiting, or someone watching, sees the board as it is.
  const opening = canMove && board.turn === side && !over && stonesOpening(cells, me);
  const placing = opening ? stonePlacedFor(cells, me) : me;
  const left = stonesLeft(cells, placing);
  const has = (kind: StoneKind) => (kind === "cap" ? left.cap > 0 : left.stones > 0);
  const kind = opening ? "flat" : has(chosen) ? chosen : (STONE_KINDS.find(has) ?? "flat");

  const steps = !over && hand?.type === "carry" ? hand.steps : null;
  const carry = replay ? replay.steps[replay.at] : steps ? steps[steps.length - 1] : null;
  const shown = carry ? carryBoard(replay ? replay.before : cells, carry) : null;
  const mayMove = canMove && !replay && !over;
  const aimed = mayMove && !steps && aim && cells[aim.square] === 0 ? aim : null;

  const whose = (mark: StoneMark) => (names ? names[sideOf(mark)] : mark === me ? "Yours" : "Theirs");
  const stackWords = (stack: StoneStack) => {
    const owner = ownerOf(stack);
    if (owner === undefined) return "empty";
    const height = stack.owners.length;
    return `${whose(owner)}, ${KIND_NAMES[stack.top].name}${height > 1 ? ` on top, ${height} high` : ""}`;
  };
  const label = (square: number) => {
    const where = `Row ${Math.floor(square / STONES_SIZE) + 1}, column ${(square % STONES_SIZE) + 1}`;
    return `${where}, ${stackWords(stackOf(shown ? shown.cells[square] : cells[square]))}${line?.includes(square) ? ", in the winning path" : ""}`;
  };

  // --- Taps on the board
  const started = carry !== null && carry.drops.length > 0;
  const lit = steps && carry && mayMove ? carrySquares(cells, carry) : [];
  const open = (square: number) => {
    if (steps && carry) return lit.includes(square) || (!started && mayMove && cells[square] !== 0);
    return cells[square] !== 0 || mayMove;
  };
  const tapped = (square: number) => {
    if (steps && carry && lit.includes(square)) {
      const next = dropOn(cells, carry, square);
      if (next) setHand({ type: "carry", steps: [...steps, next] });
      return;
    }
    if (cells[square] === 0) {
      if (!mayMove) return;
      const move = packStoneMove({ type: "place", square, kind });
      sent(move);
      setChosen("flat");
      onMove(move);
      return;
    }
    if (steps && carry?.from === square) return setHand(null);
    if (!steps && hand?.type === "look" && hand.square === square) return setHand(null);
    const stack = stackOf(cells[square]);
    const up = mayMove && !opening && ownerOf(stack) === me ? pickUp(cells, square, mostCarried(stack)) : null;
    setHand(up ? { type: "carry", steps: [up] } : { type: "look", square });
  };
  const done = () => {
    const move = carry ? finishCarry(carry) : null;
    if (move === null) return;
    sent(move);
    onMove(move);
  };
  const undo = () => setHand(steps && steps.length > 1 ? { type: "carry", steps: steps.slice(0, -1) } : null);

  // --- What's under the board
  const looked = steps && carry && !started ? carry.from : !steps && hand?.type === "look" ? hand.square : null;
  const lookedAt = looked === null ? null : stackOf(cells[looked]);
  const flats = { near: flatsOnTop(cells, markOf(near)), far: flatsOnTop(cells, markOf(otherSide(near))) };
  const words = over
    ? why === null
      ? "The game has ended."
      : why === "path"
        ? WHY.path
        : `${WHY[why]} Flats on top: ${flats.near} to ${flats.far}.`
    : replay
      ? "Moving a stack"
      : steps && carry
        ? carry.held === 0
          ? "All down. Tap Done to make this move."
          : started
            ? carry.held === 1
              ? "Holding 1. Tap a dot to move on, or drop it here."
              : `Holding ${carry.held}. Tap a dot to drop one there, or drop them all here.`
            : `Holding ${carry.held}. Tap a dot to go there.`
        : mayMove
          ? aimed?.by === "tap"
            ? "Tap again to place it"
            : opening
              ? `Place a stone for ${rival ?? names?.[otherSide(side)] ?? "the other player"}`
              : cells.some((cell) => ownerOf(stackOf(cell)) === me)
              ? "Place a piece, or tap your stack to move it"
              : "Place a piece on any empty square"
          : "Tap a stack to see what's in it";
  // The live region covers Android and the web; iOS needs telling.
  useEffect(() => {
    if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibilityWithOptions(words, { queue: true });
  }, [words]);

  const across = size + BLEED * 2;
  const width = Math.min(across, Math.max(MIN_WIDTH, (room + 60 - UNDER) / 0.93));
  const resting = last === undefined ? undefined : moveEnds(last);
  const landed = last !== undefined && carriesOf(last).length === 0 ? resting : undefined;
  const pieces = (shown?.cells ?? cells).flatMap((cell, square) => standing(`${square}`, square, stackOf(cell), over && line !== undefined && !line.includes(square)));
  if (shown) {
    const under = stackOf(shown.cells[shown.at]).owners.length;
    pieces.push(...standing("held", shown.at, shown.held, false, LAYER, under * layerOf(under) + HELD_LIFT));
  }
  const most = carry ? mostCarried(stackOf(cells[carry.from])) : 0;
  const far = otherSide(near);
  const leftWords = (of: Side) => (names ? `${names[of]}'s pieces` : of === side ? "Your pieces" : "Their pieces");

  const told = (
    <View style={styles.wordsSlot}>
      {lookedAt ? <StackList stack={lookedAt} held={steps && carry ? carry.held : 0} words={`${stackWords(lookedAt)}. From the top: ${[...lookedAt.owners].reverse().map(whose).join(", ")}`} /> : null}
      <Text style={[styles.words, over && styles.wordsOver, { color: c.text }]} numberOfLines={lookedAt ? 1 : 2} adjustsFontSizeToFit minimumFontScale={0.8} accessibilityLiveRegion="polite" testID="cafe-stones-words">
        {lookedAt && !steps ? stackWords(lookedAt) : words}
      </Text>
    </View>
  );

  const table = (
    <View ref={game} style={styles.game}>
      <Table3D
        n={STONES_SIZE}
        width={width}
        view={view}
        tallest={0.6}
        pieces={pieces}
        dropped={landed === undefined ? undefined : `${landed}-0`}
        lit={over ? line : lit}
        marks={lit}
        last={shown ? shown.at : (looked ?? resting)}
        enabled={!replay}
        open={open}
        onSquare={tapped}
        label={label}
        ghost={mayMove && !steps ? { solid: solidFor(kind, placing), on: (square) => cells[square] === 0 } : undefined}
        aimed={aimed?.square ?? null}
        onAim={(square, by) => setAim(square === null ? null : { square, by })}
        calm={calm}
        testID="cafe-stones-table"
      />
      <TurnRow onLeft={view.left} onRight={view.right} testID="cafe-stones">
        {over ? (
          told
        ) : (
          <View style={styles.bar}>
            <Left cells={cells} side={near} whose={leftWords(near)} end={false} />
            <Left cells={cells} side={far} whose={leftWords(far)} end />
          </View>
        )}
      </TurnRow>
      {over ? null : (
        <View style={styles.wordsRow}>
          {told}
          <Pressable ref={help} onPress={howTo.show} accessibilityRole="button" accessibilityLabel="How to play" testID="cafe-stones-help" style={({ pressed }) => [styles.help, { backgroundColor: pressed ? c.tilePressed : c.tile, borderColor: c.tileEdge }]}>
            <Ionicons name="help" size={20} color={c.text} />
          </Pressable>
        </View>
      )}
      {over ? null : (
        <View style={styles.actions} accessibilityRole={steps || opening ? undefined : "radiogroup"}>
          {steps && carry && started ? (
            <>
              <Action label="Undo" onPress={undo} disabled={!mayMove} testID="cafe-stones-undo" />
              <Action label={carry.held > 0 ? (carry.held === 1 ? "Drop it here" : `Drop ${carry.held} here`) : "Done"} primary onPress={done} disabled={!mayMove} testID="cafe-stones-done" />
            </>
          ) : steps && carry ? (
            <>
              {Array.from({ length: most }, (_, i) => i + 1).map((count) => (
                <Action
                  key={count}
                  label={`${count}`}
                  accessibilityLabel={`Pick up ${count}`}
                  chosen={carry.held === count}
                  onPress={() => {
                    const up = pickUp(cells, carry.from, count);
                    if (up) setHand({ type: "carry", steps: [up] });
                  }}
                  testID={`cafe-stones-take-${count}`}
                />
              ))}
              {most < 4 ? <Action label="Put down" onPress={undo} testID="cafe-stones-put-down" /> : null}
            </>
          ) : opening ? (
            // Only a flat stone of theirs can go down: there's nothing to choose.
            <View style={styles.noChoice} testID="cafe-stones-opening" />
          ) : (
            STONE_KINDS.map((each) => (
              <Action key={each} label={KIND_NAMES[each].button} accessibilityLabel={`Place a ${KIND_NAMES[each].name}`} chosen={mayMove && kind === each} disabled={!mayMove || !has(each)} onPress={() => setChosen(each)} testID={`cafe-stones-kind-${each}`}>
                <MiniPiece kind={each} mark={me} width={34} height={24} />
              </Action>
            ))
          )}
        </View>
      )}
    </View>
  );
  return (
    <View style={{ marginHorizontal: -BLEED }} testID="cafe-board-stones">
      {table}
      {howTo.open ? <HowTo onClose={howTo.close} mark={me} /> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  game: { gap: 8, alignItems: "stretch" },
  foot: ANCHOR,
  bar: { height: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 10, borderRadius: 18, backgroundColor: colours.square },
  left: { flexDirection: "row", alignItems: "center", gap: 4 },
  leftEnd: { flexDirection: "row-reverse" },
  leftCount: { minWidth: 18, textAlign: "center", fontFamily: fonts.display, fontSize: 16, color: colours.shadow, fontVariant: ["tabular-nums"] },
  gone: { opacity: 0.22 },
  wordsRow: { flexDirection: "row", alignItems: "center", gap: 8, height: 46 },
  wordsSlot: { flex: 1, minWidth: 0, justifyContent: "center", gap: 3 },
  words: { fontFamily: fonts.display, fontSize: 14, lineHeight: 18 },
  wordsOver: { textAlign: "center" },
  help: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  list: { flexGrow: 0, height: 24 },
  listRow: { alignItems: "center", gap: 3 },
  listEnd: { fontSize: 11, fontWeight: "700", marginHorizontal: 2 },
  token: { width: 22, height: 20, alignItems: "center", justifyContent: "flex-end", paddingBottom: 1 },
  tokenHeld: { paddingBottom: 7 },
  tokenFlat: { width: 21, height: 10, borderRadius: 3, borderWidth: 1.5 },
  tokenStanding: { width: 8, height: 13, borderRadius: 2, borderWidth: 1.5 },
  tokenCap: { width: 13, height: 13, borderRadius: 7, borderWidth: 1.5 },
  actions: { flexDirection: "row", gap: 6 },
  noChoice: { height: 50 },
  action: { flex: 1, minWidth: 44, height: 50, borderRadius: 16, borderWidth: 1.5, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  actionText: { fontFamily: fonts.display, fontSize: 16 },
  actionSmall: { fontFamily: fonts.display, fontSize: 12, letterSpacing: -0.1 },
  off: { opacity: 0.4 },
  pressed: { opacity: 0.75 },
  howTo: { position: "absolute", left: 0, top: 0, right: 0, bottom: 0, zIndex: 100, padding: 14, gap: 10, borderRadius: 20, borderWidth: 1.5 },
  howTitle: { fontFamily: fonts.display, fontSize: 18, letterSpacing: -0.25 },
  howScroll: { flex: 1 },
  howRows: { gap: 10 },
  howRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  howWords: { flex: 1, fontSize: 14, lineHeight: 19, fontWeight: "600" },
});

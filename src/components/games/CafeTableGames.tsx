import { CAFE_BOT_NAME, hasCafeBot } from "@shared/cafeBots";
import { CAFE_GAMES, cafeScore, isCafeGameKind, otherSide, type CafeGameKind, type Side } from "@shared/cafeGames";
import { ConfirmDialog, Screen } from "@/components/ui";
import { fonts } from "@/theme";
import { storedValue } from "@/lib/deviceStorage";
import {
  botsTurn,
  botWaitMs,
  cleanName,
  DEFAULT_NAMES,
  localPassWords,
  localResultWords,
  localMemoryWords,
  localSowWords,
  localTurnWords,
  NAME_MAX,
  playBot,
  playLocal,
  previewGame,
  rematchLocal,
  restoreLocal,
  restoreNames,
  shownNames,
  startLocal,
  type LocalCafeGame,
  type LocalNames,
} from "@/lib/games/cafeLocal";
import { useEffect, useState, useSyncExternalStore } from "react";
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import Reanimated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { CafeBoardView } from "./cafe/CafeBoards";
import { GameGlyph, GameTiles, SideToken, useTurnColours } from "./cafe/CafeParts";
import { useCafeTheme } from "./cafe/cafeTheme";
import { type BackGuard, useLeaveAsk } from "./useLeaveAsk";
import { useRestartHold } from "@/hooks/useRestartHold";
import { dropKept, readKept } from "@/lib/games/keptGameStore";
import { spokenState } from "@/components/ui/spokenState";
import { useKeepGame } from "./useKeptGame";
import { UpdateWaitingNote } from "./UpdateWaitingNote";

/** The game kept on the phone when the app last closed mid-game (keptGame.ts), if it can carry on. */
const keptTable = (): LocalCafeGame | null => {
  const kept = readKept("cafe");
  if (!kept) return null;
  const game = restoreLocal(kept.state);
  if (!game) dropKept("cafe");
  return game;
};

const namesStore = storedValue<LocalNames>({
  key: "cafeTableNames",
  initial: DEFAULT_NAMES,
  restore: (saved) => restoreNames(saved),
  serialize: (value) => JSON.stringify(value),
});

const useNames = () => {
  const names = useSyncExternalStore(namesStore.subscribe, namesStore.get, namesStore.get);
  return [names, namesStore.set] as const;
};

const Name = ({ side, names, onRename, align, fixed }: { side: Side; names: LocalNames; onRename: (side: Side, name: string) => void; align: "start" | "end"; fixed: boolean }) => {
  const c = useCafeTheme();
  const [draft, setDraft] = useState<string | null>(null);
  const end = align === "end";
  const save = () => {
    if (draft !== null) onRename(side, cleanName(draft, DEFAULT_NAMES[side]));
    setDraft(null);
  };
  if (fixed) {
    return (
      <Text style={[styles.name, { color: c.text }, end && styles.alignEnd]} numberOfLines={1} testID={`cafe-local-name-${side}`}>
        {names[side]}
      </Text>
    );
  }
  if (draft !== null) {
    return (
      <TextInput
        value={draft}
        onChangeText={setDraft}
        onBlur={save}
        onSubmitEditing={save}
        autoFocus
        maxLength={NAME_MAX}
        selectTextOnFocus
        returnKeyType="done"
        accessibilityLabel={`Name for ${DEFAULT_NAMES[side]}`}
        testID={`cafe-local-name-input-${side}`}
        style={[styles.nameInput, { color: c.text, borderColor: c.tileEdge, backgroundColor: c.tile }, end && styles.alignEnd]}
      />
    );
  }
  return (
    <Pressable onPress={() => setDraft(names[side])} accessibilityRole="button" accessibilityLabel={`${names[side]}. Rename`} testID={`cafe-local-name-${side}`} hitSlop={6} style={styles.nameTarget}>
      <Text style={[styles.name, { color: c.text }, end && styles.alignEnd]} numberOfLines={1} ellipsizeMode="tail">
        {names[side]}
      </Text>
    </Pressable>
  );
};

/**
 * The narrowest window where each word fits on a plate beside its score,
 * measured on the web: the word gets 44 px at 360 wide, 51 at 375 and 57 at
 * 390; "Your turn" is 57 px and "Thinking…" 66.
 */
const ROOMY_YOUR_TURN = 390;
const ROOMY_THINKING = 412;

const Plate = ({
  kind,
  side,
  names,
  active,
  winner,
  boxes,
  onRename,
  calm,
  idle = false,
  bot = false,
}: {
  kind?: CafeGameKind;
  side: Side;
  names: LocalNames;
  active: boolean;
  winner: boolean;
  boxes: number | null;
  onRename: (side: Side, name: string) => void;
  calm: boolean;
  idle?: boolean;
  bot?: boolean;
}) => {
  const c = useCafeTheme();
  const turnColours = useTurnColours(kind, side);
  const end = side === "b";
  // Beside a score the word needs a wide enough phone, or it's cut off
  // ("Your t…" on an iPhone SE): there the lit plate and the turn bar already
  // say whose turn it is, so the word is left out.
  const roomy = useWindowDimensions().width >= (bot ? ROOMY_THINKING : ROOMY_YOUR_TURN) || boxes === null;
  const lit = useSharedValue(active || winner ? 1 : 0);
  useEffect(() => {
    const to = active || winner ? 1 : 0;
    lit.set(calm ? to : withTiming(to, { duration: 200 }));
  }, [active, winner, calm, lit]);
  const fade = useAnimatedStyle(() => ({ opacity: idle ? 1 : 0.56 + 0.44 * lit.get() }));
  const tint = useAnimatedStyle(() => ({ opacity: lit.get() }));
  return (
    <Reanimated.View style={[styles.plate, end && styles.plateEnd, fade]} testID={`cafe-local-plate-${side}`} accessibilityState={{ selected: active }}>
      <Reanimated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.plateTint, { backgroundColor: c.activeBg, borderColor: winner ? c.win : c.activeEdge }, tint]} />
      <View style={[styles.token, { borderColor: winner ? c.win : c.avatarEdge }]}>
        <SideToken kind={kind} side={side} size={26} />
      </View>
      <View style={[styles.plateText, end && styles.plateTextEnd]}>
        <Name side={side} names={names} onRename={onRename} align={end ? "end" : "start"} fixed={bot} />
        <View style={[styles.subRow, end && styles.subRowEnd]} pointerEvents="none">
          {boxes !== null ? (
            <View style={[styles.scorePill, { backgroundColor: c.scoreBg }]}>
              <Text style={[styles.scoreText, { color: c.text }]}>{boxes}</Text>
            </View>
          ) : null}
          {active && roomy ? (
            <Text style={[styles.yourGo, { color: turnColours.words }]} numberOfLines={1}>
              {bot ? "Thinking…" : "Your turn"}
            </Text>
          ) : null}
        </View>
      </View>
    </Reanimated.View>
  );
};

const EndCard = ({ title, win, onRematch, onPicker, calm, score }: { title: string; win: boolean; onRematch: () => void; onPicker: () => void; calm: boolean; score: string | null }) => {
  const c = useCafeTheme();
  const shown = useSharedValue(calm ? 1 : 0);
  useEffect(() => {
    if (!calm) shown.set(withDelay(180, withTiming(1, { duration: 240, easing: Easing.out(Easing.cubic) })));
  }, [calm, shown]);
  const style = useAnimatedStyle(() => ({ opacity: shown.get(), transform: [{ translateY: (1 - shown.get()) * 16 }, { scale: 0.96 + 0.04 * shown.get() }] }));
  return (
    <Reanimated.View style={[styles.endCard, { backgroundColor: win ? c.endWin : c.endCard, borderColor: win ? c.endWinEdge : c.endEdge }, style]} testID="cafe-local-result">
      <View style={styles.resultRow}>
        {win ? <Text style={[styles.star, { color: c.win }]}>★</Text> : null}
        <Text style={[styles.resultTitle, { color: c.text }]} numberOfLines={1}>
          {title}
        </Text>
        {score ? (
          <View style={[styles.scorePill, { backgroundColor: c.scoreBg }]}>
            <Text style={[styles.scoreText, { color: c.text }]}>{score}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.answers}>
        <Pressable onPress={onRematch} accessibilityRole="button" accessibilityLabel="Rematch" testID="cafe-local-rematch" style={({ pressed }) => [styles.button, { backgroundColor: c.primary }, pressed && styles.pressed]}>
          <Text style={[styles.buttonText, { color: c.onPrimary }]}>Rematch</Text>
        </Pressable>
        <Pressable onPress={onPicker} accessibilityRole="button" accessibilityLabel="Other games" testID="cafe-local-picker" style={({ pressed }) => [styles.button, { backgroundColor: c.secondary }, pressed && styles.pressed]}>
          <Text style={[styles.buttonText, { color: c.onSecondary }]}>Other games</Text>
        </Pressable>
      </View>
    </Reanimated.View>
  );
};

/** On a screen shorter than this, the 3D games leave out their name and the
 * turn bar: the board and the pieces take the room, and the lit plate and the
 * words under the board say whose go it is.
 */
const SHORT_SCREEN = 700;

const LocalGame = ({ game, names, onMove, onRename, onRematch, onPicker }: { game: LocalCafeGame; names: LocalNames; onMove: (move: number) => void; onRename: (side: Side, name: string) => void; onRematch: () => void; onPicker: () => void }) => {
  const c = useCafeTheme();
  const calm = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const live = game.winner === null;
  const on3d = game.kind === "alike" || game.kind === "stones";
  const turn = game.board.turn;
  // A 3D board against Bot is seen from your side all game; otherwise from whoever's turn it is.
  const side = on3d && game.bot ? otherSide(game.bot) : turn;
  const turnColours = useTurnColours(game.kind, turn);
  // Mancala stands on end, as tall as it needs, so it takes the width; so do
  // Memory Match's cards and the 3D boards, which shorten to the room left.
  const boardSize = game.kind === "mancala" || game.kind === "memoryMatch" || on3d ? Math.min(440, width - 28) - 32 : Math.max(240, Math.min(Math.min(440, width - 28) - 32, height - 330));
  const winner = game.winner !== null && game.winner !== "draw" ? game.winner : null;
  const boxes = (side: Side) => cafeScore(game.kind, game.board, side);
  const scored = boxes("a") !== null;
  const passNote = localPassWords(game, names) ?? localSowWords(game, names) ?? localMemoryWords(game, names);
  // The live region below covers Android and the web; iOS needs telling.
  useEffect(() => {
    if (passNote && Platform.OS !== "web") AccessibilityInfo.announceForAccessibilityWithOptions(passNote, { queue: true });
  }, [passNote]);
  return (
    <View style={[styles.sheet, { backgroundColor: c.sheet, borderColor: c.sheetEdge }]} testID="cafe-local-game">
      {on3d && height < SHORT_SCREEN ? null : (
        <View style={styles.head}>
          <GameGlyph kind={game.kind} />
          <Text style={[styles.title, { color: c.text }]} accessibilityRole="header">
            {CAFE_GAMES[game.kind].label}
          </Text>
        </View>
      )}
      <View style={styles.versus}>
        <Plate kind={game.kind} side="a" names={names} active={live && turn === "a"} winner={winner === "a"} boxes={boxes("a")} onRename={onRename} calm={calm} bot={game.bot === "a"} />
        <Text style={[styles.vs, { color: c.faint }]}>vs</Text>
        <Plate kind={game.kind} side="b" names={names} active={live && turn === "b"} winner={winner === "b"} boxes={boxes("b")} onRename={onRename} calm={calm} bot={game.bot === "b"} />
      </View>
      {live && !(on3d && height < SHORT_SCREEN) ? (
        <View style={[styles.passBar, { backgroundColor: c.activeBg, borderColor: c.activeEdge }]}>
          <SideToken kind={game.kind} side={turn} size={16} />
          <Text style={[styles.passText, { color: turnColours.words }]} numberOfLines={1} testID="cafe-local-turn">
            {localTurnWords(game, names)}
          </Text>
        </View>
      ) : null}
      {live && game.kind === "memoryMatch" ? (
        // Memory Match's note comes and goes every turn, so its line is always kept: the board never moves.
        <View style={styles.noteSlot} testID="cafe-local-note-slot">
          {passNote ? (
            <Text style={[styles.passNote, styles.slotNote, { color: c.muted }]} numberOfLines={1} accessibilityLiveRegion="polite" testID="cafe-local-pass">
              {passNote}
            </Text>
          ) : null}
        </View>
      ) : passNote ? (
        <Text style={[styles.passNote, { color: c.muted }]} accessibilityLiveRegion="polite" testID="cafe-local-pass">
          {passNote}
        </Text>
      ) : null}
      <CafeBoardView kind={game.kind} board={game.board} side={side} canMove={live && !botsTurn(game)} onMove={onMove} size={boardSize} room={height - 330} calm={calm} winner={winner} rival={names[otherSide(side)]} />
      {game.winner !== null ? (
        <EndCard
          title={localResultWords(game.winner, names)}
          win={winner !== null}
          score={scored ? `${boxes("a")}–${boxes("b")}` : null}
          onRematch={onRematch}
          onPicker={onPicker}
          calm={calm}
        />
      ) : null}
    </View>
  );
};

/** Plays the bot's go, after a moment, whenever it comes round. */
const useBot = (game: LocalCafeGame | null, setGame: (update: (current: LocalCafeGame | null) => LocalCafeGame | null) => void, calm: boolean) => {
  const due = game !== null && botsTurn(game);
  const board = game?.board;
  const wait = game ? botWaitMs(game, calm) : 0;
  useEffect(() => {
    if (!due) return;
    const id = setTimeout(() => setGame((current) => (current ? playBot(current) : current)), wait);
    return () => clearTimeout(id);
  }, [due, board, setGame, wait]);
};

const Opponent = ({ vsBot, onChange }: { vsBot: boolean; onChange: (vsBot: boolean) => void }) => {
  const c = useCafeTheme();
  const options = [
    { bot: false, label: "Pass the phone", testID: "cafe-local-vs-friend" },
    { bot: true, label: `Play ${CAFE_BOT_NAME}`, testID: "cafe-local-vs-bot" },
  ];
  return (
    <View style={[styles.segments, { backgroundColor: c.tile, borderColor: c.tileEdge }]} accessibilityRole="radiogroup">
      {options.map((option) => {
        const on = option.bot === vsBot;
        return (
          <Pressable
            key={option.testID}
            onPress={() => onChange(option.bot)}
            accessibilityRole="radio"
            {...spokenState({ checked: on })}
            accessibilityLabel={option.label}
            testID={option.testID}
            style={({ pressed }) => [styles.segment, on && { backgroundColor: c.primary }, pressed && !on && { backgroundColor: c.tilePressed }]}
          >
            <Text style={[styles.segmentText, { color: on ? c.onPrimary : c.text }]} numberOfLines={1}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
};

export const CafeTableGames = ({ onExit, guard, preview }: { onExit: () => void; guard?: BackGuard; preview?: string }) => {
  const c = useCafeTheme();
  const [saved, setNames] = useNames();
  // A preview for the checks, or the game being played when the app last
  // closed (an update's restart, iOS closing it in the background).
  const [game, setGame] = useState<LocalCafeGame | null>(() => (preview ? previewGame(preview) : keptTable()));
  const [vsBot, setVsBot] = useState(() => game?.bot !== undefined);
  const [round, setRound] = useState(0);
  const leaveAsk = useLeaveAsk(guard);
  useBot(game, setGame, useReducedMotion());
  // An update waits for the Café to be left, and a game being played is
  // kept on the phone, so nothing the app does to itself ends it.
  useRestartHold(true, { game: true });
  useKeepGame("cafe", preview === undefined && game && game.winner === null ? game : null);
  const names = shownNames(game ?? (vsBot ? { bot: "b" } : null), saved);
  const rename = (side: Side, name: string) => setNames({ ...saved, [side]: name });
  const pick = (kind: string) => {
    if (!isCafeGameKind(kind)) return;
    setRound((n) => n + 1);
    setGame(startLocal(kind, "a", vsBot && hasCafeBot(kind) ? "b" : undefined));
  };
  const leave = () => {
    if (game) setGame(null);
    else onExit();
  };
  return (
    <>
    <Screen title="Café Games" onBack={leaveAsk.ask} maxWidth={480}>
      <ConfirmDialog
        visible={leaveAsk.asking}
        title="Leave this game?"
        message={game && game.winner === null ? "This game ends if you leave." : undefined}
        confirmLabel="Leave"
        cancelLabel="Stay"
        onConfirm={leave}
        onClose={leaveAsk.stay}
      />
      {game ? (
        <LocalGame
          key={round}
          game={game}
          names={names}
          onMove={(move) => setGame((current) => (current ? playLocal(current, move) : current))}
          onRename={rename}
          onRematch={() => {
            setRound((n) => n + 1);
            setGame((current) => (current ? rematchLocal(current) : current));
          }}
          onPicker={() => setGame(null)}
        />
      ) : (
        <View style={[styles.sheet, { backgroundColor: c.sheet, borderColor: c.sheetEdge }]} testID="cafe-local-picker-card">
          <View style={styles.versus}>
            <Plate side="a" names={names} active={false} winner={false} boxes={null} onRename={rename} calm idle />
            <Text style={[styles.vs, { color: c.faint }]}>vs</Text>
            <Plate side="b" names={names} active={false} winner={false} boxes={null} onRename={rename} calm idle bot={vsBot} />
          </View>
          <Opponent vsBot={vsBot} onChange={setVsBot} />
          <Text style={[styles.lead, { color: c.muted }]}>{vsBot ? `Play against ${CAFE_BOT_NAME}, the Café's computer player.` : "Pass the phone between turns."}</Text>
          <GameTiles testPrefix="cafe-local" onPick={pick} only={vsBot ? hasCafeBot : undefined} />
        </View>
      )}
    </Screen>
    <UpdateWaitingNote />
    </>
  );
};

const styles = StyleSheet.create({
  pressed: { opacity: 0.75 },
  sheet: { borderWidth: 1.5, borderRadius: 28, padding: 16, gap: 12 },
  head: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { flex: 1, fontFamily: fonts.display, fontSize: 17, letterSpacing: -0.25 },
  versus: { flexDirection: "row", alignItems: "center", gap: 6 },
  vs: { width: 22, textAlign: "center", fontSize: 12, fontWeight: "800" },
  plate: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 16 },
  plateEnd: { flexDirection: "row-reverse" },
  plateTint: { borderRadius: 16, borderWidth: 1.5 },
  token: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  plateText: { flex: 1, minWidth: 0, gap: 2 },
  plateTextEnd: { alignItems: "flex-end" },
  name: { fontFamily: fonts.display, fontSize: 15, letterSpacing: -0.2 },
  nameInput: { alignSelf: "stretch", fontFamily: fonts.display, fontSize: 15, paddingVertical: 3, paddingHorizontal: 6, borderRadius: 8, borderWidth: 1 },
  // The name is the Rename button: 44pt tall for a finger at the default text size (react-native-web ignores
  // hitSlop), pulled in by its margins so the plate keeps its height. Padding, not a fixed height, so larger
  // text grows the plate rather than spilling over the line under it, which lets taps through to the name.
  nameTarget: { alignSelf: "stretch", paddingVertical: 13, marginVertical: -13 },
  alignEnd: { textAlign: "right" },
  subRow: { flexDirection: "row", alignItems: "center", gap: 6, height: 18 },
  subRowEnd: { flexDirection: "row-reverse" },
  yourGo: { fontSize: 12, fontWeight: "800" },
  scorePill: { minWidth: 20, paddingVertical: 1, paddingHorizontal: 6, borderRadius: 8, alignItems: "center" },
  scoreText: { fontSize: 12, fontWeight: "800", fontVariant: ["tabular-nums"] },
  passBar: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 40, borderRadius: 20, borderWidth: 1.5 },
  passText: { fontFamily: fonts.display, fontSize: 16 },
  lead: { fontSize: 13, fontWeight: "600" },
  passNote: { textAlign: "center", fontSize: 13, fontWeight: "700" },
  noteSlot: { height: 18, justifyContent: "center" },
  slotNote: { lineHeight: 18 },
  segments: { flexDirection: "row", padding: 3, gap: 3, borderRadius: 24, borderWidth: 1 },
  segment: { flex: 1, minHeight: 44, borderRadius: 21, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
  segmentText: { fontFamily: fonts.display, fontSize: 14, letterSpacing: -0.15 },
  endCard: { gap: 12, padding: 14, borderRadius: 20, borderWidth: 1 },
  resultRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  star: { fontSize: 20 },
  resultTitle: { flexShrink: 1, fontFamily: fonts.display, fontSize: 22, letterSpacing: -0.35 },
  answers: { flexDirection: "row", gap: 10 },
  button: { flex: 1, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  buttonText: { fontFamily: fonts.display, fontSize: 15.5, letterSpacing: -0.15 },
});

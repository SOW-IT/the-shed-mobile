import { Btn, hapticSelect } from "@/components/ui";
import { SharpScrollView } from "@/components/ui/SharpScrollView";
import { useOffline } from "@/hooks/useOffline";
import { useRestartHold } from "@/hooks/useRestartHold";
import { useAccountEmail, useBests, useGamePlayer, recordRun } from "@/lib/games/gameStorage";
import { fitsShape, runIsFor } from "@/lib/games/keptGame";
import { dropKept, readKept } from "@/lib/games/keptGameStore";
import { useKeepGame } from "./useKeptGame";
import { UpdateWaitingNote } from "./UpdateWaitingNote";
import { OnlineBanner } from "./OnlineBanner";
import { FocusedStatusBar, useScreenInFront } from "./FocusedStatusBar";
import { CoinGain } from "./CoinGain";
import { LeaveGameDialog } from "./LeaveGameDialog";
import { BoardOverGame } from "./BoardOverGame";
import { useBoardPeek } from "./useInGameLeaderboard";
import { PICKER_WIDTH } from "./GameCharacter";
import { useForeground } from "./usePlayingNow";
import { useSpacedOut } from "./useSpacedOut";
import { needsLeaveConfirm } from "@/lib/games/leave";
import { NOT_PAUSED, pauseWhenAway } from "@/lib/games/pause";
import { useNoSwipeBack } from "@/hooks/useNoSwipeBack";
import { cardFitScale, type Size } from "@/lib/games/fit";
import { decoration, fitPlayArea, GAME_VIEWS, idealBoard } from "@/lib/games/playArea";
import { BoardReach } from "./boardReach";
import { savedNote } from "@/lib/games/savedNote";
import { fixedColours, fonts, radius, spacing, typography } from "@/theme";
import { worldColours } from "@/worldColours";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useConvexAuth } from "convex/react";
import { memo, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  GestureResponderHandlers,
  Image,
  LayoutChangeEvent,
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { boardsOf, GAME_INFO, type GameId, type ScoreGameId } from "../../../shared/games";

const g = fixedColours.games;
const SHORT_STAGE = 440;
const NO_REACH = { left: 0, top: 0, right: 0, bottom: 0 };
const ACTIONS_WIDTH = 200;
/** The bar's round buttons, and the most their touch box grows to: as far as the bar's padding, clear of the stage and the title. */
const BAR_BUTTON = 36;
const BAR_TARGET_MAX = BAR_BUTTON + spacing.sm * 2;
const MIN_TARGET = 44;
/** The most a bar button reaches on native, box and hitSlop together: 44 + 2 × 6. */
const BAR_REACH = MIN_TARGET + 6 * 2;
const MIN_TEXT_COLUMN = 180;
const CARD_EDGE = 1;
const WIDE_MIN_WIDTH =
  Math.max(PICKER_WIDTH, ACTIONS_WIDTH) + MIN_TEXT_COLUMN + spacing.xl * 3 + CARD_EDGE * 2 + spacing.md * 2;

/** Each game's Go back button. Crossing's, Snakes', Doubles' and Stack's colours are the World's (src/worldColours.ts). */
const goBackTint = (game: GameId) =>
  game === "crossing" || game === "snakes" || game === "doubles" || game === "stack" || game === "beat" || game === "harvest" || game === "gnome" ? worldColours[game].goBack : g[game].goBack;

type Phase = "ready" | "playing" | "over";

/** A key press this soon after a crash doesn't restart: you were still mashing. */
const RESTART_LOCK_MS = 700;

const PRACTICE_NOTE = "Practice run. Not saved.";

const SCREEN_REACH = 4000;

type Run = { over: boolean; score: number; time: number };

/**
 * One game's run: null before the first touch, then the game's state until
 * it's over. Saves the score on the device when a run ends. The run pauses
 * when the app stops being in front, unless `waits`: a game where nothing
 * moves until the player does has nothing to pause.
 *
 * With `fresh` (a new run's state, to check a kept one against), a run in
 * progress is kept on the phone (useKeepGame): after an update's restart, or
 * iOS closing the app, the game opens on it again, paused.
 */
export const useGameSession = <S extends Run>(
  game: GameId,
  {
    waits = false,
    fresh,
    carryOn,
    boardFor,
  }: {
    waits?: boolean;
    fresh?: () => S;
    /**
     * A run kept on the phone, made ready to carry on: what the game holds
     * outside the run (a clock, its simulation) set from it, and anything
     * held down when it was kept (a finger, a key) let go.
     */
    carryOn?: (kept: S) => S;
    boardFor?: (run: S | null) => ScoreGameId;
  } = {}
) => {
  const [run, setRun] = useState<S | null>(null);
  const [bestAtStart, setBestAtStart] = useState(0);
  const bests = useBests();
  const board = boardFor ? boardFor(run) : boardsOf(game)[0];
  const best = bests[board];
  const account = useAccountEmail();
  // The run last saved, by its generation: a frame still on its way when a run
  // ends can hand over another copy of the finished state.
  const recorded = useRef(0);
  const [runId, setRunId] = useState<string | null>(null);
  const generation = useRef(0);
  const overAt = useRef(0);
  const practice = useRef(false);
  const [practising, setPractising] = useState(false);
  const phase: Phase = run === null ? "ready" : run.over ? "over" : "playing";
  if (best > bestAtStart && (phase === "playing" || (phase === "over" && run !== null && best > run.score))) setBestAtStart(best);
  // An update waiting to install restarts the app when it's free; never
  // while a game is open, from its start card to its game-over card.
  useRestartHold(true, { game: true });

  useEffect(() => {
    if (!run?.over || recorded.current === generation.current) return;
    recorded.current = generation.current;
    overAt.current = Date.now();
    hapticSelect();
    if (practice.current) return;
    const started = generation.current;
    void recordRun(board, run.score, run.time * 1000, account).then((id) => {
      if (generation.current === started) setRunId(id);
    });
  }, [run, board, account]);

  // The game is paused while its dialog is up: the player asked to leave, or
  // the app stopped being in front.
  const [pause, setPause] = useState(NOT_PAUSED);
  const inFront = useForeground();
  const nextPause = pauseWhenAway(pause, { inFront, playing: phase === "playing" && !waits });
  if (nextPause !== pause) setPause(nextPause);

  const begin = useCallback(
    (state: S, practiceRun = false) => {
      generation.current++;
      practice.current = practiceRun;
      setPractising(practiceRun);
      setBestAtStart(boardFor ? bests[boardFor(state)] : best);
      setRunId(null);
      setPause(NOT_PAUSED);
      setRun(state);
    },
    [best, bests, boardFor]
  );
  const restart = useCallback(() => setRun(null), []);

  // The run kept on the phone, while there's one to lose. Practice runs (the
  // test builds' autoplay and previews) aren't kept.
  const keeps = fresh !== undefined;
  // A run carried on stays its player's while the account is still loading
  // (offline at start): it isn't kept again as nobody's.
  const [restoredOwner, setRestoredOwner] = useState<string | null>(null);
  useKeepGame(game, keeps && phase === "playing" && !practising ? run : null, account ?? restoredOwner);
  // A kept run carries on, paused, once it's known whose it is.
  const player = useGamePlayer();
  const restoreTried = useRef(false);
  const freshRun = useLatest(fresh);
  const carryOnRun = useLatest(carryOn);
  useEffect(() => {
    const makeFresh = freshRun.current;
    if (!makeFresh || restoreTried.current || player === "waiting") return;
    restoreTried.current = true;
    if (run !== null) return;
    const kept = readKept(game);
    if (!kept) return;
    const state = kept.state as S;
    // Someone else's run (a shared phone) isn't carried on, and there's room for one.
    if (!runIsFor(kept.owner, player) || !fitsShape(state, makeFresh()) || state.over) {
      dropKept(game);
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the run comes from the phone's storage, once the account it belongs to is known
    setRestoredOwner(kept.owner);
    begin(carryOnRun.current ? carryOnRun.current(state) : state);
    setPause({ on: true, away: true });
  }, [player, run, game, begin, freshRun, carryOnRun]);

  const canRestartByKey = useCallback(() => Date.now() - overAt.current > RESTART_LOCK_MS, []);
  const askToLeave = useCallback(() => setPause({ on: true, away: false }), []);
  const keepPlaying = useCallback(() => setPause((current) => ({ ...current, on: false })), []);
  // Paused as if the player had stepped away (the leaderboard over the game):
  // back at the game, Continue carries on. Not a game that waits for the player.
  const pauseRun = useCallback(() => {
    if (!waits) setPause({ on: true, away: true });
  }, [waits]);
  const paused = pause.on && phase === "playing";
  const result = run?.over ? { score: run.score, previousBest: bestAtStart, runId, practice: practising } : null;
  return { board, run, setRun, phase, paused, pausedAway: pause.away, result, best, begin, restart, canRestartByKey, askToLeave, keepPlaying, pauseRun };
};

type GameSession = Pick<
  ReturnType<typeof useGameSession>,
  "board" | "phase" | "paused" | "pausedAway" | "result" | "best" | "restart" | "askToLeave" | "keepPlaying" | "pauseRun"
>;

/**
 * A screen that can be left by other means than the game's own back button
 * (the browser's back) watches whether a run is in progress,
 * asks the game to confirm when one of those is tried, and hears whether
 * the player stayed.
 */
export type LeaveGuard = {
  onPlayingChange: (playing: boolean) => void;
  /** Goes up by one each time leaving was tried and blocked. */
  leaveAsks: number;
  onStay: () => void;
};

/** The latest value, for handlers made once. Written after each render. */
export const useLatest = <T,>(value: T) => {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  });
  return ref;
};

/** The stage's size, once it has been laid out. */
const useStage = () => {
  const [stage, setStage] = useState<Size | null>(null);
  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setStage((current) =>
      current && current.width === width && current.height === height ? current : { width, height }
    );
  }, []);
  return [stage, onLayout] as const;
};

const STAT_REPAINT_MS = 50;

// The score bar's parts are memoized: the game around them redraws every
// frame, and without it both buttons and both numbers (toLocaleString is
// slow) were drawn again each time.
const Stat = memo(function Stat({ label, value, ink, live = false }: { label: string; value: number; ink: string; live?: boolean }) {
  const spaced = useSpacedOut(value, STAT_REPAINT_MS);
  const shown = live ? spaced : value;
  return (
    <View style={styles.stat}>
      <Text style={[styles.statLabel, { color: ink }]}>{label}</Text>
      <Text style={[styles.statValue, { color: ink }]} testID={`game-${label.toLowerCase()}`}>
        {shown.toLocaleString()}
      </Text>
    </View>
  );
});

/** A round button in the score bar. `onPress` should keep its identity between frames (useEvent). */
const BarButton = memo(function BarButton({
  onPress,
  label,
  icon,
  size,
  testID,
  target,
}: {
  onPress: () => void;
  label: string;
  icon: "chevron-back" | "trophy";
  size: number;
  testID?: string;
  /** The touch box's side, in the bar's own units: at least 44pt on screen (see barTarget). */
  target: number;
}) {
  // The margins keep the bar's layout as it was. On native hitSlop adds to the box, so it shrinks as the box
  // grows: the reach stays inside the bar's padding (56pt at most, as before).
  const box = { width: target, height: target, margin: -(target - BAR_BUTTON) / 2 };
  return (
    <Pressable onPress={onPress} hitSlop={Math.max(0, (BAR_REACH - target) / 2)} accessibilityRole="button" accessibilityLabel={label} testID={testID} style={[styles.backTarget, box]}>
      {({ pressed }) => (
        <View style={[styles.back, pressed && { opacity: 0.6 }]}>
          <Ionicons name={icon} size={size} color={g.text} />
        </View>
      )}
    </Pressable>
  );
});

/** A handler that keeps its identity, and always calls the latest `handler` (for memoized children). */
const useEvent = <A extends unknown[]>(handler: (...args: A) => void) => {
  const latest = useLatest(handler);
  return useCallback((...args: A) => latest.current(...args), [latest]);
};

/**
 * A game's screen: the score bar, the stage that takes touches, the board,
 * and the start and game-over cards over it.
 */
export const GameFrame = ({
  game,
  background,
  backdrop,
  ink = g.text,
  session,
  score,
  world,
  onBoard,
  onScale,
  stageHandlers,
  startHint,
  onExit,
  onLeaderboard,
  guard,
  insets,
  hideStartCard = false,
  startExtra = null,
  overDetail = null,
  overExtra = null,
  statusBar = "auto",
  titleExtra = null,
  underBar = null,
  savesRun = false,
  pauseExtra = null,
  cover = null,
  children,
}: {
  game: GameId;
  background: string;
  /** A painting over that colour, behind the score bar and the board. */
  backdrop?: number;
  /** The score bar's text colour, for a light scene. */
  ink?: string;
  session: GameSession;
  score: number;
  world: Size | null;
  onBoard: (board: Size) => void;
  onScale?: (scale: number) => void;
  stageHandlers?: GestureResponderHandlers;
  startHint: string;
  onExit: () => void;
  onLeaderboard?: () => void;
  guard?: LeaveGuard;
  /**
   * Set by the sideways games (see Sideways): the device's safe area, in the
   * game's own directions when it's drawn turned. The frame pads by these
   * instead of measuring, and asks to leave in place rather than in a modal
   * (a modal is its own window, which is wrong over a game turned sideways).
   */
  insets?: { top: number; right: number; bottom: number; left: number };
  /** A still preview board, for screenshots: nothing over it. */
  hideStartCard?: boolean;
  startExtra?: ReactNode;
  /** A line on the game-over card about how the run ended. */
  overDetail?: string | null;
  overExtra?: ReactNode;
  /** The status bar's content, for a scene whose sky turns dark. */
  statusBar?: "auto" | "light" | "dark";
  titleExtra?: ReactNode;
  underBar?: ReactNode;
  savesRun?: boolean;
  pauseExtra?: ReactNode;
  cover?: ReactNode;
  children: ReactNode;
}) => {
  const { isAuthenticated } = useConvexAuth();
  const offline = useOffline();
  useNoSwipeBack();
  const screenInFront = useScreenInFront();
  // The leaderboard over the game, from the trophy at the top. A run pauses
  // under it and asks to Continue when it closes, so nothing happens unseen.
  const peek = useBoardPeek();
  const onOpenBoard = useEvent(() => {
    if (!peek) return;
    session.pauseRun();
    peek.open();
  });
  const { phase, result, best, askToLeave, keepPlaying } = session;
  const playing = phase === "playing" && !savesRun;
  const onPlayingChange = guard?.onPlayingChange;
  useEffect(() => {
    onPlayingChange?.(playing);
  }, [onPlayingChange, playing]);
  // A swipe or browser back was blocked: ask, the same as the back button.
  // The leaderboard over the game closes, or the question would wait behind it.
  const leaveAsks = guard?.leaveAsks ?? 0;
  const seenAsks = useRef(leaveAsks);
  const latestPeek = useLatest(peek);
  useEffect(() => {
    if (leaveAsks === seenAsks.current) return;
    seenAsks.current = leaveAsks;
    if (!playing) return;
    latestPeek.current?.close();
    askToLeave();
  }, [leaveAsks, playing, askToLeave, latestPeek]);
  // Another game's Play on the board over a run: asked first, like leaving.
  // Leave then goes to that game rather than back.
  const [switchTo, setSwitchTo] = useState<GameId | null>(null);
  const leave = () => {
    if (!switchTo || !peek) return onExit();
    setSwitchTo(null);
    peek.playOther(switchTo);
  };
  const onBack = useEvent(() => (needsLeaveConfirm(phase) && !savesRun ? askToLeave() : onExit()));
  const stay = () => {
    setSwitchTo(null);
    keepPlaying();
    guard?.onStay();
  };
  const [stage, onOwnStageLayout] = useStage();
  const [room, onRoomLayout] = useStage();
  const [chrome, onChromeLayout] = useStage();
  const [readyCardHeight, setReadyCardHeight] = useState<number | null>(null);
  const onReadyCardLayout = (event: LayoutChangeEvent) => {
    const { height } = event.nativeEvent.layout;
    setReadyCardHeight((current) => (current === height ? current : height));
  };
  const onLayout = (event: LayoutChangeEvent) => onOwnStageLayout(event);
  const ideal = room && chrome ? idealBoard(room, chrome.height, GAME_VIEWS[game]) : null;
  const idealWidth = ideal?.width ?? 0;
  const idealHeight = ideal?.height ?? 0;
  useEffect(() => {
    if (idealWidth > 0) onBoard({ width: idealWidth, height: idealHeight });
  }, [idealWidth, idealHeight, onBoard]);
  const shown = world ?? ideal;
  const area = room && chrome && shown ? fitPlayArea(room, shown, chrome.height) : null;
  const scale = area?.scale ?? 1;
  const measured = area !== null;
  // The bar is scaled with the board, so on a small phone its buttons' 44pt boxes come out at 39 to 42.
  // Each box grows by the scale (up to the bar's padding), so it's 44pt on screen again; the visible circle stays put.
  const barTarget = Math.min(BAR_TARGET_MAX, Math.max(MIN_TARGET, scale > 0 ? MIN_TARGET / scale : MIN_TARGET));
  useEffect(() => {
    if (measured) onScale?.(scale);
  }, [measured, scale, onScale]);
  const short = stage !== null && stage.height < SHORT_STAGE;
  const wide = short && stage.width >= WIDE_MIN_WIDTH;
  const safe = useSafeAreaInsets();
  const frameInsets = insets ?? { top: safe.top, right: 0, bottom: safe.bottom, left: 0 };
  const deco = room && area && chrome ? decoration(room, frameInsets, area, chrome.height, GAME_VIEWS[game].scenery ?? GAME_VIEWS[game].aspects) : null;
  // The same object while the numbers are: a new one every frame would make
  // React look through the whole board for its readers on every frame.
  const { left: reachLeft, top: reachTop, right: reachRight, bottom: reachBottom } = deco?.reach ?? NO_REACH;
  const reach = useMemo(
    () => ({ left: reachLeft, top: reachTop, right: reachRight, bottom: reachBottom }),
    [reachLeft, reachTop, reachRight, reachBottom]
  );
  const content =
    area && shown && chrome
      ? {
          position: "absolute" as const,
          width: shown.width,
          height: shown.height + chrome.height,
          left: (area.width - shown.width) / 2,
          top: (area.height - shown.height - chrome.height) / 2,
          transform: [{ scale }],
        }
      : StyleSheet.absoluteFill;
  const info = GAME_INFO[game];
  const newBest = result !== null && !result.practice && result.score > result.previousBest && result.score > 0;
  const overCard = result ? (
    <View style={[styles.card, wide && styles.cardWide]}>
      <View style={[styles.cardMain, wide && styles.cardMainWide]}>
        <Text style={styles.cardTitle}>{newBest ? "New best!" : "Game over"}</Text>
        {overDetail ? (
          <Text style={styles.cardBody} testID="game-over-detail">
            {overDetail}
          </Text>
        ) : null}
        {overExtra}
        <Text style={[styles.bigScore, wide && styles.bigScoreWide]} testID="game-final-score">
          {result.score.toLocaleString()}
        </Text>
        <Text style={styles.cardBody}>
          Best {(result.practice ? Math.max(best, result.previousBest) : Math.max(best, result.previousBest, result.score)).toLocaleString()}
        </Text>
        {isAuthenticated && !result.practice ? <CoinGain runId={result.runId} game={session.board} /> : null}
        <Text style={styles.note} testID="game-saved-note">
          {result.practice ? PRACTICE_NOTE : savedNote({ signedIn: isAuthenticated, offline })}
        </Text>
      </View>
      <View style={[styles.actions, wide && styles.actionsWide]}>
        <Btn title="Play again" icon="refresh" tint={g.button} onPress={session.restart} />
        {onLeaderboard ? (
          <Btn title="Leaderboard" icon="trophy-outline" tint={g.buttonGhost} onPress={onLeaderboard} />
        ) : null}
        <View testID="game-over-back">
          <Btn title="Go back" icon="arrow-back" tint={goBackTint(game)} onPress={onExit} />
        </View>
      </View>
    </View>
  ) : null;
  return (
    <Frame insets={insets} style={[styles.screen, { backgroundColor: g.letterbox }]}>
      <View style={styles.room} onLayout={onRoomLayout}>
      {deco ? (
        <View
          pointerEvents="none"
          testID="game-scenery"
          style={[styles.scenery, { left: deco.left, top: deco.top, width: deco.width, height: deco.height, backgroundColor: background }]}
        >
          {backdrop ? <Image source={backdrop} fadeDuration={0} resizeMode="cover" style={styles.backdrop} /> : null}
        </View>
      ) : null}
      <View
        testID="game-play-area"
        style={[styles.area, area ? { left: area.left, top: area.top, width: area.width, height: area.height } : styles.areaMeasuring]}
      >
      <View style={content}>
      {/* Full screen while playing; the safe area still keeps clear of the notch. */}
      <FocusedStatusBar hidden={phase === "playing"} style={phase === "over" ? "light" : statusBar} animated />
      {/* Over the board, whose scenery reaches up here; under the game-over dim. */}
      <View onLayout={onChromeLayout} style={phase === "over" ? null : styles.chrome}>
      <View style={styles.bar}>
        <BarButton onPress={onBack} label="Back to the games" icon="chevron-back" size={24} target={barTarget} />
        <View style={styles.titleRow}>
          <Text style={[styles.title, { color: ink }]} numberOfLines={1}>
            {info.title}
          </Text>
          {titleExtra}
        </View>
        <Stat label="Score" value={score} ink={ink} live={phase === "playing" && !session.paused} />
        <Stat label="Best" value={result?.practice ? best : Math.max(best, result?.score ?? 0)} ink={ink} />
        {peek ? <BarButton onPress={onOpenBoard} label="Open the leaderboard" icon="trophy" size={19} testID="game-leaderboard" target={barTarget} /> : null}
      </View>
      {underBar}
      </View>
      <View style={styles.stage} onLayout={onLayout} {...stageHandlers}>
        {area && shown ? (
          <View
            testID="game-board"
            style={{ width: shown.width, height: shown.height }}
            pointerEvents="box-none"
          >
            <BoardReach.Provider value={reach}>{children}</BoardReach.Provider>
          </View>
        ) : null}
        {phase === "ready" && !hideStartCard ? (
          <View style={[StyleSheet.absoluteFill, styles.overlay, wide && styles.overlayWide]} pointerEvents="box-none">
            <View
              style={[styles.card, wide && styles.cardWide, { transform: [{ scale: cardFitScale(readyCardHeight, stage?.height ?? null, wide ? spacing.md : spacing.xl) }] }]}
              pointerEvents="box-none"
              onLayout={onReadyCardLayout}
            >
              <View style={[styles.cardMain, wide && styles.cardMainWide]} pointerEvents="none">
                <Text style={styles.cardTitle}>{info.title}</Text>
                <Text style={styles.cardBody}>{info.blurb}</Text>
                <Text style={styles.hint}>{startHint}</Text>
              </View>
              {startExtra}
            </View>
          </View>
        ) : null}
        {phase === "over" && result ? <View pointerEvents="none" style={[styles.screenDim, { backgroundColor: g.scrim }]} testID="game-over-dim" /> : null}
        {phase === "over" && result ? (
          short && !wide ? (
            <SharpScrollView
              style={StyleSheet.absoluteFill}
              contentContainerStyle={styles.overlayScroll}
              testID="game-over"
            >
              {overCard}
            </SharpScrollView>
          ) : (
            <View
              style={[StyleSheet.absoluteFill, styles.overlay, wide && styles.overlayWide]}
              testID="game-over"
            >
              {overCard}
            </View>
          )
        ) : null}
      </View>
      </View>
      </View>
      </View>
      <OnlineBanner />
      <UpdateWaitingNote />
      {/* A sheet is drawn over every screen, so not while a link has opened one on top of the game. */}
      <LeaveGameDialog visible={session.paused && screenInFront && !peek?.view && !cover} away={session.pausedAway} onLeave={leave} onContinue={stay} inline={!!insets} extra={pauseExtra} />
      {cover}
      {peek?.view ? (
        <BoardOverGame
          view={peek.view}
          onView={peek.onView}
          onClose={peek.close}
          insets={frameInsets}
          onPlay={(next) => {
            if (next !== game && playing) {
              peek.close();
              setSwitchTo(next);
              return askToLeave();
            }
            if (next !== game) return peek.playOther(next);
            // Play on this game's own board: back to it, a fresh run if the last one is over.
            peek.close();
            if (phase === "over") session.restart();
          }}
        />
      ) : null}
    </Frame>
  );
};

/** The screen's outer box: the measured safe area, or the insets given. */
const Frame = ({
  insets,
  style,
  children,
}: {
  insets?: { top: number; right: number; bottom: number; left: number };
  style: StyleProp<ViewStyle>;
  children: ReactNode;
}) =>
  insets ? (
    <View
      style={[
        style,
        { paddingTop: insets.top, paddingRight: insets.right, paddingBottom: insets.bottom, paddingLeft: insets.left },
      ]}
    >
      {children}
    </View>
  ) : (
    <SafeAreaView style={style} edges={["top", "bottom"]}>
      {children}
    </SafeAreaView>
  );

export const startHintFor = (touch: string, keys: string) =>
  Platform.OS === "web" ? `${touch}, or ${keys}, to start` : `${touch} to start`;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  room: { flex: 1 },
  area: { position: "absolute" },
  scenery: { position: "absolute" },
  backdrop: { width: "100%", height: "100%" },
  chrome: { zIndex: 1 },
  areaMeasuring: { left: 0, top: 0, right: 0, bottom: 0, opacity: 0 },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  // react-native-web ignores hitSlop, so the 36pt circle sits in a
  // transparent box, at least 44pt on screen (BarButton's target); the margins
  // keep the bar's layout as it was.
  backTarget: { alignItems: "center", justifyContent: "center" },
  back: {
    width: BAR_BUTTON,
    height: BAR_BUTTON,
    borderRadius: BAR_BUTTON / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: g.panel,
  },
  titleRow: { flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.sm },
  title: { ...typography.headline, flexShrink: 1 },
  stat: { alignItems: "flex-end", minWidth: 56 },
  statLabel: { fontSize: 11, fontWeight: "700", letterSpacing: 0.6, opacity: 0.75, textTransform: "uppercase" },
  statValue: { fontFamily: fonts.display, fontSize: 20, lineHeight: 24 },
  stage: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "web" ? { userSelect: "none", touchAction: "none", cursor: "pointer" } : null),
  },
  overlay: { alignItems: "center", justifyContent: "center", padding: spacing.xl },
  screenDim: { position: "absolute", top: -SCREEN_REACH, bottom: -SCREEN_REACH, left: -SCREEN_REACH, right: -SCREEN_REACH },
  overlayWide: { padding: spacing.md },
  overlayScroll: { flexGrow: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl },
  card: {
    maxWidth: 320,
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.xl,
    borderRadius: radius.xl,
    borderWidth: CARD_EDGE,
    borderColor: g.cardEdge,
    backgroundColor: g.card,
  },
  cardWide: { maxWidth: 560, flexDirection: "row", gap: spacing.xl, paddingVertical: spacing.lg },
  cardMain: { alignItems: "center", gap: spacing.sm, alignSelf: "stretch" },
  cardMainWide: { flex: 1, gap: spacing.xs, justifyContent: "center" },
  cardTitle: { ...typography.title, color: g.text, textAlign: "center" },
  cardBody: { ...typography.body, color: g.text, textAlign: "center" },
  bigScore: { ...typography.largeTitle, fontSize: 44, lineHeight: 50, color: g.text },
  bigScoreWide: { fontSize: 40, lineHeight: 44 },
  hint: { ...typography.label, color: g.text, textAlign: "center", marginTop: spacing.xs },
  note: { ...typography.caption, color: g.text, textAlign: "center" },
  actions: { gap: spacing.sm, alignSelf: "stretch", marginTop: spacing.sm },
  actionsWide: { alignSelf: "center", width: ACTIONS_WIDTH, marginTop: 0 },
});

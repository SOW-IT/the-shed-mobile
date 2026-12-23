import { Btn, hapticSelect } from "@/components/ui";
import { useWebKeys } from "@/components/games/useGameLoop";
import { touchDown, touchMove } from "@/lib/games/chaseTouch";
import { drillDoubles, endRun, keepGoing, move, newDoubles, type Dir, type DoublesDrill, type DoublesState } from "@/lib/games/doubles";
import { loadDoublesRun, saveDoublesRun } from "@/lib/games/gameStorage";
import { newSeed } from "@/lib/games/random";
import { GAME_VIEWS } from "@/lib/games/playArea";
import type { Size } from "@/lib/games/fit";
import { fixedColours, radius, spacing, typography } from "@/theme";
import { worldColours } from "@/worldColours";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useRef, useState } from "react";
import { PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { DoublesBoard } from "./DoublesBoard";
import { DOUBLES_PIECES } from "./doublesArt";
import { Preload } from "./Sprite";
import { GameFrame, startHintFor, useGameSession, useLatest, type LeaveGuard } from "./GameFrame";

const c = worldColours.doubles;
const BENCH = require("../../../assets/images/arcade/doubles-bench.png") as number;
const g = fixedColours.games;
const PHONE_BOARD = { width: GAME_VIEWS.doubles.size, height: 640 };

const KEYS: Record<string, Dir> = {
  ArrowLeft: "left",
  a: "left",
  A: "left",
  ArrowRight: "right",
  d: "right",
  D: "right",
  ArrowUp: "up",
  w: "up",
  W: "up",
  ArrowDown: "down",
  s: "down",
  S: "down",
};

const endLine = (run: DoublesState | null) => {
  if (!run?.over) return null;
  if (run.end === "ended") return run.won ? "You made 2048 and finished there." : "You ended this run.";
  return run.won ? "You made 2048! Then the board filled up." : "The board is full: nothing can move.";
};

const openingFor = (drill: DoublesDrill | undefined) => (drill ? drillDoubles(drill) : newDoubles(newSeed()));

const Ask = ({
  title,
  body,
  yes,
  no,
  onYes,
  onNo,
  testID,
}: {
  title: string;
  body: string;
  yes: string;
  no: string;
  onYes: () => void;
  onNo: () => void;
  testID: string;
}) => (
  <View style={[StyleSheet.absoluteFill, styles.askRoom]} testID={testID}>
    <View style={styles.askCard} accessibilityRole="alert">
      <Text style={styles.askTitle}>{title}</Text>
      <Text style={styles.askBody}>{body}</Text>
      <View style={styles.askActions}>
        <View testID={`${testID}-yes`}>
          <Btn title={yes} tint={g.button} onPress={onYes} />
        </View>
        <View testID={`${testID}-no`}>
          <Btn title={no} tint={g.buttonGhost} onPress={onNo} />
        </View>
      </View>
    </View>
  </View>
);

export const DoublesGame = ({
  onExit,
  onLeaderboard,
  active = true,
  guard,
  doublesDrill,
}: {
  onExit: () => void;
  onLeaderboard?: () => void;
  active?: boolean;
  guard?: LeaveGuard;
  doublesDrill?: DoublesDrill;
}) => {
  const session = useGameSession<DoublesState>("doubles", { waits: true });
  const { run, setRun, phase } = session;
  const practice = doublesDrill !== undefined;
  const still = doublesDrill === "tiles";
  const calm = useReducedMotion();
  const [board, setBoard] = useState<Size | null>(null);
  const { width, height } = board ?? PHONE_BOARD;
  const [opening, setOpening] = useState(() => openingFor(doublesDrill));
  const [ready, setReady] = useState(practice);
  const [askingToEnd, setAskingToEnd] = useState(false);
  const lastMoveAt = useRef<number | null>(null);
  const scene = run ?? opening;

  const beginRef = useLatest(session.begin);
  useEffect(() => {
    if (practice) return;
    let live = true;
    void loadDoublesRun().then((saved) => {
      if (!live) return;
      if (saved) beginRef.current(saved);
      setReady(true);
    });
    return () => {
      live = false;
    };
  }, [practice, beginRef]);

  useEffect(() => {
    if (practice || !run) return;
    void saveDoublesRun(run.over ? null : run);
  }, [run, practice]);

  const seen = useRef<DoublesState | null>(null);
  useEffect(() => {
    const before = seen.current;
    seen.current = run;
    if (run && before && run.moves === before.moves + 1 && run.score > before.score) hapticSelect();
  }, [run]);

  const latest = useLatest({ session, ready, opening, practice, still, doublesDrill, asking: askingToEnd || !!run?.asking });

  const slide = (dir: Dir) => {
    const { session: current, ready: canStart, opening: first, practice: drill, still: frozen, doublesDrill: name, asking } = latest.current;
    if (frozen || asking || !canStart || current.phase === "over") return;
    if (current.phase === "ready") {
      current.begin(first, drill);
      setOpening(openingFor(name));
      lastMoveAt.current = null;
    }
    const now = Date.now();
    const seconds = lastMoveAt.current === null ? 0 : (now - lastMoveAt.current) / 1000;
    lastMoveAt.current = now;
    setRun((state) => (state ? move(state, dir, seconds) : state));
  };

  const hands = useLatest({ slide });
  const [finger] = useState(() => ({ touch: touchDown(0, 0, true) }));
  const [responder] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => latest.current.session.phase !== "over",
      onMoveShouldSetPanResponder: () => latest.current.session.phase !== "over",
      onPanResponderGrant: (event) => {
        finger.touch = touchDown(event.nativeEvent.pageX, event.nativeEvent.pageY);
      },
      onPanResponderMove: (event) => {
        const moved = touchMove(finger.touch, event.nativeEvent.pageX, event.nativeEvent.pageY);
        finger.touch = moved.touch;
        if (moved.swipe) hands.current.slide(moved.swipe);
      },
    })
  );

  useWebKeys(
    (key, down, event) => {
      const current = latest.current.session;
      if (key === " ") {
        event.preventDefault();
        if (down && !event.repeat && current.phase === "over" && current.canRestartByKey()) current.restart();
        return;
      }
      const dir = KEYS[key];
      if (!dir) return;
      event.preventDefault();
      if (!down || event.repeat) return;
      hands.current.slide(dir);
    },
    undefined,
    active && !askingToEnd
  );

  const playing = phase === "playing" && !still;
  const endButton = playing ? (
    <Pressable
      onPress={() => setAskingToEnd(true)}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel="End this run"
      testID="doubles-end"
      style={styles.endTarget}
    >
      {({ pressed }) => (
        <View style={[styles.endButton, pressed && { opacity: 0.6 }]}>
          <Ionicons name="flag-outline" size={16} color={c.ink} />
        </View>
      )}
    </Pressable>
  ) : null;

  return (
    <GameFrame
      game="doubles"
      background={c.bench}
      backdrop={BENCH}
      ink={c.ink}
      statusBar="dark"
      session={session}
      score={run?.score ?? 0}
      world={board}
      onBoard={setBoard}
      stageHandlers={responder.panHandlers}
      startHint={ready ? startHintFor("Swipe", "press an arrow") : "Getting your board ready…"}
      hideStartCard={still}
      overDetail={endLine(run)}
      titleExtra={endButton}
      savesRun={!practice}
      onExit={onExit}
      guard={guard}
      onLeaderboard={onLeaderboard}
    >
      <Preload sources={DOUBLES_PIECES} />
      <DoublesBoard state={scene} width={width} height={height} calm={calm} />
      {run?.asking ? (
        <Ask
          testID="doubles-milestone"
          title="You made 2048!"
          body="Keep going for a bigger tile, or finish here with your score."
          yes="Keep going"
          no="Finish here"
          onYes={() => setRun((state) => (state ? keepGoing(state) : state))}
          onNo={() => setRun((state) => (state ? endRun(state) : state))}
        />
      ) : askingToEnd && playing ? (
        <Ask
          testID="doubles-end-ask"
          title="End this run?"
          body={`Your score of ${(run?.score ?? 0).toLocaleString()} is saved, and the next run starts on a new board.`}
          yes="End run"
          no="Keep playing"
          onYes={() => {
            setAskingToEnd(false);
            setRun((state) => (state ? endRun(state) : state));
          }}
          onNo={() => setAskingToEnd(false)}
        />
      ) : null}
    </GameFrame>
  );
};

const styles = StyleSheet.create({
  endTarget: { width: 44, height: 44, margin: -7, alignItems: "center", justifyContent: "center" },
  endButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: worldColours.hud.nameBg,
  },
  askRoom: { alignItems: "center", justifyContent: "center", padding: spacing.xl, backgroundColor: g.scrim },
  askCard: {
    maxWidth: 320,
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.xl,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: g.cardEdge,
    backgroundColor: g.card,
  },
  askTitle: { ...typography.title, color: g.text, textAlign: "center" },
  askBody: { ...typography.body, color: g.text, textAlign: "center" },
  askActions: { gap: spacing.sm, alignSelf: "stretch", marginTop: spacing.sm },
});

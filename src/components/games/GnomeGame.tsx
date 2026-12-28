import { hapticSelect } from "@/components/ui";
import { useGameLoop, useWebKeys } from "@/components/games/useGameLoop";
import {
  autoStep,
  bedLayout,
  holdClock,
  holeAt,
  lookOf,
  markLift,
  newRound,
  previewRound,
  roundShareGone,
  roundStats,
  secondsLeft,
  stepRound,
  tapHole,
  touchTime,
  type BedCell,
  type GnomePreview,
  type GnomeState,
  type Mark,
  type Showing,
} from "@/lib/games/gnome";
import { GNOME } from "@/lib/games/gnomeTuning";
import type { Size } from "@/lib/games/fit";
import { GAME_VIEWS } from "@/lib/games/playArea";
import { newSeed } from "@/lib/games/random";
import { playSound } from "@/lib/sound";
import { webStyle } from "@/lib/webOnly";
import { fixedColours, fonts, spacing, typography } from "@/theme";
import { worldColours } from "@/worldColours";
import { createContext, Fragment, memo, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Image, Platform, StyleSheet, Text, View, type ViewProps } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { GameFrame, startHintFor, useGameSession, useLatest, type LeaveGuard } from "./GameFrame";
import { useBoardReach } from "./boardReach";
import { usePicture } from "./Sprite";
import { GNOME_GARDEN, GNOME_SHEET } from "./gnomeArt";

const c = worldColours.gnome;
const cardText = fixedColours.games.text;
const PHONE_BOARD = { width: GAME_VIEWS.gnome.size, height: 700 };
const SHEET = GNOME_SHEET;
const GARDEN = GNOME_GARDEN;
const HIT_SOUND = require("../../../assets/sounds/effects/hit.wav") as number;
const FAST_SOUND = require("../../../assets/sounds/effects/crit.wav") as number;
const SUNFLOWER_SOUND = require("../../../assets/games/guess/pass.wav") as number;
const END_SOUND = require("../../../assets/games/guess/end.wav") as number;
const SHEET_COLUMNS = 4;
const SHEET_ROWS = 2;
const PICTURE = { gnome: 0, bonked: 1, sunflower: 2, drooped: 3, holeBack: 4, holeFront: 5, pot: 6, burst: 7 } as const;
const BURST_SECONDS = 0.22;
const PUFF_SECONDS = 0.25;
const TEXT_SCALE_MAX = 1.3;
const MARK_TOP = 58;
const MARK_RISE = 18;
const MARK_DOWN = -0.04;
const HOLE_KEYS = ["Digit1", "Digit2", "Digit3", "KeyQ", "KeyW", "KeyE", "KeyA", "KeyS", "KeyD", "KeyZ", "KeyX", "KeyC"] as const;
const KEY_LABELS = ["1", "2", "3", "Q", "W", "E", "A", "S", "D", "Z", "X", "C"] as const;
const START_KEYS = new Set([" ", "Enter"]);
const hasKeyboard = () => Platform.OS === "web" && typeof window !== "undefined" && window.matchMedia?.("(pointer: fine)").matches === true;
const ROWS = Array.from({ length: GNOME.rows }, (_, row) => row);
const NO_TOUCH_ACTIONS = webStyle(Platform.OS === "web" ? { touchAction: "none", userSelect: "none", cursor: "pointer" } : {});

const sheetOffset = (picture: number, size: number) => ({
  width: size * SHEET_COLUMNS,
  height: size * SHEET_ROWS,
  left: -(picture % SHEET_COLUMNS) * size,
  top: -Math.floor(picture / SHEET_COLUMNS) * size,
});

const PlainPieces = createContext(false);

const box = (size: number, width: number, height: number, bottom: number, colour: string, round = 0.5) => ({
  position: "absolute" as const,
  left: Math.round((size * (1 - width)) / 2),
  bottom: Math.round(size * bottom),
  width: Math.round(size * width),
  height: Math.round(size * height),
  borderRadius: Math.round(size * Math.min(width, height) * round),
  backgroundColor: colour,
});

const PlainPiece = ({ picture, size }: { picture: number; size: number }) => {
  const p = c.plain;
  switch (picture) {
    case PICTURE.gnome:
    case PICTURE.bonked:
      return (
        <>
          <View style={box(size, 0.66, 0.3, 0.05, p.coat, 0.4)} />
          <View style={box(size, 0.5, 0.32, 0.2, p.beard)} />
          <View style={box(size, 0.36, 0.2, 0.44, p.face)} />
          <View style={box(size, 0.42, 0.36, 0.58, picture === PICTURE.gnome ? p.hat : p.hatBonked, 0.3)} />
        </>
      );
    case PICTURE.sunflower:
    case PICTURE.drooped:
      return (
        <>
          <View style={box(size, 0.08, 0.5, 0.05, p.stem, 0.5)} />
          <View style={box(size, picture === PICTURE.sunflower ? 0.7 : 0.5, picture === PICTURE.sunflower ? 0.7 : 0.5, picture === PICTURE.sunflower ? 0.28 : 0.18, picture === PICTURE.sunflower ? p.petal : p.petalDull)} />
          <View style={box(size, 0.3, 0.3, picture === PICTURE.sunflower ? 0.48 : 0.28, p.seeds)} />
        </>
      );
    case PICTURE.holeBack:
      return <View style={box(size, 0.86, 0.31, 0.1, p.hole)} />;
    case PICTURE.holeFront:
      return <View style={box(size, 0.92, 0.16, 0.03, p.lip, 0.4)} />;
    case PICTURE.pot:
      return (
        <>
          <View style={box(size, 0.76, 0.4, 0.03, p.pot, 0.15)} />
          <View style={box(size, 0.9, 0.1, 0.43, p.rim, 0.3)} />
        </>
      );
    default:
      return <View style={box(size, 0.6, 0.6, 0.2, p.burst)} />;
  }
};

const SheetCell = ({ picture, size, tint }: { picture: number; size: number; tint?: string }) =>
  useContext(PlainPieces) ? (
    <PlainPiece picture={picture} size={size} />
  ) : (
    <Image source={SHEET} fadeDuration={0} style={[styles.sheet, sheetOffset(picture, size), tint ? { tintColor: tint } : null]} />
  );

const Picture = memo(function Picture({ picture, left, top, size, tint, testID }: { picture: number; left: number; top: number; size: number; tint?: string; testID?: string }) {
  return (
    <View pointerEvents="none" testID={testID} style={[styles.picture, { left: Math.round(left), top: Math.round(top), width: size, height: size }]}>
      <SheetCell picture={picture} size={size} tint={tint} />
    </View>
  );
});

const pieceLeft = (cell: BedCell) => cell.x + (cell.width - cell.sprite) / 2;
const pieceTop = (cell: BedCell) => cell.ground + cell.sprite * (64 / 256) - cell.sprite;
const potRim = (cell: BedCell) => pieceTop(cell) + cell.sprite * (119 / 256);
const clipLine = (cell: BedCell) => (cell.pot ? potRim(cell) + cell.sprite * 0.18 : cell.ground + cell.sprite * 0.09);
const emerges = (cell: BedCell) => (cell.pot ? 1 : 0.9);

const HoleBack = memo(function HoleBack({ cell }: { cell: BedCell }) {
  return cell.pot ? null : <Picture picture={PICTURE.holeBack} left={pieceLeft(cell)} top={pieceTop(cell)} size={cell.sprite} />;
});

const HoleFront = memo(function HoleFront({ cell }: { cell: BedCell }) {
  return <Picture picture={cell.pot ? PICTURE.pot : PICTURE.holeFront} left={pieceLeft(cell)} top={pieceTop(cell)} size={cell.sprite} />;
});

type Popped = { picture: number; rise: number; testID: string; burst: boolean };

const poppedOf = (item: Showing, time: number, calm: boolean): Popped => {
  const look = lookOf(item, time, calm);
  const burst = look.struck && item.struck !== null && time - item.struck.at < BURST_SECONDS;
  const rise = Math.round(look.rise * 100) / 100;
  if (item.kind === "sunflower") {
    return { picture: look.drooped ? PICTURE.drooped : PICTURE.sunflower, rise, testID: look.drooped ? `gnome-drooped-${item.hole}` : time >= item.at + item.up ? `gnome-ducking-${item.hole}` : `gnome-sunflower-${item.hole}`, burst: false };
  }
  const ducking = time >= item.at + item.up;
  return { picture: look.struck ? PICTURE.bonked : PICTURE.gnome, rise, testID: look.struck ? `gnome-bonked-${item.hole}` : ducking ? `gnome-ducking-${item.hole}` : `gnome-up-${item.hole}`, burst };
};

const Popper = memo(function Popper({ cell, picture, rise, testID, burst }: { cell: BedCell } & Popped) {
  const size = cell.sprite;
  const bottom = Math.round(clipLine(cell));
  const shown = Math.round(size * emerges(cell) * rise);
  return (
    <>
      {burst ? <Picture picture={PICTURE.burst} left={pieceLeft(cell)} top={bottom - size * 1.05} size={size} /> : null}
      <View pointerEvents="none" style={[styles.clip, { left: Math.round(pieceLeft(cell)), top: bottom - size, width: size, height: size }]}>
        <View testID={testID} style={[styles.picture, { left: 0, top: size - shown, width: size, height: size }]}>
          <SheetCell picture={picture} size={size} />
        </View>
      </View>
    </>
  );
});

const MarkView = memo(function MarkView({ cell, mark, lift }: { cell: BedCell; mark: Mark; lift: number }) {
  const gain = mark.points > 0;
  const loss = mark.points < 0;
  const fast = mark.word === GNOME.words[0].word;
  return (
    <View
      pointerEvents="none"
      testID="gnome-mark"
      style={[styles.mark, { left: cell.x, width: cell.width, top: Math.max(MARK_TOP, cell.y + cell.height * MARK_DOWN - lift * MARK_RISE), opacity: 1 - lift ** 4 }]}
    >
      <Text
        maxFontSizeMultiplier={TEXT_SCALE_MAX}
        testID="gnome-mark-points"
        style={[styles.markPoints, loss && styles.lossEdge, { backgroundColor: loss ? c.lossBg : c.gainBg, color: fast ? c.fast : loss ? c.loss : c.gain }]}
      >
        {gain ? `+${mark.points}` : `${mark.points}`}
      </Text>
      <Text maxFontSizeMultiplier={TEXT_SCALE_MAX} testID="gnome-mark-word" style={[styles.markWord, loss && styles.lossEdge, { color: c.pillText, backgroundColor: loss ? c.lossBg : c.pill }]}>
        {mark.word}
      </Text>
    </View>
  );
});

const Clock = ({ state }: { state: GnomeState }) => {
  const left = secondsLeft(state);
  return (
    <View pointerEvents="none" style={styles.clock}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_MAX} testID="gnome-time" accessibilityLabel={`${left} seconds left`} style={[styles.clockText, { color: c.pillText, backgroundColor: c.pill }]}>
        {left >= 60 ? "1:00" : `0:${String(left).padStart(2, "0")}`}
      </Text>
      <View style={[styles.track, { backgroundColor: c.barTrack }]}>
        <View style={[styles.fill, { backgroundColor: c.bar, width: `${(1 - roundShareGone(state)) * 100}%` }]} />
      </View>
    </View>
  );
};

const Backdrop = memo(function Backdrop({ width, height }: Size) {
  const reach = useBoardReach();
  return (
    <Image
      source={GARDEN}
      fadeDuration={0}
      resizeMode="cover"
      style={[styles.garden, { left: -reach.left, width: width + reach.left + reach.right, top: -reach.top, height: height + reach.top + reach.bottom }]}
    />
  );
});

const onHoleDown = (width: number, height: number, down: (hole: number, at: number) => void): Pick<ViewProps, "onPointerDown" | "onTouchStart"> => {
  const land = (x: number, y: number, stamp: number) => {
    const hole = holeAt(x, y, width, height);
    if (hole !== null) down(hole, touchTime(stamp, performance.now()));
  };
  return Platform.OS === "web"
    ? { onPointerDown: ({ nativeEvent, timeStamp }) => land(nativeEvent.offsetX, nativeEvent.offsetY, timeStamp) }
    : { onTouchStart: ({ nativeEvent }) => nativeEvent.changedTouches.forEach((touch) => land(touch.locationX, touch.locationY, touch.timestamp)) };
};

const Bed = ({
  state,
  width,
  height,
  keys,
  onHole,
}: Size & { state: GnomeState; keys: boolean; onHole: (hole: number, at: number) => void }) => {
  const calm = useReducedMotion();
  const cells = useMemo(() => bedLayout(width, height), [width, height]);
  const handlers = onHoleDown(width, height, onHole);
  return (
    <View testID="gnome-board" style={[styles.board, NO_TOUCH_ACTIONS, { width, height }]} {...handlers}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Backdrop width={width} height={height} />
        {cells.map((cell) => (
          <View key={cell.hole} testID={`gnome-hole-${cell.hole}`} style={[styles.cell, { left: cell.x, top: cell.y, width: cell.width, height: cell.height }]} />
        ))}
        {ROWS.map((row) => (
          <Fragment key={row}>
            {cells
              .filter((cell) => cell.row === row)
              .map((cell) => (
                <HoleBack key={cell.hole} cell={cell} />
              ))}
            {state.showing
              .filter((item) => cells[item.hole].row === row)
              .map((item) => ({ item, popped: poppedOf(item, state.time, calm) }))
              .filter(({ item, popped }) => popped.rise > 0 || state.time <= item.at)
              .map(({ item, popped }) => (
                <Popper key={item.id} cell={cells[item.hole]} {...popped} />
              ))}
            {cells
              .filter((cell) => cell.row === row)
              .map((cell) => (
                <HoleFront key={cell.hole} cell={cell} />
              ))}
          </Fragment>
        ))}
        {keys
          ? cells.map((cell) => (
              <Text key={cell.hole} maxFontSizeMultiplier={TEXT_SCALE_MAX} style={[styles.key, { left: cell.x + 8, top: cell.y + cell.height - 26, color: c.key, backgroundColor: c.keyBg }]}>
                {KEY_LABELS[cell.hole]}
              </Text>
            ))
          : null}
        {state.marks
          .filter((mark) => mark.word === GNOME.emptyWord && state.time - mark.at < PUFF_SECONDS)
          .map((mark) => {
            const cell = cells[mark.hole];
            const size = Math.round(cell.sprite * 0.6);
            return <Picture key={`puff-${mark.id}`} testID="gnome-puff" picture={PICTURE.burst} left={cell.x + (cell.width - size) / 2} top={cell.ground - size / 2} size={size} tint={c.puff} />;
          })}
        {state.marks.map((mark) => (
          <MarkView key={mark.id} cell={cells[mark.hole]} mark={mark} lift={markLift(mark, state.time, calm)} />
        ))}
        <Clock state={state} />
      </View>
    </View>
  );
};

const msLine = (ms: number | null) => (ms === null ? "None yet" : `${ms} ms`);

const Stats = ({ state }: { state: GnomeState }) => {
  const stats = roundStats(state);
  const rows = [
    { id: "hit", label: "Gnomes hit", value: `${stats.hit} of ${stats.shown}` },
    { id: "average", label: "Average tap", value: msLine(stats.averageMs) },
    { id: "best", label: "Quickest tap", value: msLine(stats.bestMs) },
    ...(stats.guesses > 0 ? [{ id: "guesses", label: "Guesses, 10 each", value: `${stats.guesses}` }] : []),
  ];
  return (
    <View style={styles.stats}>
      {rows.map((row) => (
        <View key={row.id} style={styles.statRow}>
          <Text style={styles.statLabel}>{row.label}</Text>
          <Text style={styles.statValue} testID={`gnome-stat-${row.id}`}>
            {row.value}
          </Text>
        </View>
      ))}
    </View>
  );
};

const soundFor = (mark: Mark) => {
  if (mark.word === GNOME.sunflowerWord) return SUNFLOWER_SOUND;
  if (mark.points <= 0) return null;
  return mark.word === GNOME.words[0].word ? FAST_SOUND : HIT_SOUND;
};

export const GnomeGame = ({
  onExit,
  onLeaderboard,
  active = true,
  guard,
  autoplay,
  slow = false,
  gnomeScene,
}: {
  onExit: () => void;
  onLeaderboard?: () => void;
  active?: boolean;
  guard?: LeaveGuard;
  autoplay?: number;
  slow?: boolean;
  gnomeScene?: GnomePreview;
}) => {
  const session = useGameSession<GnomeState>("gnome");
  const { run, setRun, phase } = session;
  const [board, setBoard] = useState<Size | null>(null);
  const [keys, setKeys] = useState(hasKeyboard);
  const { width, height } = board ?? PHONE_BOARD;
  const preview = useMemo(() => (gnomeScene ? previewRound(gnomeScene) : newRound(1)), [gnomeScene]);
  const scene = run ?? preview;
  const running = phase === "playing" && active && !session.paused;
  const step = useMemo(() => (autoplay ? autoStep(autoplay) : stepRound), [autoplay]);
  const sheet = usePicture(SHEET);
  const [sheetFailed, setSheetFailed] = useState(false);
  const plain = !sheet.ready && sheetFailed;
  const canStart = sheet.ready || sheetFailed;

  useGameLoop(running, (dt) => {
    const now = performance.now();
    setRun((state) => state && step(state, dt, now));
  });

  useEffect(() => {
    if (!running) setRun((state) => (state && !state.over && state.frameAt !== null ? holdClock(state) : state));
  }, [running, setRun]);

  const heard = useRef(0);
  const marks = run?.marks;
  useEffect(() => {
    const fresh = (marks ?? []).filter((mark) => mark.id >= heard.current);
    heard.current = marks?.length ? Math.max(heard.current, (marks.at(-1)?.id ?? -1) + 1) : 0;
    for (const mark of fresh) {
      const sound = soundFor(mark);
      if (sound) void playSound(sound, { group: "game" });
    }
    if (fresh.some((mark) => mark.points > 0)) hapticSelect();
  }, [marks]);

  const over = run?.over ?? false;
  useEffect(() => {
    if (over) void playSound(END_SOUND, { group: "game" });
  }, [over]);

  const latest = useLatest({ session, autoplay, slow, ready: canStart && !gnomeScene });

  const begin = () => {
    const { session: current, autoplay: auto, slow: drill, ready } = latest.current;
    if (current.phase === "ready" && ready) current.begin(newRound(newSeed(), drill ? GNOME.drillPace : 1), auto !== undefined);
  };

  const onHole = (hole: number, at: number) => {
    const current = latest.current;
    if (current.session.phase === "ready") return begin();
    if (current.session.phase !== "playing" || current.autoplay !== undefined) return;
    current.session.setRun((state) => state && tapHole(state, hole, at));
  };

  useWebKeys(
    (key, down, event) => {
      if (!down || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      const hole = (HOLE_KEYS as readonly string[]).indexOf(event.code);
      const current = latest.current.session;
      if (current.phase === "ready" && (START_KEYS.has(key) || hole >= 0)) {
        event.preventDefault();
        begin();
      } else if (current.phase === "playing" && hole >= 0) {
        event.preventDefault();
        setKeys(true);
        onHole(hole, touchTime(event.timeStamp, performance.now()));
      } else if (current.phase === "over" && key === " " && current.canRestartByKey()) {
        event.preventDefault();
        current.restart();
      }
    },
    undefined,
    active && !session.paused
  );

  return (
    <GameFrame
      game="gnome"
      background={c.soil}
      ink={c.ink}
      statusBar="dark"
      session={session}
      score={scene.score}
      world={board}
      onBoard={setBoard}
      startHint={canStart ? startHintFor("Tap", "press space") : "Getting the garden ready…"}
      hideStartCard={!!gnomeScene}
      overDetail={run?.over ? "Time's up." : null}
      overExtra={run?.over ? <Stats state={run} /> : null}
      onExit={onExit}
      guard={guard}
      onLeaderboard={onLeaderboard}
    >
      <PlainPieces.Provider value={plain}>
        <Bed state={scene} width={width} height={height} keys={keys && Platform.OS === "web"} onHole={onHole} />
      </PlainPieces.Provider>
      {sheet.onLoad ? <Image source={SHEET} fadeDuration={0} onLoad={sheet.onLoad} onError={() => setSheetFailed(true)} style={styles.unseen} /> : null}
      {canStart ? <View testID={plain ? "gnome-ready-plain" : "gnome-ready"} pointerEvents="none" style={styles.unseen} /> : null}
    </GameFrame>
  );
};

const styles = StyleSheet.create({
  board: { overflow: "visible" },
  cell: { position: "absolute" },
  unseen: { position: "absolute", width: 1, height: 1, opacity: 0 },
  garden: { position: "absolute" },
  picture: { position: "absolute", overflow: "hidden" },
  sheet: { position: "absolute" },
  clip: { position: "absolute", overflow: "hidden" },
  mark: { position: "absolute", alignItems: "center", gap: 2 },
  markPoints: { fontFamily: fonts.display, fontSize: 22, lineHeight: 26, paddingHorizontal: 10, paddingVertical: 1, borderRadius: 12, overflow: "hidden" },
  lossEdge: { borderWidth: 1.5, borderColor: c.lossEdge },
  markWord: { fontSize: 14, fontWeight: "800", letterSpacing: 0.4, paddingHorizontal: 8, paddingVertical: 1, borderRadius: 9, overflow: "hidden" },
  key: { position: "absolute", minWidth: 20, textAlign: "center", fontSize: 12, fontWeight: "800", paddingHorizontal: 4, borderRadius: 5, overflow: "hidden" },
  clock: { position: "absolute", left: spacing.lg, right: spacing.lg, top: 14, alignItems: "center", gap: 6 },
  clockText: { fontFamily: fonts.display, fontSize: 20, lineHeight: 26, paddingHorizontal: 14, borderRadius: 13, overflow: "hidden" },
  track: { alignSelf: "stretch", height: 8, borderRadius: 4, overflow: "hidden" },
  fill: { height: 8, borderRadius: 4 },
  stats: { alignSelf: "stretch", gap: 4 },
  statRow: { flexDirection: "row", justifyContent: "space-between", gap: spacing.md },
  statLabel: { ...typography.body, flexShrink: 1, color: cardText, opacity: 0.8 },
  statValue: { ...typography.body, fontWeight: "700", textAlign: "right", color: cardText },
});

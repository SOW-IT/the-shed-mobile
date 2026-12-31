import { hapticSelect } from "@/components/ui";
import { advance, useGameLoop, useWebKeys } from "@/components/games/useGameLoop";
import { aimAt, askDrop, canDrop, dangerShare, latestChain, newHarvest, overflowLine, overflowing, radiusOf, stepHarvest, steerTo, warning, type HarvestState, type Pop } from "@/lib/games/harvest";
import { autoStep } from "@/lib/games/harvestBot";
import { drillHarvest, previewHarvest } from "@/lib/games/harvestPreview";
import { GOLDEN, HARVEST, PRODUCE, PRODUCE_NAMES } from "@/lib/games/harvestTuning";
import { frameLines, newFrameMeter, noteFrame, pauseMeter, resetMeter } from "@/lib/games/frameMeter";
import { GAME_VIEWS } from "@/lib/games/playArea";
import type { HarvestDrill, HarvestPreview } from "@/lib/games/previewNames";
import { newSeed } from "@/lib/games/random";
import type { Size } from "@/lib/games/fit";
import { fonts } from "@/theme";
import { worldColours } from "@/worldColours";
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type Ref } from "react";
import { Image, PanResponder, StyleSheet, Text, View, type ViewInstance } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, type SharedValue } from "react-native-reanimated";
import { GameFrame, startHintFor, useGameSession, useLatest, type LeaveGuard } from "./GameFrame";
import { useBoardReach } from "./boardReach";
import { HARVEST_GARDEN as GARDEN, HARVEST_SHEET as SHEET } from "./harvestArt";
import { harvestSound } from "./harvestSounds";

const c = worldColours.harvest;
const COLS = 4;
const ROWS = 3;
const BODY = 246 / 384;
const GARDEN_ASPECT = 1600 / 900;
const PHONE_BOARD = { width: GAME_VIEWS.harvest.size, height: 700 };
const FRESH = () => newHarvest(1);
const DROP_KEYS = new Set([" ", "Enter", "ArrowDown", "s", "S"]);
const LEFT_KEYS = new Set(["ArrowLeft", "a", "A"]);
const RIGHT_KEYS = new Set(["ArrowRight", "d", "D"]);
const WALL = 12;
const FLOOR = 14;
const GROUND = 20;
const HUD = 66;
const TALLEST = HARVEST.crate.drop + radiusOf(HARVEST.deal.length - 1);
const WALL_TOP = HARVEST.crate.line + 26;
const NEXT_SIZE = 30;
const RAIL = 8;
const RUNG = 16;
const RUNG_TRIM = -(RUNG / BODY - RUNG * 1.12) / 2;

type Crate = { s: number; left: number; floor: number; width: number };

const crateOn = ({ width, height }: Size): Crate => {
  const s = Math.min(1, (height - HUD - GROUND - FLOOR) / TALLEST, (width - 8) / (HARVEST.crate.width + WALL * 2));
  return { s, left: (width - HARVEST.crate.width * s) / 2, floor: height - GROUND - FLOOR * s, width: HARVEST.crate.width * s };
};

const cellFor = (kind: number, s: number) => (radiusOf(kind) * 2 * s) / BODY;

const Sprite = memo(function Sprite({ kind, size }: { kind: number; size: number }) {
  const col = kind % COLS;
  const row = Math.floor(kind / COLS);
  return (
    <View style={[styles.sprite, { width: size, height: size }]}>
      <View style={[styles.stand, { backgroundColor: c.produce[kind], width: size * BODY * 0.9, height: size * BODY * 0.9, borderRadius: size, left: size * (1 - BODY * 0.9) / 2, top: size * (1 - BODY * 0.9) / 2 }]} />
      <Image source={SHEET} fadeDuration={0} style={{ position: "absolute", width: size * COLS, height: size * ROWS, left: -col * size, top: -row * size }} />
    </View>
  );
});

type Spots = Record<number, readonly [number, number, number, number]>;

const PieceSprite = memo(function PieceSprite({ id, kind, s, spots }: { id: number; kind: number; s: number; spots: SharedValue<Spots> }) {
  const size = cellFor(kind, s);
  const placed = useAnimatedStyle(() => {
    const spot = spots.value[id];
    if (!spot) return { opacity: 0 };
    return { opacity: 1, transform: [{ translateX: spot[0] - size / 2 }, { translateY: spot[1] - size / 2 }, { rotate: `${spot[2]}rad` }, { scale: spot[3] }] };
  });
  return (
    <Animated.View testID="harvest-piece" style={[styles.piece, { width: size, height: size }, placed]}>
      <Sprite kind={kind} size={size} />
    </Animated.View>
  );
});

const Pieces = memo(function Pieces({ list, s, spots }: { list: string; s: number; spots: SharedValue<Spots> }) {
  const pieces = list === "" ? [] : list.split(",").map((entry) => entry.split(":").map(Number));
  return (
    <>
      {pieces.map(([id, kind]) => (
        <PieceSprite key={id} id={id} kind={kind} s={s} spots={spots} />
      ))}
    </>
  );
});

const Garden = memo(function Garden({ width, height }: Size) {
  const reach = useBoardReach();
  const span = width + reach.left + reach.right;
  const tall = span * GARDEN_ASPECT;
  return <Image source={GARDEN} fadeDuration={0} resizeMode="stretch" style={[styles.garden, { left: -reach.left, top: height + reach.bottom - tall, width: span, height: tall }]} />;
});

const PLANKS = 6;

const CrateBack = memo(function CrateBack({ crate }: { crate: Crate }) {
  const { s, left, floor, width } = crate;
  const tall = WALL_TOP * s;
  return (
    <View style={[styles.back, { left, top: floor - tall, width, height: tall }]}>
      {Array.from({ length: PLANKS }, (_, i) => (
        <View key={i} style={[styles.plank, { top: (tall * i) / PLANKS, height: tall / PLANKS, backgroundColor: i % 2 === 0 ? c.back : c.backShade }]} />
      ))}
    </View>
  );
});

const CrateFront = memo(function CrateFront({ crate }: { crate: Crate }) {
  const { s, left, floor, width } = crate;
  const wall = WALL * s;
  const tall = WALL_TOP * s;
  return (
    <>
      <View style={[styles.shadow, { left: left - wall - 6, top: floor + FLOOR * s - 4, width: width + wall * 2 + 12 }]} />
      <View style={[styles.floor, { left: left - wall, top: floor, width: width + wall * 2, height: FLOOR * s }]} />
      <View style={[styles.inner, { left, top: floor - tall, width: 6 * s, height: tall }]} />
      <View style={[styles.inner, { left: left + width - 6 * s, top: floor - tall, width: 6 * s, height: tall }]} />
      <View style={[styles.rail, { left: left - wall, top: floor - RAIL * s, width: width + wall * 2, height: RAIL * s }]} />
      <View style={[styles.post, { left: left - wall, top: floor - tall, width: wall, height: tall + FLOOR * s }]} />
      <View style={[styles.post, { left: left + width, top: floor - tall, width: wall, height: tall + FLOOR * s }]} />
    </>
  );
});

const DangerLine = ({ state, crate, calm }: { state: HarvestState; crate: Crate; calm: boolean }) => {
  const mood = warning(state);
  const share = dangerShare(state);
  const y = crate.floor - HARVEST.crate.line * crate.s;
  const blink = mood === "danger" && !calm ? 0.55 + 0.45 * Math.abs(Math.sin(state.time * 9)) : 1;
  const colour = mood === "danger" ? c.danger : mood === "near" ? c.near : c.line;
  return (
    <View testID={`harvest-line-${mood}`} pointerEvents="none" style={[styles.line, { left: crate.left, top: y - 2, width: crate.width, opacity: blink }]}>
      {Array.from({ length: 17 }, (_, i) => (
        <View key={i} style={[styles.dash, { backgroundColor: colour, height: mood === "calm" ? 3 : 4 }]} />
      ))}
      {mood === "danger" ? <View testID="harvest-overflow" style={[styles.fill, { width: crate.width * share }]} /> : null}
    </View>
  );
};

const Held = ({ state, crate }: { state: HarvestState; crate: Crate }) => {
  const size = cellFor(state.hold, crate.s);
  const x = crate.left + state.aim * crate.s;
  const y = crate.floor - HARVEST.crate.drop * crate.s;
  const ready = canDrop(state);
  const shown = ready ? 1 : Math.max(0.15, 1 - (state.readyAt - state.time) / HARVEST.cooldown);
  return (
    <View testID="harvest-held" pointerEvents="none" style={[styles.piece, { width: size, height: size, opacity: shown, transform: [{ translateX: x - size / 2 }, { translateY: y - size / 2 }] }]}>
      <Sprite kind={state.hold} size={size} />
    </View>
  );
};

const NextBadge = ({ kind }: { kind: number }) => (
  <View testID="harvest-next" accessible accessibilityLabel={`Next: ${PRODUCE_NAMES[PRODUCE[kind]]}`} style={styles.next}>
    <Text style={styles.nextText} maxFontSizeMultiplier={1.3}>
      Next
    </Text>
    <Sprite kind={kind} size={NEXT_SIZE / BODY} />
  </View>
);

const Ladder = ({ biggest }: { biggest: number }) => (
  <View testID="harvest-ladder" accessible accessibilityLabel={`From smallest to biggest: ${PRODUCE.map((name) => PRODUCE_NAMES[name]).join(", ")}`} style={styles.ladder}>
    {PRODUCE.map((name, kind) => (
      <View key={name} style={{ opacity: kind <= biggest ? 1 : 0.38, marginHorizontal: RUNG_TRIM }}>
        <Sprite kind={kind} size={RUNG / BODY} />
      </View>
    ))}
  </View>
);

const Overflow = ({ state, crate, calm }: { state: HarvestState; crate: Crate; calm: boolean }) => {
  const ids = overflowing(state);
  if (ids.length === 0) return null;
  const glow = calm ? 1 : 0.6 + 0.4 * Math.abs(Math.sin(state.time * 9));
  return (
    <>
      {state.pieces
        .filter((p) => ids.includes(p.id))
        .map((p) => {
          const ring = p.r * crate.s + 4;
          return (
            <View
              key={p.id}
              testID="harvest-overflowing"
              pointerEvents="none"
              style={[styles.warnRing, { left: crate.left + p.x * crate.s - ring, top: crate.floor - p.y * crate.s - ring, width: ring * 2, height: ring * 2, borderRadius: ring, opacity: glow }]}
            />
          );
        })}
      <View style={[styles.tooFullRow, { top: crate.floor - WALL_TOP * crate.s - 30 }]} pointerEvents="none">
        <Text testID="harvest-too-full" accessibilityRole="alert" accessibilityLiveRegion="assertive" maxFontSizeMultiplier={1.3} style={styles.tooFull}>
          Too full!
        </Text>
      </View>
    </>
  );
};

const PopView = ({ pop, time, crate, calm }: { pop: Pop; time: number; crate: Crate; calm: boolean }) => {
  const age = time - pop.at;
  const life = pop.kind === GOLDEN ? HARVEST.goldenShown : HARVEST.popShown;
  if (age > life) return null;
  const x = crate.left + pop.x * crate.s;
  const y = crate.floor - pop.y * crate.s;
  const fade = Math.max(0, 1 - age / life);
  const rise = (calm ? 0 : age * 40) + (pop.chain - 1) * 26;
  if (pop.kind === GOLDEN) {
    const size = cellFor(GOLDEN, crate.s) * (calm ? 1 : 1 + age * 0.5);
    return (
      <View pointerEvents="none" testID="harvest-golden" style={[styles.piece, { width: size, height: size, opacity: fade, transform: [{ translateX: x - size / 2 }, { translateY: y - size / 2 - rise * 2 }] }]}>
        <Sprite kind={GOLDEN} size={size} />
      </View>
    );
  }
  const ring = radiusOf(pop.kind) * crate.s * (calm ? 1 : 1 + age * 1.6);
  return (
    <>
      {calm ? null : <View testID="harvest-ring" pointerEvents="none" style={[styles.ring, { left: x - ring, top: y - ring, width: ring * 2, height: ring * 2, borderRadius: ring, opacity: fade * 0.8 }]} />}
      <View pointerEvents="none" style={[styles.pointsRow, { left: x - 50, top: y - 15 - rise, opacity: fade }]}>
        <Text testID="harvest-pop" maxFontSizeMultiplier={1.3} style={styles.points}>
          +{pop.points}
        </Text>
      </View>
    </>
  );
};

const ChainBadge = ({ state, crate }: { state: HarvestState; crate: Crate }) => {
  const chain = latestChain(state);
  if (!chain) return null;
  return (
    <View style={[styles.chainRow, { top: crate.floor - (HARVEST.crate.line - 40) * crate.s - 14 }]} pointerEvents="none">
      <Text testID="harvest-chain" accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.3} style={styles.chainText}>
        Chain ×{chain.chain}
      </Text>
    </View>
  );
};

const GoldenBadge = ({ state, crate }: { state: HarvestState; crate: Crate }) => {
  const golden = state.pops.find((pop) => pop.kind === GOLDEN && state.time - pop.at <= HARVEST.goldenShown);
  if (!golden || latestChain(state)) return null;
  return (
    <View style={[styles.chainRow, { top: crate.floor - (HARVEST.crate.line - 40) * crate.s - 14 }]} pointerEvents="none">
      <Text maxFontSizeMultiplier={1.3} style={[styles.chainText, styles.goldText]}>
        Golden pumpkin! +{golden.points}
      </Text>
    </View>
  );
};

const spotsOf = (state: HarvestState, crate: Crate): Spots => {
  const spots: Record<number, readonly [number, number, number, number]> = {};
  for (const p of state.pieces) spots[p.id] = [crate.left + p.x * crate.s, crate.floor - p.y * crate.s, p.angle, p.r / radiusOf(p.kind)];
  return spots;
};

const Scene = ({ state, board, spots, view }: { state: HarvestState; board: Size; spots: SharedValue<Spots>; view: Ref<ViewInstance> }) => {
  const calm = useReducedMotion();
  const crate = useMemo(() => crateOn(board), [board]);
  const list = state.pieces.map((p) => `${p.id}:${p.kind}`).join(",");
  return (
    <View ref={view} testID="harvest-board" pointerEvents="none" style={[styles.board, { width: board.width, height: board.height }]}>
      <Garden width={board.width} height={board.height} />
      <CrateBack crate={crate} />
      <Pieces list={list} s={crate.s} spots={spots} />
      <CrateFront crate={crate} />
      <DangerLine state={state} crate={crate} calm={calm} />
      {state.over ? null : <Held state={state} crate={crate} />}
      {state.pops.map((pop) => (
        <PopView key={pop.id} pop={pop} time={state.time} crate={crate} calm={calm} />
      ))}
      <Overflow state={state} crate={crate} calm={calm} />
      <Ladder biggest={state.biggest} />
      <NextBadge kind={state.next} />
      <ChainBadge state={state} crate={crate} />
      <GoldenBadge state={state} crate={crate} />
    </View>
  );
};

const carryOn = (kept: HarvestState): HarvestState => ({ ...kept, steer: 0, dropAsked: false });

export const HarvestGame = ({
  onExit,
  onLeaderboard,
  active = true,
  guard,
  autoplay,
  harvestScene,
  harvestDrill,
  harvestMeter = false,
}: {
  onExit: () => void;
  onLeaderboard?: () => void;
  active?: boolean;
  guard?: LeaveGuard;
  autoplay?: number;
  harvestScene?: HarvestPreview;
  harvestDrill?: HarvestDrill;
  harvestMeter?: boolean;
}) => {
  const testRun = harvestScene !== undefined || harvestDrill !== undefined || autoplay !== undefined || harvestMeter;
  const session = useGameSession<HarvestState>("harvest", { fresh: testRun ? undefined : FRESH, carryOn });
  const { run, setRun, phase } = session;
  const [board, setBoard] = useState<Size | null>(null);
  const [scale, setScale] = useState(1);
  const shownBoard = board ?? PHONE_BOARD;
  const opening = useMemo(() => (harvestScene ? previewHarvest(harvestScene) : harvestDrill ? drillHarvest(harvestDrill) : newHarvest(12)), [harvestScene, harvestDrill]);
  const scene = run ?? opening;
  const step = useMemo(() => (autoplay ? autoStep(autoplay) : stepHarvest), [autoplay]);
  const crate = useMemo(() => crateOn(shownBoard), [shownBoard]);
  const spots = useSharedValue<Spots>({});

  useLayoutEffect(() => {
    spots.value = spotsOf(scene, crate);
  }, [scene, crate, spots]);

  const boardView = useRef<ViewInstance>(null);
  const boardOnScreen = useRef<{ x: number; width: number } | null>(null);
  const finger = useRef<number | null>(null);
  const findBoard = (found?: () => void) =>
    boardView.current?.measureInWindow((x, _y, width) => {
      if (width > 0) boardOnScreen.current = { x, width };
      found?.();
    });
  useLayoutEffect(() => findBoard(), [shownBoard, scale]);
  const aimUnder = (state: HarvestState, x: number | null): HarvestState => {
    const box = boardOnScreen.current;
    if (x === null || !box || autoplay !== undefined) return state;
    return aimAt(state, (((x - box.x) / box.width) * shownBoard.width - crate.left) / crate.s);
  };
  const underFinger = (state: HarvestState) => aimUnder(state, finger.current);

  const holdAt = (x: number) => {
    finger.current = x;
    setRun((state) => state && underFinger(state.dropAsked ? { ...state, dropAsked: false } : state));
  };
  const letGo = () => {
    finger.current = null;
  };
  const dropAt = (x: number) => findBoard(() => setRun((state) => state && askDrop(aimUnder(state, x))));

  const running = phase === "playing" && active && !session.paused;
  const [meter] = useState(newFrameMeter);
  useEffect(() => {
    if (!running) pauseMeter(meter);
  }, [running, meter]);
  useGameLoop(running, (dt) => {
    if (harvestMeter && run) noteFrame(meter, performance.now(), [run.pieces.length >= 50 ? "50+" : run.pieces.length >= 30 ? "30-49" : "under 30"]);
    setRun((state) => state && advance(underFinger(state), dt, step));
  });

  const drops = run?.drops ?? 0;
  const merges = run?.merges ?? 0;
  const goldens = run?.goldens ?? 0;
  const live = run !== null;
  const heard = useRef<{ drops: number; merges: number; goldens: number } | null>(null);
  useEffect(() => {
    const last = heard.current;
    heard.current = live ? { drops, merges, goldens } : null;
    if (!last) return;
    if (goldens > last.goldens) {
      harvestSound("golden");
      hapticSelect();
    } else if (merges > last.merges) {
      harvestSound("merge", Math.min(1, 0.6 + 0.1 * (merges - last.merges)));
      hapticSelect();
    } else if (drops > last.drops) harvestSound("drop", 0.7);
  }, [live, drops, merges, goldens]);

  const latest = useLatest({ session, holdAt, letGo, dropAt, findBoard, autoplay, harvestDrill, opening, meter, still: !!harvestScene });

  const start = () => {
    const { session: current, autoplay: auto, harvestDrill: drill, opening: shown, still } = latest.current;
    if (still) return;
    resetMeter(latest.current.meter);
    current.begin(drill ? drillHarvest(drill) : { ...newHarvest(newSeed()), hold: shown.hold, next: shown.next }, auto !== undefined || drill === "full");
  };

  const [responder] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => latest.current.session.phase !== "over",
      onMoveShouldSetPanResponder: () => latest.current.session.phase !== "over",
      onPanResponderGrant: ({ nativeEvent }) => {
        latest.current.findBoard();
        if (latest.current.session.phase === "playing") latest.current.holdAt(nativeEvent.pageX);
      },
      onPanResponderMove: ({ nativeEvent }) => {
        latest.current.findBoard();
        if (latest.current.session.phase === "playing") latest.current.holdAt(nativeEvent.pageX);
      },
      onPanResponderRelease: ({ nativeEvent }) => {
        const { session: current, autoplay: auto } = latest.current;
        latest.current.letGo();
        if (current.phase === "ready") return start();
        if (current.phase !== "playing" || auto !== undefined) return;
        latest.current.dropAt(nativeEvent.pageX);
      },
      onPanResponderTerminate: () => latest.current.letGo(),
    })
  );

  const arrows = useRef({ left: false, right: false });
  useWebKeys(
    (key, down, event) => {
      const current = latest.current.session;
      const playing = current.phase === "playing" && latest.current.autoplay === undefined;
      if (LEFT_KEYS.has(key) || RIGHT_KEYS.has(key)) {
        event.preventDefault();
        if (LEFT_KEYS.has(key)) arrows.current.left = down;
        else arrows.current.right = down;
        if (!playing) return;
        const dir = (arrows.current.right ? 1 : 0) - (arrows.current.left ? 1 : 0);
        current.setRun((state) => state && steerTo(state, dir));
        return;
      }
      if (!DROP_KEYS.has(key)) return;
      event.preventDefault();
      if (!down || event.repeat) return;
      if (current.phase === "ready") start();
      else if (current.phase === "over") {
        if (key === " " && current.canRestartByKey()) current.restart();
      } else if (playing) current.setRun((state) => state && askDrop(state));
    },
    () => {
      arrows.current = { left: false, right: false };
      latest.current.session.setRun((state) => state && steerTo(state, 0));
    },
    active && !session.paused
  );

  return (
    <GameFrame
      game="harvest"
      background={c.sky}
      ink={c.ink}
      statusBar="dark"
      session={session}
      score={run?.score ?? (harvestScene ? scene.score : 0)}
      world={board}
      onBoard={setBoard}
      onScale={setScale}
      stageHandlers={responder.panHandlers}
      startHint={startHintFor("Tap", "press space")}
      hideStartCard={!!harvestScene}
      overDetail={run?.over ? overflowLine(run) : null}
      onExit={onExit}
      guard={guard}
      onLeaderboard={onLeaderboard}
    >
      <Scene state={scene} board={shownBoard} spots={spots} view={boardView} />
      {harvestMeter && run?.over ? (
        <Text testID="harvest-meter" style={styles.meter}>
          {frameLines(meter).join("\n")}
        </Text>
      ) : null}
    </GameFrame>
  );
};

const styles = StyleSheet.create({
  board: { overflow: "visible" },
  garden: { position: "absolute" },
  sprite: { overflow: "hidden" },
  stand: { position: "absolute" },
  piece: { position: "absolute", left: 0, top: 0 },
  back: { position: "absolute", backgroundColor: c.back, overflow: "hidden" },
  plank: { position: "absolute", left: 0, right: 0, borderBottomWidth: 2, borderBottomColor: c.seam },
  floor: { position: "absolute", backgroundColor: c.wood, borderTopWidth: 2, borderTopColor: c.woodLight, borderBottomWidth: 3, borderBottomColor: c.woodDark, borderRadius: 2 },
  post: { position: "absolute", backgroundColor: c.wood, borderLeftWidth: 2, borderLeftColor: c.woodLight, borderRightWidth: 2, borderRightColor: c.woodDark, borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  shadow: { position: "absolute", height: 10, borderRadius: 6, backgroundColor: c.shadow },
  line: { position: "absolute", height: 4, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  dash: { width: 12, borderRadius: 2 },
  fill: { position: "absolute", left: 0, top: 0, height: 4, backgroundColor: c.danger, borderRadius: 2 },
  next: { position: "absolute", right: 10, top: 8, flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 10, paddingRight: 6, paddingVertical: 4, borderRadius: 16, backgroundColor: c.badge },
  nextText: { fontFamily: fonts.display, fontSize: 14, color: c.badgeText },
  ring: { position: "absolute", borderWidth: 3, borderColor: c.ring },
  rail: { position: "absolute", backgroundColor: c.rail, borderTopWidth: 2, borderTopColor: c.wood },
  inner: { position: "absolute", backgroundColor: c.inner },
  pointsRow: { position: "absolute", width: 100, alignItems: "center" },
  points: { fontFamily: fonts.display, fontSize: 16, color: c.points, backgroundColor: c.badge, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 11, overflow: "hidden" },
  chainRow: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  ladder: { position: "absolute", left: 8, top: 10, flexDirection: "row", alignItems: "center", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 14, backgroundColor: c.ladder },
  warnRing: { position: "absolute", borderWidth: 3, borderColor: c.danger },
  tooFullRow: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  tooFull: { fontFamily: fonts.display, fontSize: 16, color: c.badgeText, backgroundColor: c.danger, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 12, overflow: "hidden" },
  chainText: { fontFamily: fonts.display, fontSize: 18, color: c.badgeText, backgroundColor: c.badge, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 14, overflow: "hidden" },
  goldText: { color: c.gold },
  meter: { position: "absolute", left: 4, right: 4, top: 70, padding: 4, fontSize: 11, lineHeight: 14, color: c.badgeText, backgroundColor: c.badge },
});

import { FocusedStatusBar } from "@/components/games/FocusedStatusBar";
import { GolfResults, hitsLabel, type GolfTab } from "@/components/games/GolfResults";
import { useGameLoop, useWebKeys } from "@/components/games/useGameLoop";
import { Btn, hapticSelect, LoadingState } from "@/components/ui";
import { SharpScrollView } from "@/components/ui/SharpScrollView";
import { useOffline } from "@/hooks/useOffline";
import { useSydneyToday } from "@/hooks/useMinuteTick";
import { useRestartHold } from "@/hooks/useRestartHold";
import { useGamePlayer } from "@/lib/games/gameStorage";
import { clicked, fullPull, shareOf, CANCEL_PULL } from "@/lib/golf/golfAim";
import { CUP_TIME, PARTY_TIME, POP_TIME, scoreWords, type GolfEvent } from "@/lib/golf/golfEffects";
import { aimFrom, hit, holeWords, liveAt, passTime, turnedAim, type Aim, type Live } from "@/lib/golf/golfLive";
import { hitsIn, onlyOwner, progressOf, roundOn, withShot } from "@/lib/golf/golfSave";
import { keepShots, startAgain, useGolfRounds, useGolfRoundsLoaded } from "@/lib/golf/golfStore";
import { bump } from "@/lib/golf/golfHaptics";
import { openGolfSounds, playGolfEvent, playGolfSound } from "@/lib/golf/golfSounds";
import { webStyle } from "@/lib/webOnly";
import { fonts, spacing, typography } from "@/theme";
import { worldColours } from "@/worldColours";
import { useQuery } from "convex/react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "../../../convex/_generated/api";
import { ordinal } from "../../../shared/coins";
import { courseFor, EIGHTEEN, isLong, NINE, type Course } from "../../../shared/golf/course";
import { TICK, type Hole, type Shot } from "../../../shared/golf/physics";
import { mostHitsOn, toPar, type Round } from "../../../shared/golf/round";
import { absenceDayLabel } from "../../../shared/twigAbsence";
import { GolfAimBar } from "./GolfAimBar";
import { GolfButton } from "./GolfButton";
import { GolfCanvas } from "./GolfCanvas";
import { GolfPaper, GolfPop } from "./GolfEffectsParty";
import { sceneFor } from "./golfScene";
import { useGolfView } from "./useGolfView";
import { useLongCourse, type LongCourse } from "./useLongCourse";

const c = worldColours.golf;
const { hud } = worldColours;
const BURST_AFTER = 0.3;
const UNHOLED_WAIT = 0.35;
const SETTLE = 0.8;
const FIRST_AIM: Aim = { dx: 0, dz: -1000, power: 45 };

type Playing = { course: Course; shots: Round; hole: number; live: Live; practice: boolean; before: number | null; owner: string | null };

const Panel = ({ children, testID, low }: { children: ReactNode; testID: string; low?: number }) => (
  <View style={[styles.over, low !== undefined && { justifyContent: "flex-end", paddingBottom: low }]} pointerEvents="box-none">
    <View style={styles.card} testID={testID}>
      <SharpScrollView style={styles.cardScroll} contentContainerStyle={styles.cardInside} alwaysBounceVertical={false}>
        {children}
      </SharpScrollView>
    </View>
  </View>
);

const Scorecard = ({ hits, pars }: { hits: readonly number[]; pars: readonly number[] }) => (
  <View style={styles.holes} testID="golf-scorecard">
    {pars.map((par, i) => {
      const id = `hole${i + 1}`;
      const taken = hits.at(i);
      return (
        <View key={id} style={styles.holeCell} accessible accessibilityLabel={`Hole ${i + 1}, par ${par}, ${taken === undefined ? "not played" : hitsLabel(taken)}`}>
          <Text style={styles.holeNumber}>{i + 1}</Text>
          <Text style={[styles.holeHits, taken === undefined && styles.holeAhead, taken !== undefined && taken < par && styles.holeUnder]}>{taken ?? par}</Text>
        </View>
      );
    })}
  </View>
);

const Mode = ({ title, body, children }: { title: string; body: string; children: ReactNode }) => (
  <View style={styles.mode}>
    <Text style={styles.modeTitle}>{title}</Text>
    <Text style={styles.modeBody}>{body}</Text>
    {children}
  </View>
);

const LongMode = ({ title, name, long: { line, carrying, kept, best }, onBegin }: { title: string; name: string; long: LongCourse; onBegin: (again: boolean) => void }) => (
  <Mode title={title} body={line}>
    <View testID={`golf-begin-${name}`}>
      <Btn title={carrying ? `Continue hole ${kept.hole + 1}` : best === null ? "Tee off" : "Play again"} icon="golf" tint={c.button} onPress={() => onBegin(false)} />
    </View>
    {carrying ? (
      <View testID={name === "nine" ? "golf-start-again" : `golf-start-again-${name}`}>
        <Btn title="Start again" variant="ghost" onPress={() => onBegin(true)} />
      </View>
    ) : null}
  </Mode>
);

const startingAt = (hole: number): Playing => {
  const course = courseFor(hole < courseFor(NINE).holes.length ? NINE : EIGHTEEN);
  return { course, shots: course.holes.slice(0, hole).map(() => [[0, -1000, 1, 0]]), hole, live: liveAt(course.holes[hole], null), practice: true, before: null, owner: null };
};

export const GolfGame = ({ onExit, day: testDay, startHole }: { onExit: () => void; day?: string; startHole?: number }) => {
  const insets = useSafeAreaInsets();
  const offline = useOffline();
  const player = useGamePlayer();
  const clock = useSydneyToday();
  const [playing, setPlaying] = useState<Playing | null>(() =>
    startHole === undefined ? null : startingAt(startHole)
  );
  const newest = testDay ?? clock;
  const today = playing && !isLong(playing.course.id) ? playing.course.id : newest;
  const daily = useMemo(() => courseFor(today), [today]);
  const loaded = useGolfRoundsLoaded();
  const rounds = useGolfRounds();
  const owner = player === "unknown" || player === "waiting" ? onlyOwner(rounds) : player;
  const saved = useMemo(() => roundOn(rounds, today, owner), [rounds, today, owner]);
  const kept = useMemo(() => progressOf(daily, saved?.shots ?? []), [daily, saved]);
  const nine = useLongCourse(NINE, rounds, owner);
  const eighteen = useLongCourse(EIGHTEEN, rounds, owner);
  const myDaily = useQuery(api.golf.myRound, { course: today });
  const scored = myDaily?.hits ?? (kept.finished && saved ? hitsIn(saved) : null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [results, setResults] = useState<GolfTab | null>(null);
  const [aim, setAim] = useState<Aim | null>(null);
  const [aiming, setAiming] = useState(false);
  const calm = useReducedMotion();
  useRestartHold(playing !== null, { game: true });

  const course = playing?.course ?? daily;
  const long = [nine, eighteen].find((played) => played.course === course) ?? null;
  const pars = course.holes.map((played) => played.par);
  const index = playing?.hole ?? 0;
  const hole = course.holes[index];
  const scene = useMemo(() => sceneFor(course.id), [course]);
  const top = insets.top + 62;
  const bottom = insets.bottom + 72;
  const still = useMemo(() => liveAt(hole, kept.play), [hole, kept.play]);
  const live = playing?.live ?? still;
  const hits = playing?.shots.at(playing.hole)?.length ?? 0;
  const holed = live.outcome === "holed";
  const holeDone = playing !== null && live.outcome !== "rolling" && live.outcome !== null && (holed || hits >= mostHitsOn(hole));
  const over = holeDone && index === course.holes.length - 1;
  const since = live.ended === null ? 0 : (live.tick - live.ended) * TICK;
  const wait = calm ? 0 : over ? POP_TIME : holed ? CUP_TIME : UNHOLED_WAIT;
  const cardUp = holeDone && since >= wait;
  const words = holeDone ? scoreWords(hits, hole.par, holed) : null;
  const ace = holed && hits === 1;
  const canHit = playing !== null && live.outcome !== "rolling" && !holeDone && !results;

  const stopAiming = () => {
    setAim(null);
    setAiming(false);
  };

  const strike = (by: Aim) => {
    if (!playing || !canHit) return;
    const shot: Shot = [by.dx, by.dz, by.power, playing.live.tick];
    const shots = withShot(playing.shots, playing.hole, shot);
    stopAiming();
    setPlaying({ ...playing, shots, live: hit(playing.live, shot) });
    if (!playing.practice) void keepShots(playing.course.id, playing.owner, shots);
  };

  const open = (on: Hole, { ball }: Live) => openAt({ hole: on, ball: [ball.x, ball.y, ball.z] });

  const beginDaily = () => {
    stopAiming();
    const practice = scored !== null;
    const start = liveAt(daily.holes[0], practice ? null : kept.play);
    open(daily.holes[0], start);
    setPlaying({ course: daily, shots: practice ? [] : (saved?.shots ?? []), hole: 0, live: start, practice, before: null, owner });
  };

  const beginLong = ({ course: chosen, saved: before, kept: carried, best }: LongCourse, again: boolean) => {
    stopAiming();
    if (again) void startAgain(chosen.id, owner);
    const from = again ? 0 : carried.hole;
    const start = liveAt(chosen.holes[from], again ? null : carried.play);
    open(chosen.holes[from], start);
    setPlaying({ course: chosen, shots: again ? [] : (before?.shots ?? []), hole: from, live: start, practice: false, before: best, owner });
  };

  const nextHole = () => {
    if (!playing) return;
    const next = playing.hole + 1;
    const ahead = course.holes.at(next);
    if (!ahead) {
      openAt(null);
      return setPlaying(null);
    }
    const start = liveAt(ahead, null);
    open(ahead, start);
    setPlaying({ ...playing, hole: next, live: start });
  };

  const zooms = playing !== null && !results;
  const { cam, touch, buttons, keys, follow, settle, openAt } = useGolfView({
    hole,
    ball: [live.ball.x, live.ball.y, live.ball.z],
    size,
    top,
    bottom,
    on: zooms,
    aiming: aiming && canHit,
    onPull: (dx, dy) => {
      const next = canHit ? pulled(dx, dy) : null;
      if (clicked(aim?.power ?? null, next?.power ?? null)) hapticSelect();
      setAim(next);
    },
    onLetGo: (dx, dy) => {
      const by = canHit ? pulled(dx, dy) : null;
      setAim(null);
      if (by) strike(by);
    },
    onCancel: () => setAim(null),
  });

  const pull = fullPull(size.width, size.height);
  const pulled = (dx: number, dy: number): Aim | null => {
    if (!cam || Math.hypot(dx, dy) < CANCEL_PULL) return null;
    const at = cam.project([live.ball.x, 0, live.ball.z]);
    const to = cam.ground(at.x + dx, at.y + dy);
    return to && aimFrom(live.ball, to, shareOf(Math.hypot(dx, dy), pull));
  };

  useEffect(() => openGolfSounds(), []);
  const heard = useRef<readonly GolfEvent[]>([]);
  useEffect(() => {
    for (const event of live.events) {
      if (heard.current.includes(event)) continue;
      playGolfEvent(event);
      bump(event);
    }
    heard.current = live.events;
  }, [live.events]);
  useEffect(() => {
    if (ace) playGolfSound("ace");
  }, [ace]);
  useEffect(() => {
    if (over && cardUp) playGolfSound("round");
  }, [over, cardUp]);

  useGameLoop(playing !== null && !results && (!holeDone || since < POP_TIME + PARTY_TIME), (dt) => {
    settle();
    setPlaying((now) => now && { ...now, live: passTime(now.course.holes[now.hole], now.live, dt) });
    if (live.outcome !== null && since < SETTLE) follow(dt);
  });

  useWebKeys(
    (key, down, event) => {
      if (!down) return;
      const turns: Record<string, readonly [number, number]> = { ArrowLeft: [-3, 0], ArrowRight: [3, 0], ArrowUp: [0, 4], ArrowDown: [0, -4] };
      const turn = turns[key];
      if (turn && canHit) {
        event.preventDefault();
        setAiming(true);
        const fine = event.shiftKey ? 1 : 0;
        setAim(turnedAim(aim ?? FIRST_AIM, fine ? Math.sign(turn[0]) * 0.5 : turn[0], fine ? Math.sign(turn[1]) : turn[1]));
      } else if (keys(key)) {
        event.preventDefault();
      } else if (key === "Escape" && aiming) {
        event.preventDefault();
        stopAiming();
      } else if (key === " " && !event.repeat) {
        event.preventDefault();
        if (canHit && aim) strike(aim);
        else if (canHit) {
          setAiming(true);
          setAim(FIRST_AIM);
        }
        else if (cardUp && !over) nextHole();
      }
    },
    undefined,
    playing !== null && !results
  );

  const taken = playing ? playing.shots.map((played) => played.length) : [];
  const total = taken.reduce((sum, n) => sum + n, 0);
  const waiting = !loaded || player === "waiting";
  const carrying = !kept.finished && (saved?.shots.length ?? 0) > 0;
  const dailyPlace = myDaily?.rank ? `${ordinal(myDaily.rank)} today` : null;
  const before = playing?.before ?? null;
  const beaten = !long || before === null || total < before;
  const finishLine = playing?.practice
    ? "Practice"
    : !beaten
      ? `Best: ${hitsLabel(before)}`
      : player === null
        ? long
          ? "Sign in to post your score"
          : "Sign in today to post your score"
        : offline
          ? "Saved. Posts when you're online."
          : (long ? long.refused : saved?.refused)
            ? "This score couldn't be posted"
            : ((long ? long.place : dailyPlace) ?? "Posting");
  const dailyLine = scored === null ? "First round counts" : [hitsLabel(scored), dailyPlace].filter(Boolean).join(", ");
  const showResults = () => setResults(long === nine ? "nine" : long === eighteen ? "eighteen" : "daily");

  return (
    <View
      style={[styles.screen, { backgroundColor: scene.lawn }]}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setSize((now) => (now.width === width && now.height === height ? now : { width, height }));
      }}
      testID="golf-game"
    >
      <FocusedStatusBar style="dark" />
      {cam ? <GolfCanvas cam={cam} hole={hole} scene={scene} live={live} aim={canHit ? aim : null} calm={calm} /> : null}
      <View style={[StyleSheet.absoluteFill, styles.touch, webStyle(Platform.OS === "web" ? { cursor: aiming ? "crosshair" : "grab" } : {})]} {...touch} testID="golf-touch" />
      <View style={[styles.bar, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
        <GolfButton icon="chevron-back" label="Back to the games" onPress={onExit} testID="golf-back" />
        <View style={styles.titles} pointerEvents="none">
          <Text style={styles.title} numberOfLines={1} testID="golf-title">
            {playing ? hole.name : "Mini Golf"}
          </Text>
          <Text style={styles.subtitle} testID="golf-hole">
            {playing && long ? `Hole ${index + 1} of ${pars.length}, par ${hole.par}` : `${absenceDayLabel(today)}, par ${hole.par}`}
          </Text>
        </View>
        {playing ? (
          <View style={styles.pill} pointerEvents="none">
            <Text style={styles.pillNumber} testID="golf-hits">
              {hits}
            </Text>
            <Text style={styles.pillLabel}>{hits === 1 ? "hit" : "hits"}</Text>
          </View>
        ) : null}
        <GolfButton icon="trophy" label="Open the golf results" onPress={showResults} testID="golf-open-results" />
      </View>
      {zooms ? buttons : null}
      {canHit ? <GolfAimBar bottom={insets.bottom + 12} aiming={aiming} power={aim?.power ?? null} first={total === 0} onAim={() => setAiming(true)} onCancel={stopAiming} /> : null}
      {!playing ? (
        <Panel testID="golf-start">
          {waiting ? (
            <LoadingState />
          ) : (
            <>
              <Mode title="Today's Hole" body={dailyLine}>
                <View testID="golf-begin-daily">
                  <Btn title={scored !== null ? "Practise" : carrying ? "Continue" : "Tee off"} icon="golf" tint={c.button} onPress={beginDaily} />
                </View>
              </Mode>
              <LongMode title="Nine Holes" name="nine" long={nine} onBegin={(again) => beginLong(nine, again)} />
              <LongMode title="Eighteen Holes" name="eighteen" long={eighteen} onBegin={(again) => beginLong(eighteen, again)} />
            </>
          )}
        </Panel>
      ) : null}
      {ace && !calm && cam ? <GolfPaper age={since - BURST_AFTER} from={cam.project([hole.cup.x, live.ball.y, hole.cup.z])} width={size.width} height={size.height} burst /> : null}
      {over && !calm ? <GolfPaper age={since - POP_TIME} from={{ x: size.width / 2, y: 0 }} width={size.width} height={size.height} burst={false} /> : null}
      {words ? <GolfPop words={words} good={hits < hole.par} age={since - (calm ? 0 : BURST_AFTER / 2)} top={size.height * 0.24} calm={calm} /> : null}
      {cardUp ? (
        <Panel testID={over ? "golf-finished" : "golf-hole-done"} low={over ? undefined : insets.bottom + spacing.lg}>
          <Text style={styles.cardTitle}>{over && long ? hitsLabel(total) : holeWords(hits, holed)}</Text>
          {over ? (
            <>
              <Text style={styles.cardBody}>{toPar(total, course.par)}</Text>
              {long ? <Scorecard hits={taken} pars={pars} /> : null}
              <Text style={styles.cardBody} testID="golf-finish-line">
                {finishLine}
              </Text>
            </>
          ) : null}
          <View style={styles.actions}>
            <View testID="golf-next">
              <Btn title={over ? "Done" : "Next hole"} icon={over ? "checkmark" : "arrow-forward"} tint={c.button} onPress={nextHole} />
            </View>
            {over ? <Btn title="Results" icon="trophy-outline" variant="ghost" onPress={showResults} /> : null}
          </View>
        </Panel>
      ) : null}
      {results ? <GolfResults today={newest} from={results} onClose={() => setResults(null)} /> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: "hidden" },
  touch: webStyle(Platform.OS === "web" ? { touchAction: "none", userSelect: "none" } : {}),
  bar: { position: "absolute", left: 0, right: 0, top: 0, flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md },
  titles: { flexShrink: 1, marginRight: "auto", minHeight: 44, justifyContent: "center", paddingHorizontal: 14, borderRadius: 22, backgroundColor: hud.card },
  title: { fontFamily: fonts.display, fontSize: 17, color: c.ink },
  subtitle: { fontSize: 12, fontWeight: "700", color: c.ink },
  pill: { flexDirection: "row", alignItems: "baseline", gap: 4, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 18, backgroundColor: c.pill },
  pillNumber: { fontFamily: fonts.display, fontSize: 18, color: c.pillText },
  pillLabel: { fontSize: 12, fontWeight: "700", color: c.pillText },
  over: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", padding: spacing.xl },
  card: { width: "100%", maxWidth: 340, maxHeight: "100%", overflow: "hidden", borderRadius: 24, backgroundColor: hud.card },
  cardScroll: { flexGrow: 0 },
  cardInside: { alignItems: "center", gap: spacing.md, padding: spacing.xl },
  cardTitle: { ...typography.title, color: hud.forest, textAlign: "center" },
  mode: { alignSelf: "stretch", gap: spacing.sm, padding: spacing.md, borderRadius: 18, backgroundColor: hud.primarySoft },
  modeTitle: { fontFamily: fonts.display, fontSize: 18, color: hud.forest },
  modeBody: { ...typography.body, color: hud.forest },
  cardBody: { ...typography.body, color: hud.forest, textAlign: "center" },
  actions: { alignSelf: "stretch", gap: spacing.sm },
  holes: { flexDirection: "row", flexWrap: "wrap", rowGap: spacing.sm, alignSelf: "stretch" },
  holeCell: { alignItems: "center", gap: 2, width: "11.1%" },
  holeNumber: { fontSize: 11, fontWeight: "700", color: hud.placeholder },
  holeHits: { fontFamily: fonts.display, fontSize: 17, color: hud.forest },
  holeAhead: { color: hud.placeholder, opacity: 0.6 },
  holeUnder: { color: hud.accent },
});

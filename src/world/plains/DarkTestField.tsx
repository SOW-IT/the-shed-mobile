import { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View, type ImageSourcePropType } from "react-native";
import { useFrameCallback, useSharedValue } from "react-native-reanimated";
import { isJobSkillId } from "@shared/plainsJobs";
import { isUltimateId } from "@shared/plainsUltimates";
import { holdAppChrome } from "@/components/nav/appChrome";
import { Sideways, useSideways } from "@/components/games/Sideways";
import { plains as colours } from "../palette";
import { useBatterySaver, WORLD_SETTINGS } from "../settings";
import { caveFieldOf } from "./caveLight";
import { FIELD_ART } from "./plainsArt";
import { crowdView, duelView, frameSample, miniView, raidView, rotaView, skillView, uiFrame, uiRead, uiSample, ultimateView, UNDER, WARNINGS, warnView, withParty, workSample } from "./crowdBench";
import { useDark } from "./Dark";
import { darkSceneOf, darkTestField, darkTestView, DARK_TEST_MAP } from "./darkTest";
import { newFrames } from "./frames";
import { LoopsHeldAt } from "./Loop";
import { useMapMood } from "./Mood";
import { PLAINS, PLAINS_MAPS } from "../../../shared/plains";
import { MAP_MOODS } from "./mapMoods";
import { MenuPanel } from "./MenuPanel";
import { STAND_IN_LOOK } from "./moveTimeline";
import { FieldStage } from "./PlainsView";
import { SettingsTab } from "./SettingsTab";
import type { FieldView } from "./usePlainsRoom";
import { dropFrame, nextFrame } from "@/lib/nextFrame";

const BENCH_MAPS = PLAINS_MAPS.filter((map) => PLAINS[map].dungeon === undefined);
const GROUND_ART = require("../../../assets/images/plains/dark-ground.jpg") as ImageSourcePropType;

/** The staging app's lighting row, as on a phone that fell behind. */
const LIT_IN_TEST = { asked: false, cut: 1, everCut: true, air: "snow" } as const;
const nothing = () => undefined;
/** Every visit starts its scene at this moment of the view's clock, so a walk is at the same place on its lap each time. */
const SCENE_EPOCH = 10_000_000;
/** How often a warning comes round again when it isn't held. */
const WARN_LAP_MS = 7000;
const NO_BUTTONS = { left: Number.POSITIVE_INFINITY, bottom: 0 };

/** The dark on a map of its own (darkTest.ts), drawn by the game's own field. `unlit` draws the same scene as a map that isn't dark, `hard` the lights without their soft edges, and `lampsOut` with every crystal unlit. */
export const DarkTestField = ({ asked, light, walking, unlit, hard, lampsOut, plain = false, airless = false, watch = false, at, rank = 5, part = 0, show = false, under: underAsked }: { /** The reading in words on the screen, for a phone in the hand. */ show?: boolean; /** The map lit with nothing in its air. */ airless?: boolean; /** Which of a rota's skills, or of the everyday fight's classes. */ part?: number; /** A skill to draw a warning over. */ under?: string; /** A skill scene's rank. */ rank?: number; /** Let a phone that falls behind go without, as the game does. A sample is of the whole light otherwise. */ watch?: boolean; /** Draw a map with a mood as the others are, to compare. */ plain?: boolean; /** Hold a bench scene at this many ms, for two shots of one moment. */ at?: number; asked: string | undefined; light: string | undefined; walking: boolean; unlit: boolean; hard: boolean; lampsOut: boolean }) => {
  const requestedMap = BENCH_MAPS.find((name) => asked === `bench-walk-${name}` || asked === `bench-fight-${name}` || asked === `bench-spells-${name}` || asked === `bench-party-${name}` || asked === `bench-raid-${name}` || asked === `bench-rota-${name}` || asked === `bench-duel-${name}` || asked === `bench-mini-${name}` || (asked?.startsWith("bench-skill-") && asked.endsWith(`-${name}`)) || WARNINGS.some((warning) => asked === `bench-${warning}-${name}`));
  const warning = WARNINGS.find((name) => asked?.startsWith(`bench-${name}-`));
  const under = UNDER.find((name) => name === underAsked);
  const map = requestedMap ?? DARK_TEST_MAP;
  const bench = requestedMap || asked === "bench-walk" || asked === "bench-fight" ? asked : null;
  const [result, setResult] = useState("");
  const asks = asked?.startsWith("bench-skill-") ? asked.split("-")[2] : undefined;
  const skill = isJobSkillId(asks) ? asks : null;
  const ultimate = isUltimateId(asks) ? asks : null;
  const scene = darkSceneOf(asked);
  const sideways = useSideways(true);
  // A new scene at the same dimensions won't send another layout event.
  const [bounds, setBounds] = useState({ width: 0, height: 0 });
  const size = useMemo(() => ({ ...bounds, map }), [bounds, map]);
  const ready = !bench || (size.width > 0 && size.height > 0);
  const [frames] = useState(() => newFrames<FieldView>());
  const calm = useBatterySaver();
  const field = useMemo(() => {
    if (!bench) return unlit ? null : darkTestField(scene, GROUND_ART, lampsOut);
    const cave = caveFieldOf(map, FIELD_ART[map]);
    if (!cave) return null;
    const lit = cave.lamps.map(() => Number.POSITIVE_INFINITY);
    return { ...cave, litUntil: () => lit };
  }, [bench, map, unlit, scene, lampsOut]);
  const art = useMemo(() => {
    const lit = MAP_MOODS[map];
    return lit && airless ? { ...lit, air: undefined } : lit;
  }, [map, airless]);
  const mood = useMapMood(map, frames, calm, watch, art);
  const dark = useDark(field, calm, !calm && !hard, bench && !plain ? mood : null);
  // The UI thread's frames while the sample runs: it can fall behind when JS doesn't, and the other way round.
  const ui = useSharedValue(uiSample());
  // Handed to JS once, whole: JS isn't told of what `modify` does quietly, and would go on reading its first copy.
  const uiGaps = useSharedValue<number[] | null>(null);
  const uiFrames = useFrameCallback(({ timestamp }) => {
    "worklet";
    ui.modify((taken) => {
      "worklet";
      uiFrame(taken, timestamp);
      return taken;
    }, false);
    if (uiGaps.get() === null && ui.get().done) uiGaps.set(ui.get().gaps);
  }, false);
  // Not by `autostart`, which only counts when the page first opens: a link to another scene keeps the page.
  useEffect(() => uiFrames.setActive(bench !== null), [uiFrames, bench]);
  const [drawn, setDrawn] = useState<string | null>(null);
  useEffect(holdAppChrome, []);
  useEffect(() => {
    if (light === "bright" || light === "normal") WORLD_SETTINGS.plainsCaveLight.set(light);
  }, [light]);
  useEffect(() => {
    if (!ready) return;
    let sample = bench ? frameSample() : null;
    // Every phone's JS has it; a browser without it just gives no reading.
    const work = bench && typeof requestIdleCallback === "function" ? workSample((done) => requestIdleCallback(done), () => performance.now()) : null;
    const begin = performance.now();
    let next = 0;
    const start = Date.now();
    const party = bench?.startsWith("bench-party") ?? false;
    const shown = readyId(scene, light, hard);
    let reading: ReturnType<NonNullable<typeof sample>> = null;
    ui.set(uiSample());
    uiGaps.set(null);
    const show = () => {
      if (!bench) return frames.set(darkTestView(scene, SCENE_EPOCH + Date.now() - start, walking));
      const elapsed = performance.now() - begin;
      work?.begin(elapsed);
      if (warning) frames.set(warnView(at ?? elapsed % WARN_LAP_MS, map, warning, under));
      else if (ultimate) frames.set(ultimateView(at ?? elapsed, map, ultimate));
      else if (skill) frames.set(skillView(at ?? elapsed, map, skill, rank));
      else if (bench.startsWith("bench-rota")) frames.set(rotaView(at ?? elapsed, map, part));
      else if (bench.startsWith("bench-duel")) frames.set(duelView(at ?? elapsed, map, part));
      else if (bench.startsWith("bench-mini")) frames.set(miniView(at ?? elapsed, map));
      else if (bench.startsWith("bench-raid")) frames.set(raidView(at ?? elapsed, map));
      else {
        const crowd = crowdView(at ?? elapsed, !bench.startsWith("bench-walk"), map, party || bench.startsWith("bench-spells"));
        frames.set(party ? withParty(crowd) : crowd);
      }
      if (!sample) return;
      reading ??= sample(elapsed);
      const uiReading = reading ? uiRead(uiGaps.get(), elapsed) : undefined;
      if (uiReading === undefined) return;
      setResult(bench + " " + JSON.stringify({ ...reading, ui: uiReading, work: work?.read() ?? null }));
      sample = null;
    };
    let marked = false;
    const tick = () => {
      show();
      if (!marked) {
        marked = true;
        setDrawn(shown);
        if (bench) setResult("");
      }
      next = nextFrame(tick);
    };
    show();
    next = nextFrame(tick);
    return () => dropFrame(next);
  }, [frames, scene, walking, light, hard, bench, ready, map, at, warning, under, skill, ultimate, rank, part, ui, uiGaps]);
  return (
    <>
      <Sideways turned={sideways.turned}>
        <View style={styles.fill} onLayout={(e) => setBounds({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })} testID="plains-dark-test">
          <LoopsHeldAt value={bench && at !== undefined ? SCENE_EPOCH + at : null}>
            <FieldStage frames={frames} covered={false} size={size} bottomClear={0} bagX={0} map={map} look={STAND_IN_LOOK} mark={null} buttons={NO_BUTTONS} calm={calm} dark={dark} mood={bench && !plain ? mood : null} watchPace={watch} />
          </LoopsHeldAt>
          {scene === "settings" ? (
            <MenuPanel tab="settings" onTab={nothing} skillsWaiting={0} questsReady={0} onClose={nothing}>
              <SettingsTab onEditHud={nothing} caves lit={LIT_IN_TEST} />
            </MenuPanel>
          ) : null}
        </View>
      </Sideways>
      {/* Outside the field, which the iOS checks can't see into: the scene asked for has drawn its first frame. */}
      {bench && result.startsWith(bench) ? <View accessible style={styles.ready} testID="plains-bench-result" accessibilityLabel={result} /> : null}
      {show && bench && result.startsWith(bench) ? <Text style={styles.reading}>{result}</Text> : null}
      {drawn && size.width > 0 ? <View accessible style={styles.ready} testID={drawn} /> : null}
    </>
  );
};

const readyId = (scene: string, light: string | undefined, hard: boolean) => ["plains-dark-ready", scene, light, hard ? "hard" : null].filter(Boolean).join("-");

const styles = StyleSheet.create({ fill: { flex: 1, overflow: "hidden", backgroundColor: colours.dark }, ready: { position: "absolute", left: 0, top: 0, width: 2, height: 2 }, reading: { position: "absolute", left: 12, right: 12, bottom: 48, padding: 8, fontSize: 13, color: colours.dark, backgroundColor: colours.starCore } });

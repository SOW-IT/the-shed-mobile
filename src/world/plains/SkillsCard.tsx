import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Platform, Pressable, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from "react-native";
import { api } from "../../../convex/_generated/api";
import { USE_NATIVE_DRIVER } from "@/theme";
import { canRaise, learnedOf, pointsLeft, SKILL_IDS, SKILL_MAX, skillLevel, SKILLS } from "@shared/plainsSkills";
import {
  canRaiseJobSkill,
  canRaiseMastery,
  masteryState,
  masteryTaken,
  classLearnedOf,
  isBlinkSkill,
  isJobSkillId,
  JOB_BASICS,
  JOB_SKILL_MAX,
  JOB_SKILL_TABLE,
  jobOf,
  jobPointsLeft,
  jobPointsToSpend,
  JOBS,
  jobSkillLevel,
  jobSlotsOf,
  opensAtOf,
  skillsOfJob,
  upgradesOf,
  upgradeState,
  type CastSkill,
  type Job,
  type JobSkillId,
  type UpgradeState, type LearnedJobSkills,
} from "@shared/plainsJobs";
import { MASTERIES, masteriesOver, masteryLines, masteryRow, isMasteryId, type MasteryId } from "@shared/plainsMasteries";
import { slotsFor } from "@shared/plainsHud";
import { settledProgress, wallsStopBlinks, type PlainsMap } from "@shared/plains";
import { glass, gold, menu } from "../palette";
import { JobBadge } from "./JobBadge";
import { LoopingPreview } from "./PreviewBox";
import { PopIn } from "./PopIn";
import { PanelFrame, PanelTitle, usePanelSize } from "./MenuPanel";
import { basicStats, statChanges, statsOf, upgradeChanges } from "./skillStats";
import { masteryIcon, SKILL_ICONS } from "./skillIcons";
import { BASIC_TAGLINES, SKILL_TAGLINES } from "./skillTaglines";
import { SkillTile, tileState } from "./SkillTile";
import { ChangeChips, StatChips } from "./StatChips";
import { TapBox } from "./TapBox";
import { keyLabel, SKILL_ACTIONS, type Bindings } from "../keyBindings";
import { useKeyBindings } from "../useKeyBindings";

type Props = { onClose: () => void; onLearned?: () => void };

/**
 * `upgrade` is set on one of a pair: the skill it comes from, where it stands, and the other of the pair. A layer 3
 * (`layer3`) has no other: it grows from one upgrade, and is closed only with it.
 */
type Row = { id: CastSkill; name: string; blurb: string; at: number; max: number; open: boolean; /** A fourth class skill not yet open at the player's level: the level it opens at. */ opensAt?: number; upgrade?: { from: JobSkillId; fromAt: number; state: UpgradeState; other: JobSkillId | undefined; layer3?: true } };

type Mastery = { id: MasteryId; name: string; from: JobSkillId; at: number; state: UpgradeState; open: boolean };

type Pick = CastSkill | MasteryId | "basic";

const slotKey = (slot: number, bindings: Bindings) => (slot < 0 ? null : Platform.OS === "web" ? keyLabel(bindings[SKILL_ACTIONS[slot]]) : `${slot + 1}`);

const PULSE_MS = 120;
const SHORT_MAX = 400;
/** The least height of a wide window whose tree has room for a name under each tile. */
const NAMED_MIN = 560;
/** Wide enough for the panel at its full 720. Narrower, a wider tree squeezed the detail's Cancel and Choose. */
const ROOMY_MIN = 750;

export const SkillsCard = ({ onClose, onLearned }: Props) => (
  <PanelFrame head={<PanelTitle icon="sparkles" title="Skills" />} onClose={onClose} closeLabel="Close skills" testID="plains-skills-card" closeTestID="plains-skills-close">
    <SkillsBody onLearned={onLearned} />
  </PanelFrame>
);

/** `map`: the Plains map you are on, for what a skill can't do there. */
export const SkillsBody = ({ onLearned, map }: { onLearned?: (() => void) | undefined; map?: PlainsMap }) => {
  const mine = useQuery(api.plains.mine, {});
  const bindings = useKeyBindings();
  const learn = useMutation(api.plains.learnSkill);
  const learnJob = useMutation(api.plains.learnJobSkill);
  const sawRanksBack = useMutation(api.plains.sawRanksBack);
  const panel = usePanelSize();
  const wide = panel.wide;
  const short = wide && panel.height < SHORT_MAX;
  // Each tile is named under it where the tree still fits without scrolling: a phone upright, a tablet, a computer.
  // A phone on its side (the iPhone 17 Pro is 402 points tall there) has no room: a tap names it in the detail beside
  // the tree, and holding a tile shows its name over it (19 Dec 2026).
  const named = !wide || panel.height >= NAMED_MIN;
  const tileSize = named ? 54 : 48;
  const [picked, setPicked] = useState<Pick | null>(null);
  // The tile being held for its name: its column and pair are drawn over their neighbours, so the bubble shows whole.
  const [held, setHeld] = useState<CastSkill | MasteryId | null>(null);
  const hold = (id: CastSkill | MasteryId) => (on: boolean) => setHeld((was) => (on ? id : was === id ? null : was));
  /** Which way a name bubble runs: inward from the tree's outer edges. */
  const edgeOf = (n: number, of: number): "start" | "center" | "end" => (n === 0 ? "start" : n === of - 1 ? "end" : "center");
  const [asking, setAsking] = useState<CastSkill | MasteryId | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [pop, setPop] = useState<{ id: CastSkill | MasteryId | null; n: number }>({ id: null, n: 0 });
  const [pillPulse] = useState(() => new Animated.Value(0));
  // The scroll the detail is in. The window keeps its top, so a confirm that opens below the fold is scrolled
  // into view (smoothly, inside the window), and Cancel or a learned point scrolls back to where you were.
  const scroller = useRef<ScrollViewInstance>(null);
  const scrolled = useRef(0);
  const before = useRef(0);
  const reveal = useRef<"confirm" | "back" | "detail" | null>(null);
  const track = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrolled.current = event.nativeEvent.contentOffset.y;
  };
  // On a phone upright the board and the detail share one scroll: a tap on a tile scrolls only as far as it takes to
  // show the whole detail (its spend button last), and not at all when it shows already (Fable on #1019).
  const viewHeight = useRef(0);
  const detailBox = useRef({ y: 0, height: 0 });
  const showDetail = () => {
    if (wide || viewHeight.current === 0) return;
    const bottom = detailBox.current.y + detailBox.current.height;
    if (bottom > scrolled.current + viewHeight.current) scroller.current?.scrollTo({ y: bottom - viewHeight.current, animated: true });
  };
  const [pickedAt, setPickedAt] = useState(0);
  useEffect(() => {
    if (reveal.current !== "detail") return;
    // After the new detail is laid out (`onDetailLayout` catches one that changes size later in the frame).
    const frame = requestAnimationFrame(() => {
      showDetail();
      if (reveal.current === "detail") reveal.current = null;
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- showDetail reads refs only; a tap (pickedAt) is what starts it
  }, [pickedAt]);
  const onDetailLayout = (event: LayoutChangeEvent) => {
    detailBox.current = { y: event.nativeEvent.layout.y, height: event.nativeEvent.layout.height };
    if (reveal.current === "detail") showDetail();
  };
  const settle = () => {
    if (reveal.current === "confirm") scroller.current?.scrollToEnd({ animated: true });
    else if (reveal.current === "back") scroller.current?.scrollTo({ y: before.current, animated: true });
    reveal.current = null;
  };
  const close = () => {
    reveal.current = "back";
    setAsking(null);
  };
  useEffect(() => {
    if (pop.n === 0) return;
    const run = Animated.sequence([
      Animated.timing(pillPulse, { toValue: 1, duration: PULSE_MS, useNativeDriver: USE_NATIVE_DRIVER }),
      Animated.timing(pillPulse, { toValue: 0, duration: PULSE_MS * 2, useNativeDriver: USE_NATIVE_DRIVER }),
    ]);
    run.start();
    return () => run.stop();
  }, [pop.n, pillPulse]);
  const learned = learnedOf(mine?.skills);
  const level = mine ? settledProgress(mine).level : 1;
  const left = pointsLeft(level, learned);
  const job = jobOf(mine?.job);
  const jobLearned = classLearnedOf(mine?.jobSkills, mine?.jobUpgrades, job, mine?.classRanks);
  const savedForJobs = jobPointsLeft(level, jobLearned);
  const ranksBack = mine && "ranksBack" in mine ? mine.ranksBack : undefined;
  const slots: (CastSkill | null)[] = job ? jobSlotsOf(jobLearned) : slotsFor(learned, mine && "hud" in mine ? mine.hud : undefined);
  // A class past Lv. 67 holds more points than it has ranks to buy: the pill counts only what can be spent.
  const unassigned = job ? jobPointsToSpend(level, job, jobLearned) : left;
  const rows: Row[] = job
    ? skillsOfJob(job).map((id) => ({ id, name: JOB_SKILL_TABLE[id].name, blurb: JOB_SKILL_TABLE[id].blurb, at: jobSkillLevel(jobLearned, id), max: JOB_SKILL_MAX, open: mine !== undefined && canRaiseJobSkill(level, job, jobLearned, id), ...(level < opensAtOf(id) ? { opensAt: opensAtOf(id) } : {}) }))
    : SKILL_IDS.map((id) => ({ id, name: SKILLS[id].name, blurb: SKILLS[id].blurb, at: skillLevel(learned, id), max: SKILL_MAX, open: mine !== undefined && canRaise(level, learned, id) }));
  const pairOf = (from: CastSkill): Row[] =>
    job && isJobSkillId(from)
      ? upgradesOf(from).map((id, _, pair) => ({
          id,
          name: JOB_SKILL_TABLE[id].name,
          blurb: JOB_SKILL_TABLE[id].blurb,
          at: jobSkillLevel(jobLearned, id),
          max: JOB_SKILL_MAX,
          open: mine !== undefined && canRaiseJobSkill(level, job, jobLearned, id),
          upgrade: { from, fromAt: jobSkillLevel(jobLearned, from), state: upgradeState(jobLearned, id) ?? "locked", other: pair.find((other) => other !== id) },
        }))
      : [];
  const pairs = rows.map((row) => pairOf(row.id));
  const hasPairs = pairs.some((pair) => pair.length > 0);
  // Each upgrade's layer 3, under it (docs/plains/plans/skills-layer3.md): opened at the upgrade's top rank.
  const thirdOf = (up: Row): Row | null => {
    const id = job && isJobSkillId(up.id) ? upgradesOf(up.id)[0] : undefined;
    if (!job || !id || !isJobSkillId(up.id)) return null;
    const row = JOB_SKILL_TABLE[id];
    return { id, name: row.name, blurb: row.blurb, at: jobSkillLevel(jobLearned, id), max: JOB_SKILL_MAX, open: mine !== undefined && canRaiseJobSkill(level, job, jobLearned, id), upgrade: { from: up.id, fromAt: up.at, state: upgradeState(jobLearned, id) ?? "locked", other: undefined, layer3: true } };
  };
  const thirds = pairs.flat().flatMap((up) => thirdOf(up) ?? []);
  const masteries: Mastery[] = thirds.flatMap((third) =>
    masteriesOver(third.id).map((id) => {
      const { name, from } = MASTERIES[id];
      return { id, name, from, at: jobSkillLevel(jobLearned, id), state: masteryState(jobLearned, id), open: mine !== undefined && canRaiseMastery(level, job, jobLearned, id) };
    }),
  );
  const masteryPairOf = (from: string | undefined) => masteries.filter((mastery) => mastery.from === from);
  const isShownPair = (from: string | undefined) => masteryPairOf(from).some(({ id }) => id === shown);
  // A short landscape phone has no room under the pair for names: the tiles alone, named in the detail beside them.
  // Each upgrade's layer 3 hangs under it, a size smaller, as the third tier of the tree. On a short landscape phone
  // the three tiers fit only a size smaller all through (`tight`): the board doesn't scroll there.
  const tight = short && thirds.length > 0;
  const pairSize = tight ? 32 : short ? 36 : wide ? 40 : 44;
  const skillSize = tight ? 44 : tileSize;
  // On a short phone its tile is small, but what you tap is a full 44 points (`THIRD_BOX`), as the upgrade's above it is.
  const thirdSize = tight ? 30 : wide ? 34 : 38;
  // A short landscape phone has no height for a row of its own for the class and level: the basic attack sits
  // between the class badge and the points, so the three rows of the tree fit without scrolling.
  const compact = job !== undefined && !named && hasPairs;
  const everyRow = [...rows, ...pairs.flat(), ...thirds];
  // A phone held upright has room for three columns of pairs, not four (the Mage's, with Arcane Orb): each pair's two
  // tap boxes side by side, a gap either side. Past that the tree scrolls sideways, its tiles kept whole and apart
  // (CodeRabbit on #1025). Null: it fits.
  const pairBox = Math.max(pairSize + 12, 44);
  const spread = !wide && rows.length > 3 ? rows.length * (2 * pairBox + 12) : null;
  const shown: Pick = picked === "basic" && job ? "basic" : masteries.some(({ id }) => id === picked) && picked ? picked : (everyRow.find((row) => row.id === picked) ?? rows.find((row) => row.open) ?? rows[0]).id;
  const ask = (id: CastSkill | MasteryId) => {
    setProblem(null);
    setPicked(id);
    before.current = scrolled.current;
    reveal.current = "confirm";
    setAsking(id);
  };
  const pick = (id: Pick) => {
    setProblem(null);
    setPicked(id);
    setAsking(null);
    // On a phone upright the tree's three tiers fill the screen: a tap on one brings its detail into view (`showDetail`).
    reveal.current = "detail";
    setPickedAt((n) => n + 1);
  };
  const confirm = () => {
    if (!asking) return;
    const id = asking;
    setBusy(true);
    setProblem(null);
    (isJobSkillId(id) || isMasteryId(id) ? learnJob({ skill: id }) : learn({ skill: id }))
      .then(() => {
        close();
        setPop((was) => ({ id, n: was.n + 1 }));
        onLearned?.();
      })
      .catch((error: unknown) => setProblem(error instanceof ConvexError && typeof error.data === "string" ? error.data : "Couldn't learn that. Try again."))
      .finally(() => setBusy(false));
  };
  // The bar runs between the outer columns' middles, however many skills there are.
  const railEnd = `${50 / rows.length}%` as const;
  const pillScale = pillPulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.16] });
  const pointWord = `${job ? "class " : "skill "}${unassigned === 1 ? "point" : "points"}`;
  const board = (
    <View style={[styles.board, tight ? styles.boardTight : null]} testID="plains-skill-board">
      <View style={styles.boardTop}>
        {job ? <JobBadge job={job} size={22} /> : <Ionicons name="leaf" size={16} color={menu.green} />}
        {compact ? (
          <View style={styles.basicInTop}>
            <BasicNode job={job} selected={shown === "basic"} onPress={() => pick("basic")} />
          </View>
        ) : (
          <>
            <Text style={styles.boardTitle} numberOfLines={1}>{job ? JOBS[job].name : "Beginner"}</Text>
            <Text style={styles.boardLevel}>{`Lv. ${level}`}</Text>
          </>
        )}
        {!job && savedForJobs > 0 ? <Text style={styles.saved} numberOfLines={1} accessibilityLabel={`${savedForJobs} saved for a class`}>{`+${savedForJobs} saved`}</Text> : null}
        <Animated.View style={[styles.points, unassigned > 0 ? styles.pointsOn : null, { transform: [{ scale: pillScale }] }]} testID="plains-skill-points" accessible accessibilityLabel={`${unassigned} ${pointWord} to spend`}>
          <Ionicons name="star" size={12} color={unassigned > 0 ? menu.onGold : menu.muted} />
          <Text style={[styles.pointsBig, unassigned > 0 ? styles.pointsBigOn : null]}>{unassigned}</Text>
        </Animated.View>
      </View>
      {job && ranksBack ? <RanksBack points={ranksBack} onDone={() => void sawRanksBack({}).catch(() => undefined)} /> : null}
      {job && !compact ? <BasicNode job={job} selected={shown === "basic"} onPress={() => pick("basic")} /> : null}
      <Spread width={spread}>
      {job ? (
        <View style={[styles.rail, !named && hasPairs ? styles.railShort : null, tight ? styles.railTight : null]} pointerEvents="none">
          <View style={styles.trunk} />
          <View style={[styles.railBar, { left: railEnd, right: railEnd }, rows.some((row) => row.at > 0) ? styles.lineOn : null]} />
          <View style={styles.stubs}>
            {rows.map((row) => (
              <View key={row.id} style={styles.stubColumn}>
                <View style={[styles.stub, row.at > 0 ? styles.lineOn : null]} />
              </View>
            ))}
          </View>
        </View>
      ) : null}
      <View style={[styles.tiles, job ? null : styles.tilesAlone]}>
        {rows.map((row, n) => {
          const state = tileState(row.at, row.max, row.open);
          const key = slotKey(slots.indexOf(row.id), bindings);
          return (
            <View key={row.id} style={[styles.column, held === row.id ? styles.onTop : null]}>
              <SkillTile
                icon={SKILL_ICONS[row.id]}
                at={row.at}
                max={row.max}
                state={state}
                size={skillSize}
                selected={shown === row.id}
                slotKey={key}
                pop={pop.id === row.id ? pop.n : 0}
                label={`${row.name}, ${row.opensAt ? `opens at Lv. ${row.opensAt}` : `${job ? "rank" : "skill level"} ${row.at} of ${row.max}`}${row.open && row.at < row.max ? ", ready to learn" : ""}${key ? `, on ${key}` : ""}`}
                name={row.name}
                bubble={edgeOf(n, rows.length)}
                onHold={hold(row.id)}
                ready={row.open}
                onPress={() => pick(row.id)}
                testID={`plains-skill-row-${row.id}`}
                levelTestID={`plains-skill-level-${row.id}`}
              />
              {/* Each skill is named under its tile, and learned from the detail: a gold ring marks one a point can go
                  in, where a + button under every tile did (19 Dec 2026). */}
              {named ? <Text style={styles.tileName} numberOfLines={1}>{row.name}</Text> : <View style={styles.unnamed} />}
            </View>
          );
        })}
      </View>
      {hasPairs ? (
        <View style={[styles.pairs, !named ? styles.pairsShort : null, tight ? styles.pairsTight : null]} testID="plains-skill-upgrades">
          {rows.map((row, n) => {
            const pair = pairs[n];
            const holding = pair.some((up) => up.id === held || thirds.some((one) => one.upgrade?.from === up.id && (one.id === held || masteries.some((mastery) => mastery.id === held && mastery.from === one.id))));
            return (
              <View key={row.id} style={[styles.column, holding ? styles.onTop : null]}>
                {pair.length > 0 ? (
                  <>
                    <View style={[styles.fork, tight ? styles.forkTight : null]} pointerEvents="none">
                      <View style={[styles.forkStem, row.at >= row.max ? styles.lineOn : null]} />
                      <View style={[styles.forkBar, row.at >= row.max ? styles.lineOn : null]} />
                    </View>
                    <View style={styles.pair}>
                      {pair.map((up, k) => {
                        const state = up.upgrade?.state ?? "locked";
                        const third = thirds.find((one) => one.upgrade?.from === up.id);
                        // A layer 3 takes its upgrade's slot: the key shows on the upgrade's tile, where the path is.
                        const key = slotKey(Math.max(slots.indexOf(up.id), third ? slots.indexOf(third.id) : -1), bindings);
                        const words = state === "locked" ? "locked" : state === "open" ? (up.open ? "ready to choose" : "needs a class point") : state === "closed" ? "not chosen" : `rank ${up.at} of ${up.max}${up.open && up.at < up.max ? ", ready to learn" : ""}`;
                        return (
                          <View key={up.id} style={[styles.pairItem, held === up.id || (third !== undefined && (held === third.id || masteries.some((mastery) => mastery.id === held && mastery.from === third.id))) ? styles.onTop : null]}>
                            <View style={[styles.forkDrop, state === "taken" ? styles.lineOn : null]} pointerEvents="none" />
                            <SkillTile
                              icon={SKILL_ICONS[up.id]}
                              at={up.at}
                              max={up.max}
                              state={state === "taken" ? tileState(up.at, up.max, up.open) : state === "open" ? "learnable" : state}
                              size={pairSize}
                              selected={shown === up.id}
                              slotKey={key}
                              pop={pop.id === up.id ? pop.n : 0}
                              ranked={state === "taken"}
                              label={`${up.name}, ${words}${key ? `, on ${key}` : ""}`}
                              name={up.name}
                              bubble={edgeOf(n * pair.length + k, rows.length * pair.length)}
                              onHold={hold(up.id)}
                              ready={state === "taken" && up.open}
                              onPress={() => pick(up.id)}
                              testID={`plains-skill-row-${up.id}`}
                              levelTestID={`plains-skill-level-${up.id}`}
                            />
                            {named ? <PairName name={up.name} off={state === "closed"} /> : null}
                            {third ? <ThirdNode row={third} size={thirdSize} tight={tight} named={named} bubble={edgeOf(n * pair.length + k, rows.length * pair.length)} onHold={hold(third.id)} selected={shown === third.id} pop={pop.id === third.id ? pop.n : 0} onPress={() => pick(third.id)} /> : null}
                            {third && isJobSkillId(third.id) ? (
                              <MasteryNode from={third.id} pair={masteryPairOf(third.id)} taken={masteryTaken(jobLearned, third.id)} size={thirdSize} tight={tight} named={named} bubble={edgeOf(n * pair.length + k, rows.length * pair.length)} onHold={hold} selected={isShownPair(third.id)} pop={pop} onPress={pick} />
                            ) : null}
                          </View>
                        );
                      })}
                    </View>
                  </>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}
      </Spread>
    </View>
  );
  const shownMastery = masteries.find(({ id }) => id === shown);
  const shownRow = shown === "basic" ? null : (everyRow.find((row) => row.id === shown) ?? null);
  const inspector = (
    <View style={[styles.inspector, wide ? styles.inspectorWide : null]} onLayout={onDetailLayout} testID="plains-skill-detail">
      {job && shown === "basic" ? (
        <>
          <View style={styles.detailTop}>
            <Text style={styles.detailName}>{JOB_BASICS[job].name}</Text>
            <Text style={styles.detailTag}>Basic</Text>
          </View>
          <Text style={styles.tagline}>{BASIC_TAGLINES[job]}</Text>
          <StatChips stats={basicStats(job)} />
        </>
      ) : shownMastery && job ? (
        <MasteryDetail mastery={shownMastery} pair={masteryPairOf(shownMastery.from)} onPick={pick} job={job} wide={wide} asking={asking === shownMastery.id} busy={busy} problem={problem} onAsk={() => ask(shownMastery.id)} onCancel={close} onConfirm={confirm} />
      ) : shownRow ? (
        <Detail
          map={map}
          row={shownRow}
          learned={jobLearned}
          job={job}
          wide={wide}
          asking={asking === shownRow.id}
          busy={busy}
          problem={problem}
          onAsk={() => ask(shownRow.id)}
          onCancel={close}
          onConfirm={confirm}
        />
      ) : null}
    </View>
  );
  return wide ? (
    <View style={styles.wideBody}>
      <ScrollView style={[styles.wideBoard, named && rows.length > 3 && panel.width >= ROOMY_MIN ? styles.wideBoardFour : null]}>{board}</ScrollView>
      <ScrollView ref={scroller} style={styles.wideDetail} contentContainerStyle={styles.detailScroll} onScroll={track} scrollEventThrottle={32} onContentSizeChange={settle}>
        {inspector}
      </ScrollView>
    </View>
  ) : (
    <ScrollView ref={scroller} contentContainerStyle={styles.body} onScroll={track} scrollEventThrottle={32} onContentSizeChange={settle} onLayout={(event) => (viewHeight.current = event.nativeEvent.layout.height)}>
      {board}
      {inspector}
    </ScrollView>
  );
};

/** Once, after ranks went to 5 (17 Dec 2026): the class points that came back. */
const RanksBack = ({ points, onDone }: { points: number; onDone: () => void }) => (
  <View style={styles.ranksBack} testID="plains-ranks-back">
    <Text style={styles.ranksBackText} accessibilityLabel={`Skills now go to rank 5. Your skills kept their strength, and ${points} class ${points === 1 ? "point" : "points"} came back.`}>{`Ranks go to 5 now. +${points} back.`}</Text>
    <Pressable onPress={onDone} accessibilityRole="button" testID="plains-ranks-back-ok" style={({ pressed }) => [styles.ranksBackOk, pressed && styles.pressed]}>
      <Text style={styles.ranksBackOkText}>Got it</Text>
    </Pressable>
  </View>
);

const BasicNode = ({ job, selected, onPress }: { job: Job; selected: boolean; onPress: () => void }) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="button"
    accessibilityLabel={`${JOB_BASICS[job].name}, basic attack`}
    accessibilityState={{ selected }}
    testID="plains-skill-basic"
    style={({ pressed }) => [styles.basic, selected ? styles.basicOn : null, pressed && styles.pressed]}
  >
    <Ionicons name="flash" size={14} color={gold.light} />
    <Text style={styles.basicText} numberOfLines={1}>{JOB_BASICS[job].name}</Text>
  </Pressable>
);

/** The tree's rows, scrolled sideways together when they are `width` wide (see `spread`); as they are otherwise. */
const Spread = ({ width, children }: { width: number | null; children: ReactNode }) =>
  width === null ? (
    <>{children}</>
  ) : (
    // As wide as the board, not its content: centred in the board at its content's width, it would spill off both edges.
    <ScrollView horizontal showsHorizontalScrollIndicator style={styles.spread} contentContainerStyle={{ width }} testID="plains-skill-tree-scroll">
      <View style={{ width }}>{children}</View>
    </ScrollView>
  );

type DetailProps = { map: PlainsMap | undefined; row: Row; learned: LearnedJobSkills; job: Job | undefined; wide: boolean; asking: boolean; busy: boolean; problem: string | null; onAsk: () => void; onCancel: () => void; onConfirm: () => void };

/**
 * An upgrade's layer 3, the tree's third tier, under it: faded while locked or off your path, bright once the upgrade
 * is at its top rank, as a locked upgrade is under its skill (Daniel, 19 Dec 2026: "show it as a faded skill like layer 2").
 */
const ThirdNode = ({ row, size, tight, named, bubble, onHold, selected, pop, onPress }: { row: Row; size: number; tight: boolean; named: boolean; bubble: "start" | "center" | "end"; onHold: (held: boolean) => void; selected: boolean; pop: number; onPress: () => void }) => {
  const state = row.upgrade?.state ?? "locked";
  const from = row.upgrade ? JOB_SKILL_TABLE[row.upgrade.from].name : "";
  const opens = state === "locked" ? `, max ${from} to open` : "";
  return (
    <>
      {/* The line grows to the tallest name above, so every layer 3 in the row sits level. On a short phone the two tap
          boxes meet, and the line runs through their empty edges: it takes no height and can't be tapped. */}
      <View style={[styles.thirdDrop, tight ? styles.thirdDropTight : null, state === "taken" || state === "open" ? styles.lineOn : null]} pointerEvents="none" />
      <SkillTile
        icon={SKILL_ICONS[row.id]}
        at={row.at}
        max={row.max}
        state={state === "taken" ? tileState(row.at, row.max, row.open) : state === "open" ? "learnable" : state}
        size={size}
        selected={selected}
        slotKey={null}
        pop={pop}
        ranked={state === "taken"}
        minBox={tight ? THIRD_BOX : 0}
        label={`${row.name}, layer 3, ${standing(row)}${opens}`}
        name={row.name}
        bubble={bubble}
        onHold={onHold}
        ready={state === "taken" && row.open}
        onPress={onPress}
        testID={`plains-skill-row-${row.id}`}
        levelTestID={`plains-skill-level-${row.id}`}
      />
      {named ? (
        <View style={styles.thirdName}>
          <PairName name={row.name} off={state === "closed"} />
        </View>
      ) : null}
    </>
  );
};

const masteryStanding = ({ at, state, open }: Mastery) =>
  state === "closed" ? "not on your path" : state === "locked" ? "locked" : at > 0 ? `rank ${at} of ${JOB_SKILL_MAX}` : open ? "ready to learn" : "needs a class point";

type MasteryNodeProps = { from: JobSkillId; pair: Mastery[]; taken: MasteryId | undefined; size: number; tight: boolean; named: boolean; bubble: "start" | "center" | "end"; onHold: (id: MasteryId) => (held: boolean) => void; selected: boolean; pop: { id: CastSkill | MasteryId | null; n: number }; onPress: (id: MasteryId) => void };

const MasteryNode = ({ from, pair, taken, size, tight, named, bubble, onHold, selected, pop, onPress }: MasteryNodeProps) => {
  const mastery = pair.find(({ id }) => id === taken) ?? pair[0];
  const { id, at, state, open } = mastery;
  const reachable = state === "open" || state === "taken";
  const name = taken ? mastery.name : "Pick 1 of 2";
  const words = taken ? `${mastery.name}, mastery` : `${pair.map((one) => one.name).join(" or ")}, mastery`;
  return (
    <>
      <View style={[styles.thirdDrop, tight ? styles.thirdDropTight : null, reachable ? styles.lineOn : null]} pointerEvents="none" />
      <SkillTile
        icon={taken ? masteryIcon(id) : "git-branch"}
        at={at}
        max={JOB_SKILL_MAX}
        state={at > 0 ? tileState(at, JOB_SKILL_MAX, open) : state === "closed" ? "closed" : reachable ? "learnable" : "locked"}
        size={size}
        selected={selected}
        slotKey={null}
        pop={pop.id === id ? pop.n : 0}
        ranked={at > 0}
        minBox={tight ? THIRD_BOX : 0}
        label={`${words}, ${masteryStanding(mastery)}${state === "locked" ? `, max ${JOB_SKILL_TABLE[from].name} to open` : ""}`}
        name={name}
        bubble={bubble}
        onHold={onHold(id)}
        ready={at > 0 && open}
        onPress={() => onPress(id)}
        testID={`plains-skill-row-mastery-${from}`}
        levelTestID={`plains-skill-level-mastery-${from}`}
      />
      {named ? (
        <View style={styles.thirdName}>
          <PairName name={name} off={state === "closed"} />
        </View>
      ) : null}
    </>
  );
};

type MasteryDetailProps = { mastery: Mastery; pair: Mastery[]; onPick: (id: MasteryId) => void; job: Job; wide: boolean; asking: boolean; busy: boolean; problem: string | null; onAsk: () => void; onCancel: () => void; onConfirm: () => void };

const MasteryDetail = ({ mastery, pair, onPick, job, wide, asking, busy, problem, onAsk, onCancel, onConfirm }: MasteryDetailProps) => {
  const { id, name, from, at, state, open } = mastery;
  const skill = JOB_SKILL_TABLE[from].name;
  const verb = at === 0 ? "Learn" : "Raise";
  const most = at >= JOB_SKILL_MAX;
  const tag = state === "closed" ? "Off path" : state === "locked" ? "Locked" : most ? "Max" : `${at} → ${at + 1}`;
  const next = Math.min(JOB_SKILL_MAX, at + 1);
  const other = pair.find((one) => one.state === "taken");
  const note = state === "closed" ? (other ? `You chose ${other.name}. Wilfred can switch it.` : "Other path. Wilfred can switch it.") : state === "locked" ? `Needs ${skill} ${JOB_SKILL_MAX}/${JOB_SKILL_MAX}.` : null;
  return (
    <>
      <View style={styles.choices} accessibilityRole="tablist" testID="plains-mastery-choices">
        {pair.map((one) => (
          <TapBox key={one.id} box={styles.half} look={one.id === id ? styles.choiceOn : styles.choice} dim={one.state === "closed"} accessibilityRole="tab" accessibilityState={{ selected: one.id === id }} accessibilityLabel={`${one.name}, ${masteryStanding(one)}`} onPress={() => onPick(one.id)} testID={`plains-mastery-choice-${one.id}`}>
            <Ionicons name={masteryIcon(one.id)} size={16} color={one.id === id ? menu.onGold : menu.muted} />
            <Text style={one.id === id ? styles.choiceTextOn : styles.choiceText} numberOfLines={2}>{one.name}</Text>
          </TapBox>
        ))}
      </View>
      <View style={styles.detailTop}>
        <Text style={styles.detailName}>{name}</Text>
        <Text style={styles.detailTag} accessibilityLabel={masteryStanding(mastery)} testID="plains-skill-detail-tag">{tag}</Text>
      </View>
      <View style={styles.previewRow}>
        <LoopingPreview job={job} move={from} testID={`plains-skill-preview-${id}`} />
        <View style={styles.previewWords}>
          <Text style={styles.tagline}>{masteryRow(id).blurb}</Text>
          <Text style={styles.note}>{`Makes ${skill} stronger`}</Text>
        </View>
      </View>
      <View testID={`plains-skill-next-${id}`}>
        {masteryLines(id, at, next).map((line) => (
          <Text key={line} style={styles.masteryLine}>{line}</Text>
        ))}
      </View>
      {note ? (
        <Text style={styles.note} testID={state === "closed" ? "plains-skill-closed-note" : "plains-skill-locked-note"}>{note}</Text>
      ) : most ? null : asking ? (
        <PopIn style={[styles.confirm, wide ? styles.bottom : null]} testID="plains-skill-confirm">
          <Text style={styles.confirmText}>{"1 point. Can't undo."}</Text>
          {problem ? <Text style={styles.problem}>{problem}</Text> : null}
          <View style={styles.confirmButtons}>
            <TapBox box={styles.half} look={styles.quiet} accessibilityRole="button" onPress={onCancel} testID="plains-skill-confirm-cancel">
              <Text style={styles.quietText}>Cancel</Text>
            </TapBox>
            <TapBox box={styles.half} look={styles.spend} dim={busy} disabled={busy} accessibilityRole="button" onPress={onConfirm} testID="plains-skill-confirm-yes">
              <Ionicons name="arrow-up-circle" size={16} color={menu.onGold} />
              <Text style={styles.spendText}>{verb}</Text>
            </TapBox>
          </View>
        </PopIn>
      ) : (
        <TapBox box={[styles.spendBox, wide ? styles.bottom : null]} look={open ? styles.spend : styles.spendOff} disabled={!open} accessibilityRole="button" accessibilityLabel={`${verb} ${name}`} onPress={onAsk} testID="plains-skill-spend">
          <Ionicons name={open ? "add-circle" : "star-outline"} size={16} color={open ? menu.onGold : menu.muted} />
          <Text style={open ? styles.spendText : styles.spendOffText}>{open ? verb : "Level up for a point"}</Text>
        </TapBox>
      )}
    </>
  );
};

/** The least tap box of a layer 3 on a short phone, where its tile is drawn small. */
const THIRD_BOX = 44;

/** Where a linked skill stands, in a word or two: "rank 2 of 5", "locked". */
const standing = (row: Row) => {
  const state = row.upgrade?.state;
  // Open, but no class point to spend on it yet: it says so, not "ready" (Fable on #1019).
  return state === "taken" || state === undefined ? `rank ${row.at} of ${row.max}` : state === "open" ? (!row.open ? "needs a class point" : row.upgrade?.layer3 ? "ready to learn" : "ready to choose") : state === "closed" ? (row.upgrade?.layer3 ? "not on your path" : "not chosen") : "locked";
};

const Detail = ({ map, row, learned, job, wide, asking, busy, problem, onAsk, onCancel, onConfirm }: DetailProps) => {
  const { id, name, blurb, at, max, open, upgrade, opensAt } = row;
  // A layer 3 has no pair to choose between: it is learned, as a skill is.
  const choosing = upgrade?.state === "open" && upgrade.layer3 !== true;
  const verb = choosing ? "Choose" : at === 0 ? "Learn" : "Raise";
  const from = upgrade ? JOB_SKILL_TABLE[upgrade.from] : null;
  const other = upgrade?.other ? JOB_SKILL_TABLE[upgrade.other].name : null;
  // A word or two each (19 Dec 2026): what it means in full is in the tile's screen-reader label.
  // Read out in full: "0 → 1" alone is bare numbers to a screen reader (Fable on #1022).
  const said = opensAt ? `Opens at Lv. ${opensAt}` : upgrade?.state === "open" && !open ? "Needs a class point" : upgrade?.state === "locked" ? "Locked" : upgrade?.state === "closed" ? (upgrade.layer3 ? "Not on your path" : "Not chosen") : choosing ? "Ready to choose" : at >= max ? "Max rank" : `Rank ${at} to ${at + 1}`;
  const tag = opensAt ? `Opens at Lv. ${opensAt}` : upgrade?.state === "open" && !open ? "Needs a point" : upgrade?.state === "locked" ? "Locked" : upgrade?.state === "closed" ? "Off path" : choosing ? "Pick one" : at >= max ? "Max" : `${at} → ${at + 1}`;
  const waiting = upgrade !== undefined && upgrade.state !== "taken";
  return (
    <>
      <View style={styles.detailTop}>
        <Text style={styles.detailName}>{name}</Text>
        <Text style={styles.detailTag} accessibilityLabel={said} testID="plains-skill-detail-tag">{tag}</Text>
      </View>
      {upgrade && job && isJobSkillId(id) ? (
        // An upgrade plays what it does, as the Class tab's Moves card does, whether locked, ready or taken.
        <View style={styles.previewRow}>
          <LoopingPreview job={job} move={id} testID={`plains-skill-preview-${id}`} />
          <View style={styles.previewWords}>
            <Text style={styles.tagline} accessibilityHint={blurb}>
              {SKILL_TAGLINES[id]}
            </Text>
          </View>
        </View>
      ) : (
        <Text style={styles.tagline} accessibilityHint={blurb}>
          {SKILL_TAGLINES[id]}
        </Text>
      )}
      {map && isBlinkSkill(id) && wallsStopBlinks(map) ? <Text style={styles.note} testID="plains-skill-walls-note">{"Can't cross walls on this map."}</Text> : null}
      {upgrade && waiting && isJobSkillId(id) ? (
        upgrade.state === "closed" ? <StatChips stats={statsOf(id, 1)} testID={`plains-skill-next-${id}`} /> : <ChangeChips changes={upgradeChanges(upgrade.from, id, max)} testID={`plains-skill-next-${id}`} />
      ) : (
        <ChangeChips changes={statChanges(id, at, max, learned)} testID={`plains-skill-next-${id}`} />
      )}
      {opensAt ? (
        <Text style={styles.note} testID="plains-skill-opens-note">{`Fourth skill, for the fourth button. Opens at Lv. ${opensAt}, with its paths.`}</Text>
      ) : upgrade?.state === "locked" && from ? (
        <Text style={styles.note} testID="plains-skill-locked-note">{`Needs ${from.name} ${max}/${max}. Shown: its rank 1 beside ${from.name} ${max}/${max}.`}</Text>
      ) : upgrade?.state === "closed" && from ? (
        <Text style={styles.note} testID="plains-skill-closed-note">{upgrade.layer3 ? "Other path. Wilfred can switch it." : `You took ${other ?? "the other"}.`}</Text>
      ) : at >= max ? null : asking ? (
        <PopIn style={[styles.confirm, wide ? styles.bottom : null]} testID="plains-skill-confirm">
          <Text style={styles.confirmText}>
            {choosing && other ? `Closes ${other}. Wilfred can switch it for coins.` : "1 point. Can't undo."}
          </Text>
          {problem ? <Text style={styles.problem}>{problem}</Text> : null}
          <View style={styles.confirmButtons}>
            <TapBox box={styles.half} look={styles.quiet} accessibilityRole="button" onPress={onCancel} testID="plains-skill-confirm-cancel">
              <Text style={styles.quietText}>Cancel</Text>
            </TapBox>
            <TapBox box={styles.half} look={styles.spend} dim={busy} disabled={busy} accessibilityRole="button" onPress={onConfirm} testID="plains-skill-confirm-yes">
              <Ionicons name={choosing ? "git-branch" : "arrow-up-circle"} size={16} color={menu.onGold} />
              <Text style={styles.spendText}>{verb}</Text>
            </TapBox>
          </View>
        </PopIn>
      ) : (
        <TapBox box={[styles.spendBox, wide ? styles.bottom : null]} look={open ? styles.spend : styles.spendOff} disabled={!open} accessibilityRole="button" accessibilityLabel={`${verb} ${name}`} onPress={onAsk} testID="plains-skill-spend">
          <Ionicons name={open ? (choosing ? "git-branch" : "add-circle") : "star-outline"} size={16} color={open ? menu.onGold : menu.muted} />
          <Text style={open ? styles.spendText : styles.spendOffText}>{open ? verb : "Level up for a point"}</Text>
        </TapBox>
      )}
    </>
  );
};

const PAIR_FONT = 10;
const PAIR_FONT_LEAST = 0.7;
const PAIR_NAME_PAD = 3;
/** About how wide a letter of the bold pair name is, as a share of its font size. */
const PAIR_LETTER = 0.62;

/**
 * The pair name's font size on the web, which has no adjustsFontSizeToFit: shrunk, as an iPhone shrinks it, until
 * the line fits its box, or the web cut "Whirlwind" and "Sanctuary" to "Whirlwi…" and "Sanctu…".
 */
const webPairFont = (line: string, room: number) =>
  room > 0 ? Math.max(PAIR_FONT * PAIR_FONT_LEAST, Math.min(PAIR_FONT, room / (line.length * PAIR_LETTER))) : PAIR_FONT;

/**
 * An upgrade's name under its small tile: the first word on one line and the rest on the next, each shrunk to fit.
 * Left to wrap by itself an iPhone broke words in the middle ("Sanctuar / y", "Guardia / n Light").
 */
const PairName = ({ name, off }: { name: string; off: boolean }) => {
  const [first, ...rest] = name.split(" ");
  const lines = rest.length > 0 ? [first, rest.join(" ")] : [first];
  const [room, setRoom] = useState(0);
  return (
    <View
      style={[styles.pairNameBox, off ? styles.pairNameOff : null]}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      onLayout={Platform.OS === "web" ? (event) => setRoom(event.nativeEvent.layout.width - 2 * PAIR_NAME_PAD) : undefined}
    >
      {lines.map((line) => (
        <Text key={line} style={[styles.pairName, { fontSize: webPairFont(line, room) }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={PAIR_FONT_LEAST}>{line}</Text>
      ))}
    </View>
  );
};

// Dark glass (19 Dec 2026): 1-point lines and edges where they were 2, soft cards with no frame, gold to spend.
const styles = StyleSheet.create({
  points: { flexDirection: "row", alignItems: "center", gap: 3, height: 24, marginLeft: "auto", paddingHorizontal: 9, borderRadius: 12, backgroundColor: menu.soft },
  pointsOn: { backgroundColor: gold.light },
  pointsBig: { color: menu.ink, fontSize: 14, fontWeight: "900", fontVariant: ["tabular-nums"] },
  pointsBigOn: { color: menu.onGold },
  body: { gap: 10, padding: 12, paddingTop: 6 },
  wideBody: { flexDirection: "row", gap: 10, flexShrink: 1, flexGrow: 1, padding: 10, paddingTop: 4 },
  wideBoard: { flexGrow: 11, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  // Four skills put eight names side by side: at the usual share "Shadow" and "Assassinate" were cut.
  wideBoardFour: { flexGrow: 18 },
  wideDetail: { flexGrow: 10, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  detailScroll: { flexGrow: 1 },
  board: { alignItems: "center", paddingHorizontal: 10, paddingTop: 10, paddingBottom: 6, borderRadius: 22, backgroundColor: menu.well, borderWidth: 1, borderColor: menu.hairline },
  boardTop: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "stretch" },
  boardTitle: { color: menu.ink, fontSize: 13, fontWeight: "800", flexShrink: 1 },
  boardLevel: { color: menu.muted, fontSize: 12, fontWeight: "700" },
  basicInTop: { flex: 1, alignItems: "center", marginTop: -4 },
  saved: { color: gold.light, fontSize: 11, fontWeight: "800" },
  ranksBack: { alignSelf: "stretch", flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8, paddingVertical: 4, paddingLeft: 12, paddingRight: 4, borderRadius: 16, backgroundColor: menu.raised },
  ranksBackText: { flex: 1, color: menu.ink, fontSize: 12, fontWeight: "700" },
  ranksBackOk: { minHeight: 44, justifyContent: "center", paddingHorizontal: 12, borderRadius: 22 },
  ranksBackOkText: { color: gold.light, fontSize: 12, fontWeight: "900" },
  basic: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 44, marginTop: 4, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1, borderColor: menu.edge, backgroundColor: menu.soft },
  basicOn: { borderColor: gold.light, borderWidth: 1.5 },
  basicText: { color: menu.ink, fontSize: 12, fontWeight: "700" },
  pressed: { opacity: 0.8 },
  rail: { alignSelf: "stretch", height: 20, alignItems: "center" },
  trunk: { width: 1, height: 8, backgroundColor: menu.green },
  railBar: { position: "absolute", top: 8, height: 1, backgroundColor: menu.edge },
  stubs: { position: "absolute", top: 8, left: 0, right: 0, flexDirection: "row" },
  stubColumn: { flex: 1, alignItems: "center" },
  stub: { width: 1, height: 12, backgroundColor: menu.edge },
  lineOn: { backgroundColor: menu.green },
  tiles: { flexDirection: "row", alignSelf: "stretch", justifyContent: "space-around", marginTop: 2 },
  tilesAlone: { marginTop: 10 },
  column: { alignItems: "center", flex: 1, minWidth: 0 },
  spread: { alignSelf: "stretch", flexGrow: 0 },
  pairs: { flexDirection: "row", alignSelf: "stretch", justifyContent: "space-around", marginTop: 2 },
  pairsShort: { marginTop: -2 },
  railShort: { height: 14 },
  railTight: { height: 10 },
  boardTight: { paddingTop: 2, paddingBottom: 4 },
  pairsTight: { marginTop: -4 },
  thirdDropTight: { minHeight: 14, marginTop: -6, marginBottom: -8, zIndex: -1 },
  forkTight: { height: 8 },
  fork: { alignSelf: "stretch", height: 10, alignItems: "center" },
  forkStem: { width: 1, height: 6, backgroundColor: menu.edge },
  forkBar: { position: "absolute", top: 6, left: "25%", right: "25%", height: 1, backgroundColor: menu.edge },
  forkDrop: { width: 1, height: 6, backgroundColor: menu.edge },
  pair: { flexDirection: "row", alignSelf: "stretch", justifyContent: "space-around", marginTop: -4, flexGrow: 1 },
  pairItem: { alignItems: "center", flex: 1, minWidth: 0 },
  thirdDrop: { width: 1, minHeight: 6, flexGrow: 1, backgroundColor: menu.edge },
  thirdName: { alignSelf: "stretch", minHeight: 2 * (PAIR_FONT + 4) + 4 },
  pairName: { color: menu.ink, fontSize: PAIR_FONT, fontWeight: "600", textAlign: "center", alignSelf: "stretch" },
  pairNameBox: { alignSelf: "stretch", marginTop: 4, paddingHorizontal: PAIR_NAME_PAD },
  pairNameOff: { opacity: 0.5 },
  choices: { flexDirection: "row", gap: 8, marginBottom: 8 },
  choice: { alignSelf: "stretch", minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 8, borderRadius: 12, borderWidth: 1, borderColor: menu.muted },
  choiceOn: { alignSelf: "stretch", minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 8, borderRadius: 12, backgroundColor: gold.light },
  choiceText: { color: menu.ink, fontSize: 13, fontWeight: "700", flexShrink: 1 },
  choiceTextOn: { color: menu.onGold, fontSize: 13, fontWeight: "800", flexShrink: 1 },
  masteryLine: { color: menu.ink, fontSize: 13, fontWeight: "700" },
  note: { color: menu.muted, fontSize: 12, fontWeight: "600" },
  unnamed: { height: 4 },
  onTop: { zIndex: 1 },
  tileName: { color: menu.ink, fontSize: 11, fontWeight: "600", maxWidth: "100%", marginTop: -2, marginBottom: 4 },
  inspector: { gap: 10, padding: 14, borderRadius: 22, backgroundColor: menu.soft },
  inspectorWide: { flexGrow: 1 },
  detailTop: { flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", columnGap: 8 },
  detailName: { color: menu.ink, fontSize: 16, fontWeight: "800" },
  detailTag: { color: menu.muted, fontSize: 12, fontWeight: "700" },
  tagline: { color: menu.ink, fontSize: 13 },
  previewRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  previewWords: { flex: 1, gap: 8 },
  spendBox: { alignSelf: "stretch" },
  spend: { alignSelf: "stretch", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 44, paddingHorizontal: 16, borderRadius: 999, backgroundColor: gold.light },
  spendOff: { alignSelf: "stretch", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 44, paddingHorizontal: 16, borderRadius: 999, backgroundColor: menu.soft },
  spendOffText: { color: menu.muted, fontWeight: "700", fontSize: 13 },
  bottom: { marginTop: "auto" },
  half: { flex: 1 },
  spendText: { color: menu.onGold, fontWeight: "900", fontSize: 14 },
  confirm: { gap: 8, padding: 12, borderRadius: 18, backgroundColor: menu.raised },
  confirmText: { color: menu.ink, fontSize: 13, fontWeight: "700" },
  confirmButtons: { flexDirection: "row", gap: 8 },
  quiet: { alignItems: "center", justifyContent: "center", paddingHorizontal: 16, minHeight: 44, borderRadius: 999, borderWidth: 1, borderColor: menu.edge },
  quietText: { color: menu.ink, fontWeight: "700" },
  problem: { color: glass.error, fontSize: 12, fontWeight: "700" },
});

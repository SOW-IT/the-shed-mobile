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
  classLearnedOf,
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
  type UpgradeState,
} from "@shared/plainsJobs";
import { slotsFor } from "@shared/plainsHud";
import { settledProgress } from "@shared/plains";
import { garden, gold, hud, plains as colours } from "../palette";
import { JobBadge } from "./JobBadge";
import { LoopingPreview } from "./PreviewBox";
import { PopIn } from "./PopIn";
import { PanelFrame, PanelTitle, usePanelSize } from "./MenuPanel";
import { basicStats, statChanges, statsOf, upgradeChanges } from "./skillStats";
import { SKILL_ICONS } from "./skillIcons";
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

type Pick = CastSkill | "basic";

const slotKey = (slot: number, bindings: Bindings) => (slot < 0 ? null : Platform.OS === "web" ? keyLabel(bindings[SKILL_ACTIONS[slot]]) : `${slot + 1}`);

const PULSE_MS = 120;
const SHORT_MAX = 400;

export const SkillsCard = ({ onClose, onLearned }: Props) => (
  <PanelFrame head={<PanelTitle icon="sparkles" title="Skills" />} onClose={onClose} closeLabel="Close skills" testID="plains-skills-card" closeTestID="plains-skills-close">
    <SkillsBody onLearned={onLearned} />
  </PanelFrame>
);

export const SkillsBody = ({ onLearned }: { onLearned?: (() => void) | undefined }) => {
  const mine = useQuery(api.plains.mine, {});
  const bindings = useKeyBindings();
  const learn = useMutation(api.plains.learnSkill);
  const learnJob = useMutation(api.plains.learnJobSkill);
  const sawRanksBack = useMutation(api.plains.sawRanksBack);
  const panel = usePanelSize();
  const wide = panel.wide;
  const short = wide && panel.height < SHORT_MAX;
  const tileSize = short ? 54 : 62;
  const [picked, setPicked] = useState<Pick | null>(null);
  const [asking, setAsking] = useState<CastSkill | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [pop, setPop] = useState<{ id: CastSkill | null; n: number }>({ id: null, n: 0 });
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
  const compact = job !== undefined && short && hasPairs;
  const everyRow = [...rows, ...pairs.flat(), ...thirds];
  // A phone held upright has room for three columns of pairs, not four (the Mage's, with Arcane Orb): each pair's two
  // tap boxes side by side, a gap either side. Past that the tree scrolls sideways, its tiles kept whole and apart
  // (CodeRabbit on #1025). Null: it fits.
  const pairBox = Math.max(pairSize + 12, 44);
  const spread = !wide && rows.length > 3 ? rows.length * (2 * pairBox + 12) : null;
  const shown: Pick = picked === "basic" && job ? "basic" : (everyRow.find((row) => row.id === picked) ?? rows.find((row) => row.open) ?? rows[0]).id;
  const ask = (id: CastSkill) => {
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
    (isJobSkillId(id) ? learnJob({ skill: id }) : learn({ skill: id }))
      .then(() => {
        close();
        setPop((was) => ({ id, n: was.n + 1 }));
        onLearned?.();
      })
      .catch((error: unknown) => setProblem(error instanceof ConvexError && typeof error.data === "string" ? error.data : "Couldn't learn that. Try again."))
      .finally(() => setBusy(false));
  };
  const pillScale = pillPulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.16] });
  const pointWord = `${job ? "class " : "skill "}${unassigned === 1 ? "point" : "points"}`;
  const board = (
    <View style={[styles.board, tight ? styles.boardTight : null]} testID="plains-skill-board">
      <View style={styles.boardTop}>
        {job ? <JobBadge job={job} size={22} /> : <Ionicons name="leaf" size={16} color={colours.skillLineOn} />}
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
        {!job && savedForJobs > 0 ? <Text style={styles.saved} numberOfLines={1}>{`+${savedForJobs} saved for a class`}</Text> : null}
        <Animated.View style={[styles.points, unassigned > 0 ? styles.pointsOn : null, { transform: [{ scale: pillScale }] }]} testID="plains-skill-points" accessible accessibilityLabel={`${unassigned} ${pointWord} to spend`}>
          <Ionicons name="star" size={12} color={unassigned > 0 ? colours.skillBadge : hud.cream} />
          <Text style={[styles.pointsBig, unassigned > 0 ? styles.pointsBigOn : null]}>{unassigned}</Text>
          <Text style={[styles.pointsWord, unassigned > 0 ? styles.pointsBigOn : null]}>pts</Text>
        </Animated.View>
      </View>
      {job && ranksBack ? <RanksBack points={ranksBack} onDone={() => void sawRanksBack({}).catch(() => undefined)} /> : null}
      {job && !compact ? <BasicNode job={job} selected={shown === "basic"} onPress={() => pick("basic")} /> : null}
      <Spread width={spread}>
      {job ? (
        <View style={[styles.rail, short && hasPairs ? styles.railShort : null, tight ? styles.railTight : null]} pointerEvents="none">
          <View style={styles.trunk} />
          <View style={[styles.railBar, rows.some((row) => row.at > 0) ? styles.lineOn : null]} />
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
        {rows.map((row) => {
          const state = tileState(row.at, row.max, row.open);
          const key = slotKey(slots.indexOf(row.id), bindings);
          return (
            <View key={row.id} style={styles.column}>
              <SkillTile
                icon={SKILL_ICONS[row.id]}
                at={row.at}
                max={row.max}
                state={state}
                size={skillSize}
                selected={shown === row.id}
                slotKey={key}
                pop={pop.id === row.id ? pop.n : 0}
                label={`${row.name}, ${row.opensAt ? `opens at Lv. ${row.opensAt}` : `${job ? "rank" : "skill level"} ${row.at} of ${row.max}`}${key ? `, on ${key}` : ""}`}
                onPress={() => pick(row.id)}
                testID={`plains-skill-row-${row.id}`}
                levelTestID={`plains-skill-level-${row.id}`}
              />
              <Text style={styles.tileName} numberOfLines={1}>{row.name}</Text>
              {row.at < row.max && row.open ? (
                <TapBox
                  look={[styles.plus, shown === row.id && asking !== row.id ? null : styles.plusQuiet]}
                  accessibilityRole="button"
                  accessibilityLabel={`${row.at === 0 ? "Learn" : "Raise"} ${row.name}`}
                  onPress={() => ask(row.id)}
                  testID={`plains-skill-learn-${row.id}`}
                >
                  <Ionicons name="add" size={20} color={shown === row.id && asking !== row.id ? hud.onAccent : hud.accent} />
                </TapBox>
              ) : row.at < row.max ? (
                <View style={styles.plusSpace} />
              ) : (
                <View style={styles.maxTag}>
                  <Ionicons name="star" size={10} color={colours.skillBadge} />
                  <Text style={styles.maxText}>MAX</Text>
                </View>
              )}
            </View>
          );
        })}
      </View>
      {hasPairs ? (
        <View style={[styles.pairs, short ? styles.pairsShort : null, tight ? styles.pairsTight : null]} testID="plains-skill-upgrades">
          {rows.map((row, n) => {
            const pair = pairs[n];
            return (
              <View key={row.id} style={styles.column}>
                {pair.length > 0 ? (
                  <>
                    <View style={[styles.fork, tight ? styles.forkTight : null]} pointerEvents="none">
                      <View style={[styles.forkStem, row.at >= row.max ? styles.lineOn : null]} />
                      <View style={[styles.forkBar, row.at >= row.max ? styles.lineOn : null]} />
                    </View>
                    <View style={styles.pair}>
                      {pair.map((up) => {
                        const state = up.upgrade?.state ?? "locked";
                        const third = thirds.find((one) => one.upgrade?.from === up.id);
                        // A layer 3 takes its upgrade's slot: the key shows on the upgrade's tile, where the path is.
                        const key = slotKey(Math.max(slots.indexOf(up.id), third ? slots.indexOf(third.id) : -1), bindings);
                        const words = state === "locked" ? "locked" : state === "open" ? (up.open ? "ready to choose" : "needs a class point") : state === "closed" ? "not chosen" : `rank ${up.at} of ${up.max}`;
                        return (
                          <View key={up.id} style={styles.pairItem}>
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
                              onPress={() => pick(up.id)}
                              testID={`plains-skill-row-${up.id}`}
                              levelTestID={`plains-skill-level-${up.id}`}
                            />
                            {short ? null : <PairName name={up.name} off={state === "closed"} />}
                            {state === "open" && !short ? <Text style={styles.choose} testID={`plains-skill-choose-tag-${up.id}`}>Choose</Text> : null}
                            {third ? <ThirdNode row={third} size={thirdSize} tight={tight} short={short} selected={shown === third.id} pop={pop.id === third.id ? pop.n : 0} onPress={() => pick(third.id)} /> : null}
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
  const shownRow = shown === "basic" ? null : (everyRow.find((row) => row.id === shown) ?? null);
  const inspector = (
    <View style={[styles.inspector, wide ? styles.inspectorWide : null]} onLayout={onDetailLayout} testID="plains-skill-detail">
      {job && shown === "basic" ? (
        <>
          <View style={styles.detailTop}>
            <Text style={styles.detailName}>{JOB_BASICS[job].name}</Text>
            <Text style={styles.detailTag}>Basic attack</Text>
          </View>
          <Text style={styles.tagline}>{BASIC_TAGLINES[job]}</Text>
          <StatChips stats={basicStats(job)} />
        </>
      ) : shownRow ? (
        <Detail
          row={shownRow}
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
      <ScrollView style={styles.wideBoard}>{board}</ScrollView>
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
    <Text style={styles.ranksBackText}>{`Skills now go to rank 5. Your skills kept their strength, and ${points} class ${points === 1 ? "point" : "points"} came back for the skills still to come.`}</Text>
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
    <Text style={styles.basicTag}>Basic</Text>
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

type DetailProps = { row: Row; job: Job | undefined; wide: boolean; asking: boolean; busy: boolean; problem: string | null; onAsk: () => void; onCancel: () => void; onConfirm: () => void };

/**
 * An upgrade's layer 3, the tree's third tier, under it: faded while locked or off your path, bright once the upgrade
 * is at its top rank, as a locked upgrade is under its skill (Daniel, 19 Dec 2026: "show it as a faded skill like layer 2").
 */
const ThirdNode = ({ row, size, tight, short, selected, pop, onPress }: { row: Row; size: number; tight: boolean; short: boolean; selected: boolean; pop: number; onPress: () => void }) => {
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
        onPress={onPress}
        testID={`plains-skill-row-${row.id}`}
        levelTestID={`plains-skill-level-${row.id}`}
      />
      {short ? null : (
        <View style={styles.thirdName}>
          <PairName name={row.name} off={state === "closed"} />
        </View>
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

const Detail = ({ row, job, wide, asking, busy, problem, onAsk, onCancel, onConfirm }: DetailProps) => {
  const { id, name, blurb, at, max, open, upgrade, opensAt } = row;
  // A layer 3 has no pair to choose between: it is learned, as a skill is.
  const choosing = upgrade?.state === "open" && upgrade.layer3 !== true;
  const verb = choosing ? "Choose" : at === 0 ? "Learn" : "Raise";
  const from = upgrade ? JOB_SKILL_TABLE[upgrade.from] : null;
  const other = upgrade?.other ? JOB_SKILL_TABLE[upgrade.other].name : null;
  const tag = opensAt ? `Opens at Lv. ${opensAt}` : upgrade?.state === "open" && !open ? "Needs a class point" : upgrade?.state === "locked" ? "Locked" : upgrade?.state === "closed" ? (upgrade.layer3 ? "Not on your path" : "Not chosen") : choosing ? "Ready to choose" : at >= max ? "Max rank" : job ? `Rank ${at} → ${at + 1}` : `Skill level ${at} → ${at + 1}`;
  const waiting = upgrade !== undefined && upgrade.state !== "taken";
  return (
    <>
      <View style={styles.detailTop}>
        <Text style={styles.detailName}>{name}</Text>
        <Text style={styles.detailTag} testID="plains-skill-detail-tag">{tag}</Text>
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
      {upgrade && waiting && isJobSkillId(id) ? (
        upgrade.state === "closed" ? <StatChips stats={statsOf(id, 1)} testID={`plains-skill-next-${id}`} /> : <ChangeChips changes={upgradeChanges(upgrade.from, id, max)} testID={`plains-skill-next-${id}`} />
      ) : (
        <ChangeChips changes={statChanges(id, at, max)} testID={`plains-skill-next-${id}`} />
      )}
      {opensAt ? (
        <Text style={styles.note} testID="plains-skill-opens-note">{`A fourth class skill, for the fourth button. It opens at Lv. ${opensAt}, with the paths under it.`}</Text>
      ) : upgrade?.state === "locked" && from ? (
        <Text style={styles.note} testID="plains-skill-locked-note">{`Unlocks when ${from.name} reaches rank ${max} (you're at ${upgrade.fromAt}). The numbers show its rank 1 beside ${from.name} at rank ${max}.`}</Text>
      ) : upgrade?.state === "closed" && from ? (
        <Text style={styles.note} testID="plains-skill-closed-note">{upgrade.layer3 ? `It grows from ${from.name}, the path you didn't choose. Wilfred can switch your path for coins.` : `You didn't choose this path${other ? `: you took ${other}` : ""}. Only one of the two can be learned.`}</Text>
      ) : at >= max ? null : asking ? (
        <PopIn style={[styles.confirm, wide ? styles.bottom : null]} testID="plains-skill-confirm">
          <Text style={styles.confirmText}>
            {choosing && other ? `Take the ${name} path for 1 class point? ${other} stays locked for good.` : `${verb} ${name} for 1 ${job ? "class" : "skill"} point? You can't take it back.`}
          </Text>
          {problem ? <Text style={styles.problem}>{problem}</Text> : null}
          <View style={styles.confirmButtons}>
            <TapBox box={styles.half} look={styles.quiet} accessibilityRole="button" onPress={onCancel} testID="plains-skill-confirm-cancel">
              <Text style={styles.quietText}>Cancel</Text>
            </TapBox>
            <TapBox box={styles.half} look={styles.spend} dim={busy} disabled={busy} accessibilityRole="button" onPress={onConfirm} testID="plains-skill-confirm-yes">
              <Ionicons name={choosing ? "git-branch" : "arrow-up-circle"} size={16} color={hud.onAccent} />
              <Text style={styles.spendText}>{verb}</Text>
            </TapBox>
          </View>
        </PopIn>
      ) : (
        <TapBox box={[styles.spendBox, wide ? styles.bottom : null]} look={open ? styles.spend : styles.spendOff} disabled={!open} accessibilityRole="button" accessibilityLabel={`${verb} ${name}`} onPress={onAsk} testID="plains-skill-spend">
          <Ionicons name={open ? (choosing ? "git-branch" : "add-circle") : "star-outline"} size={16} color={open ? hud.onAccent : garden.ink} />
          <Text style={open ? styles.spendText : styles.spendOffText}>{open ? `${verb} for 1 point` : "Level up for a point"}</Text>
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

const styles = StyleSheet.create({
  points: { flexDirection: "row", alignItems: "center", gap: 3, height: 24, marginLeft: "auto", paddingHorizontal: 9, borderRadius: 12, backgroundColor: colours.skillLine },
  pointsOn: { backgroundColor: gold.light },
  pointsBig: { color: hud.cream, fontSize: 14, fontWeight: "900", fontVariant: ["tabular-nums"] },
  pointsBigOn: { color: colours.skillBadge },
  pointsWord: { color: hud.cream, fontSize: 10, fontWeight: "800" },
  body: { gap: 10, padding: 12 },
  wideBody: { flexDirection: "row", gap: 10, flexShrink: 1, flexGrow: 1, padding: 10 },
  wideBoard: { flexGrow: 11, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  wideDetail: { flexGrow: 10, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  detailScroll: { flexGrow: 1 },
  board: { alignItems: "center", paddingHorizontal: 10, paddingTop: 10, paddingBottom: 6, borderRadius: 16, backgroundColor: colours.skillBoard, borderWidth: 2, borderColor: colours.skillBoardEdge },
  boardTop: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "stretch" },
  boardTitle: { color: hud.cream, fontSize: 13, fontWeight: "800", flexShrink: 1 },
  boardLevel: { color: colours.skillBadge, fontSize: 11, fontWeight: "900", paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, overflow: "hidden", backgroundColor: colours.skillLineOn },
  basicInTop: { flex: 1, alignItems: "center", marginTop: -4 },
  saved: { color: gold.light, fontSize: 11, fontWeight: "800" },
  ranksBack: { alignSelf: "stretch", flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8, padding: 8, borderRadius: 10, backgroundColor: colours.skillLineOn },
  ranksBackText: { flex: 1, color: hud.cream, fontSize: 12, fontWeight: "700" },
  ranksBackOk: { minHeight: 44, justifyContent: "center", paddingHorizontal: 12, borderRadius: 10, backgroundColor: gold.light },
  ranksBackOkText: { color: colours.skillBadge, fontSize: 12, fontWeight: "900" },
  basic: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 44, marginTop: 4, paddingHorizontal: 14, borderRadius: 22, borderWidth: 2, borderColor: colours.skillLineOn, backgroundColor: colours.skillTile },
  basicOn: { borderColor: hud.cream, borderWidth: 3 },
  basicTag: { color: hud.cream, fontSize: 10, fontWeight: "800", paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, overflow: "hidden", backgroundColor: colours.skillBadge },
  basicText: { color: hud.cream, fontSize: 12, fontWeight: "800" },
  pressed: { opacity: 0.8 },
  rail: { alignSelf: "stretch", height: 20, alignItems: "center" },
  trunk: { width: 2, height: 8, backgroundColor: colours.skillLineOn },
  railBar: { position: "absolute", top: 8, left: "16.67%", right: "16.67%", height: 2, backgroundColor: colours.skillLine },
  stubs: { position: "absolute", top: 8, left: 0, right: 0, flexDirection: "row" },
  stubColumn: { flex: 1, alignItems: "center" },
  stub: { width: 2, height: 12, backgroundColor: colours.skillLine },
  lineOn: { backgroundColor: colours.skillLineOn },
  tiles: { flexDirection: "row", alignSelf: "stretch", justifyContent: "space-around", marginTop: 2 },
  tilesAlone: { marginTop: 10 },
  column: { alignItems: "center", flex: 1, minWidth: 0 },
  spread: { alignSelf: "stretch", flexGrow: 0 },
  pairs: { flexDirection: "row", alignSelf: "stretch", justifyContent: "space-around", marginTop: 2 },
  pairsShort: { marginTop: -6 },
  railShort: { height: 14 },
  railTight: { height: 10 },
  boardTight: { paddingTop: 2, paddingBottom: 4 },
  pairsTight: { marginTop: -8 },
  thirdDropTight: { minHeight: 14, marginTop: -6, marginBottom: -8, zIndex: -1 },
  forkTight: { height: 8 },
  fork: { alignSelf: "stretch", height: 10, alignItems: "center" },
  forkStem: { width: 2, height: 6, backgroundColor: colours.skillLine },
  forkBar: { position: "absolute", top: 6, left: "25%", right: "25%", height: 2, backgroundColor: colours.skillLine },
  forkDrop: { width: 2, height: 6, backgroundColor: colours.skillLine },
  pair: { flexDirection: "row", alignSelf: "stretch", justifyContent: "space-around", marginTop: -4, flexGrow: 1 },
  pairItem: { alignItems: "center", flex: 1, minWidth: 0 },
  thirdDrop: { width: 2, minHeight: 6, flexGrow: 1, backgroundColor: colours.skillLine },
  thirdName: { alignSelf: "stretch", minHeight: 2 * (PAIR_FONT + 4) + 4 },
  pairName: { color: hud.cream, fontSize: PAIR_FONT, fontWeight: "800", textAlign: "center", alignSelf: "stretch" },
  pairNameBox: { alignSelf: "stretch", marginTop: 4, paddingHorizontal: PAIR_NAME_PAD },
  pairNameOff: { opacity: 0.55 },
  choose: { color: colours.skillBadge, fontSize: 9, fontWeight: "900", marginTop: 2, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, overflow: "hidden", backgroundColor: gold.light },
  note: { color: garden.ink, fontSize: 12, fontWeight: "700" },
  tileName: { color: hud.cream, fontSize: 11, fontWeight: "800", maxWidth: "100%", marginTop: -2 },
  plus: { width: 34, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: hud.accent },
  plusQuiet: { backgroundColor: colours.skillTile, borderWidth: 1.5, borderColor: hud.accent },
  plusSpace: { height: 44 },
  maxTag: { flexDirection: "row", alignItems: "center", gap: 3, height: 22, marginVertical: 11, paddingHorizontal: 8, borderRadius: 11, backgroundColor: gold.light },
  maxText: { color: colours.skillBadge, fontSize: 10, fontWeight: "900" },
  inspector: { gap: 8, padding: 12, borderRadius: 16, borderWidth: 1.5, borderColor: hud.primarySoft, backgroundColor: hud.card },
  inspectorWide: { flexGrow: 1 },
  detailTop: { flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", columnGap: 8 },
  detailName: { color: garden.ink, fontSize: 16, fontWeight: "900" },
  detailTag: { color: hud.primary, fontSize: 12, fontWeight: "800", opacity: 0.8 },
  tagline: { color: garden.ink, fontSize: 13 },
  previewRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  previewWords: { flex: 1, gap: 8 },
  spendBox: { alignSelf: "stretch" },
  spend: { alignSelf: "stretch", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 44, paddingHorizontal: 16, borderRadius: 999, backgroundColor: hud.accent },
  spendOff: { alignSelf: "stretch", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 44, paddingHorizontal: 16, borderRadius: 999, backgroundColor: hud.primarySoft },
  spendOffText: { color: garden.ink, fontWeight: "800", fontSize: 13 },
  bottom: { marginTop: "auto" },
  half: { flex: 1 },
  spendText: { color: hud.onAccent, fontWeight: "900", fontSize: 14 },
  confirm: { gap: 6, padding: 10, borderRadius: 12, borderWidth: 2, borderColor: gold.light, backgroundColor: hud.accentSoft },
  confirmText: { color: garden.ink, fontSize: 13, fontWeight: "700" },
  confirmButtons: { flexDirection: "row", gap: 8 },
  quiet: { alignItems: "center", justifyContent: "center", paddingHorizontal: 16, minHeight: 44, borderRadius: 999, borderWidth: 1.5, borderColor: hud.primary },
  quietText: { color: hud.primary, fontWeight: "800" },
  problem: { color: hud.accent, fontSize: 12, fontWeight: "700" },
});

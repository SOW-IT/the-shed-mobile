import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { useEffect, useState, type ReactNode } from "react";
import { Animated, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { api } from "../../../convex/_generated/api";
import { USE_NATIVE_DRIVER } from "@/theme";
import { canRaise, learnedOf, pointsLeft, SKILL_IDS, SKILL_MAX, skillLevel, SKILLS, SLOT_KEYS } from "@shared/plainsSkills";
import {
  canRaiseJobSkill,
  isJobSkillId,
  JOB_BASICS,
  JOB_SKILL_MAX,
  JOB_SKILL_TABLE,
  jobOf,
  jobPointsLeft,
  JOBS,
  jobSkillLevel,
  jobSlotsOf,
  learnedJobSkillsOf,
  skillsOfJob,
  type CastSkill,
  type Job,
} from "@shared/plainsJobs";
import { slotsFor } from "@shared/plainsHud";
import { settledProgress } from "@shared/plains";
import { garden, gold, hud, plains as colours } from "../palette";
import { JobBadge } from "./JobBadge";
import { basicStats, statChanges } from "./skillStats";
import { SKILL_ICONS } from "./skillIcons";
import { BASIC_TAGLINES, SKILL_TAGLINES } from "./skillTaglines";
import { SkillTile, tileState } from "./SkillTile";
import { ChangeChips, StatChips } from "./StatChips";
import { TapBox } from "./TapBox";

type Props = { onClose: () => void; onLearned?: () => void; tabs?: ReactNode };

type Row = { id: CastSkill; name: string; blurb: string; at: number; max: number; open: boolean };

type Pick = CastSkill | "basic";

const slotKey = (slot: number) => (slot < 0 ? null : Platform.OS === "web" ? SLOT_KEYS[slot].toUpperCase() : `${slot + 1}`);

const WIDE_MIN = 600;
const PULSE_MS = 120;
const SHORT_MAX = 400;

export const SkillsCard = ({ onClose, onLearned, tabs }: Props) => {
  const mine = useQuery(api.plains.mine, {});
  const learn = useMutation(api.plains.learnSkill);
  const learnJob = useMutation(api.plains.learnJobSkill);
  const window = useWindowDimensions();
  const wide = window.width > window.height && window.width >= WIDE_MIN;
  const tileSize = wide && window.height < SHORT_MAX ? 54 : 62;
  const [picked, setPicked] = useState<Pick | null>(null);
  const [asking, setAsking] = useState<CastSkill | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [pop, setPop] = useState<{ id: CastSkill | null; n: number }>({ id: null, n: 0 });
  const [pillPulse] = useState(() => new Animated.Value(0));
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
  const jobLearned = learnedJobSkillsOf(mine?.jobSkills, job);
  const savedForJobs = jobPointsLeft(level, jobLearned);
  const slots: (CastSkill | null)[] = job ? jobSlotsOf(jobLearned) : slotsFor(learned, mine && "hud" in mine ? mine.hud : undefined);
  const unassigned = job ? savedForJobs : left;
  const rows: Row[] = job
    ? skillsOfJob(job).map((id) => ({ id, name: JOB_SKILL_TABLE[id].name, blurb: JOB_SKILL_TABLE[id].blurb, at: jobSkillLevel(jobLearned, id), max: JOB_SKILL_MAX, open: mine !== undefined && canRaiseJobSkill(level, job, jobLearned, id) }))
    : SKILL_IDS.map((id) => ({ id, name: SKILLS[id].name, blurb: SKILLS[id].blurb, at: skillLevel(learned, id), max: SKILL_MAX, open: mine !== undefined && canRaise(level, learned, id) }));
  const shown: Pick = picked === "basic" && job ? "basic" : (rows.find((row) => row.id === picked) ?? rows.find((row) => row.open) ?? rows[0]).id;
  const ask = (id: CastSkill) => {
    setProblem(null);
    setPicked(id);
    setAsking(id);
  };
  const pick = (id: Pick) => {
    setProblem(null);
    setPicked(id);
    setAsking(null);
  };
  const confirm = () => {
    if (!asking) return;
    const id = asking;
    setBusy(true);
    setProblem(null);
    (isJobSkillId(id) ? learnJob({ skill: id }) : learn({ skill: id }))
      .then(() => {
        setAsking(null);
        setPop((was) => ({ id, n: was.n + 1 }));
        onLearned?.();
      })
      .catch((error: unknown) => setProblem(error instanceof ConvexError && typeof error.data === "string" ? error.data : "Couldn't learn that. Try again."))
      .finally(() => setBusy(false));
  };
  const pillScale = pillPulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.16] });
  const pointWord = `${job ? "class " : "skill "}${unassigned === 1 ? "point" : "points"}`;
  const board = (
    <View style={styles.board} testID="plains-skill-board">
      <View style={styles.boardTop}>
        {job ? <JobBadge job={job} size={22} /> : <Ionicons name="leaf" size={16} color={colours.skillLineOn} />}
        <Text style={styles.boardTitle} numberOfLines={1}>{job ? JOBS[job].name : "Beginner"}</Text>
        <Text style={styles.boardLevel}>{`Lv. ${level}`}</Text>
        {!job && savedForJobs > 0 ? <Text style={styles.saved} numberOfLines={1}>{`+${savedForJobs} saved for a class`}</Text> : null}
      </View>
      {job ? <BasicNode job={job} selected={shown === "basic"} onPress={() => pick("basic")} /> : null}
      {job ? (
        <View style={styles.rail} pointerEvents="none">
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
          const key = slotKey(slots.indexOf(row.id));
          return (
            <View key={row.id} style={styles.column}>
              <SkillTile
                icon={SKILL_ICONS[row.id]}
                at={row.at}
                max={row.max}
                state={state}
                size={tileSize}
                selected={shown === row.id}
                slotKey={key}
                pop={pop.id === row.id ? pop.n : 0}
                label={`${row.name}, rank ${row.at} of ${row.max}${key ? `, on ${key}` : ""}`}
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
    </View>
  );
  const shownRow = shown === "basic" ? null : (rows.find((row) => row.id === shown) ?? null);
  const inspector = (
    <View style={[styles.inspector, wide ? styles.inspectorWide : null]} testID="plains-skill-detail">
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
          onCancel={() => setAsking(null)}
          onConfirm={confirm}
        />
      ) : null}
    </View>
  );
  return (
    <View style={styles.scrim} testID="plains-skills-card">
      <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close skills" onPress={onClose} />
      <View style={[styles.card, wide ? styles.cardWide : null]} accessibilityViewIsModal>
        <View style={styles.header}>
          {tabs ?? (
            <>
              <View style={styles.icon}>
                <Ionicons name="sparkles" size={18} color={hud.onAccent} />
              </View>
              <Text style={styles.title} accessibilityRole="header">
                Skills
              </Text>
            </>
          )}
          <View style={styles.grow} />
          <Animated.View style={[styles.points, unassigned > 0 ? styles.pointsOn : null, { transform: [{ scale: pillScale }] }]} testID="plains-skill-points" accessible accessibilityLabel={`${unassigned} ${pointWord} to spend`}>
            <Ionicons name="star" size={13} color={unassigned > 0 ? colours.skillBadge : garden.ink} />
            <Text style={styles.pointsBig}>{unassigned}</Text>
            <Text style={styles.pointsWord}>{wide || !tabs ? pointWord : "pts"}</Text>
          </Animated.View>
          <TapBox box={styles.closeBox} look={styles.close} accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} testID="plains-skills-close">
            <Ionicons name="close" size={20} color={garden.ink} />
          </TapBox>
        </View>
        {wide ? (
          <View style={styles.wideBody}>
            <View style={styles.wideBoard}>{board}</View>
            <ScrollView style={styles.wideDetail} contentContainerStyle={styles.detailScroll}>
              {inspector}
            </ScrollView>
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.body}>
            {board}
            {inspector}
          </ScrollView>
        )}
      </View>
    </View>
  );
};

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

type DetailProps = { row: Row; job: Job | undefined; wide: boolean; asking: boolean; busy: boolean; problem: string | null; onAsk: () => void; onCancel: () => void; onConfirm: () => void };

const Detail = ({ row, job, wide, asking, busy, problem, onAsk, onCancel, onConfirm }: DetailProps) => {
  const { id, name, blurb, at, max, open } = row;
  const verb = at === 0 ? "Learn" : "Raise";
  return (
    <>
      <View style={styles.detailTop}>
        <Text style={styles.detailName}>{name}</Text>
        <Text style={styles.detailTag}>{at >= max ? "Max rank" : `Lv. ${at} → ${at + 1}`}</Text>
      </View>
      <Text style={styles.tagline} accessibilityHint={blurb}>
        {SKILL_TAGLINES[id]}
      </Text>
      <ChangeChips changes={statChanges(id, at, max)} testID={`plains-skill-next-${id}`} />
      {at >= max ? null : asking ? (
        <View style={[styles.confirm, wide ? styles.bottom : null]} testID="plains-skill-confirm">
          <Text style={styles.confirmText}>{`${verb} ${name} for 1 ${job ? "class" : "skill"} point? You can't take it back.`}</Text>
          {problem ? <Text style={styles.problem}>{problem}</Text> : null}
          <View style={styles.confirmButtons}>
            <TapBox box={styles.half} look={styles.quiet} accessibilityRole="button" onPress={onCancel} testID="plains-skill-confirm-cancel">
              <Text style={styles.quietText}>Cancel</Text>
            </TapBox>
            <TapBox box={styles.half} look={styles.spend} dim={busy} disabled={busy} accessibilityRole="button" onPress={onConfirm} testID="plains-skill-confirm-yes">
              <Ionicons name="arrow-up-circle" size={16} color={hud.onAccent} />
              <Text style={styles.spendText}>{verb}</Text>
            </TapBox>
          </View>
        </View>
      ) : (
        <TapBox box={[styles.spendBox, wide ? styles.bottom : null]} look={open ? styles.spend : styles.spendOff} disabled={!open} accessibilityRole="button" accessibilityLabel={`${verb} ${name}`} onPress={onAsk} testID="plains-skill-spend">
          <Ionicons name={open ? "add-circle" : "star-outline"} size={16} color={open ? hud.onAccent : garden.ink} />
          <Text style={open ? styles.spendText : styles.spendOffText}>{open ? `${verb} for 1 point` : "Level up for a point"}</Text>
        </TapBox>
      )}
    </>
  );
};

const styles = StyleSheet.create({
  scrim: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: hud.scrim, alignItems: "center", justifyContent: "center", padding: 12 },
  card: { backgroundColor: hud.card, borderRadius: 20, padding: 14, gap: 10, width: "100%", maxWidth: 440, maxHeight: "96%" },
  cardWide: { maxWidth: 720, padding: 12, gap: 8 },
  header: { flexDirection: "row", alignItems: "center", gap: 8 },
  icon: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: hud.accent },
  title: { color: garden.ink, fontSize: 17, fontWeight: "800" },
  grow: { flex: 1 },
  closeBox: { marginRight: -10, marginTop: -8, marginBottom: -8 },
  close: { alignItems: "center", justifyContent: "center" },
  points: { flexDirection: "row", alignItems: "center", gap: 4, height: 30, paddingHorizontal: 10, borderRadius: 15, backgroundColor: hud.primarySoft },
  pointsOn: { backgroundColor: gold.light },
  pointsBig: { color: garden.ink, fontSize: 16, fontWeight: "900", fontVariant: ["tabular-nums"] },
  pointsWord: { color: garden.ink, fontSize: 11, fontWeight: "800" },
  body: { gap: 10 },
  wideBody: { flexDirection: "row", gap: 10, flexShrink: 1 },
  wideBoard: { flexGrow: 11, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  wideDetail: { flexGrow: 10, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  detailScroll: { flexGrow: 1 },
  board: { alignItems: "center", paddingHorizontal: 10, paddingTop: 10, paddingBottom: 6, borderRadius: 16, backgroundColor: colours.skillBoard, borderWidth: 2, borderColor: colours.skillBoardEdge },
  boardTop: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "stretch" },
  boardTitle: { color: hud.cream, fontSize: 13, fontWeight: "800", flexShrink: 1 },
  boardLevel: { color: colours.skillBadge, fontSize: 11, fontWeight: "900", paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, overflow: "hidden", backgroundColor: colours.skillLineOn },
  saved: { marginLeft: "auto", color: gold.light, fontSize: 11, fontWeight: "800" },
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
  tileName: { color: hud.cream, fontSize: 11, fontWeight: "800", maxWidth: "100%", marginTop: -2 },
  plus: { width: 34, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: hud.accent },
  plusQuiet: { backgroundColor: colours.skillTile, borderWidth: 1.5, borderColor: hud.accent },
  plusSpace: { height: 44 },
  maxTag: { flexDirection: "row", alignItems: "center", gap: 3, height: 22, marginVertical: 11, paddingHorizontal: 8, borderRadius: 11, backgroundColor: gold.light },
  maxText: { color: colours.skillBadge, fontSize: 10, fontWeight: "900" },
  inspector: { gap: 8, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: hud.primarySoft },
  inspectorWide: { flexGrow: 1 },
  detailTop: { flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", columnGap: 8 },
  detailName: { color: garden.ink, fontSize: 16, fontWeight: "900" },
  detailTag: { color: hud.primary, fontSize: 12, fontWeight: "800", opacity: 0.8 },
  tagline: { color: garden.ink, fontSize: 13 },
  spendBox: { alignSelf: "stretch" },
  spend: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 44, paddingHorizontal: 16, borderRadius: 999, backgroundColor: hud.accent },
  spendOff: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 44, paddingHorizontal: 16, borderRadius: 999, backgroundColor: hud.primarySoft },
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

import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { useState, type ReactNode } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { api } from "../../../convex/_generated/api";
import { beginnerPoints, canRaise, learnedOf, pointsLeft, SKILL_IDS, SKILL_MAX, skillLevel, skillNumbers, SKILLS, SLOT_KEYS } from "@shared/plainsSkills";
import {
  canRaiseJobSkill,
  isJobSkillId,
  JOB_BASICS,
  JOB_SKILL_MAX,
  JOB_SKILL_TABLE,
  jobOf,
  jobPoints,
  jobPointsLeft,
  JOBS,
  jobSkillLevel,
  jobSkillNumbers,
  jobSlotsOf,
  learnedJobSkillsOf,
  skillsOfJob,
  type CastSkill,
} from "@shared/plainsJobs";
import { slotsFor } from "@shared/plainsHud";
import { settledProgress } from "@shared/plains";
import { garden, hud } from "../palette";
import { TapBox } from "./TapBox";
import { SKILL_ICONS } from "./skillIcons";

type Props = { onClose: () => void; onLearned?: () => void; tabs?: ReactNode };

type Row = { id: CastSkill; name: string; blurb: string; at: number; max: number; open: boolean; numbers: (rank: number) => string };

const slotLabel = (slot: number) => (Platform.OS === "web" ? SLOT_KEYS[slot].toUpperCase() : `Slot ${slot + 1}`);

export const SkillsCard = ({ onClose, onLearned, tabs }: Props) => {
  const mine = useQuery(api.plains.mine, {});
  const learn = useMutation(api.plains.learnSkill);
  const learnJob = useMutation(api.plains.learnJobSkill);
  const [asking, setAsking] = useState<CastSkill | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const learned = learnedOf(mine?.skills);
  const level = mine ? settledProgress(mine).level : 1;
  const left = pointsLeft(level, learned);
  const job = jobOf(mine?.job);
  const jobLearned = learnedJobSkillsOf(mine?.jobSkills, job);
  const savedForJobs = jobPointsLeft(level, jobLearned);
  const slots: (CastSkill | null)[] = job ? jobSlotsOf(jobLearned) : slotsFor(learned, mine && "hud" in mine ? mine.hud : undefined);
  const unassigned = job ? savedForJobs : left;
  const rows: Row[] = job
    ? skillsOfJob(job).map((id) => ({ id, name: JOB_SKILL_TABLE[id].name, blurb: JOB_SKILL_TABLE[id].blurb, at: jobSkillLevel(jobLearned, id), max: JOB_SKILL_MAX, open: mine !== undefined && canRaiseJobSkill(level, job, jobLearned, id), numbers: (rank) => jobSkillNumbers(id, rank) }))
    : SKILL_IDS.map((id) => ({ id, name: SKILLS[id].name, blurb: SKILLS[id].blurb, at: skillLevel(learned, id), max: SKILL_MAX, open: mine !== undefined && canRaise(level, learned, id), numbers: (rank) => skillNumbers(id, rank) }));
  const confirm = () => {
    if (!asking) return;
    setBusy(true);
    setProblem(null);
    (isJobSkillId(asking) ? learnJob({ skill: asking }) : learn({ skill: asking }))
      .then(() => {
        setAsking(null);
        onLearned?.();
      })
      .catch((error: unknown) => setProblem(error instanceof ConvexError && typeof error.data === "string" ? error.data : "Couldn't learn that. Try again."))
      .finally(() => setBusy(false));
  };
  const askedRow = rows.find((row) => row.id === asking) ?? null;
  const askedLevel = askedRow?.at ?? 0;
  return (
    <View style={styles.scrim} testID="plains-skills-card">
      <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close skills" onPress={onClose} />
      <View style={styles.card} accessibilityViewIsModal>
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
          <TapBox box={styles.closeBox} look={styles.close} accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} testID="plains-skills-close">
            <Ionicons name="close" size={20} color={garden.ink} />
          </TapBox>
        </View>
        <View style={styles.points} testID="plains-skill-points">
          <Text style={styles.pointsBig}>{job ? `${unassigned} class ${unassigned === 1 ? "point" : "points"} unassigned` : `${left} unassigned`}</Text>
          {job ? (
            <Text style={styles.text}>
              {`${JOBS[job].name}, Lv. ${level}: ${jobPoints(level)} class points in all, 3 at Lv. 10 and one a level after. Your basic attack is ${JOB_BASICS[job].name}; beginner skills rest while you have a class.`}
            </Text>
          ) : (
            <Text style={styles.text}>
              {savedForJobs > 0 ? `${savedForJobs} ${savedForJobs === 1 ? "point" : "points"} saved for jobs. ` : ""}
              {`Lv. ${level}: ${beginnerPoints(level)} skill ${beginnerPoints(level) === 1 ? "point" : "points"} in all, one a level up to Lv. 10.`}
            </Text>
          )}
        </View>
        <ScrollView contentContainerStyle={styles.body}>
          {rows.map(({ id, name, blurb, at, max, open, numbers }) => {
            const slot = slots.indexOf(id);
            return (
              <View key={id} style={styles.skill} testID={`plains-skill-row-${id}`}>
                <View style={styles.skillTop}>
                  <View style={[styles.skillIcon, at === 0 ? styles.skillIconOff : null]}>
                    <Ionicons name={SKILL_ICONS[id]} size={18} color={hud.onAccent} />
                  </View>
                  <View style={styles.grow}>
                    <Text style={styles.skillName}>{name}</Text>
                    <Text style={styles.level} testID={`plains-skill-level-${id}`}>{`Lv. ${at} / ${max}`}</Text>
                  </View>
                  {slot >= 0 ? (
                    <View style={styles.slot}>
                      <Text style={styles.slotText}>{slotLabel(slot)}</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.text}>{blurb}</Text>
                {at > 0 ? <Text style={styles.text}>{`Now: ${numbers(at)}`}</Text> : null}
                <Text style={[styles.text, styles.next]} testID={`plains-skill-next-${id}`}>
                  {at >= max ? "Top level" : `${at === 0 ? "Lv. 1" : `Lv. ${at + 1}`}: ${numbers(at + 1)}`}
                </Text>
                {at < max ? (
                  <TapBox
                    box={styles.learnBox}
                    look={styles.learn}
                    dim={!open}
                    disabled={!open}
                    accessibilityRole="button"
                    accessibilityLabel={`${at === 0 ? "Learn" : "Raise"} ${name}`}
                    onPress={() => {
                      setProblem(null);
                      setAsking(id);
                    }}
                    testID={`plains-skill-learn-${id}`}
                  >
                    <Text style={styles.learnText}>{at === 0 ? "Learn" : "Raise"}</Text>
                  </TapBox>
                ) : null}
              </View>
            );
          })}
        </ScrollView>
      </View>
      {asking && askedRow ? (
        <View style={styles.scrim} testID="plains-skill-confirm">
          <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Cancel" onPress={() => setAsking(null)} />
          <View style={styles.dialog}>
            <Text style={styles.title}>{askedLevel === 0 ? `Learn ${askedRow.name}?` : `Raise ${askedRow.name} to Lv. ${askedLevel + 1}?`}</Text>
            <Text style={styles.text}>{`Lv. ${askedLevel + 1}: ${askedRow.numbers(askedLevel + 1)}.`}</Text>
            <Text style={styles.text}>{job ? "This spends 1 class point, and you can't take it back." : "This spends 1 skill point, and you can't take it back."}</Text>
            {problem ? <Text style={styles.problem}>{problem}</Text> : null}
            <View style={styles.dialogButtons}>
              <TapBox look={styles.quiet} accessibilityRole="button" onPress={() => setAsking(null)} testID="plains-skill-confirm-cancel">
                <Text style={styles.quietText}>Cancel</Text>
              </TapBox>
              <TapBox look={styles.learn} dim={busy} disabled={busy} accessibilityRole="button" onPress={confirm} testID="plains-skill-confirm-yes">
                <Text style={styles.learnText}>{askedLevel === 0 ? "Learn" : "Raise"}</Text>
              </TapBox>
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  scrim: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: hud.scrim, alignItems: "center", justifyContent: "center", padding: 16 },
  card: { backgroundColor: hud.card, borderRadius: 20, padding: 16, gap: 10, width: "100%", maxWidth: 440, maxHeight: "94%" },
  header: { flexDirection: "row", alignItems: "center", gap: 8 },
  icon: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: hud.accent },
  title: { color: garden.ink, fontSize: 17, fontWeight: "800" },
  grow: { flex: 1 },
  closeBox: { marginRight: -10, marginTop: -8, marginBottom: -8 },
  close: { alignItems: "center", justifyContent: "center" },
  points: { gap: 2, padding: 10, borderRadius: 14, backgroundColor: hud.primarySoft },
  pointsBig: { color: garden.ink, fontSize: 15, fontWeight: "900" },
  body: { gap: 10 },
  skill: { gap: 4, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: hud.primarySoft },
  skillTop: { flexDirection: "row", alignItems: "center", gap: 10 },
  skillIcon: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: hud.primary },
  skillIconOff: { opacity: 0.45 },
  skillName: { color: garden.ink, fontSize: 15, fontWeight: "800" },
  level: { color: garden.ink, fontSize: 12, fontWeight: "700", opacity: 0.75 },
  slot: { minWidth: 26, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: hud.accent, alignItems: "center" },
  slotText: { color: hud.onAccent, fontSize: 11, fontWeight: "900" },
  text: { color: garden.ink, fontSize: 13, flexShrink: 1 },
  next: { fontWeight: "700" },
  learnBox: { alignSelf: "flex-start" },
  learn: { justifyContent: "center", paddingHorizontal: 18, paddingVertical: 8, borderRadius: 999, backgroundColor: hud.accent },
  learnText: { color: hud.onAccent, fontWeight: "800" },
  quiet: { justifyContent: "center", paddingHorizontal: 18, paddingVertical: 8, borderRadius: 999, borderWidth: 1.5, borderColor: hud.primary },
  quietText: { color: hud.primary, fontWeight: "800" },
  dialog: { backgroundColor: hud.card, borderRadius: 20, padding: 20, gap: 8, width: "100%", maxWidth: 360 },
  dialogButtons: { flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 6 },
  problem: { color: hud.accent, fontSize: 12, fontWeight: "700" },
});

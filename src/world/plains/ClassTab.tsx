import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { api } from "../../../convex/_generated/api";
import { GoldCoin } from "@/components/games/GoldCoin";
import { SharpScrollView } from "@/components/ui/SharpScrollView";
import { appVersion } from "@/hooks/useReportAppVersion";
import { classQuestExp } from "@shared/plains";
import { classWeaponOf, GEAR, statOf } from "@shared/plainsGear";
import {
  CLASS_QUEST_COINS,
  classLearnedOf,
  classNpcStatus,
  isLayer3,
  isJobSkillId,
  JOB_SKILL_TABLE,
  JOB_DESCRIPTIONS,
  JOB_MIN_LEVEL,
  JOB_RESET_COINS,
  jobArticle,
  jobOf,
  JOBS,
  pathReset,
  upgradeFrom,
  treeName,
  type TreeId,
} from "@shared/plainsJobs";
import { isMasteryId } from "@shared/plainsMasteries";
import { WILFRED } from "@shared/world";
import { glass, gold, hud, plains as colours } from "../palette";
import { KEEPER_JOB, type Keeper } from "../shopTabs";
import { GearThumb } from "./GearThumb";
import { JobBadge } from "./JobBadge";
import { MovesCard } from "./MovesCard";
import { PopIn } from "./PopIn";
import { classStats, isRanged } from "./skillStats";
import { StatChips } from "./StatChips";
import { TapBox } from "./TapBox";

const failure = (e: unknown) => (e instanceof ConvexError ? String(e.data) : "That didn't go through.");

export const ClassTab = ({
  keeper,
  balance,
  onDone,
}: {
  keeper: Keeper;
  balance: number;
  onDone: (text: string) => void;
}) => {
  const mine = useQuery(api.plains.mine);
  const acceptQuest = useMutation(api.plains.acceptClassQuest);
  const chooseClass = useMutation(api.plains.chooseClass);
  const resetJob = useMutation(api.plains.resetJob);
  const resetPath = useMutation(api.plains.resetPath);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"choose" | "reset" | TreeId | null>(null);

  const npcJob = KEEPER_JOB[keeper];
  const spec = JOBS[npcJob];
  const weapon = classWeaponOf(npcJob);
  const level = mine?.level ?? 1;
  const currentJob = jobOf(mine?.job);
  const quest = mine?.classQuest;
  const status = classNpcStatus({ level, job: currentJob, classQuest: quest }, npcJob);
  const alreadyDone = quest?.doneAt !== undefined;
  const rewardExp = classQuestExp();
  // The paths taken, each upgrade and each layer 3 (docs/plains/plans/skills-layer3.md, Q7): Wilfred switches them for 50 coins a layer.
  const learned = classLearnedOf(mine?.jobSkills, mine?.jobUpgrades, currentJob, mine?.classRanks);
  const paths = learned.flatMap(({ id }) => {
    if (!isMasteryId(id) && (!isJobSkillId(id) || upgradeFrom(id) === undefined)) return [];
    const reset = pathReset(learned, id);
    return reset ? [{ id, ...reset }] : [];
  });
  const switching = confirm !== null && confirm !== "choose" && confirm !== "reset" ? (paths.find((path) => path.id === confirm) ?? null) : null;
  const pathWords = (gone: TreeId[]) => gone.map(treeName).join(", ").replace(/, ([^,]+)$/, " and $1");

  // A second tap before `busy` re-renders would send the mutation again, and its refusal ("You haven't learned Claw
  // Barrage.") would replace the first one's success (Fable on #1013): the ref holds it at once.
  const pending = useRef(false);
  const run = async (work: () => Promise<string>) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      onDone(await work());
    } catch (e) {
      setError(failure(e));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  return (
    <>
      <SharpScrollView style={styles.scroll} contentContainerStyle={styles.body}>
        <View style={styles.card} testID={`class-tab-${npcJob}`} accessible accessibilityLabel={`${spec.name}. ${JOB_DESCRIPTIONS[npcJob]}`}>
          <View style={styles.headingRow}>
            <JobBadge job={npcJob} size={28} />
            <View style={styles.grow}>
              <Text style={styles.className}>{spec.name}</Text>
              <Text style={styles.detail}>{`Weapon: ${GEAR[weapon].name}`}</Text>
            </View>
          </View>
          <View style={styles.statRow}>
            <Text style={styles.role}>{isRanged(npcJob) ? "Ranged" : "Melee"}</Text>
            <StatChips stats={classStats(npcJob)} tone="dark" testID={`class-stats-${npcJob}`} />
          </View>
        </View>

        <MovesCard key={npcJob} job={npcJob} />

        {status === "too-low" ? (
          <View style={styles.card} testID="class-too-low">
            <Text style={styles.questTitle}>{`Come back at Lv. ${JOB_MIN_LEVEL}`}</Text>
            <Text style={styles.detail}>{`You are currently Lv. ${level}. Reach Lv. ${JOB_MIN_LEVEL} to start the class quest.`}</Text>
          </View>
        ) : status === "offer" ? (
          <View style={styles.card} testID="class-offer">
            <Text style={styles.questTitle}>Beat the Giant Snail</Text>
            <Text style={styles.desc}>Defeat the Giant Snail in The Plains 3, then return here to choose this class.</Text>
            <View style={styles.rewardRow}>
              <Text style={styles.rewardText}>{`+${rewardExp} EXP`}</Text>
              <View style={styles.price}>
                <GoldCoin size={14} />
                <Text style={styles.priceText}>{CLASS_QUEST_COINS}</Text>
              </View>
              <View style={styles.weaponPreview}>
                <GearThumb item={weapon} size={24} />
                <Text style={styles.detail}>{`${GEAR[weapon].name} (${statOf(weapon)})`}</Text>
              </View>
            </View>
            <TapBox
              onPress={() => void run(async () => (await acceptQuest({ job: npcJob }), "Quest accepted: Beat the Giant Snail."))}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel="Accept Beat the Giant Snail quest"
              testID="class-accept"
              look={styles.primary}
              dim={busy}
            >
              <Text style={styles.primaryText}>Accept</Text>
            </TapBox>
          </View>
        ) : status === "accepted" ? (
          <View style={styles.card} testID="class-accepted">
            <Text style={styles.questTitle}>Beat the Giant Snail</Text>
            <Text style={styles.desc}>Quest in progress. Find and defeat the Giant Snail in The Plains 3, then come back here.</Text>
          </View>
        ) : status === "ready" ? (
          <View style={styles.card} testID="class-ready">
            <Text style={styles.questTitle}>{alreadyDone ? "Choose your class" : "Quest complete"}</Text>
            <Text style={styles.desc}>
              {alreadyDone
                ? `You have already completed the class quest. Ready to become ${jobArticle(npcJob)}.`
                : `You beat the Giant Snail! Claim your reward and become ${jobArticle(npcJob)}.`}
            </Text>
            {alreadyDone ? null : (
              <View style={styles.rewardRow}>
                <Text style={styles.rewardText}>{`+${rewardExp} EXP`}</Text>
                <View style={styles.price}>
                  <GoldCoin size={14} />
                  <Text style={styles.priceText}>{CLASS_QUEST_COINS}</Text>
                </View>
                <View style={styles.weaponPreview}>
                  <GearThumb item={weapon} size={24} />
                  <Text style={styles.detail}>{GEAR[weapon].name}</Text>
                </View>
              </View>
            )}
            <TapBox
              onPress={() => setConfirm("choose")}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={`Become ${jobArticle(npcJob)}`}
              testID="class-choose"
              look={styles.primary}
              dim={busy}
            >
              <Text style={styles.primaryText}>{`Become ${jobArticle(npcJob)}`}</Text>
            </TapBox>
          </View>
        ) : currentJob ? (
          <View style={styles.card} testID="class-current">
            <View style={styles.headingRow}>
              <JobBadge job={currentJob} size={24} />
              <View style={styles.grow}>
                <Text style={styles.questTitle}>{`Your class: ${JOBS[currentJob].name}`}</Text>
                <Text style={styles.detail}>{`Weapon: ${GEAR[classWeaponOf(currentJob)].name}`}</Text>
              </View>
            </View>
            {keeper === "wilfred" && paths.length > 0 ? (
              <View style={styles.paths} testID="class-paths">
                <Text style={styles.detail}>Reset a path: its ranks come back as class points. Reset a Layer 2 to choose between its two paths again.</Text>
                {paths.map((path) => (
                  <TapBox
                    key={path.id}
                    onPress={() => setConfirm(path.id)}
                    disabled={busy || balance < path.coins}
                    accessibilityRole="button"
                    accessibilityLabel={`Reset ${pathWords(path.gone)} for ${path.coins} coins`}
                    testID={`class-path-${path.id}`}
                    box={styles.pathBox}
                    look={styles.pathRow}
                    dim={busy || balance < path.coins}
                  >
                    <Text style={styles.pathName}>{`${isMasteryId(path.id) ? "Mastery" : isLayer3(path.id) ? "Layer 3" : "Layer 2"}: ${pathWords(path.gone)}`}</Text>
                    <View style={styles.price}>
                      <GoldCoin size={14} />
                      <Text style={styles.priceText}>{path.coins}</Text>
                    </View>
                  </TapBox>
                ))}
              </View>
            ) : null}
            {keeper === "wilfred" ? (
              <TapBox
                onPress={() => setConfirm("reset")}
                disabled={busy || balance < JOB_RESET_COINS}
                accessibilityRole="button"
                accessibilityLabel={`Reset class for ${JOB_RESET_COINS} coins`}
                testID="class-reset"
                look={styles.soft}
                dim={busy || balance < JOB_RESET_COINS}
              >
                <Text style={styles.softText}>{`Reset class (${JOB_RESET_COINS} coins)`}</Text>
              </TapBox>
            ) : (
              <Text style={styles.detail}>{`Visit ${WILFRED.name} in the Garden to reset your class (${JOB_RESET_COINS} coins).`}</Text>
            )}
          </View>
        ) : null}

        {error ? (
          <Text style={styles.error} testID="class-error">
            {error}
          </Text>
        ) : null}
      </SharpScrollView>

      {confirm === "choose" ? (
        <View style={styles.confirmScrim} testID="class-choose-confirm">
          <PopIn style={styles.confirmCard} accessibilityViewIsModal>
            <JobBadge job={npcJob} size={36} />
            <Text style={styles.confirmTitle} accessibilityRole="header">{`Become ${jobArticle(npcJob)}?`}</Text>
            <Text style={styles.confirmBody}>
              {`This choice is permanent unless you pay ${WILFRED.name} ${JOB_RESET_COINS} coins to reset your class.`}
            </Text>
            <View style={styles.confirmButtons}>
              <TapBox onPress={() => setConfirm(null)} accessibilityRole="button" accessibilityLabel="Cancel" testID="class-confirm-cancel" look={styles.soft}>
                <Text style={styles.softText}>Cancel</Text>
              </TapBox>
              <TapBox
                onPress={() => {
                  setConfirm(null);
                  void run(async () => {
                    const res = await chooseClass({ job: npcJob, appVersion: appVersion() });
                    return res.firstTime ? `You became ${jobArticle(npcJob)}! +${res.coins} coins, +${res.expGained} EXP.` : `You became ${jobArticle(npcJob)}!`;
                  });
                }}
                accessibilityRole="button"
                accessibilityLabel={`Confirm becoming ${jobArticle(npcJob)}`}
                testID="class-confirm-ok"
                look={styles.primarySmall}
              >
                <Text style={styles.primaryText}>Confirm</Text>
              </TapBox>
            </View>
          </PopIn>
        </View>
      ) : confirm === "reset" ? (
        <View style={styles.confirmScrim} testID="class-reset-confirm">
          <PopIn style={styles.confirmCard} accessibilityViewIsModal>
            <Text style={styles.confirmTitle} accessibilityRole="header">Reset your class?</Text>
            <Text style={styles.confirmBody}>
              Your level, EXP and completed class quest stay. Your class skills, upgrades and Ultimate meter start again, and any class gear goes back to your Bag.
            </Text>
            <View style={styles.confirmLine}>
              <Text style={styles.detail}>Price</Text>
              <View style={styles.price}>
                <GoldCoin size={14} />
                <Text style={styles.priceText}>{JOB_RESET_COINS}</Text>
              </View>
            </View>
            <View style={styles.confirmLine}>
              <Text style={styles.detail}>Your coins after</Text>
              <View style={styles.price}>
                <GoldCoin size={14} />
                <Text style={styles.priceText}>{balance - JOB_RESET_COINS}</Text>
              </View>
            </View>
            <View style={styles.confirmButtons}>
              <TapBox onPress={() => setConfirm(null)} accessibilityRole="button" accessibilityLabel="Cancel" testID="class-reset-cancel" look={styles.soft}>
                <Text style={styles.softText}>Cancel</Text>
              </TapBox>
              <TapBox
                onPress={() => {
                  setConfirm(null);
                  void run(async () => (await resetJob({}), "Class reset. Visit any trainer to pick a new class."));
                }}
                accessibilityRole="button"
                accessibilityLabel={`Reset class for ${JOB_RESET_COINS} coins`}
                testID="class-reset-ok"
                look={styles.primarySmall}
              >
                <Text style={styles.primaryText}>Reset</Text>
              </TapBox>
            </View>
          </PopIn>
        </View>
      ) : switching ? (
        <View style={styles.confirmScrim} testID="class-path-confirm">
          <PopIn style={styles.confirmCard} accessibilityViewIsModal>
            <Text style={styles.confirmTitle} accessibilityRole="header">{`Reset ${pathWords(switching.gone)}?`}</Text>
            <Text style={styles.confirmBody}>
              {`${switching.points} class ${switching.points === 1 ? "point comes" : "points come"} back to spend again.${isMasteryId(switching.id) || isLayer3(switching.id) ? "" : ` The other path from ${JOB_SKILL_TABLE[upgradeFrom(switching.id) ?? switching.id].name} opens.`}`}
            </Text>
            <View style={styles.confirmLine}>
              <Text style={styles.detail}>Price</Text>
              <View style={styles.price}>
                <GoldCoin size={14} />
                <Text style={styles.priceText}>{switching.coins}</Text>
              </View>
            </View>
            <View style={styles.confirmLine}>
              <Text style={styles.detail}>Your coins after</Text>
              <View style={styles.price}>
                <GoldCoin size={14} />
                <Text style={styles.priceText}>{balance - switching.coins}</Text>
              </View>
            </View>
            <View style={styles.confirmButtons}>
              <TapBox onPress={() => setConfirm(null)} accessibilityRole="button" accessibilityLabel="Cancel" testID="class-path-cancel" look={styles.soft}>
                <Text style={styles.softText}>Cancel</Text>
              </TapBox>
              <TapBox
                onPress={() => {
                  setConfirm(null);
                  void run(async () => (await resetPath({ skill: switching.id, showsMasteries: true }), `${pathWords(switching.gone)} reset. Spend the points in Skills.`));
                }}
                accessibilityRole="button"
                accessibilityLabel={`Reset ${pathWords(switching.gone)} for ${switching.coins} coins`}
                testID="class-path-ok"
                look={styles.primarySmall}
              >
                <Text style={styles.primaryText}>Reset</Text>
              </TapBox>
            </View>
          </PopIn>
        </View>
      ) : null}
    </>
  );
};

const styles = StyleSheet.create({
  scroll: { flexGrow: 0 },
  body: { gap: 8, paddingHorizontal: 12, paddingBottom: 14 },
  card: { gap: 8, padding: 12, borderRadius: 16, backgroundColor: glass.row },
  headingRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  grow: { flex: 1 },
  statRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  role: { color: glass.text, fontWeight: "800", fontSize: 11, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, overflow: "hidden", backgroundColor: glass.rowPressed },
  className: { color: glass.text, fontWeight: "800", fontSize: 16 },
  questTitle: { color: glass.text, fontWeight: "800", fontSize: 15 },
  desc: { color: glass.text, fontSize: 13, lineHeight: 18 },
  detail: { color: glass.muted, fontWeight: "600", fontSize: 12 },
  rewardRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 },
  rewardText: { color: colours.exp, fontWeight: "800", fontSize: 13 },
  weaponPreview: { flexDirection: "row", alignItems: "center", gap: 4 },
  price: { flexDirection: "row", alignItems: "center", gap: 3 },
  priceText: { color: gold.light, fontWeight: "800", fontSize: 13 },
  primary: { height: 40, paddingHorizontal: 16, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: hud.accent },
  primarySmall: { height: 34, paddingHorizontal: 14, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: hud.accent },
  primaryText: { color: hud.onAccent, fontWeight: "800", fontSize: 14 },
  soft: { height: 34, paddingHorizontal: 14, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: glass.rowPressed },
  softText: { color: glass.text, fontWeight: "800", fontSize: 13 },
  paths: { gap: 6 },
  pathBox: { alignSelf: "stretch" },
  pathRow: { alignSelf: "stretch", minHeight: 36, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, backgroundColor: glass.rowPressed },
  pathName: { flex: 1, color: glass.text, fontWeight: "700", fontSize: 13 },
  error: { color: glass.error, fontSize: 12.5, textAlign: "center" },
  confirmScrim: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", backgroundColor: colours.confirmScrim, borderRadius: 24 },
  confirmCard: { width: 270, alignItems: "center", gap: 10, padding: 16, borderRadius: 20, backgroundColor: glass.panelSolid, borderWidth: 1, borderColor: glass.edge },
  confirmTitle: { color: glass.text, fontWeight: "800", fontSize: 16, textAlign: "center" },
  confirmBody: { color: glass.text, fontSize: 13, textAlign: "center", lineHeight: 18 },
  confirmLine: { flexDirection: "row", alignSelf: "stretch", justifyContent: "space-between", alignItems: "center" },
  confirmButtons: { flexDirection: "row", gap: 10, marginTop: 4 },
});

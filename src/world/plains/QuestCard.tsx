import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery } from "convex/react";
import { useState, type ReactNode } from "react";
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { api } from "../../../convex/_generated/api";
import { GoldCoin } from "@/components/games/GoldCoin";
import { MONSTERS, PLAINS, PLAINS_MAPS, progressTotal, questCount, questExp, questGoal, questOpen, questProgress, questProgressText, questReady, QUESTS, questsOn, questTargets, type Kills, type PlainsMap, type QuestId, type QuestState } from "@shared/plains";
import { garden, gold, hud } from "../palette";
import { MONSTER_ART } from "./plainsArt";
import { TapBox } from "./TapBox";

const WIDE = 640;

const HOW_TO_PLAY: { icon: keyof typeof Ionicons.glyphMap; text: string }[] = [
  { icon: "move", text: Platform.OS === "web" ? "Move with WASD or the arrow keys, or drag anywhere." : "Drag anywhere on the left to move." },
  { icon: "flash", text: Platform.OS === "web" ? "Hold Space or the sword button to swing." : "Hold the sword button to swing." },
  { icon: "locate", text: "Tap a monster to lock on: you face it, and your swings and skills go its way. Tap the grass to let go." },
  { icon: "person", text: "Tap another player to see their level, gear and skills." },
  { icon: "trending-up", text: "Beat monsters for EXP, level up, and pick up what they drop." },
  { icon: "storefront", text: "Sell spoils and buy gear from Wilfred Teh, behind the Notice board." },
  { icon: "flask", text: "HP doesn't come back by itself, even between maps. Tap the potion slot to drink, or rest by the Garden fountain. Choose which potion it drinks in your Bag. Wilfred sells red potions 10 for 1 coin, greater 4 and mega 2." },
  { icon: "exit", text: "Stand on a portal to leave and keep your EXP. Leaving any other way costs 10%." },
  { icon: "alert-circle", text: "Each map has a signpost near where you arrive, with that map's quests. A gold ! means a quest is waiting, grey means in progress, and a bouncing ? means a reward is waiting: claim it at the signpost." },
  { icon: "sparkles", text: Platform.OS === "web" ? "You get a skill point each level. Learn skills on the Skills tab of the Settings button, then use them with Q, E and R." : "You get a skill point each level. Learn skills on the Skills tab of the Settings button, then use them from the rings by the sword button." },
];

type Props = { intro: boolean; maps?: readonly PlainsMap[] | null; unsavedKills?: Kills; acceptIn?: PlainsMap | null; atSignpost?: boolean; onClaim?: (quest: QuestId) => Promise<boolean>; onClose: () => void; tabs?: ReactNode };

export const QuestCard = ({ intro, maps = null, unsavedKills = {}, acceptIn = null, atSignpost = false, onClaim, onClose, tabs }: Props) => {
  const mine = useQuery(api.plains.mine, {});
  const accept = useMutation(api.plains.acceptQuest);
  const [problem, setProblem] = useState<string | null>(null);
  const [claiming, setClaiming] = useState<QuestId | null>(null);
  const { width } = useWindowDimensions();
  const wide = intro && width >= WIDE;
  const take = (quest: QuestId) => {
    setProblem(null);
    accept({ quest }).catch(() => setProblem("Couldn't accept that quest. Try again."));
  };
  const claim = (quest: QuestId) => {
    if (!onClaim || claiming !== null) return;
    setProblem(null);
    setClaiming(quest);
    onClaim(quest)
      .then((ok) => {
        if (ok) onClose();
        else setProblem("Stand by the signpost to claim that quest.");
      })
      .catch(() => setProblem("Couldn't claim that quest. Try again."))
      .finally(() => setClaiming((was) => (was === quest ? null : was)));
  };
  return (
    <View style={styles.scrim} testID="quest-card">
      <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} />
      <View style={[styles.card, wide ? styles.cardWide : null, tabs ? styles.cardTabbed : null]}>
        <View style={styles.header}>
          {tabs ?? (
            <Text style={styles.title} accessibilityRole="header">
              {intro ? "The Plains" : "Quests"}
            </Text>
          )}
          <TapBox box={styles.close} look={styles.closeIcon} accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} testID="quest-card-close">
            <Ionicons name="close" size={20} color={garden.ink} />
          </TapBox>
        </View>
        <ScrollView contentContainerStyle={[styles.body, wide ? styles.bodyWide : null]}>
          {intro ? (
            <View style={[styles.section, wide ? styles.column : null]}>
              <Text style={styles.heading}>How to play</Text>
              {HOW_TO_PLAY.map((line) => (
                <View key={line.text} style={styles.row}>
                  <Ionicons name={line.icon} size={16} color={hud.accent} />
                  <Text style={styles.text}>{line.text}</Text>
                </View>
              ))}
            </View>
          ) : null}
          {maps?.length === 0 ? null : <View style={[styles.section, wide ? styles.column : null]}>
            {intro ? <Text style={styles.heading}>Quests</Text> : null}
            {(maps ?? PLAINS_MAPS).flatMap((map) => {
              const shown = questsOn(map).filter((id) => mine?.quests?.[id] !== undefined || questOpen(id, mine?.quests ?? {}));
              if (shown.length === 0) return [];
              return [
                ...(maps?.length === 1 ? [] : [<Text key={`map-${map}`} style={styles.mapHeading}>{PLAINS[map].title}</Text>]),
                ...shown.map((id) => (
                  <QuestRow
                    key={id}
                    id={id}
                    saved={mine?.quests?.[id]}
                    unsaved={map === acceptIn ? unsavedKills : {}}
                    ready={mine !== undefined}
                    here={map === acceptIn}
                    canClaim={map === acceptIn && atSignpost && onClaim !== undefined}
                    claiming={claiming === id}
                    onAccept={take}
                    onClaim={claim}
                  />
                )),
              ];
            })}
            {problem ? <Text style={styles.problem}>{problem}</Text> : null}
          </View>}
        </ScrollView>
      </View>
    </View>
  );
};

type RowProps = {
  id: QuestId;
  saved: QuestState | undefined;
  unsaved: Kills;
  ready: boolean;
  here: boolean;
  canClaim: boolean;
  claiming: boolean;
  onAccept: (id: QuestId) => void;
  onClaim: (id: QuestId) => void;
};

const QuestRow = ({ id, saved, unsaved, ready, here, canClaim, claiming, onAccept, onClaim }: RowProps) => {
  const quest = QUESTS[id];
  const progress = questProgress(id, saved, unsaved);
  const count = questCount(id);
  const done = saved?.doneAt !== undefined;
  const readyToClaim = questReady(id, saved, unsaved);
  const targets = questTargets(id);
  const hasActions = progress === null || readyToClaim || targets.length > 1;
  return (
    <View style={[styles.quest, readyToClaim ? styles.questReady : done ? styles.questDone : null]} testID={`quest-${id}`}>
      <View style={styles.questTop}>
        <Text style={styles.questTitle} numberOfLines={1}>
          {quest.title}
        </Text>
        <View style={styles.rewards} accessible accessibilityLabel={`${quest.coins} SOW coins and ${questExp(id)} EXP`}>
          <View style={styles.reward}>
            <GoldCoin size={14} />
            <Text style={styles.rewardText}>{quest.coins}</Text>
          </View>
          <View style={[styles.reward, styles.rewardExp]}>
            <Ionicons name="sparkles" size={11} color={gold.light} />
            <Text style={styles.rewardText}>{`${questExp(id)} EXP`}</Text>
          </View>
        </View>
      </View>
      <View style={styles.targets} accessible accessibilityLabel={`${questGoal(id)}. ${done ? "Claimed." : progress === null ? "" : `${questProgressText(id, progress)}.`}`.trim()} testID={progress !== null && !done && !readyToClaim && targets.length > 1 ? `quest-progress-by-${id}` : undefined}>
        {targets.map(([kind, goal]) => {
          const art = MONSTER_ART[kind];
          const got = progress?.[kind] ?? 0;
          return (
            <View key={kind} style={styles.target}>
              <Image source={art.source} style={{ width: 30, height: 30 * art.aspect }} resizeMode="contain" accessibilityLabel={MONSTERS[kind].plural} />
              {progress === null ? (
                <Text style={styles.targetCount}>{`×${goal}`}</Text>
              ) : (
                <>
                  <View style={styles.track}>
                    <View style={[styles.fill, got >= goal ? styles.fillDone : null, { width: `${(100 * got) / goal}%` }]} />
                  </View>
                  <Text style={styles.targetCount} testID={targets.length === 1 ? `quest-progress-${id}` : undefined}>
                    {done ? "Claimed" : `${got} / ${goal}`}
                  </Text>
                </>
              )}
            </View>
          );
        })}
      </View>
      {hasActions ? (
      <View style={styles.actionRow}>
        {progress === null && !here ? (
          <View style={styles.wherePill} testID={`quest-where-${id}`} accessible accessibilityLabel={`Take it from the signpost in ${PLAINS[quest.map].title}.`}>
            <Ionicons name="location" size={12} color={hud.primary} />
            <Text style={styles.whereText}>{PLAINS[quest.map].title}</Text>
          </View>
        ) : progress === null ? (
          <TapBox box={styles.acceptBox} look={styles.accept} dim={!ready} accessibilityRole="button" accessibilityLabel={`Accept ${quest.title}`} disabled={!ready} onPress={() => onAccept(id)} testID={`quest-accept-${id}`}>
            <Text style={styles.acceptText}>Accept</Text>
          </TapBox>
        ) : readyToClaim ? (
          canClaim ? (
            <TapBox box={styles.acceptBox} look={styles.accept} dim={claiming} accessibilityRole="button" accessibilityLabel={`Claim ${quest.title}`} disabled={claiming} onPress={() => onClaim(id)} testID={`quest-claim-${id}`}>
              <Ionicons name="gift" size={14} color={hud.onAccent} />
              <Text style={styles.acceptText}>{claiming ? "Claiming…" : "Claim"}</Text>
            </TapBox>
          ) : (
            <View style={styles.readyChip} testID={`quest-ready-${id}`} accessible accessibilityLabel="Ready, return to the signpost">
              <Ionicons name="flag" size={12} color={hud.accent} />
              <Text style={styles.readyChipText}>Claim at the signpost</Text>
            </View>
          )
        ) : null}
        {progress === null || targets.length === 1 ? null : (
          <View style={[styles.total, done ? styles.totalDone : null]}>
            {done ? <Ionicons name="checkmark-circle" size={14} color={hud.primary} /> : null}
            <Text style={styles.count} testID={`quest-progress-${id}`}>
              {done ? "Claimed" : `${progressTotal(progress)} / ${count}`}
            </Text>
          </View>
        )}
      </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  scrim: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: hud.scrim, alignItems: "center", justifyContent: "center", padding: 16 },
  card: { backgroundColor: hud.card, borderRadius: 20, padding: 16, gap: 8, width: "100%", maxWidth: 420, maxHeight: "92%" },
  cardWide: { maxWidth: 720 },
  cardTabbed: { maxWidth: 440 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { color: garden.ink, fontSize: 17, fontWeight: "800" },
  close: { marginRight: -10, marginTop: -8, marginBottom: -8 },
  closeIcon: { alignItems: "center", justifyContent: "center" },
  body: { gap: 14 },
  bodyWide: { flexDirection: "row", alignItems: "flex-start", gap: 20 },
  column: { flex: 1 },
  section: { gap: 8 },
  heading: { color: garden.ink, fontSize: 13, fontWeight: "800", opacity: 0.75, textTransform: "uppercase" },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  text: { color: garden.ink, fontSize: 13, flexShrink: 1 },
  quest: { gap: 8, padding: 12, borderRadius: 14, borderWidth: 1.5, borderColor: hud.primarySoft, backgroundColor: hud.card },
  questReady: { borderColor: hud.accent, backgroundColor: hud.accentSoft },
  questDone: { opacity: 0.6 },
  questTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  questTitle: { color: garden.ink, fontSize: 15, fontWeight: "800", flexShrink: 1 },
  rewards: { flexDirection: "row", gap: 4, flexShrink: 0 },
  rewardExp: { backgroundColor: hud.primary },
  mapHeading: { color: garden.ink, fontSize: 12, fontWeight: "800", opacity: 0.75, marginTop: 4 },
  reward: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, height: 22, borderRadius: 999, backgroundColor: hud.accent },
  rewardText: { color: hud.onAccent, fontSize: 12, fontWeight: "900", fontVariant: ["tabular-nums"] },
  targets: { gap: 6 },
  target: { flexDirection: "row", alignItems: "center", gap: 8 },
  targetCount: { color: garden.ink, fontSize: 13, fontWeight: "900", fontVariant: ["tabular-nums"], minWidth: 44, textAlign: "right" },
  actionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, minHeight: 24 },
  wherePill: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, height: 26, borderRadius: 13, backgroundColor: hud.primarySoft },
  whereText: { color: hud.primary, fontSize: 12, fontWeight: "800" },
  total: { flexDirection: "row", alignItems: "center", gap: 4, marginLeft: "auto" },
  totalDone: { opacity: 0.9 },
  acceptBox: { alignSelf: "flex-start" },
  accept: { flexDirection: "row", alignItems: "center", gap: 6, justifyContent: "center", paddingHorizontal: 18, paddingVertical: 8, borderRadius: 999, backgroundColor: hud.accent },
  acceptText: { color: hud.onAccent, fontWeight: "800" },
  readyChip: { flexDirection: "row", alignItems: "center", gap: 4, height: 26 },
  readyChipText: { color: hud.accent, fontSize: 12, fontWeight: "800" },
  track: { flex: 1, height: 10, borderRadius: 5, backgroundColor: hud.primarySoft, overflow: "hidden" },
  fill: { height: 10, borderRadius: 5, backgroundColor: hud.accent },
  fillDone: { backgroundColor: hud.primary },
  count: { color: garden.ink, fontSize: 12, fontWeight: "800", fontVariant: ["tabular-nums"] },
  problem: { color: garden.ink, fontSize: 12 },
});

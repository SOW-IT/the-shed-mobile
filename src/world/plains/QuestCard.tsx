import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery } from "convex/react";
import { useRef, useState, type ReactNode } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type ScrollViewInstance } from "react-native";
import { api } from "../../../convex/_generated/api";
import { GoldCoin } from "@/components/games/GoldCoin";
import { levelToEnter, MONSTERS, PLAINS, progressTotal, questCountOf, questExp, questGoal, questOpen, questOthers, questProgress, questProgressText, questReady, QUESTS, questsOn, questTargetsOf, recommendedLabel, settledProgress, type Kills, type MonsterKind, type PlainsMap, type QuestId, type QuestState } from "@shared/plains";
import { garden, glass, hud, menu, plains as colours } from "../palette";
import { FloatNote } from "./FloatNote";
import { PanelFrame, PanelTitle } from "./MenuPanel";
import { MONSTER_ART } from "./plainsArt";
import { ArtImage } from "./ArtImage";
import { openQuestMap, QUEST_LIST_MAPS, questDefeated, questDefeatedLabel, questMaps, type QuestMapGroup } from "./questMaps";
import { TapBox } from "./TapBox";
import { playEffect } from "../effects";

const WIDE = 640;
// A row of monster chips read as one label. On web a div's aria-label needs a role some screen readers will name it by,
// and "img" is the one that reads the label in place of what's inside (Fable on #979); iOS groups it as it is.
const LABELLED = Platform.OS === "web" ? "img" : undefined;

const HOW_TO_PLAY: { icon: keyof typeof Ionicons.glyphMap; text: string }[] = [
  { icon: "move", text: Platform.OS === "web" ? "Move with WASD or the arrow keys, or drag in the bottom left." : "Drag in the bottom left to move." },
  { icon: "flash", text: Platform.OS === "web" ? "Hold Space or the sword button to swing." : "Hold the sword button to swing." },
  { icon: "locate", text: "Tap a monster to lock on: you face it, and your swings and skills go its way. Tap the ground to let go." },
  { icon: "person", text: "Tap another player to see their level, gear and skills." },
  { icon: "trending-up", text: "Beat monsters for EXP and spoils, and level up." },
  { icon: "storefront", text: "Sell spoils and buy gear from Wilfred Teh, by the portal to The Plains." },
  { icon: "flask", text: "HP doesn't come back by itself, even between maps. Tap the potion slot to drink, or rest by the Garden fountain. Choose which potion it uses in your Bag. Wilfred sells red potions 10 for 1 coin, greater 4 and mega 2." },
  { icon: "exit", text: "Stand on a portal to go to the next map. Your EXP is saved however you leave." },
  { icon: "alert-circle", text: "Each map has a signpost near where you arrive, with that map's quests. A gold ! means a quest to accept, a grey ! one in progress, and a bouncing ? one ready to claim there." },
  { icon: "sparkles", text: Platform.OS === "web" ? "You get a skill point each level. Learn skills on the Skills tab of the Settings button, then use them with Q, E, R and F, or the keys you set in Keys." : "You get a skill point each level. Learn skills on the Skills tab of the Settings button, then use them from the rings by the sword button." },
];

type Claim = ((quest: QuestId) => Promise<boolean>) | undefined;

const useQuestActions = (onClaim: Claim, onClose: () => void, onAccepted?: () => void) => {
  const accept = useMutation(api.plains.acceptQuest);
  const [problem, setProblem] = useState<string | null>(null);
  const [claiming, setClaiming] = useState<QuestId | null>(null);
  const take = (quest: QuestId) => {
    setProblem(null);
    accept({ quest, showsSavedGoal: true })
      .then(() => {
        playEffect("quest-accept");
        onAccepted?.();
      })
      .catch(() => setProblem("Couldn't accept that quest. Try again."));
  };
  const claim = (quest: QuestId) => {
    if (!onClaim || claiming !== null) return;
    setProblem(null);
    setClaiming(quest);
    onClaim(quest)
      .then((ok) => {
        if (ok) {
          playEffect("quest-done");
          onClose();
        } else setProblem("Stand by the signpost to claim that quest.");
      })
      .catch(() => setProblem("Couldn't claim that quest. Try again."))
      .finally(() => setClaiming((was) => (was === quest ? null : was)));
  };
  return { problem, claiming, take, claim };
};

type Props = { intro: boolean; maps?: readonly PlainsMap[] | null; unsavedKills?: Kills; acceptIn?: PlainsMap | null; atSignpost?: boolean; onClaim?: (quest: QuestId) => Promise<boolean>; onAccepted?: () => void; onClose: () => void };

export const QuestCard = ({ intro, maps = null, unsavedKills = {}, acceptIn = null, atSignpost = false, onClaim, onAccepted, onClose }: Props) => {
  const mine = useQuery(api.plains.mine, {});
  const { problem, claiming, take, claim } = useQuestActions(onClaim, onClose, onAccepted);
  const { width } = useWindowDimensions();
  const wide = intro && width >= WIDE;
  return (
    <PanelFrame
      head={<PanelTitle icon={intro ? "map" : "flag"} title={intro ? "The Plains" : maps?.length === 1 ? PLAINS[maps[0]].title : "Quests"} />}
      onClose={onClose}
      closeLabel="Close"
      testID="quest-card"
      closeTestID="quest-card-close"
      wideMax={intro ? 720 : 440}
    >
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
          {(maps ?? QUEST_LIST_MAPS).flatMap((map) => {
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
                  grouped={false}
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
    </PanelFrame>
  );
};

type TabProps = { unsavedKills: Kills; acceptIn: PlainsMap; atSignpost: boolean; onClaim: (quest: QuestId) => Promise<boolean>; onAccepted?: () => void; onClose: () => void };

export const QuestsTab = ({ unsavedKills, acceptIn, atSignpost, onClaim, onAccepted, onClose }: TabProps) => {
  const mine = useQuery(api.plains.mine, {});
  const { problem, claiming, take, claim } = useQuestActions(onClaim, onClose, onAccepted);
  const level = mine ? settledProgress(mine).level : 1;
  const groups = questMaps(mine?.quests ?? {}, level, acceptIn, unsavedKills);
  const [toggled, setToggled] = useState<Partial<Record<PlainsMap, boolean>>>({});
  const scroller = useRef<ScrollViewInstance>(null);
  const placed = useRef<Partial<Record<PlainsMap, number>>>({});
  const settled = useRef(false);
  const first = openQuestMap(groups, acceptIn);
  const scrollTo = (map: PlainsMap | null) => {
    const y = map ? placed.current[map] : undefined;
    if (y !== undefined) scroller.current?.scrollTo({ y: Math.max(0, y - GROUP_GAP), animated: settled.current });
  };
  const place = (map: PlainsMap, y: number) => {
    placed.current[map] = y;
    if (!settled.current && map === first && mine !== undefined) scrollTo(first);
  };
  const toggle = (map: PlainsMap, open: boolean) => {
    settled.current = true;
    setToggled((was) => ({ ...was, [map]: !open }));
    if (!open) requestAnimationFrame(() => scrollTo(map));
  };
  return (
    <View style={styles.tabWrap}>
      <ScrollView ref={scroller} contentContainerStyle={styles.tabBody} onScrollBeginDrag={() => (settled.current = true)} onContentSizeChange={() => (settled.current ? undefined : scrollTo(first))} testID="quest-maps">
        {groups.map((group) => {
          const open = toggled[group.map] ?? group.map === first;
          return (
            <MapGroup key={group.map} group={group} here={group.map === acceptIn} open={open} onToggle={() => toggle(group.map, open)} onPlaced={(y) => place(group.map, y)}>
              {group.shown.map((id) => (
                <QuestRow
                  key={id}
                  id={id}
                  saved={mine?.quests?.[id]}
                  unsaved={group.map === acceptIn ? unsavedKills : {}}
                  ready={mine !== undefined}
                  here={group.map === acceptIn}
                  grouped
                  canClaim={group.map === acceptIn && atSignpost}
                  claiming={claiming === id}
                  onAccept={take}
                  onClaim={claim}
                />
              ))}
            </MapGroup>
          );
        })}
      </ScrollView>
      {/* Over the list, not its first row: a problem line there pushed every quest down a line. */}
      <FloatNote text={problem} testID="quest-problem" />
    </View>
  );
};

const GROUP_GAP = 8;

const FIELD_COLOURS: Record<string, { fill: string; ink: string }> = {
  plains: { fill: colours.fieldSpot, ink: colours.skillBadge },
  forest: { fill: colours.forestSpot, ink: hud.cream },
  beach: { fill: colours.beachSpot, ink: colours.skillBadge },
  highlands: { fill: colours.highlandsSpot, ink: colours.skillBadge },
};

type GroupProps = { group: QuestMapGroup; here: boolean; open: boolean; onToggle: () => void; onPlaced: (y: number) => void; children: ReactNode };

const MapGroup = ({ group, here, open, onToggle, onPlaced, children }: GroupProps) => {
  const { map, done, total, ready, locked } = group;
  const field = map.replace(/\d+$/, "");
  const number = map.slice(field.length);
  const finished = done === total;
  const tint = FIELD_COLOURS[field] ?? FIELD_COLOURS.plains;
  return (
    <View style={[styles.group, open ? styles.groupOpen : null, ready > 0 && !open ? styles.groupReady : null]} onLayout={(event) => onPlaced(event.nativeEvent.layout.y)}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        aria-expanded={open}
        accessibilityLabel={`${PLAINS[map].title}${here ? ", you are here" : ""}, ${done} of ${total} quests done${ready > 0 ? `, ${ready} ready to claim` : ""}${locked ? `, locked until Lv. ${levelToEnter(map)}` : ""}`}
        testID={`quest-map-${map}`}
        style={({ pressed }) => [styles.groupHead, pressed ? styles.pressed : null]}
      >
        <View style={[styles.swatch, { backgroundColor: tint.fill }, locked ? styles.swatchLocked : null]}>
          {locked ? <Ionicons name="lock-closed" size={14} color={hud.cream} /> : <Text style={[styles.swatchText, { color: tint.ink }]}>{number}</Text>}
        </View>
        <View style={styles.groupTitle}>
          <View style={styles.groupNameRow}>
            <Text style={[styles.groupName, locked ? styles.muted : null]} numberOfLines={1}>
              {PLAINS[map].title}
            </Text>
            {here ? (
              <View style={styles.herePill} testID={`quest-map-here-${map}`}>
                <Ionicons name="location" size={10} color={hud.cream} />
                <Text style={styles.hereText}>Here</Text>
              </View>
            ) : null}
          </View>
          <Text style={[styles.groupLevel, locked ? styles.muted : null]}>{recommendedLabel(map)}</Text>
        </View>
        {ready > 0 ? (
          <View style={styles.readyCount}>
            <Ionicons name="gift" size={12} color={hud.onAccent} />
            <Text style={styles.readyCountText}>{ready}</Text>
          </View>
        ) : null}
        <View style={[styles.doneChip, finished ? styles.doneChipAll : null, locked ? styles.muted : null]} testID={`quest-map-done-${map}`}>
          {finished ? <Ionicons name="checkmark" size={12} color={hud.cream} /> : null}
          <Text style={[styles.doneText, finished ? styles.doneTextAll : null]}>{`${done}/${total}`}</Text>
        </View>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={18} color={garden.ink} style={styles.chevron} />
      </Pressable>
      {open ? <View style={styles.groupBody}>{children}</View> : null}
    </View>
  );
};

type RowProps = {
  id: QuestId;
  saved: QuestState | undefined;
  unsaved: Kills;
  ready: boolean;
  here: boolean;
  grouped: boolean;
  canClaim: boolean;
  claiming: boolean;
  onAccept: (id: QuestId) => void;
  onClaim: (id: QuestId) => void;
};

const QuestRow = ({ id, saved, unsaved, ready, here, grouped, canClaim, claiming, onAccept, onClaim }: RowProps) => {
  const quest = QUESTS[id];
  const progress = questProgress(id, saved, unsaved);
  const others = progress === null ? null : questOthers(id, saved);
  const count = questCountOf(id, saved) + (others?.need ?? 0);
  const done = saved?.doneAt !== undefined;
  const readyToClaim = questReady(id, saved, unsaved);
  const targets = questTargetsOf(id, saved);
  const bars = targets.length + (others ? 1 : 0);
  const hasActions = readyToClaim || (!done && progress !== null && bars > 1);
  const goalLabel = `${questGoal(id, saved)}. ${progress === null ? "" : `${questProgressText(id, progress, saved)}.`}`.trim();
  const defeated = saved && done ? questDefeated(id, saved) : null;
  return (
    <View style={[styles.quest, readyToClaim ? styles.questReady : done ? styles.questDone : null, grouped ? styles.questFlat : null]} testID={`quest-${id}`}>
      <View style={styles.questTop}>
        <Text style={styles.questTitle} numberOfLines={1}>
          {quest.title}
        </Text>
        <View style={styles.rewards} accessible accessibilityLabel={quest.coins > 0 ? `${quest.coins} SOW ${quest.coins === 1 ? "coin" : "coins"} and ${questExp(id)} EXP` : `${questExp(id)} EXP`}>
          {quest.coins > 0 ? (
            <View style={[styles.reward, styles.rewardCoins]}>
              <GoldCoin size={14} />
              <Text style={[styles.rewardText, styles.rewardCoinsText]}>{quest.coins}</Text>
            </View>
          ) : null}
          <View style={[styles.reward, styles.rewardExp]}>
            <Ionicons name="sparkles" size={11} color={hud.primary} />
            <Text style={[styles.rewardText, styles.rewardExpText]}>{`${questExp(id)} EXP`}</Text>
          </View>
        </View>
      </View>
      {progress === null ? (
        <View style={styles.offer}>
          <View style={styles.chips} accessible role={LABELLED} accessibilityLabel={goalLabel}>
            {targets.map(([kind, goal]) => (
              <MonsterChip key={kind} kind={kind} count={goal} />
            ))}
          </View>
          {here ? (
            <TapBox box={styles.acceptBox} look={styles.accept} dim={!ready} accessibilityRole="button" accessibilityLabel={`Accept ${quest.title}`} disabled={!ready} onPress={() => onAccept(id)} testID={`quest-accept-${id}`}>
              <Text style={styles.acceptText}>Accept</Text>
            </TapBox>
          ) : grouped ? null : (
            <View style={styles.wherePill} testID={`quest-where-${id}`} accessible accessibilityLabel={`Take it from the signpost in ${PLAINS[quest.map].title}.`}>
              <Ionicons name="location" size={12} color={hud.primary} />
              <Text style={styles.whereText}>{PLAINS[quest.map].title}</Text>
            </View>
          )}
        </View>
      ) : defeated ? (
        <View style={styles.offer} accessible role={LABELLED} accessibilityLabel={questDefeatedLabel(defeated, others?.got)} testID={`quest-defeated-${id}`}>
          <View style={styles.chips}>
            {defeated.map(([kind, count]) => (
              <MonsterChip key={kind} kind={kind} count={count} finished />
            ))}
            {others ? <Text style={styles.count} testID={`quest-defeated-others-${id}`}>{`${others.got} other monsters`}</Text> : null}
          </View>
          <View style={styles.defeatedTotal}>
            <Ionicons name="checkmark-circle" size={14} color={hud.primary} />
            <Text style={styles.count} testID={`quest-defeated-total-${id}`}>{`${defeated.reduce((sum, [, n]) => sum + n, others?.got ?? 0)} defeated`}</Text>
          </View>
        </View>
      ) : (
      <View style={styles.targets} accessible role={LABELLED} accessibilityLabel={goalLabel} testID={!readyToClaim && bars > 1 ? `quest-progress-by-${id}` : undefined}>
        {targets.map(([kind, goal]) => {
          const art = MONSTER_ART[kind];
          const got = progress[kind] ?? 0;
          return (
            <View key={kind} style={styles.target}>
              <View style={styles.targetArt}>
                <ArtImage picture={art.source} style={{ width: 26, height: 26 * art.aspect }} resizeMode="contain" accessibilityLabel={MONSTERS[kind].plural} />
              </View>
              <View style={styles.track}>
                <View style={[styles.fill, got >= goal ? styles.fillDone : null, { width: `${(100 * got) / goal}%` }]} />
              </View>
              <Text style={styles.targetCount} testID={bars === 1 ? `quest-progress-${id}` : undefined}>
                {`${got} / ${goal}`}
              </Text>
            </View>
          );
        })}
        {others ? (
          <View style={styles.target} testID={`quest-others-${id}`}>
            <View style={styles.targetArt}>
              <Ionicons name="help-circle" size={22} color={hud.primary} accessibilityLabel="Other monsters" />
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, others.got >= others.need ? styles.fillDone : null, { width: `${(100 * others.got) / others.need}%` }]} />
            </View>
            <Text style={styles.targetCount} testID={bars === 1 ? `quest-progress-${id}` : undefined}>
              {`${others.got} / ${others.need}`}
            </Text>
          </View>
        ) : null}
      </View>
      )}
      {hasActions ? (
      <View style={styles.actionRow}>
        {readyToClaim ? (
          canClaim ? (
            <TapBox box={styles.acceptBox} look={styles.accept} dim={claiming} accessibilityRole="button" accessibilityLabel={`Claim ${quest.title}`} disabled={claiming} onPress={() => onClaim(id)} testID={`quest-claim-${id}`}>
              <Ionicons name="gift" size={14} color={hud.onAccent} />
              <Text style={styles.acceptText}>{claiming ? "Claiming…" : "Claim"}</Text>
            </TapBox>
          ) : (
            <View style={styles.readyChip} testID={`quest-ready-${id}`} accessible accessibilityLabel="Ready, return to the signpost">
              <Ionicons name="gift" size={12} color={hud.accent} />
              <Text style={styles.readyChipText}>Claim at the signpost</Text>
            </View>
          )
        ) : null}
        {done || progress === null || bars === 1 ? null : (
          <View style={styles.total}>
            <Text style={styles.count} testID={`quest-progress-${id}`}>
              {`${progressTotal(progress) + (others?.got ?? 0)} / ${count}`}
            </Text>
          </View>
        )}
      </View>
      ) : null}
    </View>
  );
};

const MonsterChip = ({ kind, count, finished = false }: { kind: MonsterKind; count: number; finished?: boolean }) => {
  const art = MONSTER_ART[kind];
  return (
    <View style={styles.chip}>
      <View style={styles.chipArt}>
        <ArtImage picture={art.source} style={{ width: 22, height: 22 * art.aspect }} resizeMode="contain" accessibilityLabel={MONSTERS[kind].plural} />
      </View>
      <Text style={styles.chipCount}>{`×${count}`}</Text>
      {finished ? <Ionicons name="checkmark" size={12} color={hud.primary} /> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  body: { gap: 14, padding: 14 },
  tabWrap: { flexShrink: 1 },
  tabBody: { gap: 8, padding: 10 },
  group: { borderRadius: 16, borderWidth: 1.5, borderBottomWidth: 3, borderColor: hud.chipRing, backgroundColor: hud.card, overflow: "hidden" },
  groupOpen: { borderColor: colours.skillLineOn },
  groupHead: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 54, paddingHorizontal: 10 },
  pressed: { opacity: 0.75 },
  swatch: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: colours.skillBoardEdge },
  swatchLocked: { backgroundColor: colours.skillTileLocked, opacity: 0.55 },
  swatchText: { fontSize: 15, fontWeight: "900" },
  groupReady: { borderColor: hud.accent },
  groupTitle: { flex: 1, minWidth: 0 },
  groupNameRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  groupName: { color: garden.ink, fontSize: 15, fontWeight: "800", flexShrink: 1 },
  herePill: { flexDirection: "row", alignItems: "center", gap: 2, height: 18, paddingHorizontal: 6, borderRadius: 9, backgroundColor: hud.primary },
  hereText: { color: hud.cream, fontSize: 10, fontWeight: "900" },
  groupLevel: { color: hud.primary, fontSize: 11, fontWeight: "800", opacity: 0.7 },
  muted: { opacity: 0.5 },
  readyCount: { flexDirection: "row", alignItems: "center", gap: 3, height: 24, paddingHorizontal: 8, borderRadius: 12, backgroundColor: hud.accent },
  readyCountText: { color: hud.onAccent, fontSize: 12, fontWeight: "900", fontVariant: ["tabular-nums"] },
  doneChip: { flexDirection: "row", alignItems: "center", gap: 2, height: 24, minWidth: 42, justifyContent: "center", paddingHorizontal: 8, borderRadius: 12, backgroundColor: hud.primarySoft },
  doneChipAll: { backgroundColor: hud.primary },
  doneText: { color: garden.ink, fontSize: 12, fontWeight: "900", fontVariant: ["tabular-nums"] },
  doneTextAll: { color: hud.cream },
  chevron: { opacity: 0.6 },
  groupBody: {},
  bodyWide: { flexDirection: "row", alignItems: "flex-start", gap: 20 },
  column: { flex: 1 },
  section: { gap: 8 },
  // On the card's dark glass (19 Dec 2026), not on a cream quest card: the menu's ink.
  heading: { color: menu.muted, fontSize: 13, fontWeight: "800", textTransform: "uppercase" },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  text: { color: menu.ink, fontSize: 13, flexShrink: 1 },
  quest: { gap: 8, padding: 12, borderRadius: 14, borderWidth: 1.5, borderColor: hud.primarySoft, backgroundColor: hud.card },
  questFlat: { borderWidth: 0, borderTopWidth: 1, borderColor: hud.primarySoft, borderRadius: 0, paddingHorizontal: 12, paddingVertical: 12 },
  questReady: { borderColor: hud.accent, backgroundColor: hud.accentSoft },
  questDone: { opacity: 0.6 },
  questTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  questTitle: { color: garden.ink, fontSize: 15, fontWeight: "800", flexShrink: 1 },
  rewards: { flexDirection: "row", gap: 4, flexShrink: 0 },
  rewardExp: { backgroundColor: hud.primarySoft },
  rewardExpText: { color: hud.primary },
  rewardCoins: { backgroundColor: colours.skillReady },
  rewardCoinsText: { color: colours.skillBadge },
  mapHeading: { color: menu.muted, fontSize: 12, fontWeight: "800", marginTop: 4 },
  reward: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, height: 22, borderRadius: 999, backgroundColor: hud.accent },
  rewardText: { color: hud.onAccent, fontSize: 12, fontWeight: "900", fontVariant: ["tabular-nums"] },
  targets: { gap: 6 },
  target: { flexDirection: "row", alignItems: "center", gap: 8 },
  targetArt: { width: 28, alignItems: "center" },
  offer: { flexDirection: "row", alignItems: "center", gap: 8 },
  chips: { flex: 1, flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { flexDirection: "row", alignItems: "center", gap: 4, height: 32, paddingLeft: 4, paddingRight: 10, borderRadius: 10, backgroundColor: hud.primarySoft },
  chipArt: { width: 24, alignItems: "center" },
  chipCount: { color: garden.ink, fontSize: 13, fontWeight: "900", fontVariant: ["tabular-nums"] },
  targetCount: { color: garden.ink, fontSize: 13, fontWeight: "900", fontVariant: ["tabular-nums"], minWidth: 44, textAlign: "right" },
  actionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, minHeight: 24 },
  wherePill: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, height: 26, borderRadius: 13, backgroundColor: hud.primarySoft },
  whereText: { color: hud.primary, fontSize: 12, fontWeight: "800" },
  total: { flexDirection: "row", alignItems: "center", gap: 4, marginLeft: "auto" },
  defeatedTotal: { flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 0 },
  acceptBox: { alignSelf: "center" },
  accept: { flexDirection: "row", alignItems: "center", gap: 6, justifyContent: "center", minWidth: 96, height: 38, paddingHorizontal: 16, borderRadius: 999, backgroundColor: hud.accent },
  acceptText: { color: hud.onAccent, fontWeight: "800" },
  readyChip: { flexDirection: "row", alignItems: "center", gap: 4, height: 26 },
  readyChipText: { color: hud.accent, fontSize: 12, fontWeight: "800" },
  track: { flex: 1, height: 10, borderRadius: 5, backgroundColor: hud.primarySoft, overflow: "hidden" },
  fill: { height: 10, borderRadius: 5, backgroundColor: hud.accent },
  fillDone: { backgroundColor: hud.primary },
  count: { color: garden.ink, fontSize: 12, fontWeight: "800", fontVariant: ["tabular-nums"] },
  problem: { color: glass.error, fontSize: 12, fontWeight: "700" },
});

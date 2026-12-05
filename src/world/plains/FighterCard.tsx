import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "convex/react";
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { maxHp } from "@shared/plains";
import { BARE, GEAR, GEAR_SLOTS, statOf, type Equipped, type GearSlot } from "@shared/plainsGear";
import { learnedOf, SKILLS } from "@shared/plainsSkills";
import { JOBS } from "@shared/plainsJobs";
import type { SeenFighter } from "@shared/plainsRoom";
import { garden, hud, plains as plainsColours } from "../palette";
import { GearThumb } from "./GearThumb";
import { JobBadge } from "./JobBadge";
import { SKILL_ICONS } from "./skillIcons";
import { TapBox } from "./TapBox";

const SLOT_NAMES: Record<GearSlot, string> = { sword: "Sword", helmet: "Helmet", body: "Armour" };

type Props = {
  /** The tapped fighter as the room last showed them: name, level, HP and gear come from here at once. */
  fighter: Pick<SeenFighter, "id" | "name" | "level" | "hp" | "gear" | "dead" | "job">;
  onProfile: (memberId: Id<"worldMembers">, name: string) => void;
  onClose: () => void;
};

/**
 * Another player's card in the Plains (Daniel, 5 Dec: tapping a player "should show their profile card with their
 * level and their gear and things that are related"). Kills, quests and skills come from Convex; Profile opens
 * the World's own person card (wave, mute, report).
 */
export const FighterCard = ({ fighter, onProfile, onClose }: Props) => {
  const card = useQuery(api.plains.fighterCard, { fighter: fighter.id });
  const gear: Equipped = fighter.gear ?? BARE;
  const top = maxHp(fighter.level, fighter.job);
  const hp = fighter.dead ? 0 : Math.max(0, Math.min(top, fighter.hp));
  const skills = learnedOf(card?.skills);
  // A phone on its side is about 390 tall: gear on the left, the rest on the right, so nothing is cut off.
  const short = useWindowDimensions().height < 520;
  const gearPart = (
    <View style={[styles.column, short && styles.half]}>
      <View style={styles.hpRow} accessible accessibilityLabel={`${hp} of ${top} HP`}>
        <Ionicons name="heart" size={14} color={plainsColours.hp} />
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${(100 * hp) / top}%` }]} />
        </View>
        <Text style={styles.count}>{`${hp} / ${top}`}</Text>
      </View>
      <Text style={styles.heading}>Gear</Text>
      {GEAR_SLOTS.map((slot) => {
        const item = gear[slot];
        return (
          <View key={slot} style={styles.gearRow} testID={`fighter-card-${slot}`}>
            <View style={styles.thumb}>{item ? <GearThumb item={item} size={34} /> : null}</View>
            <View style={styles.gearText}>
              <Text style={styles.gearName}>{item ? GEAR[item].name : `No ${SLOT_NAMES[slot].toLowerCase()}`}</Text>
              <Text style={styles.small}>{item ? statOf(item) : SLOT_NAMES[slot]}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
  const restPart = (
    <View style={[styles.column, short && styles.half]}>
      <View style={styles.stats}>
        <Stat label="Monsters beaten" value={card ? `${card.kills}` : "…"} testID="fighter-card-kills" />
        <Stat label="Quests done" value={card ? `${card.questsDone}` : "…"} testID="fighter-card-quests" />
      </View>
      <Text style={styles.heading}>Skills</Text>
      {card && skills.length === 0 ? <Text style={styles.small}>No skills learned yet.</Text> : null}
      {skills.map((skill) => (
        <View key={skill.id} style={styles.skillRow} testID={`fighter-card-skill-${skill.id}`}>
          <Ionicons name={SKILL_ICONS[skill.id]} size={16} color={hud.accent} />
          <Text style={styles.gearName}>{SKILLS[skill.id].name}</Text>
          <Text style={styles.small}>{`Lv. ${skill.level}`}</Text>
        </View>
      ))}
      {card ? (
        <TapBox box={styles.profileBox} look={styles.profile} accessibilityRole="button" accessibilityLabel={`${fighter.name}'s profile`} onPress={() => onProfile(card.memberId, fighter.name)} testID="fighter-card-profile">
          <Text style={styles.profileText}>Profile</Text>
        </TapBox>
      ) : null}
    </View>
  );
  return (
    <View style={styles.scrim} testID="fighter-card">
      <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} />
      <View style={styles.card}>
        <View style={styles.header}>
          {fighter.job ? <JobBadge job={fighter.job} size={20} /> : null}
          <Text style={styles.title} accessibilityRole="header" numberOfLines={1} testID="fighter-card-name">
            {fighter.name}
          </Text>
          {fighter.job ? <Text style={styles.jobTag} testID="fighter-card-job">{JOBS[fighter.job].name}</Text> : null}
          <Text style={styles.level} testID="fighter-card-level">{`Lv. ${fighter.level}`}</Text>
          <TapBox box={styles.close} look={styles.closeIcon} accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} testID="fighter-card-close">
            <Ionicons name="close" size={20} color={garden.ink} />
          </TapBox>
        </View>
        <ScrollView contentContainerStyle={[styles.body, short && styles.sideBySide]}>
          {gearPart}
          {restPart}
        </ScrollView>
      </View>
    </View>
  );
};

const Stat = ({ label, value, testID }: { label: string; value: string; testID: string }) => (
  <View style={styles.stat}>
    <Text style={styles.statValue} testID={testID}>
      {value}
    </Text>
    <Text style={styles.small}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  scrim: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: hud.scrim, alignItems: "center", justifyContent: "center", padding: 16 },
  card: { backgroundColor: hud.card, borderRadius: 20, padding: 16, gap: 8, width: "100%", maxWidth: 560, maxHeight: "92%" },
  header: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { color: garden.ink, fontSize: 17, fontWeight: "800", flexShrink: 1 },
  jobTag: { color: garden.ink, backgroundColor: hud.primarySoft, fontSize: 11, fontWeight: "800", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: "hidden" },
  level: { color: hud.onAccent, backgroundColor: hud.accent, fontSize: 12, fontWeight: "800", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: "hidden" },
  close: { marginLeft: "auto", marginRight: -10, marginTop: -8, marginBottom: -8 },
  closeIcon: { alignItems: "center", justifyContent: "center" },
  body: { gap: 8 },
  sideBySide: { flexDirection: "row", gap: 16 },
  column: { gap: 8 },
  half: { flex: 1 },
  hpRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  track: { flex: 1, height: 8, borderRadius: 4, backgroundColor: hud.primarySoft, overflow: "hidden" },
  fill: { height: 8, borderRadius: 4, backgroundColor: plainsColours.hp },
  count: { color: garden.ink, fontSize: 12, fontWeight: "800" },
  heading: { color: garden.ink, fontSize: 12, fontWeight: "800", opacity: 0.75, textTransform: "uppercase", marginTop: 4 },
  gearRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  thumb: { width: 34, height: 34, borderRadius: 8, backgroundColor: hud.primarySoft, alignItems: "center", justifyContent: "center" },
  gearText: { flexShrink: 1 },
  gearName: { color: garden.ink, fontSize: 14, fontWeight: "700" },
  small: { color: garden.ink, fontSize: 12, opacity: 0.75 },
  stats: { flexDirection: "row", gap: 8, marginTop: 4 },
  stat: { flex: 1, padding: 8, borderRadius: 12, borderWidth: 1, borderColor: hud.primarySoft, alignItems: "center" },
  statValue: { color: garden.ink, fontSize: 17, fontWeight: "800" },
  skillRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  profileBox: { alignSelf: "stretch", alignItems: "stretch", marginTop: 4 },
  profile: { alignSelf: "stretch", alignItems: "center", justifyContent: "center", paddingVertical: 10, borderRadius: 999, backgroundColor: hud.accent },
  profileText: { color: hud.onAccent, fontWeight: "800" },
});

import { appVersion } from "@/hooks/useReportAppVersion";
import { useAppTheme } from "@/theme";
import { useQuery } from "convex/react";
import { StyleSheet, Text, View } from "react-native";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { GEAR, GEAR_SLOTS, gearSeen, statOf, type Equipped, type GearSlot } from "@shared/plainsGear";
import { JOBS } from "@shared/plainsJobs";
import { GearThumb } from "./GearThumb";

const SLOT_NAMES: Record<GearSlot, string> = { sword: "Sword", helmet: "Helmet", body: "Armour" };

/**
 * What a fighter wears, a row per slot: the one piece shared by the Plains' fighter card and the World's profile,
 * so the two can't drift apart. `ink` is the text colour and `well` the thumbnail's background, each host's own.
 */
export const FighterGearRows = ({ gear, ink, well }: { gear: Equipped; ink: string; well: string }) => (
  <>
    {GEAR_SLOTS.map((slot) => {
      const item = gear[slot];
      return (
        <View key={slot} style={styles.gearRow} testID={`fighter-card-${slot}`}>
          <View style={[styles.thumb, { backgroundColor: well }]}>{item ? <GearThumb item={item} size={34} /> : null}</View>
          <View style={styles.gearText}>
            <Text style={[styles.gearName, { color: ink }]}>{item ? GEAR[item].name : `No ${SLOT_NAMES[slot].toLowerCase()}`}</Text>
            <Text style={[styles.small, { color: ink }]}>{item ? statOf(item) : SLOT_NAMES[slot]}</Text>
          </View>
        </View>
      );
    })}
  </>
);

/**
 * Someone's Plains fighter on their World profile, in the World or not, from what Convex saved (Daniel, 5 Dec:
 * "even in the offline list, I should be able to see their level and what armor and sword"). One short line for
 * someone who has never been in the fields. There are no classes yet (docs/plains/DESIGN.md, Q62 and Q63): when
 * they come, the class goes on the line under the level.
 */
export const PlainsFighter = ({ who, name }: { who: { memberId: Id<"worldMembers"> } | { profileId: Id<"staffProfiles"> }; name: string }) => {
  const t = useAppTheme();
  const fighter = useQuery(api.plains.fighterOf, { ...who, appVersion: appVersion() });
  if (!fighter) return null;
  const first = name.split(" ")[0];
  return (
    <View style={[styles.box, { borderColor: t.border, backgroundColor: t.card }]} testID="world-profile-fighter">
      <View style={styles.header}>
        <Text style={[styles.title, { color: t.text }]} accessibilityRole="header">
          The Plains
        </Text>
        {fighter.entered && fighter.job ? (
          <Text style={[styles.job, { color: t.text }]} testID="world-profile-fighter-class">
            {JOBS[fighter.job].name}
          </Text>
        ) : null}
        {fighter.entered ? (
          <Text style={[styles.level, { color: t.onPrimary, backgroundColor: t.primary }]} accessibilityLabel={`Level ${fighter.level}`} testID="world-profile-fighter-level">
            {`Lv. ${fighter.level}`}
          </Text>
        ) : null}
      </View>
      {fighter.entered ? (
        <FighterGearRows gear={gearSeen(fighter.equipped)} ink={t.text} well={t.primarySoft} />
      ) : (
        <Text style={[styles.small, { color: t.muted, opacity: 1 }]} testID="world-profile-fighter-none">{`${first} hasn't been to the Plains yet.`}</Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: 16, padding: 12, gap: 8 },
  header: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { fontSize: 15, fontWeight: "800" },
  job: { fontSize: 14, fontWeight: "700", flexGrow: 1 },
  level: { fontSize: 12, fontWeight: "800", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: "hidden" },
  gearRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  thumb: { width: 34, height: 34, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  gearText: { flexShrink: 1 },
  gearName: { fontSize: 14, fontWeight: "700" },
  small: { fontSize: 12, opacity: 0.75 },
});

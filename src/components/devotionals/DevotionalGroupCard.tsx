import { Card, Chip } from "@/components/ui";
import { radius, spacing, typography, useAppTheme } from "@/theme";
import Ionicons from "@expo/vector-icons/Ionicons";
import {
  type DevotionalSharingLevel,
  formatGroupDateRange,
  formatGroupDay,
  groupPhase,
  SHARING_LEVEL_LABELS,
} from "@shared/devotionalGroups";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

type GroupOnCard = {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  sharingLevel: DevotionalSharingLevel;
  isOwner: boolean;
  memberCount: number;
  todayDone?: number | null;
  todayTotal?: number | null;
};

const groupInitials = (name: string) =>
  name
    .split(/\s+/)
    .filter((word) => /^[\p{L}\p{N}]/u.test(word))
    .slice(0, 2)
    .map((word) => [...word][0].toUpperCase())
    .join("") || "?";

const GroupTile = ({ name, muted }: { name: string; muted: boolean }) => {
  const t = useAppTheme();
  return (
    <View style={[styles.tile, { backgroundColor: muted ? t.ghost : t.primarySoft }]}>
      <Text style={[typography.headline, { color: muted ? t.muted : t.dark ? t.text : t.primary }]}>{groupInitials(name)}</Text>
    </View>
  );
};

const TodayProgress = ({ done, total }: { done: number; total: number }) => {
  const t = useAppTheme();
  const allDone = done >= total;
  return (
    <View style={[styles.progressBlock, { borderTopColor: t.separator }]}>
      <View style={styles.progressTextRow}>
        <Text style={[typography.caption, { color: allDone ? t.success : t.text, fontWeight: "700" }]}>
          {done} of {total} done today
        </Text>
        {allDone ? <Ionicons name="checkmark-circle" size={16} color={t.success} /> : null}
      </View>
      <View style={[styles.barTrack, { backgroundColor: t.ghost }]}>
        <View
          style={[
            styles.barFill,
            { width: `${Math.round(Math.min(1, done / total) * 100)}%`, backgroundColor: allDone ? t.devoCalendar.full.bg : t.primary },
          ]}
        />
      </View>
    </View>
  );
};

export const DevotionalGroupCard = ({
  group,
  today,
  featured = false,
  testID,
}: {
  group: GroupOnCard;
  today: string;
  featured?: boolean;
  testID: string;
}) => {
  const t = useAppTheme();
  const router = useRouter();
  const phase = groupPhase(group, today);
  const ended = phase === "ended";
  const todayDone = group.todayDone ?? null;
  const todayTotal = group.todayTotal ?? group.memberCount;
  const when =
    featured && phase !== "active"
      ? ended
        ? `Ended ${formatGroupDay(group.endDate)}`
        : `Starts ${formatGroupDay(group.startDate)}`
      : formatGroupDateRange(group.startDate, group.endDate);
  return (
    <Pressable
      onPress={() => router.push(`/devotionals/groups/${group.id}`)}
      accessibilityRole="button"
      testID={testID}
      style={({ pressed }) => [pressed && { opacity: 0.78 }]}
    >
      <Card style={styles.card}>
        <View style={styles.top}>
          <GroupTile name={group.name} muted={ended} />
          <View style={styles.titleWrap}>
            {featured ? <Text style={[typography.caption, { color: t.muted, fontWeight: "700" }]}>Your group</Text> : null}
            <Text style={[typography.headline, { color: t.text }]} numberOfLines={featured ? 1 : 2}>
              {group.name}
            </Text>
            <Text style={[typography.caption, { color: t.muted }]} numberOfLines={1}>
              {when}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={t.faint} />
        </View>

        {!featured ? (
          <View style={styles.metaRow}>
            {ended ? <Chip>Ended</Chip> : null}
            {phase === "upcoming" ? <Chip>Upcoming</Chip> : null}
            <Chip>{`${group.memberCount} ${group.memberCount === 1 ? "member" : "members"}`}</Chip>
            {!ended ? <Chip>{SHARING_LEVEL_LABELS[group.sharingLevel]}</Chip> : null}
            {group.isOwner ? <Chip>Owner</Chip> : null}
          </View>
        ) : null}

        {todayDone !== null && todayTotal > 0 ? <TodayProgress done={todayDone} total={todayTotal} /> : null}
      </Card>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  tile: { width: 44, height: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  top: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  titleWrap: { flex: 1, gap: 2 },
  metaRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  progressBlock: { gap: spacing.xs, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
  progressTextRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  barTrack: { height: 7, borderRadius: radius.full, overflow: "hidden" },
  barFill: { height: "100%", borderRadius: radius.full },
});

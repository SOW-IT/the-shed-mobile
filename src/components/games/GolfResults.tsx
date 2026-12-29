import { Card, EmptyState, LoadingState, LoadMoreFooter, Segmented } from "@/components/ui";
import { SharpScrollView } from "@/components/ui/SharpScrollView";
import { useOffline } from "@/hooks/useOffline";
import { usePagedQuery } from "@/hooks/usePagedQuery";
import { useSignedOut } from "@/hooks/useSignedOut";
import { leaderboardName, withRanks } from "@/lib/games/leaderboardRanks";
import { radius, spacing, typography, useAppTheme } from "@/theme";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "convex/react";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "../../../convex/_generated/api";
import { coinCount, GOLF_DAY_COINS, ordinal } from "../../../shared/coins";
import { courseFor, EIGHTEEN, isLong, NINE } from "../../../shared/golf/course";
import { toPar } from "../../../shared/golf/round";
import { absenceDayLabel } from "../../../shared/twigAbsence";
import { GuestBoard } from "./GuestSignIn";

const PAGE_SIZE = 25;
const shortDay = (day: string) => absenceDayLabel(day).split(" ").slice(0, 3).join(" ");
export const hitsLabel = (hits: number) => `${hits} ${hits === 1 ? "hit" : "hits"}`;

const DayButton = ({ day, today, side, onPress }: { day: string | null; today: string; side: "back" | "forward"; onPress: (day: string) => void }) => {
  const t = useAppTheme();
  const back = side === "back";
  const label = day === null ? "" : day === today ? "Today" : shortDay(day);
  return (
    <Pressable
      disabled={day === null}
      onPress={() => day !== null && onPress(day)}
      accessibilityRole="button"
      accessibilityLabel={day === null ? (back ? "No earlier results" : "No later results") : `Results for ${label}`}
      testID={back ? "golf-earlier-day" : "golf-later-day"}
      style={({ pressed }) => [styles.dayButton, { backgroundColor: t.ghost }, day === null && styles.off, pressed && styles.pressed]}
    >
      {back ? <Ionicons name="chevron-back" size={16} color={t.text} /> : null}
      {label ? (
        <Text style={[typography.label, { color: t.text }]} numberOfLines={1}>
          {label}
        </Text>
      ) : null}
      {back ? null : <Ionicons name="chevron-forward" size={16} color={t.text} />}
    </Pressable>
  );
};

const CourseBoard = ({ course, title }: { course: string; title: string }) => {
  const t = useAppTheme();
  const offline = useOffline();
  const mine = useQuery(api.golf.myRound, { course });
  const { rows, hasMore, loadMore, loadingFirstPage, loadingMore } = usePagedQuery(api.golf.board, {
    scopeKey: `golf:${course}`,
    args: (cursor) => ({ course, paginationOpts: { numItems: PAGE_SIZE, cursor } }),
    rowsOf: (result) => result.page,
    keyOf: (row) => row.id,
  });
  const ranked = useMemo(() => withRanks(rows), [rows]);
  if (loadingFirstPage) {
    return offline ? <EmptyState icon="cloud-offline-outline" title="You're offline" message="Results show when you're back online." /> : <LoadingState />;
  }
  if (ranked.length === 0) {
    return <EmptyState icon="golf-outline" title={title} />;
  }
  return (
    <View style={styles.board}>
      {mine ? (
        <Card style={styles.mine}>
          <Text style={[typography.label, styles.who, { color: t.muted }]}>{isLong(course) ? "Your best" : "Your round"}</Text>
          <Text style={[typography.headline, { color: t.text }]} testID="golf-my-hits">
            {hitsLabel(mine.hits)}
          </Text>
          <View style={[styles.place, { backgroundColor: t.primarySoft }]}>
            <Text style={[typography.label, { color: t.text }]} testID="golf-my-place">
              {mine.rank === null ? "Outside the top 500" : ordinal(mine.rank)}
            </Text>
          </View>
        </Card>
      ) : null}
      <Card style={styles.list}>
        {ranked.map((row, index) => (
          <View key={row.id} style={[styles.row, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.separator }]} testID="golf-row">
            <View style={[styles.rank, { backgroundColor: row.rank <= 3 ? t.accentSoft : t.ghost }]}>
              <Text style={[typography.label, { color: row.rank <= 3 ? t.accent : t.muted }]}>{row.rank}</Text>
            </View>
            <Text style={[typography.body, styles.who, { color: t.text }, row.isMe && styles.me]} numberOfLines={1}>
              {leaderboardName(row)}
            </Text>
            <Text style={[typography.headline, { color: t.text }]}>{hitsLabel(row.score)}</Text>
          </View>
        ))}
      </Card>
      <LoadMoreFooter loadingMore={loadingMore} hasMore={hasMore} onLoadMore={loadMore} label="Load more" />
    </View>
  );
};

export type GolfTab = "daily" | "nine" | "eighteen";
const TABS = [
  { key: "daily", label: "Today's Hole" },
  { key: "nine", label: "9 Holes" },
  { key: "eighteen", label: "18 Holes" },
];

export const GolfBoards = ({ today, from, bottom = 0 }: { today: string; from: GolfTab; bottom?: number }) => {
  const t = useAppTheme();
  const [tab, setTab] = useState<string>(from);
  const [day, setDay] = useState(today);
  const around = useQuery(api.golf.daysAround, { day });
  const later = day === today ? null : around?.later && around.later < today ? around.later : today;
  const par = useMemo(() => courseFor(day).par, [day]);
  const mine = useQuery(api.golf.myRound, { course: day });
  return (
    <>
      <View style={styles.tabs}>
        <Segmented segments={TABS} active={tab} onChange={setTab} />
      </View>
      {tab === "daily" ? (
        <View style={styles.days}>
          <DayButton day={around?.earlier ?? null} today={today} side="back" onPress={setDay} />
          <View style={styles.dayTitle}>
            <Text style={[typography.headline, { color: t.text }]} testID="golf-results-day">
              {day === today ? "Today" : shortDay(day)}
            </Text>
            <Text style={[typography.caption, { color: t.muted }]}>{mine ? toPar(mine.hits, par) : `Par ${par}`}</Text>
          </View>
          <DayButton day={later} today={today} side="forward" onPress={setDay} />
        </View>
      ) : null}
      {tab === "daily" && day === today ? (
        <Text style={[typography.caption, styles.prize, { color: t.muted }]} testID="golf-prize">
          {`Fewest hits wins ${coinCount(GOLF_DAY_COINS)}, first in on a tie`}
        </Text>
      ) : null}
      <SharpScrollView contentContainerStyle={[styles.scroll, { paddingBottom: bottom + spacing.xl }]}>
        {tab !== "daily" ? (
          <CourseBoard key={tab} course={tab === "nine" ? NINE : EIGHTEEN} title="No scores yet" />
        ) : day === today ? (
          <CourseBoard key={day} course={day} title="No scores yet" />
        ) : (
          <CourseBoard key={day} course={day} title="No scores" />
        )}
      </SharpScrollView>
    </>
  );
};

export const GolfResults = ({ today, from, onClose }: { today: string; from: GolfTab; onClose: () => void }) => {
  const t = useAppTheme();
  const insets = useSafeAreaInsets();
  const signedOut = useSignedOut();
  return (
    <View style={[styles.screen, { backgroundColor: t.background, paddingTop: insets.top + spacing.sm }]} testID="golf-results">
      <View style={styles.header}>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close the results" testID="golf-results-close" style={({ pressed }) => [styles.close, { backgroundColor: t.ghost }, pressed && styles.pressed]}>
          <Ionicons name="close" size={22} color={t.text} />
        </Pressable>
        <Text style={[typography.title, { color: t.text }]} accessibilityRole="header">
          Golf results
        </Text>
      </View>
      {signedOut ? <GuestBoard game={null} /> : <GolfBoards today={today} from={from} bottom={insets.bottom} />}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { ...StyleSheet.absoluteFill, zIndex: 10 },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.md, width: "100%", maxWidth: 640, alignSelf: "center" },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  tabs: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md, width: "100%", maxWidth: 640, alignSelf: "center" },
  days: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.md, width: "100%", maxWidth: 640, alignSelf: "center" },
  dayButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, minWidth: 104, minHeight: 44, paddingHorizontal: spacing.md, borderRadius: 22 },
  dayTitle: { flex: 1, alignItems: "center" },
  prize: { textAlign: "center", paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  off: { opacity: 0.35 },
  pressed: { opacity: 0.7 },
  scroll: { paddingHorizontal: spacing.lg, width: "100%", maxWidth: 640, alignSelf: "center" },
  board: { gap: spacing.md },
  mine: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md },
  place: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.md },
  list: { paddingVertical: 0 },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md },
  rank: { minWidth: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  who: { flex: 1 },
  me: { fontWeight: "800" },
});

import { usePaginatedQuery } from "convex/react";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { api } from "@convex/_generated/api";
import { namesLine, peopleLine } from "@shared/reapGroups";
import { AdminOnly } from "@/components/reap/AdminOnly";
import { LinkCard } from "@/components/reap/LinkCard";
import { Btn, EmptyState, LoadingState, Muted, Screen, SectionTitle } from "@/components/ui";
import { StatusPill } from "@/components/ui/StatusPill";
import { backOr } from "@/lib/goBack";
import { dayOfKey } from "@/lib/sydneyTime";
import { spacing } from "@/theme";

const AT_ONCE = 30;
const TITLE = "All REAP groups";

const AllGroups = ({ onBack }: { onBack: () => void }) => {
  const { results, status, loadMore } = usePaginatedQuery(api.reapAdmin.list, {}, { initialNumItems: AT_ONCE });
  if (status === "LoadingFirstPage") return <LoadingState />;
  const campuses = [...new Set(results.map(({ campus }) => campus))];
  return (
    <Screen title={TITLE} onBack={onBack} maxWidth={720}>
      <View style={styles.page}>
        {results.length === 0 ? <EmptyState icon="people-outline" title="No REAP groups yet" message="Any leader can start one on the REAP screen." /> : null}
        {campuses.map((campus) => (
          <View key={campus ?? "none"} style={styles.section}>
            <SectionTitle>{campus ?? "No campus"}</SectionTitle>
            {results
              .filter((group) => group.campus === campus)
              .map((group) => (
                <LinkCard
                  key={group._id}
                  title={group.name}
                  note={group.leaders.length > 0 ? `Led by ${namesLine(group.leaders)}` : "Nobody leads this group"}
                  href={{ pathname: "/reap/all/[id]", params: { id: group._id } }}
                  testID="reap-all-group"
                >
                  <Muted>{group.study ?? "No study picked yet"}</Muted>
                  <Muted>{`${peopleLine(group.people)}. ${group.lastMet ? `Last met ${dayOfKey(group.lastMet)}.` : "No meetings yet."}`}</Muted>
                  {group.ended ? <StatusPill label="Ended" tone="quiet" /> : null}
                </LinkCard>
              ))}
          </View>
        ))}
        {status === "CanLoadMore" ? <Btn title="Show more" variant="ghost" onPress={() => loadMore(AT_ONCE)} /> : null}
      </View>
    </Screen>
  );
};

export default function AllReapGroupsScreen() {
  const router = useRouter();
  const back = () => backOr(router, "/reap");
  return (
    <AdminOnly title={TITLE} onBack={back}>
      <AllGroups onBack={back} />
    </AdminOnly>
  );
}

const styles = StyleSheet.create({
  page: { gap: spacing.md },
  section: { gap: spacing.sm },
});

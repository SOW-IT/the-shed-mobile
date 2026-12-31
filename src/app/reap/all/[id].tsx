import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { api } from "@convex/_generated/api";
import { peopleLine } from "@shared/reapGroups";
import { AdminOnly } from "@/components/reap/AdminOnly";
import { MeetingLine } from "@/components/reap/MeetingLine";
import { LEADS, PersonLine } from "@/components/reap/PersonLine";
import { useAttempt } from "@/components/reap/useAttempt";
import { Btn, Card, EmptyState, ErrorBanner, LoadingState, Muted, Screen, SectionTitle, Txt } from "@/components/ui";
import { backOr } from "@/lib/goBack";
import { spacing } from "@/theme";

const AT_ONCE = 20;

type Group = NonNullable<FunctionReturnType<typeof api.reapAdmin.get>>;

const Details = ({ group }: { group: Group }) => {
  const router = useRouter();
  const { results, status, loadMore } = usePaginatedQuery(api.reapAdmin.meetings, { groupId: group._id }, { initialNumItems: AT_ONCE });
  const takeOver = useMutation(api.reapAdmin.takeOver);
  const { error, busy, attempt } = useAttempt();
  const lead = async () => {
    if (await attempt(() => takeOver({ groupId: group._id }))) router.push({ pathname: "/reap/group/[id]", params: { id: group._id } });
  };
  return (
    <View style={styles.page}>
      {group.ended ? <Muted>This group has ended.</Muted> : null}
      <Txt>{group.study ? `Reading ${group.study}` : "No study picked yet"}</Txt>
      <ErrorBanner message={error} />
      {group.canTakeOver ? (
        <Card style={styles.takeOver}>
          <Txt>Nobody in this group can lead it. Lead it yourself, then make someone else a group leader.</Txt>
          <Btn title="Lead this group" loading={busy} onPress={() => void lead()} />
        </Card>
      ) : null}
      <SectionTitle>{peopleLine(group.people.length)}</SectionTitle>
      <Card style={styles.list}>
        {group.people.map(({ memberId, name, isLeader }) => (
          <PersonLine key={memberId} name={name} status={isLeader ? LEADS : undefined} />
        ))}
      </Card>
      <SectionTitle>Meetings</SectionTitle>
      {results.length === 0 && status !== "LoadingFirstPage" ? <Muted>None yet.</Muted> : null}
      {results.map((meeting) => (
        <MeetingLine key={meeting._id} meeting={meeting} names={meeting.names} />
      ))}
      {status === "CanLoadMore" ? <Btn title="Show more" variant="ghost" onPress={() => loadMore(AT_ONCE)} /> : null}
      <Muted>Notes on a study are private, so they aren&apos;t shown here.</Muted>
    </View>
  );
};

const OneGroup = ({ id, onBack }: { id: string; onBack: () => void }) => {
  const group = useQuery(api.reapAdmin.get, { groupId: id });
  if (group === undefined) return <LoadingState />;
  return (
    <Screen title={group?.name ?? "REAP group"} subtitle={group?.campus ?? undefined} onBack={onBack} maxWidth={720}>
      {group ? <Details group={group} /> : <EmptyState icon="people-outline" title="We couldn't find that group" message="The link may be wrong." />}
    </Screen>
  );
};

export default function AdminReapGroupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const back = () => backOr(router, "/reap/all");
  return (
    <AdminOnly title="REAP group" onBack={back}>
      <OneGroup id={String(id)} onBack={back} />
    </AdminOnly>
  );
}

const styles = StyleSheet.create({
  page: { gap: spacing.md },
  list: { paddingVertical: spacing.xs, gap: 0 },
  takeOver: { gap: spacing.md },
});

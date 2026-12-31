import { useMutation, useQuery } from "convex/react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { namesLine } from "@shared/reapGroups";
import { partName } from "@shared/studies";
import { GroupDetailsSheet } from "@/components/reap/GroupDetailsSheet";
import { GroupLink } from "@/components/reap/GroupLink";
import { GroupMeetings } from "@/components/reap/GroupMeetings";
import { type Group, GroupPeople } from "@/components/reap/GroupPeople";
import { LinkCard } from "@/components/reap/LinkCard";
import { PickStudySheet } from "@/components/reap/PickStudySheet";
import { useAttempt } from "@/components/reap/useAttempt";
import { InvitationCard } from "@/components/reap/YourGroups";
import { SignInPrompt } from "@/components/SignInPrompt";
import { Btn, ConfirmDialog, EmptyState, ErrorBanner, LoadingState, Muted, Screen, SectionTitle, Txt } from "@/components/ui";
import { useSignedOut } from "@/hooks/useSignedOut";
import { backOr } from "@/lib/goBack";
import { spacing } from "@/theme";

const readHref = (group: string, study: string, part: number) =>
  ({ pathname: "/reap/read/[group]", params: { group, study, part: String(part + 1) } }) as const;

const GroupStudy = ({ group }: { group: Group }) => {
  const [picking, setPicking] = useState(false);
  const { study } = group;
  return (
    <>
      <SectionTitle>{study?.title ?? "Study"}</SectionTitle>
      {study?.summary ? <Txt>{study.summary}</Txt> : null}
      {study ? null : <Muted>{group.canLead ? "Pick a study for the group to read." : "Your group's leader hasn't picked a study yet."}</Muted>}
      {study?.parts.map((part, index) => (
        <LinkCard key={part.id} title={partName(part, index)} href={readHref(group._id, study._id, index)} testID="reap-part" />
      ))}
      {group.canLead ? (
        <View style={styles.actions}>
          <Btn title={study ? "Start another study" : "Pick a study"} icon="reader-outline" variant="tonal" onPress={() => setPicking(true)} />
        </View>
      ) : null}
      {group.pastStudies.length > 0 ? (
        <>
          <SectionTitle>Earlier studies</SectionTitle>
          {group.pastStudies.map(({ _id, title }) => (
            <LinkCard key={_id} title={title} href={readHref(group._id, _id, 0)} />
          ))}
        </>
      ) : null}
      <PickStudySheet visible={picking} groupId={group._id} current={study?._id ?? null} onClose={() => setPicking(false)} />
    </>
  );
};

const GroupActions = ({ group, onLeft }: { group: Group; onLeft: () => void }) => {
  const update = useMutation(api.reapGroups.update);
  const end = useMutation(api.reapGroups.end);
  const leave = useMutation(api.reapGroups.leave);
  const { error, busy, attempt } = useAttempt();
  const [editing, setEditing] = useState(false);
  const [asking, setAsking] = useState<"end" | "leave" | null>(null);
  const groupId = group._id;
  const confirm = async () => {
    const ending = asking === "end";
    setAsking(null);
    if ((await attempt(() => (ending ? end({ groupId }) : leave({ groupId })))) && !ending) onLeft();
  };
  return (
    <>
      <ErrorBanner message={error} />
      <View style={styles.actions}>
        {group.canLead ? <Btn title="Edit group" icon="create-outline" variant="tonal" onPress={() => setEditing(true)} /> : null}
        <Btn title="Leave group" variant="ghost" disabled={busy} onPress={() => setAsking("leave")} />
        {group.canLead ? <Btn title="End group" variant="ghost" disabled={busy} onPress={() => setAsking("end")} /> : null}
      </View>
      <GroupDetailsSheet visible={editing} saved={group} onSave={({ name, campus }) => update({ groupId, name, campus })} onClose={() => setEditing(false)} />
      <ConfirmDialog
        visible={asking !== null}
        title={asking === "end" ? "End this group?" : "Leave this group?"}
        message={
          asking === "end"
            ? "Everyone can still read it, but nobody can join or change it. You can't start it again."
            : "You'll need the group's link or an invitation to come back."
        }
        confirmLabel={asking === "end" ? "End group" : "Leave"}
        onConfirm={() => void confirm()}
        onClose={() => setAsking(null)}
      />
    </>
  );
};

export default function ReapGroupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const signedOut = useSignedOut();
  const group = useQuery(api.reapGroups.get, { groupId: String(id) });
  const markSeen = useMutation(api.reapGroups.markSeen);
  const back = () => backOr(router, "/reap");
  const canOpen = !!group;
  const studyId = group && !group.invited ? group.study?._id : undefined;
  useEffect(() => {
    if (canOpen) void markSeen({ groupId: id as Id<"reapGroups"> }).catch(() => {});
  }, [canOpen, id, markSeen, studyId]);

  if (group === undefined && !signedOut) return <LoadingState />;
  if (!group) {
    return (
      <Screen title="REAP group" onBack={back}>
        {signedOut ? (
          <SignInPrompt what="page" />
        ) : (
          <EmptyState icon="people-outline" title="You're not in this group" message="Ask its leader for the group's link or an invitation." />
        )}
      </Screen>
    );
  }
  if (group.invited) {
    return (
      <Screen title={group.name} onBack={back} maxWidth={720}>
        <InvitationCard
          groupId={id as Id<"reapGroups">}
          words={group.leaders.length > 0 ? `You're invited to join ${group.name}, led by ${namesLine(group.leaders)}.` : `You're invited to join ${group.name}.`}
        />
      </Screen>
    );
  }
  return (
    <Screen title={group.name} subtitle={group.campusLabel ?? undefined} onBack={back} maxWidth={720}>
      <View style={styles.page}>
        {group.ended ? <Muted>This group has ended, so it can only be read.</Muted> : null}
        <GroupStudy group={group} />
        <GroupMeetings group={group} />
        <GroupPeople group={group} />
        {group.canLead ? <GroupLink group={group} /> : null}
        {group.ended ? null : <GroupActions group={group} onLeft={() => router.replace("/reap")} />}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { gap: spacing.md },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
});

import { useMutation, useQuery } from "convex/react";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { Btn, Card, EmptyState, ErrorBanner, LoadingState, SectionTitle, Txt } from "@/components/ui";
import { StatusPill } from "@/components/ui/StatusPill";
import { spacing } from "@/theme";
import { GroupDetailsSheet } from "./GroupDetailsSheet";
import { LinkCard } from "./LinkCard";
import { useAttempt } from "./useAttempt";

export const InvitationCard = ({ groupId, words, onJoined }: { groupId: Id<"reapGroups">; words: string; onJoined?: () => void }) => {
  const answer = useMutation(api.reapGroups.answerInvitation);
  const { error, busy, attempt } = useAttempt();
  const reply = async (join: boolean) => {
    if ((await attempt(() => answer({ groupId, join }))) && join) onJoined?.();
  };
  return (
    <Card style={styles.invitation}>
      <Txt style={{ fontWeight: "600" }}>{words}</Txt>
      <ErrorBanner message={error} />
      <View style={styles.actions}>
        <Btn title="Join" disabled={busy} onPress={() => void reply(true)} />
        <Btn title="No thanks" variant="ghost" disabled={busy} onPress={() => void reply(false)} />
      </View>
    </Card>
  );
};

export const YourGroups = () => {
  const router = useRouter();
  const mine = useQuery(api.reapGroups.mine);
  const me = useQuery(api.directory.me);
  const start = useMutation(api.reapGroups.start);
  const [starting, setStarting] = useState(false);
  if (!mine) return <LoadingState />;
  const open = (id: Id<"reapGroups">) => router.push({ pathname: "/reap/group/[id]", params: { id } });
  const current = mine.groups.filter(({ ended }) => !ended);
  const ended = mine.groups.filter((group) => group.ended);
  const none = mine.groups.length + mine.invitations.length === 0;
  return (
    <View style={styles.section}>
      <SectionTitle>Your groups</SectionTitle>
      {mine.invitations.map(({ _id, name, from }) => (
        <InvitationCard key={_id} groupId={_id} words={from ? `${from} invited you to ${name}.` : `You're invited to ${name}.`} onJoined={() => open(_id)} />
      ))}
      {[...current, ...ended].map((group) => (
        <LinkCard
          key={group._id}
          title={group.name}
          note={group.study ?? "No study picked yet"}
          label={[group.name, group.news ? "New" : null, group.campus, group.study, group.ended ? "Ended" : null].filter(Boolean).join(", ")}
          href={{ pathname: "/reap/group/[id]", params: { id: group._id } }}
          testID="reap-group-card"
        >
          {group.news || group.campus || group.ended ? (
            <View style={styles.pills}>
              {group.news ? <StatusPill label="New" tone="done" /> : null}
              {group.campus ? <StatusPill label={group.campus} tone="info" /> : null}
              {group.ended ? <StatusPill label="Ended" tone="quiet" /> : null}
            </View>
          ) : null}
        </LinkCard>
      ))}
      {none ? (
        <EmptyState
          icon="people-outline"
          title="No REAP groups yet"
          message={mine.canStart ? "Start one, then add people or share its link." : "Ask your group's leader for its link."}
        />
      ) : null}
      {mine.canStart ? (
        <View style={styles.actions}>
          <Btn title="Start a group" icon="add" variant="tonal" onPress={() => setStarting(true)} />
          {me?.isAdmin ? <Btn title="All groups" icon="people-outline" variant="ghost" onPress={() => router.push("/reap/all")} /> : null}
        </View>
      ) : null}
      <GroupDetailsSheet
        visible={starting}
        onSave={async (details) => {
          open(await start(details));
        }}
        onClose={() => setStarting(false)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  invitation: { gap: spacing.sm },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
});

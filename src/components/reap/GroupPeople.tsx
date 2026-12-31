import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { peopleLine } from "@shared/reapGroups";
import { Btn, Card, ConfirmDialog, ErrorBanner, IconButton, SectionTitle, Sheet } from "@/components/ui";
import { StatusPill } from "@/components/ui/StatusPill";
import { spacing } from "@/theme";
import { AddPeopleSheet } from "./AddPeopleSheet";
import { PersonLine } from "./PersonLine";
import { useAttempt } from "./useAttempt";

export type Group = Extract<NonNullable<FunctionReturnType<typeof api.reapGroups.get>>, { invited: false }>;
type Person = Group["people"][number];

export const GroupPeople = ({ group }: { group: Group }) => {
  const setLeader = useMutation(api.reapGroups.setLeader);
  const remove = useMutation(api.reapGroups.removePerson);
  const { error, busy, attempt } = useAttempt();
  const [adding, setAdding] = useState(false);
  const [managing, setManaging] = useState<Person | null>(null);
  const [removing, setRemoving] = useState<{ memberId: Id<"attendanceMembers">; name: string } | null>(null);
  const groupId = group._id;
  const lead = (person: Person, leads: boolean) => {
    setManaging(null);
    void attempt(() => setLeader({ groupId, memberId: person.memberId, leads }));
  };
  return (
    <>
      <SectionTitle>{peopleLine(group.people.length)}</SectionTitle>
      <ErrorBanner message={error} />
      <Card style={styles.list}>
        {group.people.map((person) => (
          <PersonLine key={person.memberId} name={person.isMe ? `${person.name} (you)` : person.name}>
            {person.isLeader ? <StatusPill label="Group leader" tone="info" /> : null}
            {group.canLead && (!person.isMe || person.isLeader) ? (
              <IconButton name="ellipsis-horizontal" size={44} disabled={busy} accessibilityLabel={`Change ${person.name}`} onPress={() => setManaging(person)} />
            ) : null}
          </PersonLine>
        ))}
        {group.waiting.map(({ memberId, name }) => (
          <PersonLine key={memberId} name={name}>
            <StatusPill label="Invited" tone="waiting" />
            <IconButton
              name="close"
              size={44}
              disabled={busy}
              accessibilityLabel={`Take back ${name}'s invitation`}
              onPress={() => void attempt(() => remove({ groupId, memberId }))}
            />
          </PersonLine>
        ))}
      </Card>
      {group.canLead ? (
        <View style={styles.actions}>
          <Btn title="Add people" icon="person-add-outline" variant="tonal" onPress={() => setAdding(true)} />
        </View>
      ) : null}
      <AddPeopleSheet visible={adding} groupId={groupId} onClose={() => setAdding(false)} />
      <Sheet visible={managing !== null} title={managing?.name ?? ""} onClose={() => setManaging(null)}>
        {managing ? (
          <View style={styles.choices}>
            {managing.isLeader ? (
              <Btn title="Stop being a group leader" variant="tonal" onPress={() => lead(managing, false)} />
            ) : (
              <>
                {managing.mayLead ? <Btn title="Make a group leader" variant="tonal" onPress={() => lead(managing, true)} /> : null}
                <Btn
                  title="Remove from the group"
                  variant="danger"
                  onPress={() => {
                    setRemoving(managing);
                    setManaging(null);
                  }}
                />
              </>
            )}
          </View>
        ) : null}
      </Sheet>
      <ConfirmDialog
        visible={removing !== null}
        title={`Remove ${removing?.name ?? ""}?`}
        message="They can't open the group any more. They can come back with the group's link or an invitation."
        confirmLabel="Remove"
        onConfirm={() => {
          if (removing) void attempt(() => remove({ groupId, memberId: removing.memberId }));
          setRemoving(null);
        }}
        onClose={() => setRemoving(null)}
      />
    </>
  );
};

const styles = StyleSheet.create({
  list: { paddingVertical: spacing.xs, gap: 0 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  choices: { gap: spacing.sm },
});

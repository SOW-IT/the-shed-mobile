import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { REAP_LIMITS } from "@shared/reapGroups";
import { Btn, ErrorBanner, Muted, SearchField, Sheet } from "@/components/ui";
import { StatusPill } from "@/components/ui/StatusPill";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { spacing } from "@/theme";
import { PersonLine } from "./PersonLine";
import { useAttempt } from "./useAttempt";

export const AddPeopleSheet = ({ visible, groupId, onClose }: { visible: boolean; groupId: Id<"reapGroups">; onClose: () => void }) => {
  const [search, setSearch] = useState("");
  const words = useDebouncedValue(search, 180).trim();
  const searching = visible && words.length >= REAP_LIMITS.searchMin;
  const people = useQuery(api.reapGroups.searchPeople, searching ? { groupId, search: words } : "skip");
  const add = useMutation(api.reapGroups.addPerson);
  const { error, busy, attempt, clear } = useAttempt();
  const close = () => {
    setSearch("");
    clear();
    onClose();
  };
  return (
    <Sheet visible={visible} title="Add people" onClose={close}>
      <View style={styles.sheet}>
        <Muted>Someone who uses The SHED gets an invitation. Anyone else is added straight away.</Muted>
        <SearchField value={search} onChangeText={setSearch} placeholder="Search members by name" loading={searching && people === undefined} />
        <ErrorBanner message={error} />
        {people?.length === 0 ? <Muted>{`Nobody on the member list matches "${words}". Share the group's link with them instead.`}</Muted> : null}
        {people?.map((person) => (
          <PersonLine key={person.memberId} name={person.name} note={person.campus ?? undefined}>
            {person.status === "in" ? (
              <StatusPill label="In the group" tone="done" />
            ) : person.status === "invited" ? (
              <StatusPill label="Invited" tone="waiting" />
            ) : (
              <Btn
                title={person.hasAccount ? "Invite" : "Add"}
                variant="tonal"
                disabled={busy}
                onPress={() => void attempt(() => add({ groupId, memberId: person.memberId }))}
              />
            )}
          </PersonLine>
        ))}
      </View>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  sheet: { gap: spacing.md },
});

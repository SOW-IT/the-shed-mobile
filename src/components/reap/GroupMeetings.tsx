import { usePaginatedQuery } from "convex/react";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { cameLine } from "@shared/reapGroups";
import { Btn, Muted, SectionTitle } from "@/components/ui";
import { dayOfKey } from "@/lib/sydneyTime";
import { spacing } from "@/theme";
import type { Group } from "./GroupPeople";
import { MeetingLine } from "./MeetingLine";
import { MeetingSheet } from "./MeetingSheet";

const FIRST = 4;
const MORE = 20;

export const GroupMeetings = ({ group }: { group: Group }) => {
  const { results, status, loadMore } = usePaginatedQuery(api.reapMeetings.list, { groupId: group._id }, { initialNumItems: FIRST });
  const [open, setOpen] = useState(false);
  const [meetingId, setMeetingId] = useState<Id<"reapMeetings"> | null>(null);
  const show = (id: Id<"reapMeetings"> | null) => {
    setMeetingId(id);
    setOpen(true);
  };
  return (
    <>
      <SectionTitle>Meetings</SectionTitle>
      {results.length === 0 && status !== "LoadingFirstPage" ? <Muted>None yet.</Muted> : null}
      {results.map((meeting) =>
        group.canLead ? (
          <Pressable
            key={meeting._id}
            accessibilityRole="button"
            accessibilityLabel={`Change ${dayOfKey(meeting.date)}, ${cameLine(meeting.came)}`}
            onPress={() => show(meeting._id)}
            style={({ pressed }) => pressed && { opacity: 0.85 }}
            testID="reap-meeting"
          >
            <MeetingLine meeting={meeting} />
          </Pressable>
        ) : (
          <MeetingLine key={meeting._id} meeting={meeting} />
        )
      )}
      <View style={styles.actions}>
        {group.canLead ? <Btn title="Add a meeting" icon="calendar-outline" variant="tonal" onPress={() => show(null)} /> : null}
        {status === "CanLoadMore" ? <Btn title="Show more" variant="ghost" onPress={() => loadMore(MORE)} /> : null}
      </View>
      <MeetingSheet visible={open} groupId={group._id} meetingId={meetingId} onClose={() => setOpen(false)} />
    </>
  );
};

const styles = StyleSheet.create({
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
});

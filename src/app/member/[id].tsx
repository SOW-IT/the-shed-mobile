import { useQuery } from "convex/react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { api } from "@convex/_generated/api";
import { sydneyDay } from "@/lib/sydneyTime";
import { attendanceLine, journeyYears } from "@shared/memberJourney";
import { meetingsLine } from "@shared/reapGroups";
import { SignInPrompt } from "@/components/SignInPrompt";
import { Btn, Card, EmptyState, LoadingState, Muted, Screen, SectionTitle, Txt } from "@/components/ui";
import { backOr } from "@/lib/goBack";
import { spacing, typography, useAppTheme } from "@/theme";

const EVENTS_AT_ONCE = 30;

const Row = ({ first, left, title, note }: { first: boolean; left: string; title: string; note?: string }) => {
  const t = useAppTheme();
  return (
    <View style={[styles.row, first ? null : { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.separator }]}>
      <Text style={[typography.caption, styles.left, { color: t.muted }]}>{left}</Text>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt style={{ fontWeight: "600" }}>{title}</Txt>
        {note ? <Muted>{note}</Muted> : null}
      </View>
    </View>
  );
};

export default function MemberProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [shown, setShown] = useState(EVENTS_AT_ONCE);
  const me = useQuery(api.directory.me);
  const own = !id || id === "me";
  const profile = useQuery(api.memberProfile.get, own ? {} : { memberId: String(id) });
  const groups = useQuery(api.reapMeetings.ofMember, own ? {} : { memberId: String(id) }) ?? [];
  const back = () => backOr(router, "/profile");

  if (profile === undefined || me === undefined) return <LoadingState />;
  if (profile === null) {
    return (
      <Screen title="Member profile" onBack={back}>
        {me === null ? (
          <SignInPrompt what="page" />
        ) : (
          <EmptyState
            icon={own ? "calendar-outline" : "lock-closed-outline"}
            title={own ? "Nothing to show yet" : "You can't open this profile"}
            message={
              own
                ? "What you've been to shows here after your first event. Been to one already? Ask a leader to match your account."
                : "Only leaders can see someone else's."
            }
          />
        )}
      </Screen>
    );
  }
  return (
    <Screen title={profile.name} subtitle={profile.campus ?? undefined} onBack={back} maxWidth={720}>
      {profile.journey.length > 0 ? (
        <>
          <SectionTitle>{profile.isMe ? "Your time at SOW" : "Their time at SOW"}</SectionTitle>
          <View testID="member-journey">
<Card style={styles.list}>
            {profile.journey.map((step, index) => (
              <Row key={`${step.from}-${step.label}`} first={index === 0} left={journeyYears(step)} title={step.label} />
            ))}
          </Card>
</View>
        </>
      ) : null}
      {groups.length > 0 ? (
        <>
          <SectionTitle>REAP groups</SectionTitle>
          <View testID="member-reap">
            <Card style={styles.list}>
              {groups.map((group, index) => (
                <Row
                  key={group.groupId}
                  first={index === 0}
                  left={group.ended ? "Ended" : !group.inGroup ? "Left" : group.leads ? "Leads" : "In"}
                  title={group.name}
                  note={group.meetings > 0 ? meetingsLine(group.meetings) : undefined}
                />
              ))}
            </Card>
          </View>
        </>
      ) : null}
      <SectionTitle>Attendance</SectionTitle>
      {profile.events.length === 0 ? (
        <EmptyState icon="calendar-outline" title="Nothing yet" message="Weeklies and events show here after sign-in." />
      ) : (
        <>
          <View testID="member-years">
<Card style={styles.list}>
            {profile.years.map((year, index) => (
              <Row key={year.year} first={index === 0} left={`${year.year}`} title={attendanceLine(year)} />
            ))}
          </Card>
</View>
          <View testID="member-events">
<Card style={styles.list}>
            {profile.events.slice(0, shown).map((event, index) => (
              <Row
                key={event._id}
                first={index === 0}
                left={sydneyDay(event.at)}
                title={event.name}
                note={[event.weekly ? "Weekly" : null, event.campuses].filter(Boolean).join(", ")}
              />
            ))}
          </Card>
</View>
          {profile.events.length > shown ? (
            <Btn title="Show more" variant="ghost" onPress={() => setShown((count) => count + EVENTS_AT_ONCE)} />
          ) : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { paddingVertical: spacing.xs, gap: 0 },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md },
  left: { width: 92 },
});

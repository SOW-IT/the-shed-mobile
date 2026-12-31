import { StyleSheet, View } from "react-native";
import { cameLine } from "@shared/reapGroups";
import { Card, Muted, Txt } from "@/components/ui";
import { dayOfKey } from "@/lib/sydneyTime";
import { spacing } from "@/theme";

type Meeting = { date: string; study: string | null; part: string | null; came: number };

export const MeetingLine = ({ meeting, names }: { meeting: Meeting; names?: readonly string[] }) => (
  <Card style={styles.card}>
    <View style={styles.words}>
      <Txt style={{ fontWeight: "700" }}>{dayOfKey(meeting.date)}</Txt>
      {meeting.part ? <Txt>{[meeting.study, meeting.part].filter(Boolean).join(", ")}</Txt> : null}
      <Muted>{names && names.length > 0 ? `${cameLine(meeting.came)}: ${names.join(", ")}` : cameLine(meeting.came)}</Muted>
    </View>
  </Card>
);

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center" },
  words: { flex: 1, gap: spacing.xs },
});

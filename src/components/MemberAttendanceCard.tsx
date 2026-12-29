import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "convex/react";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { api } from "@convex/_generated/api";
import { sydneyDay } from "@/lib/sydneyTime";
import { attendanceLine } from "@shared/memberJourney";
import { spacing, typography, useAppTheme } from "@/theme";
import { Card, Muted, Txt } from "./ui";

export const MemberAttendanceCard = ({ email, isMe }: { email?: string; isMe: boolean }) => {
  const t = useAppTheme();
  const router = useRouter();
  const summary = useQuery(api.memberProfile.summary, isMe ? {} : { email });
  if (!summary) return null;
  if (!summary.matched) {
    return (
      <Card>
        <Text style={[typography.label, { color: t.muted }]}>Attendance</Text>
        <Muted>
          {summary.email
            ? `To see what you've been to, ask a leader to add ${summary.email} to your details.`
            : "To see what you've been to, sign in with an account that shares your email."}
        </Muted>
      </Card>
    );
  }
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={isMe ? "See everything you've been to" : "See everything they've been to"}
      onPress={() => router.push({ pathname: "/member/[id]", params: { id: isMe ? "me" : summary.memberId } })}
      style={({ pressed }) => pressed && { opacity: 0.85 }}
      testID="attendance-card"
    >
      <Card style={styles.card}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[typography.label, { color: t.muted }]}>Attendance</Text>
          <Txt style={{ fontWeight: "700" }}>{attendanceLine(summary)}</Txt>
          {summary.since === null ? null : <Muted>{`Since ${sydneyDay(summary.since)}`}</Muted>}
        </View>
        <Ionicons name="chevron-forward" size={18} color={t.primary} />
      </Card>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: spacing.md },
});

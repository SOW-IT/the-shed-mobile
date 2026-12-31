import { ErrorBanner, Muted, Sheet, ToggleSwitch, Txt, errorMessage } from "@/components/ui";
import { spacing, typography, useAppTheme } from "@/theme";
import Ionicons from "@expo/vector-icons/Ionicons";
import type { DevotionalSharingLevel } from "@shared/devotionalGroups";
import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { api } from "../../../convex/_generated/api";
import { SharingLevelPicker } from "./SharingLevelPicker";

export const SharingSettingsSheet = ({
  visible,
  personalLevel,
  onClose,
}: {
  visible: boolean;
  personalLevel: DevotionalSharingLevel | null;
  onClose: () => void;
}) => {
  const t = useAppTheme();
  const profile = useQuery(api.profile.get, visible ? {} : "skip");
  const setPersonalSharing = useMutation(api.devotionalGroups.setPersonalSharingLevel);
  const setDevotionalReminders = useMutation(api.profile.setDevotionalReminders);
  const [error, setError] = useState<string | null>(null);

  const pickLevel = (level: DevotionalSharingLevel) => {
    setError(null);
    void setPersonalSharing({ level }).catch((e: unknown) => setError(errorMessage(e)));
  };

  return (
    <Sheet visible={visible} title="Sharing and reminders" onClose={onClose}>
      <View style={styles.wrap}>
        <View style={styles.section}>
          <Text style={[typography.headline, { color: t.text }]}>What you share</Text>
          <Muted>
            {personalLevel
              ? "Applies across all your groups. Others see the lower of this and the group's level."
              : "Following each group's level. Pick a level below to set your own limit across all groups."}
          </Muted>
          <SharingLevelPicker level={personalLevel} testID="personal-sharing" onPick={pickLevel} />
        </View>

        {profile?.isMe && profile.devotionalReminders !== null ? (
          <View style={[styles.reminderRow, { borderTopColor: t.separator }]}>
            <View style={[styles.levelIcon, { backgroundColor: t.accentSoft }]}>
              <Ionicons name="alarm-outline" size={17} color={t.accent} />
            </View>
            <View style={styles.rowText}>
              <Txt style={{ fontWeight: "600" }}>Devotional reminders</Txt>
              <Muted>8 pm reminder if you haven&apos;t done today&apos;s devotional.</Muted>
            </View>
            <ToggleSwitch
              accessibilityLabel="Devotional reminders"
              value={profile.devotionalReminders}
              onValueChange={(enabled) => {
                setError(null);
                void setDevotionalReminders({ enabled }).catch((e: unknown) =>
                  setError(errorMessage(e))
                );
              }}
              trackColor={{ false: t.ghost, true: t.primarySoft }}
              thumbColor={profile.devotionalReminders ? t.primary : t.faint}
            />
          </View>
        ) : null}

        <ErrorBanner message={error} />
      </View>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  wrap: { gap: spacing.lg },
  section: { gap: spacing.xs },
  rowText: { flex: 1, gap: 2 },
  levelIcon: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  reminderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});

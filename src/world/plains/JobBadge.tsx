import { memo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { JOB_INITIALS, JOBS, type Job } from "@shared/plainsJobs";
import { garden, hud, plains as colours } from "../palette";

export const JobBadge = memo(function JobBadge({ job, size = 16 }: { job: Job; size?: number }) {
  return (
    <View
      pointerEvents="none"
      accessible
      accessibilityLabel={JOBS[job].name}
      testID={`job-badge-${job}`}
      style={[
        styles.badge,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colours.jobBadges[job],
        },
      ]}
    >
      <Text style={[styles.text, { fontSize: Math.max(9, Math.round(size * 0.62)), lineHeight: Math.round(size * 0.82) }]}>
        {JOB_INITIALS[job]}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  badge: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: garden.ink,
  },
  text: {
    color: hud.card,
    fontWeight: "900",
    textAlign: "center",
  },
});

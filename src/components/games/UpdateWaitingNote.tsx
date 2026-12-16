import { subscribeUpdatePhase, updatePhase } from "@/lib/otaUpdateButton";
import { radius, spacing, typography, useAppTheme } from "@/theme";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useState, useSyncExternalStore } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const SHOW_MS = 5000;

const UPDATE_WAITING_WORDS = "Update ready: applies when you leave the game";

/**
 * A small note at the top of a game for a few seconds when an update has
 * downloaded and waits for the game to be left (an open game holds back the
 * restart). It never takes a touch and never stops the game.
 */
export const UpdateWaitingNote = ({ top }: { top?: number }) => {
  const t = useAppTheme();
  const insets = useSafeAreaInsets();
  const waiting = useSyncExternalStore(subscribeUpdatePhase, updatePhase, updatePhase) === "ready";
  // Shown each time an update starts waiting, then hidden after a moment.
  const [hidden, setHidden] = useState(false);
  const [seenWaiting, setSeenWaiting] = useState(waiting);
  if (seenWaiting !== waiting) {
    setSeenWaiting(waiting);
    setHidden(false);
  }
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setHidden(true), SHOW_MS);
    return () => clearTimeout(timer);
  }, [waiting]);
  if (!waiting || hidden) return null;
  return (
    <View style={[styles.wrap, { top: top ?? insets.top + spacing.xs }]} pointerEvents="none">
      <View
        style={[styles.pill, t.shadowFloat, { backgroundColor: t.card }]}
        accessibilityLiveRegion="polite"
        testID="update-waiting-note"
      >
        <Ionicons name="refresh" size={14} color={t.primary} />
        <Text style={[typography.label, { color: t.text }]} numberOfLines={1}>
          {UPDATE_WAITING_WORDS}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: spacing.md, right: spacing.md, alignItems: "center", zIndex: 10 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    maxWidth: "100%",
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
});

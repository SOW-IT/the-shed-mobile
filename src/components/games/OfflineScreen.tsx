import { AppIcon, Btn } from "@/components/ui";
import { spacing, typography, useAppTheme } from "@/theme";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

/**
 * Shown instead of the endless loading screen when the app starts without a
 * connection: The SHED can't load, but the games can. Kept apart from the
 * games so that the app can show it without loading them.
 */
export const OfflineScreen = ({ onPlay }: { onPlay: () => void }) => {
  const t = useAppTheme();
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: t.background }]}>
      <View style={styles.center} testID="offline-screen">
        <View style={[styles.icon, { backgroundColor: t.primarySoft }]}>
          <AppIcon name="cloud-offline-outline" size={28} color={t.dark ? t.text : t.primary} />
        </View>
        <Text style={[typography.title, { color: t.text, textAlign: "center" }]}>You&apos;re offline</Text>
        <Text style={[typography.body, { color: t.muted, textAlign: "center" }]}>
          The SHED will load as soon as you&apos;re back online.
        </Text>
        <Btn title="Play a game while you wait" icon="game-controller-outline" variant="tonal" onPress={onPlay} />
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
    padding: spacing.xxl,
    maxWidth: 420,
    alignSelf: "center",
  },
  icon: { width: 60, height: 60, borderRadius: 30, alignItems: "center", justifyContent: "center" },
});

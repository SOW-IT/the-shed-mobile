import { Btn, LoadingState } from "@/components/ui";
import { spacing, typography, useAppTheme } from "@/theme";
import { type ComponentProps, useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { preloadGames } from "./gameLoads";
import { lazyStage, useLazyStage } from "./lazyStage";

type OfflineGamesComponent = typeof import("./OfflineGames").OfflineGames;
type Props = ComponentProps<OfflineGamesComponent>;

/**
 * Loads the games for playing offline. They're over half a megabyte of the
 * web app, so the root layout no longer imports them: every page would load
 * them before its first screen. The app starts this once it's up instead
 * (`usePreloadOfflineGames`), while it's still online, since offline a web
 * page can't fetch code it hasn't loaded. The games themselves come with it
 * (`preloadGames`). A failed load can be tried again.
 */
const offlineGames = lazyStage(() => Promise.all([import("./OfflineGames").then(({ OfflineGames }) => OfflineGames), preloadGames()]).then(([games]) => games));

/** How long after the app is up to start loading the games, out of the way of its first screen. */
const PRELOAD_DELAY_MS = 1500;

/** Starts loading the offline games a moment after the app is up. */
export const usePreloadOfflineGames = () => {
  useEffect(() => {
    const timer = setTimeout(() => offlineGames.load().catch(() => undefined), PRELOAD_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);
};

/** `OfflineGames`, once it's loaded. */
export const LazyOfflineGames = (props: Props) => {
  const { stage: Games, failed, retry } = useLazyStage(offlineGames);
  if (Games) return <Games {...props} />;
  if (!failed) return <LoadingState />;
  return <GamesUnavailable onRetry={retry} onLeave={props.onLeave} />;
};

/** The games didn't load before the connection went: say so, rather than spin. */
const GamesUnavailable = ({ onRetry, onLeave }: { onRetry: () => void; onLeave: () => void }) => {
  const t = useAppTheme();
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: t.background }]}>
      <View style={styles.center} testID="offline-games-unavailable">
        <Text style={[typography.title, { color: t.text, textAlign: "center" }]}>The games didn&apos;t load</Text>
        <Text style={[typography.body, { color: t.muted, textAlign: "center" }]}>
          They need a connection the first time. Try again once you&apos;re back online.
        </Text>
        <Btn title="Try again" icon="refresh-outline" variant="tonal" onPress={onRetry} />
        <Btn title="Go back" variant="ghost" onPress={onLeave} />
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
});

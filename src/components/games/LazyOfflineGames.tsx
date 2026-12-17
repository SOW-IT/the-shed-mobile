import { Btn, LoadingState } from "@/components/ui";
import { spacing, typography, useAppTheme } from "@/theme";
import { type ComponentProps, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { preloadGames } from "./gameLoads";

type OfflineGamesComponent = typeof import("./OfflineGames").OfflineGames;
type Props = ComponentProps<OfflineGamesComponent>;

let gamesLoad: Promise<OfflineGamesComponent> | null = null;
let loadedGames: OfflineGamesComponent | null = null;

/**
 * Loads the games for playing offline. They're over half a megabyte of the
 * web app, so the root layout no longer imports them: every page would load
 * them before its first screen. The app starts this once it's up instead
 * (`usePreloadOfflineGames`), while it's still online, since offline a web
 * page can't fetch code it hasn't loaded. The games themselves come with it
 * (`preloadGames`). A failed load can be tried again.
 */
const preloadOfflineGames = () =>
  (gamesLoad ??= Promise.all([import("./OfflineGames").then(({ OfflineGames }) => OfflineGames), preloadGames()]).then(
    ([games]) => (loadedGames = games),
    (error: unknown) => {
      gamesLoad = null;
      throw error;
    }
  ));

/** How long after the app is up to start loading the games, out of the way of its first screen. */
const PRELOAD_DELAY_MS = 1500;

/** Starts loading the offline games a moment after the app is up. */
export const usePreloadOfflineGames = () => {
  useEffect(() => {
    const timer = setTimeout(() => preloadOfflineGames().catch(() => undefined), PRELOAD_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);
};

/** `OfflineGames`, once it's loaded. */
export const LazyOfflineGames = (props: Props) => {
  const [Games, setGames] = useState<OfflineGamesComponent | null>(() => loadedGames);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (Games) return;
    let live = true;
    preloadOfflineGames().then(
      (loaded) => live && setGames(() => loaded),
      () => live && setFailed(true)
    );
    return () => {
      live = false;
    };
  }, [Games, attempt]);
  if (Games) return <Games {...props} />;
  if (!failed) return <LoadingState />;
  return <GamesUnavailable onRetry={() => (setFailed(false), setAttempt((n) => n + 1))} onLeave={props.onLeave} />;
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

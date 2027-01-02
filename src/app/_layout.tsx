import { AppUpdatePrompt } from "@/components/AppUpdatePrompt";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ErrorReporter } from "@/components/ErrorReporter";
import { FrameRateReadout } from "@/components/FrameRateReadout";
import { OtaAutoUpdate } from "@/components/OtaAutoUpdate";
import { DevotionalSync } from "@/components/devotionals/DevotionalSync";
import { StudyNoteSync } from "@/components/reap/StudyNoteSync";
import { GameScoreSync } from "@/components/games/GameScoreSync";
import { GolfRoundSync } from "@/components/games/GolfRoundSync";
import { useHomeOrientation } from "@/components/games/landscape";
import { isSidewaysGame, turnsWithoutSlide } from "@/components/games/sidewaysGames";
import { AppPresence } from "@/hooks/useAppPresence";
import { LazyOfflineGames, usePreloadOfflineGames } from "@/components/games/LazyOfflineGames";
import { OfflineScreen } from "@/components/games/OfflineScreen";
import { OfflinePill } from "@/components/games/OfflinePill";
import { ReopenKeptGame } from "@/components/games/ReopenKeptGame";
import { AppSidebar } from "@/components/nav/AppSidebar";
import { useAppChromeHidden } from "@/components/nav/appChrome";
import { AppDrawer, NavDrawerProvider } from "@/components/nav/NavDrawer";
import { useWideLayout } from "@/components/nav/layout";
import { LoadingState } from "@/components/ui";
import { FONT_SOURCES } from "@/fonts";
import { useWebAuthCodeExchange } from "@/hooks/useGoogleSignIn";
import { useOffline } from "@/hooks/useOffline";
import { durations, useAppTheme } from "@/theme";
import { ConvexAuthProvider } from "@convex-dev/auth/react";
import { useConvexAuth } from "convex/react";
import { requireOptionalNativeModule } from "expo";
import { useFonts } from "expo-font";
import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider,
  usePathname,
  useRootNavigationState,
} from "expo-router";
import * as SecureStore from "expo-secure-store";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
import { Modal, Platform, StyleSheet, Text, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { CONVEX_URL } from "@/env";
import { notify } from "@/lib/notify";
import { ReconnectingConvexClient } from "@/lib/reconnectingClient";
import { alertGoogleRejected } from "@/lib/signInAlerts";

const DevMenuPreferences = requireOptionalNativeModule<{
  setPreferencesAsync(preferences: { showFloatingActionButton: boolean }): Promise<void>;
}>("DevMenuPreferences");

const convex = CONVEX_URL
  ? new ReconnectingConvexClient(CONVEX_URL, {
      unsavedChangesWarning: false,
    })
  : null;

const secureStorage = {
  getItem: (key: string) =>
    SecureStore.getItemAsync(key, {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
    }),
  setItem: (key: string, value: string) =>
    SecureStore.setItemAsync(key, value, {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
    }),
  removeItem: (key: string) => SecureStore.deleteItemAsync(key),
};

const ConfigurationErrorScreen = () => {
  const t = useAppTheme();
  return (
    <View style={[configErrorStyles.container, { backgroundColor: t.background }]}>
      <Text style={[configErrorStyles.title, { color: t.text }]}>Configuration error</Text>
      <Text style={[configErrorStyles.message, { color: t.muted }]}>
        Missing Convex configuration. Set EXPO_PUBLIC_CONVEX_URL and rebuild.
      </Text>
    </View>
  );
};

const configErrorStyles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    gap: 12,
  },
  title: { fontSize: 20, fontWeight: "800" },
  message: { textAlign: "center" },
});

const AuthGate = () => {
  const pathname = usePathname();
  const { isLoading } = useConvexAuth();
  const { busy, error, rejected, clearError, clearRejected } =
    useWebAuthCodeExchange();
  const offline = useOffline();
  const [playingOffline, setPlayingOffline] = useState(false);
  // Before anything can go offline: the games are loaded apart from the app.
  usePreloadOfflineGames();
  useEffect(() => {
    if (error && typeof window !== "undefined") {
      notify("Sign-in didn't finish", error);
      clearError();
    }
  }, [error, clearError]);
  useEffect(() => {
    if (!rejected || typeof window === "undefined") return;
    alertGoogleRejected();
    clearRejected();
  }, [rejected, clearRejected]);
  // Allow Spotify OAuth callbacks to render immediately.
  // Spotify authorization is handled separately from SHED authentication.
  if (pathname === "/spotify-callback") {
    return <RootStack />;
  }

  // Signed in but offline, the app would wait here for good. Offer the games.
  if (playingOffline) {
    return <LazyOfflineGames online={!isLoading && !busy && !offline} onLeave={() => setPlayingOffline(false)} />;
  }
  if ((isLoading || busy) && offline) return <OfflineScreen onPlay={() => setPlayingOffline(true)} />;
  return isLoading || busy ? <LoadingState /> : <RootStack />;
};

const RootStack = () => {
  const wide = useWideLayout();
  // The games and the World are full screen: no sidebar beside them. A
  // screen can also ask for it (the mahjong table, which hides the drawer too).
  const pathname = usePathname();
  const chromeHidden = useAppChromeHidden();
  const fullScreen = pathname.startsWith("/games") || pathname === "/world" || chromeHidden;
  const { isAuthenticated } = useConvexAuth();
  const offline = useOffline();
  const [playingOffline, setPlayingOffline] = useState(false);
  const offlineBack = useRef<() => boolean>(null);
  const rootState = useRootNavigationState();
  return (
    <NavDrawerProvider>
      <View style={rootStackStyles.row}>
        {wide && !fullScreen ? <AppSidebar /> : null}
        <View style={rootStackStyles.screens}>
          <Stack
            screenOptions={({ route }) => ({
              headerShown: false,
              animation: Platform.OS === "ios" && turnsWithoutSlide(route, rootState) ? "none" : "slide_from_right",
              animationDuration: durations.screen,
              gestureEnabled: true,
            })}
          >
            <Stack.Screen name="(tabs)" options={{ gestureEnabled: false }} />
            <Stack.Screen name="notifications" />
            <Stack.Screen name="person/[email]" />
            <Stack.Screen name="request/[id]" />
            <Stack.Screen name="design-requests/new" />
            <Stack.Screen name="design-requests/[id]" />
            <Stack.Screen name="grievances/new" />
            <Stack.Screen name="grievances/[id]" />
            <Stack.Screen name="event-requests/new" />
            <Stack.Screen name="event-requests/[id]/index" />
            <Stack.Screen name="event-requests/[id]/[form]" />
            <Stack.Screen name="attendance/event/[eventId]" />
            <Stack.Screen name="attendance/member/[key]" />
            <Stack.Screen name="member/[id]" />
            <Stack.Screen name="reap/study/[id]" />
            <Stack.Screen name="reap/edit/[id]" />
            <Stack.Screen name="reap/group/[id]" />
            <Stack.Screen name="reap/join/[token]" />
            <Stack.Screen name="reap/read/[group]" />
            <Stack.Screen name="reap/all/index" />
            <Stack.Screen name="reap/all/[id]" />
            <Stack.Screen name="review" />
            <Stack.Screen name="calendar-history" />
            <Stack.Screen name="edit-home" />
            <Stack.Screen name="announcements/[id]" />
            <Stack.Screen name="all" />
            <Stack.Screen name="checkin/[token]" />
            <Stack.Screen name="e2e-auth" />
            {/* No swipe back out of the World: you leave by tapping Leave in
                its menu. The hardware and browser back ask first (usePreventRemove). */}
            <Stack.Screen name="world" options={{ gestureEnabled: false }} />
            <Stack.Screen name="world-calendar" />
            <Stack.Screen name="world-praise" />
            <Stack.Screen name="world-devotionals" />
            <Stack.Screen name="devotionals/[date]" />
            <Stack.Screen name="devotionals/groups/[id]" />
            <Stack.Screen name="games/index" />
            {/* No swipe back from a game: a sideways swipe is a move in the game
                (Sky Shooter steers that way). The back button at the top left is
                the way out, and it asks first during a run. A sideways game
                opens and closes without the slide on an iPhone: the phone
                turning is the transition, and a slide at the same time could
                stick halfway (sidewaysGames.ts). */}
            <Stack.Screen
              name="games/[game]"
              options={({ route }) => ({
                gestureEnabled: false,
                ...(Platform.OS === "ios" && isSidewaysGame((route.params as { game?: string } | undefined)?.game) ? { animation: "none" as const } : {}),
              })}
            />
            <Stack.Screen name="games/leaderboard" />
            <Stack.Screen
              name="spotify-callback"
              options={{
                headerShown: false,
                animation: "none",
                gestureEnabled: false,
              }}
            />
          </Stack>
          <ReopenKeptGame />
        </View>
      </View>
      <OfflinePill onPlay={() => setPlayingOffline(true)} />
      {!wide && isAuthenticated && !chromeHidden ? <AppDrawer /> : null}
      {/* A modal over the app rather than a route: offline, a web page can't
          fetch a route it hasn't loaded. The modal keeps focus inside it. */}
      <Modal
        visible={playingOffline}
        animationType="fade"
        // The sideways games turn the phone to landscape inside it.
        supportedOrientations={ANY_ORIENTATION}
        // Android's back button. A game that asks before leaving takes it first.
        onRequestClose={() => {
          if (!offlineBack.current?.()) setPlayingOffline(false);
        }}
      >
        {/* A modal is its own window on iOS: measure its safe area again. */}
        <SafeAreaProvider>
          <LazyOfflineGames online={!offline} onLeave={() => setPlayingOffline(false)} canClose backRef={offlineBack} />
        </SafeAreaProvider>
      </Modal>
      <FrameRateReadout />
    </NavDrawerProvider>
  );
};

const ANY_ORIENTATION = ["portrait", "landscape-left", "landscape-right"] as const;

const rootStackStyles = StyleSheet.create({
  row: { flex: 1, flexDirection: "row" },
  screens: { flex: 1 },
});

export default function RootLayout() {
  useHomeOrientation();
  useEffect(() => {
    void DevMenuPreferences?.setPreferencesAsync({
      showFloatingActionButton: false,
    });
  }, []);
  const [fontsLoaded, fontError] = useFonts(FONT_SOURCES);
  const fontsReady = fontsLoaded || fontError !== null;
  const t = useAppTheme();
  const baseTheme = t.dark ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...baseTheme,
    colors: { ...baseTheme.colors, background: t.background },
  };
  const background = Platform.OS === "web" ? "transparent" : t.background;
  return (
    <ErrorBoundary>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <ThemeProvider value={navTheme}>
          <StatusBar style="auto" />
          <View style={{ flex: 1, backgroundColor: background }}>
            {!fontsReady ? null : convex ? (
              <ConvexAuthProvider
                client={convex}
                storage={Platform.OS === "web" ? undefined : secureStorage}
                shouldHandleCode={Platform.OS !== "web"}
              >
                <AuthGate />
                <ErrorReporter />
                <AppPresence />
                <GameScoreSync />
                <GolfRoundSync />
                <DevotionalSync />
                <StudyNoteSync />
                <AppUpdatePrompt />
                <OtaAutoUpdate />
              </ConvexAuthProvider>
            ) : (
              <ConfigurationErrorScreen />
            )}
          </View>
        </ThemeProvider>
      </GestureHandlerRootView>
    </ErrorBoundary>
  );
}

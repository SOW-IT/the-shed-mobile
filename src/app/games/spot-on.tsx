import { useSpotOnGame } from "@/components/games/gameLoads";
import { LoadingState } from "@/components/ui";
import { E2E_BUILD } from "@/env";
import { backOr } from "@/lib/goBack";
import { useLocalSearchParams, useNavigation, usePreventRemove, useRouter } from "expo-router";
import { useCallback, useLayoutEffect, useRef, useState } from "react";

export default function SpotOnScreen() {
  const router = useRouter();
  const { preview } = useLocalSearchParams<{ preview?: string }>();
  const navigation = useNavigation();
  // Test builds can open Spot On on a still moment (?preview=secret, guess,
  // call, reveal, scores or team-scores) for screenshots. Never in a store build.
  const testBuild = __DEV__ || E2E_BUILD;
  // Loaded on its own on the web (gameLoads), like the other games.
  const spotOn = useSpotOnGame();
  // No swipe back from the screen's left edge, as from the arcade games: the
  // back button is the way out (Daniel, 15 Dec 2026). Set here rather than in
  // the root layout, which every screen shares.
  useLayoutEffect(() => {
    navigation.setOptions({ gestureEnabled: false });
  }, [navigation]);
  // The browser's back is held, and asked about in
  // the screen's own dialog, the same as its back button (as Guess! does).
  const [asks, setAsks] = useState(0);
  const held = useRef<Parameters<typeof navigation.dispatch>[0] | null>(null);
  const letGo = usePreventRemove(spotOn !== undefined, ({ data }) => {
    held.current = data.action;
    setAsks((n) => n + 1);
  });
  const exit = () => {
    const action = held.current;
    held.current = null;
    letGo();
    if (action) navigation.dispatch(action);
    else backOr(router, "/games");
  };
  const onStay = useCallback(() => {
    held.current = null;
  }, []);
  if (!spotOn) return <LoadingState />;
  const still = testBuild && preview && spotOn.isSpotOnPreview(preview) ? preview : undefined;
  return <spotOn.SpotOnGame key={preview ?? ""} onExit={exit} guard={{ asks, onStay }} preview={still} />;
}

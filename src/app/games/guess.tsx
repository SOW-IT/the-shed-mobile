import { useGuessGame } from "@/components/games/gameLoads";
import { LoadingState } from "@/components/ui";
import { E2E_BUILD } from "@/env";
import { backOr } from "@/lib/goBack";
import { useLocalSearchParams, useNavigation, usePreventRemove, useRouter } from "expo-router";
import { useCallback, useLayoutEffect, useRef, useState } from "react";

export default function GuessScreen() {
  const router = useRouter();
  const { preview, seconds } = useLocalSearchParams<{ preview?: string; seconds?: string }>();
  const navigation = useNavigation();
  // Test builds can open Guess! on a still moment (?preview=play, got or
  // summary) for screenshots, or with short rounds (?seconds=5) for the
  // checks. Never in a store build.
  const testBuild = __DEV__ || E2E_BUILD;
  const short = Number(seconds);
  const roundSeconds = testBuild && Number.isInteger(short) && short > 0 && short <= 60 ? short : undefined;
  // Loaded on its own on the web (gameLoads), like the other games.
  const guess = useGuessGame();
  // No swipe back from the screen's left edge, as from the arcade games: the
  // back button is the way out (Daniel, 15 Dec 2026). Set here rather than in
  // the root layout, which every screen shares.
  useLayoutEffect(() => {
    navigation.setOptions({ gestureEnabled: false });
  }, [navigation]);
  // The browser's back is held, and asked about in
  // the screen's own dialog, the same as its back button. Not while it's
  // still loading: there's nothing to lose, and no dialog yet to ask in.
  const [asks, setAsks] = useState(0);
  const held = useRef<Parameters<typeof navigation.dispatch>[0] | null>(null);
  const letGo = usePreventRemove(guess !== undefined, ({ data }) => {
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
  if (!guess) return <LoadingState />;
  const still = testBuild && preview && guess.isGuessPreview(preview) ? preview : undefined;
  return <guess.GuessGame key={preview ?? ""} onExit={exit} guard={{ asks, onStay }} preview={still} seconds={roundSeconds} />;
}

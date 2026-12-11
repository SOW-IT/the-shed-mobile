import { GuessGame, isGuessPreview } from "@/components/games/GuessGame";
import { E2E_BUILD } from "@/env";
import { backOr } from "@/lib/goBack";
import { useLocalSearchParams, useNavigation, usePreventRemove, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";

export default function GuessScreen() {
  const router = useRouter();
  const { preview, seconds } = useLocalSearchParams<{ preview?: string; seconds?: string }>();
  const navigation = useNavigation();
  // Test builds can open Guess! on a still moment (?preview=play, got or
  // summary) for screenshots, or with short rounds (?seconds=5) for the
  // checks. Never in a store build.
  const testBuild = __DEV__ || E2E_BUILD;
  const still = testBuild && preview && isGuessPreview(preview) ? preview : undefined;
  const short = Number(seconds);
  const roundSeconds = testBuild && Number.isInteger(short) && short > 0 && short <= 60 ? short : undefined;
  // The browser's back and the iOS swipe back are held, always, and asked
  // about in the screen's own dialog, the same as its back button.
  const [asks, setAsks] = useState(0);
  const held = useRef<Parameters<typeof navigation.dispatch>[0] | null>(null);
  const letGo = usePreventRemove(true, ({ data }) => {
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
  return <GuessGame key={preview ?? ""} onExit={exit} guard={{ asks, onStay }} preview={still} seconds={roundSeconds} />;
}

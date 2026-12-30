import { useGuessGame } from "@/components/games/gameLoads";
import { LoadingState } from "@/components/ui";
import { E2E_BUILD } from "@/env";
import { useAskBeforeLeaving } from "@/components/games/useAskBeforeLeaving";
import { useLocalSearchParams } from "expo-router";

export default function GuessScreen() {
  const { preview, seconds } = useLocalSearchParams<{ preview?: string; seconds?: string }>();
  // Test builds can open Guess! on a still moment (?preview=play, got or
  // summary) for screenshots, or with short rounds (?seconds=5) for the
  // checks. Never in a store build.
  const testBuild = __DEV__ || E2E_BUILD;
  const short = Number(seconds);
  const roundSeconds = testBuild && Number.isInteger(short) && short > 0 && short <= 60 ? short : undefined;
  // Loaded on its own on the web (gameLoads), like the other games.
  const guess = useGuessGame();
  // Not while it's
  // still loading: there's nothing to lose, and no dialog yet to ask in.
  const { exit, guard } = useAskBeforeLeaving(guess !== undefined);
  if (!guess) return <LoadingState />;
  const still = testBuild && preview && guess.isGuessPreview(preview) ? preview : undefined;
  return <guess.GuessGame key={preview ?? ""} onExit={exit} guard={guard} preview={still} seconds={roundSeconds} />;
}

import { useSpotOnGame } from "@/components/games/gameLoads";
import { LoadingState } from "@/components/ui";
import { E2E_BUILD } from "@/env";
import { useAskBeforeLeaving } from "@/components/games/useAskBeforeLeaving";
import { useLocalSearchParams } from "expo-router";

export default function SpotOnScreen() {
  const { preview } = useLocalSearchParams<{ preview?: string }>();
  // Test builds can open Spot On on a still moment (?preview=secret, guess,
  // call, reveal, scores or team-scores) for screenshots. Never in a store build.
  const testBuild = __DEV__ || E2E_BUILD;
  // Loaded on its own on the web (gameLoads), like the other games.
  const spotOn = useSpotOnGame();
  const { exit, guard } = useAskBeforeLeaving(spotOn !== undefined);
  if (!spotOn) return <LoadingState />;
  const still = testBuild && preview && spotOn.isSpotOnPreview(preview) ? preview : undefined;
  return <spotOn.SpotOnGame key={preview ?? ""} onExit={exit} guard={guard} preview={still} />;
}

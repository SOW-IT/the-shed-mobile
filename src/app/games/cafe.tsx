import { useCafeTableGames } from "@/components/games/gameLoads";
import { LoadingState } from "@/components/ui";
import { useAskBeforeLeaving } from "@/components/games/useAskBeforeLeaving";
import { useLocalSearchParams } from "expo-router";

export default function CafeGamesScreen() {
  const { preview } = useLocalSearchParams<{ preview?: string }>();
  const { exit, guard } = useAskBeforeLeaving(true);
  const cafe = useCafeTableGames();
  if (!cafe) return <LoadingState />;
  // Keyed on the preview: a link to another preview while this screen is open
  // (the iOS checks open one after another) starts that game afresh.
  return <cafe.CafeTableGames key={preview ?? ""} onExit={exit} guard={guard} preview={preview} />;
}

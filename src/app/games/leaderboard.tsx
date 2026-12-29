import { LeaderboardScreen } from "@/components/games/LeaderboardMenu";
import { useSignedOut } from "@/hooks/useSignedOut";
import { routesToPlay } from "@/lib/games/gameStack";
import { backOr } from "@/lib/goBack";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { CommonActions } from "expo-router/react-navigation";
import { useEffect } from "react";
import { isBeatSong, showSong } from "@/lib/games/songBoard";
import { isGameId } from "../../../shared/games";

export default function LeaderboardRoute() {
  const router = useRouter();
  const navigation = useNavigation();
  const { game, song } = useLocalSearchParams<{ game?: string; song?: string }>();
  useEffect(() => {
    if (isBeatSong(song)) showSong(song);
  }, [song]);
  const signedOut = useSignedOut();
  // Play swaps the game and this leaderboard for the new game, so going
  // leaderboard → game → leaderboard → game never piles up screens, and back
  // from any game is the menu.
  const play = (next: string) => {
    const state = navigation.getState();
    if (!state) return router.push(`/games/${next}`);
    const routes = routesToPlay(state.routes, next);
    navigation.dispatch(CommonActions.reset({ ...state, routes, index: routes.length - 1 }));
  };
  // The game is the route's: no game is the hub, and `?game=hop` (a "just
  // beat you" push, or a row tapped on the hub) is that game's board. A link
  // while the screen is open changes only the param, and the board follows.
  // The same menu as the arcade's, on a screen of its own.
  const open = game === "golf" ? "golf" : game && isGameId(game) ? game : null;
  // Signed out there's no hub behind a board, only the same Sign in: back leaves.
  const toHub = open !== null && !signedOut;
  return (
    <LeaderboardScreen
      view={open ?? "hub"}
      onView={(next) => router.setParams({ game: next === "hub" ? undefined : next, song: undefined })}
      onBack={toHub ? () => router.setParams({ game: undefined, song: undefined }) : () => backOr(router, "/games")}
      backLabel={toHub ? "Back to the leaderboard" : "Go back"}
      onPlay={play}
      onPlayGolf={() => play("golf")}
    />
  );
}

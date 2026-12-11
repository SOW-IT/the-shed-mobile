import { useRestartHold } from "@/hooks/useRestartHold";
import { offlineStatus } from "@/lib/games/offlineStatus";
import { useState } from "react";
import type { GameId } from "../../../shared/games";
import type { LeaderboardView } from "@/lib/games/leaderboardMenu";
import { LoadingState } from "@/components/ui";
import { useCafeTableGames, useGameScreens, useGuessGame } from "./gameLoads";
import { GamesMenu, GamesNotice } from "./GamesMenu";
import { OnlineBanner } from "./OnlineBanner";
import { useInGameLeaderboard } from "./useInGameLeaderboard";
import { useMarkPlaying } from "./usePlayingNow";

/**
 * The games without the app around them, for when the app can't load. When
 * the connection comes back, a small "Online" note shows, the menu says
 * you're back online and its back button leads into The SHED; nothing takes
 * you out of a game on its own.
 */
export const OfflineGames = ({
  online,
  onLeave,
  canClose = false,
}: {
  online: boolean;
  onLeave: () => void;
  /** Whether the menu always has a back button to the app behind it. */
  canClose?: boolean;
}) => {
  const [view, setView] = useState<GameId | "cafe" | "guess" | "menu">("menu");
  const toMenu = () => setView("menu");
  // The menu's leaderboard page, kept here: the menu unmounts under a game,
  // and back from a game played from a board lands on that board.
  const [board, setBoard] = useState<LeaderboardView | null>(null);
  const game = view === "menu" || view === "cafe" || view === "guess" ? null : view;
  // Back online, a release may download and restart the app the moment it's
  // free (OtaAutoUpdate), which took players out of their game: it waits
  // until they leave the games.
  useRestartHold(true);
  const [seenOffline, setSeenOffline] = useState(!online);
  if (!online && !seenOffline) setSeenOffline(true);
  const status = offlineStatus({ online, seenOffline });
  // Back online in a game, you show on the Games list as playing it.
  useMarkPlaying(game, true);
  const leaderboard = useInGameLeaderboard(game, { onLeave: toMenu, onPlayOther: setView });
  // Loaded with the offline games (LazyOfflineGames), so they're here by now.
  const screens = useGameScreens();
  const cafe = useCafeTableGames();
  const guess = useGuessGame();
  if (view === "cafe") {
    if (!cafe) return <LoadingState />;
    return (
      <>
        <cafe.CafeTableGames onExit={toMenu} />
        <OnlineBanner />
      </>
    );
  }
  if (view === "guess") {
    if (!guess) return <LoadingState />;
    return (
      <>
        <guess.GuessGame onExit={toMenu} />
        <OnlineBanner />
      </>
    );
  }
  if (game) {
    if (!screens) return <LoadingState />;
    const Game = screens[game];
    return (
      <>
        {/* Keyed on the game too, so Play on another game's board starts that one fresh. */}
        <Game
          key={`${game}:${leaderboard.run}`}
          active={!leaderboard.shown}
          onExit={toMenu}
          onLeaderboard={leaderboard.open}
        />
        {leaderboard.overlay}
      </>
    );
  }
  return (
    <GamesMenu
      onOpen={setView}
      board={board}
      onBoard={setBoard}
      onBack={canClose || online ? onLeave : undefined}
      intro={
        status === "offline" ? (
          <GamesNotice testID="offline-notice">You&apos;re offline.</GamesNotice>
        ) : status === "back-online" ? (
          <GamesNotice testID="online-notice">You&apos;re back online.</GamesNotice>
        ) : null
      }
    />
  );
};

import { useState } from "react";
import type { GameId } from "../../../shared/games";
import { CafeTableGames } from "./CafeTableGames";
import { GAME_SCREENS } from "./gameScreens";
import { GamesMenu, GamesNotice } from "./GamesMenu";
import { useInGameLeaderboard } from "./useInGameLeaderboard";
import { useMarkPlaying } from "./usePlayingNow";

/**
 * The games without the app around them, for when the app can't load. When
 * the connection comes back, a small "Online" note shows and the menu's back
 * button leads into The SHED; nothing takes you out of a game on its own.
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
  const [view, setView] = useState<GameId | "cafe" | "menu">("menu");
  const toMenu = () => setView("menu");
  const game = view === "menu" || view === "cafe" ? null : view;
  // Back online in a game, you show on the Games list as playing it.
  useMarkPlaying(game, true);
  const leaderboard = useInGameLeaderboard(game, { onLeave: toMenu, onPlayOther: setView });
  if (view === "cafe") return <CafeTableGames onExit={toMenu} />;
  if (game) {
    const Game = GAME_SCREENS[game];
    return (
      <>
        {/* Keyed on the game too, so Play on another game's board starts that one fresh. */}
        <Game key={`${game}:${leaderboard.run}`} onExit={toMenu} onLeaderboard={leaderboard.open} />
        {leaderboard.overlay}
      </>
    );
  }
  return (
    <GamesMenu
      onOpen={setView}
      onBack={canClose || online ? onLeave : undefined}
      intro={
        online ? null : <GamesNotice testID="offline-notice">You&apos;re offline.</GamesNotice>
      }
    />
  );
};

import { useState } from "react";
import type { GameId } from "../../../shared/games";
import { CafeTableGames } from "./CafeTableGames";
import { GAME_SCREENS } from "./gameScreens";
import { GamesMenu, GamesNotice } from "./GamesMenu";
import { Leaderboard } from "./Leaderboard";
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
  const [view, setView] = useState<GameId | "leaderboard" | "cafe" | "menu">("menu");
  // The leaderboard's board: the game it was opened from, or none for the hub of them all.
  const [boardGame, setBoardGame] = useState<GameId | null>(null);
  const toMenu = () => setView("menu");
  const open = (target: GameId | "leaderboard" | "cafe") => {
    if (target === "leaderboard") setBoardGame(null);
    setView(target);
  };
  // Back online in a game, you show on the Games list as playing it.
  useMarkPlaying(view === "leaderboard" || view === "menu" || view === "cafe" ? null : view, true);
  if (view === "leaderboard") return <Leaderboard game={boardGame} onGame={setBoardGame} onBack={toMenu} onPlay={setView} />;
  if (view === "cafe") return <CafeTableGames onExit={toMenu} />;
  if (view !== "menu") {
    const game = view;
    const Game = GAME_SCREENS[game];
    return (
      <Game
        onExit={toMenu}
        onLeaderboard={() => {
          setBoardGame(game);
          setView("leaderboard");
        }}
      />
    );
  }
  return (
    <GamesMenu
      onOpen={open}
      onBack={canClose || online ? onLeave : undefined}
      intro={
        online ? null : <GamesNotice testID="offline-notice">You&apos;re offline.</GamesNotice>
      }
    />
  );
};

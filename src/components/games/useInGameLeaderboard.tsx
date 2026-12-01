import { useState, type ReactNode } from "react";
import type { GameId } from "../../../shared/games";
import { inGamePlay } from "@/lib/games/leaderboardMenu";
import { LeaderboardScreen } from "./LeaderboardMenu";

/**
 * A game's Leaderboard button: the leaderboard's menu over the game, on that
 * game's board, rather than a screen of its own. Its back arrow leaves the
 * game, the same as the game's Go back, to wherever the game was opened from.
 * Play on this game's board starts a new run (`run` changes: key the game on
 * it); Play on another game's board goes to that game. `shown` says the
 * menu is up: the game behind it takes no input then (its keys would start
 * a run nobody can see).
 */
export const useInGameLeaderboard = (
  game: GameId | null,
  { onLeave, onPlayOther }: { onLeave: () => void; onPlayOther: (game: GameId) => void }
): { open: () => void; run: number; shown: boolean; overlay: ReactNode } => {
  const [board, setBoard] = useState<GameId | null>(null);
  const [run, setRun] = useState(0);
  const play = (next: GameId) => {
    setBoard(null);
    if (inGamePlay(game, next) === "switch") return onPlayOther(next);
    setRun((n) => n + 1);
  };
  const overlay = board ? (
    <LeaderboardScreen
      view={board}
      // Only a board's logos change it here: back is for leaving, so there's no hub.
      onView={(view) => {
        if (view !== "hub") setBoard(view);
      }}
      onBack={() => {
        setBoard(null);
        onLeave();
      }}
      backLabel="Leave the game"
      onPlay={play}
    />
  ) : null;
  return { open: () => setBoard(game), run, shown: board !== null, overlay };
};

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { GameId } from "../../../shared/games";
import { inGamePlay, type LeaderboardView } from "@/lib/games/leaderboardMenu";
import { LeaderboardScreen } from "./LeaderboardMenu";

/**
 * The leaderboard a game shows over itself from the trophy at the top of its
 * screen (GameFrame draws it): `view` is the board shown, null while it's
 * closed. Back closes it to the game where you were; Play on another game's
 * board goes to that game.
 */
type BoardPeek = {
  view: LeaderboardView | null;
  open: () => void;
  onView: (view: LeaderboardView) => void;
  close: () => void;
  playOther: (game: GameId) => void;
};

const BoardPeekContext = createContext<BoardPeek | null>(null);

/** Around a game screen: its trophy opens the board `peek` holds (useInGameLeaderboard). */
export const BoardPeekProvider = BoardPeekContext.Provider;

/** The game screen's board over the game, or null where a game has none. */
export const useBoardPeek = () => useContext(BoardPeekContext);

/**
 * A game's Leaderboard button: the leaderboard's menu over the game, on that
 * game's board, rather than a screen of its own. Its back arrow leaves the
 * game, the same as the game's Go back, to wherever the game was opened from.
 * Play on this game's board starts a new run (`run` changes: key the game on
 * it); Play on another game's board goes to that game. `shown` says the
 * menu, or the board over the game (`peek`, for BoardPeekProvider), is up:
 * the game behind takes no input then (its keys would start a run nobody can
 * see).
 */
export const useInGameLeaderboard = (
  game: GameId | null,
  { onLeave, onPlayOther }: { onLeave: () => void; onPlayOther: (game: GameId) => void }
): { open: () => void; run: number; shown: boolean; overlay: ReactNode; peek: BoardPeek | null } => {
  const [board, setBoard] = useState<GameId | null>(null);
  const [peek, setPeek] = useState<LeaderboardView | null>(null);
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
        if (view !== "hub" && view !== "golf") setBoard(view);
      }}
      onBack={() => {
        setBoard(null);
        onLeave();
      }}
      backLabel="Leave the game"
      onPlay={play}
    />
  ) : null;
  // The same value while the board is: a new one each render would draw every game frame again.
  const playOther = useRef(onPlayOther);
  useEffect(() => {
    playOther.current = onPlayOther;
  });
  const value = useMemo<BoardPeek | null>(
    () =>
      game
        ? {
            view: peek,
            open: () => setPeek(game),
            onView: (view) => {
              if (view !== "hub") setPeek(view);
            },
            close: () => setPeek(null),
            playOther: (next) => {
              setPeek(null);
              playOther.current(next);
            },
          }
        : null,
    [game, peek]
  );
  return { open: () => setBoard(game), run, shown: board !== null || peek !== null, overlay, peek: value };
};

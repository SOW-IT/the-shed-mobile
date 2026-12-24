import { useRestartHold } from "@/hooks/useRestartHold";
import { offlineStatus } from "@/lib/games/offlineStatus";
import { gameToReopen, saveId } from "@/lib/games/keptGame";
import { allKept, noteReopened, reopenedSave } from "@/lib/games/keptGameStore";
import { type Ref, useImperativeHandle, useState } from "react";
import type { GameId } from "../../../shared/games";
import type { LeaderboardView } from "@/lib/games/leaderboardMenu";
import { LoadingState } from "@/components/ui";
import { useCafeTableGames, useGameScreens, useGuessGame, useSpotOnGame } from "./gameLoads";
import { GamesMenu, GamesNotice } from "./GamesMenu";
import { LazyGolf } from "./LazyGolf";
import { OnlineBanner } from "./OnlineBanner";
import { BoardPeekProvider, useInGameLeaderboard } from "./useInGameLeaderboard";
import { useMarkPlaying } from "./usePlayingNow";

/** The game the app closed in, to open straight back into (once per save, as ReopenKeptGame does). */
const reopenKept = (): GameId | "cafe" | "guess" | "spot-on" | "menu" => {
  // The World isn't among the offline games: its café game waits for the World, online.
  const kept = gameToReopen(allKept().filter((one) => one.kind !== "world-cafe"), Date.now(), reopenedSave());
  if (!kept || kept.kind === "world-cafe") return "menu";
  noteReopened(saveId(kept));
  return kept.kind;
};

/** Offline there's no navigation held back for a party game to let go of. */
const nothingHeld = () => undefined;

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
  backRef,
}: {
  online: boolean;
  onLeave: () => void;
  /** Whether the menu always has a back button to the app behind it. */
  canClose?: boolean;
  /**
   * Android's back button, which goes to the modal around the games and not
   * to them. Returns whether the games took it (the party games ask before leaving).
   */
  backRef?: Ref<() => boolean>;
}) => {
  // Straight back into a game the app closed in (an update's restart, iOS closing it), as on a cold start online (ReopenKeptGame).
  const [view, setView] = useState<GameId | "cafe" | "guess" | "spot-on" | "golf" | "menu">(reopenKept);
  const toMenu = () => setView("menu");
  // The menu's leaderboard page, kept here: the menu unmounts under a game,
  // and back from a game played from a board lands on that board.
  const [board, setBoard] = useState<LeaderboardView | null>(null);
  const game = view === "menu" || view === "cafe" || view === "guess" || view === "spot-on" || view === "golf" ? null : view;
  // Back online, a release may download and restart the app the moment it's
  // free (OtaAutoUpdate), which took players out of their game: it waits
  // until they leave the games (or, as for any game, a long time away).
  useRestartHold(true, { game: true });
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
  const spotOn = useSpotOnGame();
  const [partyAsks, setPartyAsks] = useState(0);
  useImperativeHandle(backRef, () => () => {
    if (!((view === "guess" && guess) || (view === "spot-on" && spotOn))) return false;
    setPartyAsks((n) => n + 1);
    return true;
  }, [view, guess, spotOn]);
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
        <guess.GuessGame onExit={toMenu} guard={{ asks: partyAsks, onStay: nothingHeld }} />
        <OnlineBanner />
      </>
    );
  }
  if (view === "spot-on") {
    if (!spotOn) return <LoadingState />;
    return (
      <>
        <spotOn.SpotOnGame onExit={toMenu} guard={{ asks: partyAsks, onStay: nothingHeld }} />
        <OnlineBanner />
      </>
    );
  }
  if (view === "golf") {
    return (
      <>
        <LazyGolf onExit={toMenu} />
        <OnlineBanner />
      </>
    );
  }
  if (game) {
    if (!screens) return <LoadingState />;
    const Game = screens[game];
    return (
      <BoardPeekProvider value={leaderboard.peek}>
        {/* Keyed on the game too, so Play on another game's board starts that one fresh. */}
        <Game
          key={`${game}:${leaderboard.run}`}
          active={!leaderboard.shown}
          onExit={toMenu}
          onLeaderboard={leaderboard.open}
        />
        {leaderboard.overlay}
      </BoardPeekProvider>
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

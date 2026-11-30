import { CAFE_GAMES, cafeTableOf, isCafeGameKind, playingLine, playingTag, type Side, type Winner } from "../../shared/cafeGames";
import { lastSowing } from "../../shared/cafeMancala";
import { mismatchShown } from "../lib/games/cafePick";

export type PlayingTag = { tag: string; icon: string; with: string };

export type CafeChallengeView = {
  id: string;
  kind?: string;
  other: string | null;
  otherName: string;
  picked: "me" | "them" | "nobody";
  table?: string;
  expiresAt: number;
};

type Seated = { memberId: string; isMe: boolean; seat?: string };

export const shownChallenge = <C extends CafeChallengeView>(
  challenges: readonly C[],
  { now, people, dismissed }: { now: number; people: readonly Seated[]; dismissed: ReadonlySet<string> }
): C | null => {
  const me = people.find((p) => p.isMe);
  const stillAtTable = (c: C) => {
    if (c.table === undefined || c.picked !== "nobody") return true;
    const them = people.find((p) => p.memberId === c.other);
    return cafeTableOf(me?.seat) === c.table && cafeTableOf(them?.seat) === c.table;
  };
  const live = challenges.filter((c) => c.expiresAt > now && c.other !== null && !dismissed.has(`${c.id}:${c.picked}`) && stillAtTable(c));
  return live.find((c) => c.picked === "them") ?? live[0] ?? null;
};

export const gameLabel = (kind: string | undefined) => (kind !== undefined && isCafeGameKind(kind) ? CAFE_GAMES[kind].label : "a game");
export const gameIcon = (kind: string | undefined) => (kind !== undefined && isCafeGameKind(kind) ? CAFE_GAMES[kind].icon : "🎲");

export const challengeTitle = (c: CafeChallengeView) =>
  c.picked === "nobody"
    ? `Play ${c.otherName}?`
    : c.picked === "me"
      ? `Asked ${c.otherName}`
      : `${c.otherName} wants to play`;

type Playing = { id: string; a: string; b: string; kind: string };

export const playingByPerson = (games: readonly Playing[], nameOf: (memberId: string) => string) => {
  const tags = new Map<string, PlayingTag>();
  const lines = new Map<string, string>();
  for (const game of games) {
    tags.set(game.a, { tag: playingTag(game.kind, nameOf(game.b)), icon: gameIcon(game.kind), with: game.b });
    tags.set(game.b, { tag: playingTag(game.kind, nameOf(game.a)), icon: gameIcon(game.kind), with: game.a });
    lines.set(game.a, playingLine(game.kind));
    lines.set(game.b, playingLine(game.kind));
  }
  return { tags, lines };
};

export const gameToWatch = (games: readonly Playing[], memberId: string | undefined) =>
  memberId === undefined ? undefined : games.find((game) => game.a === memberId || game.b === memberId)?.id;

type GameResult = { winner: Winner; why: "played" | "timeout" | "left" | "gaveUp" | "abandoned" };

export const resultWords = (result: GameResult, side: Side, opponentName: string) => {
  const won = result.winner === side;
  const title = result.winner === "draw" ? "Draw" : won ? "You win" : `${opponentName} wins`;
  const loser = won ? opponentName : "You";
  const detail =
    result.why === "abandoned"
      ? "You both left."
      : result.why === "timeout"
        ? `${loser} ran out of time.`
        : result.why === "left"
          ? `${loser} left the Café.`
          : result.why === "gaveUp"
            ? `${loser} gave up.`
            : null;
  return { title, detail, won: result.winner !== "draw" && won };
};

export const watcherResultWords = (result: GameResult, names: Record<Side, string>) => {
  const title = result.winner === "draw" ? "Draw" : `${names[result.winner]} wins`;
  const loser = result.winner === "draw" ? null : names[result.winner === "a" ? "b" : "a"];
  const detail =
    result.why === "abandoned"
      ? "They both left."
      : loser === null
        ? null
        : result.why === "timeout"
          ? `${loser} ran out of time.`
          : result.why === "left"
            ? `${loser} left the Café.`
            : result.why === "gaveUp"
              ? `${loser} gave up.`
              : null;
  return { title, detail, won: false };
};

export const watcherTurnWords = (turn: Side, names: Record<Side, string>) => `${names[turn]}'s turn`;

export const watchersWords = (count: number) => `${count} watching`;

export const LOW_TIME_MS = 10_000;

export const lowTimeDelay = (endsAt: number, now: number) => Math.max(0, endsAt - now - LOW_TIME_MS);

export const lowTimeLevel = (endsAt: number, now: number) => Math.min(1, Math.max(0, 1 - (endsAt - now) / LOW_TIME_MS));

export type TurnMark = { mine: boolean; endsAt: number };

export const turnStarts = (before: TurnMark | null, now: TurnMark) =>
  now.mine && (before === null || !before.mine || before.endsAt !== now.endsAt);

export const turnEdge = (game: { result?: unknown; board: { turn: Side } }, side: Side): "mine" | "theirs" | "none" =>
  game.result !== undefined ? "none" : game.board.turn === side ? "mine" : "theirs";

export const freshSay = (say: { text: string; at: number } | undefined, now: number, bubbleMs: number) =>
  say !== undefined && now - say.at < bubbleMs ? say.text : null;

/**
 * The note when the last move left someone without a move (Reversi), so the
 * other goes again; `side` is null for someone watching.
 */
export const passWords = (passed: Side | undefined, side: Side | null, names: Record<Side, string>) => {
  if (passed === undefined) return null;
  const goes = passed === "a" ? "b" : "a";
  if (side === null) return `${names[passed]} has no move, so ${names[goes]} goes again.`;
  return passed === side ? `You have no move, so ${names[goes]} goes again.` : `${names[passed]} has no move, so you go again.`;
};

export const turnWords = (turn: Side, side: Side, opponentName: string) => (turn === side ? "Your turn" : `${opponentName}'s turn`);

export const secondsLeft = (endsAt: number, now: number) => Math.max(0, Math.ceil((endsAt - now) / 1000));

export const rematchWords = (rematch: Side | undefined, side: Side, opponentName: string) =>
  rematch === undefined ? null : rematch === side ? `Waiting for ${opponentName}` : `${opponentName} wants a rematch`;

/**
 * Mancala's note on the last sowing (an extra turn, or a capture), or null;
 * `side` is null for someone watching.
 */
export const sowWords = (board: { cells: readonly number[]; before?: readonly number[]; last?: number }, side: Side | null, names: Record<Side, string>) => {
  const play = lastSowing(board);
  if (!play) return null;
  const mover: Side = play.mover === 1 ? "a" : "b";
  const you = mover === side;
  if (play.again) return you ? "Last stone in your store: you go again." : `Last stone in ${names[mover]}'s store: ${names[mover]} goes again.`;
  if (play.captured > 0) return `${you ? "You" : names[mover]} captured ${play.captured} stones.`;
  return null;
};

/**
 * Memory Match's note on the last turn (a pair found, or two that didn't
 * match), or null; `side` is null for someone watching.
 */
export const memoryWords = (board: { cells: readonly number[]; turn: Side; flipped?: readonly number[]; faces?: readonly number[] }, side: Side | null, names: Record<Side, string>) => {
  if (!board.flipped || !board.faces) return null;
  const missed = mismatchShown(board);
  const mover: Side = missed ? (board.turn === "a" ? "b" : "a") : board.turn;
  const you = mover === side;
  if (missed) return you ? "No match." : `${names[mover]}: no match.`;
  return you ? "You found a pair: go again." : `${names[mover]} found a pair and goes again.`;
};

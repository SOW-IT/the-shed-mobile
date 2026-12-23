import { ordinal, PLACE_COINS } from "./coins";
import { boardTitle, gameOfBoard, songOfBoard, type ScoreGameId } from "./games";

const TOP_PLACES = PLACE_COINS.length;

export type Beaten = { email: string; place: number };

export const beatenInTop = (
  board: readonly { email: string; score: number }[],
  player: string,
  previous: number | null,
  score: number
): Beaten[] =>
  board.flatMap((row) => {
    if (row.email === player || row.score >= score || (previous !== null && previous > row.score)) return [];
    const place = 1 + board.filter((other) => other.score > row.score).length;
    return place <= TOP_PLACES ? [{ email: row.email, place: place + 1 }] : [];
  });

const boardUrl = (board: ScoreGameId): string => {
  const song = songOfBoard(board);
  return `/games/leaderboard?game=${gameOfBoard(board)}${song ? `&song=${song}` : ""}`;
};

const inGame = (board: ScoreGameId): string => (songOfBoard(board) ? `Beat's ${boardTitle(board)}` : boardTitle(board));

export const beatenPush = (name: string, game: ScoreGameId, place: number) => ({
  title: `${name} just beat you in ${inGame(game)}`,
  body: place <= TOP_PLACES ? `You're now ${ordinal(place)}` : `You're out of the top ${TOP_PLACES}`,
  url: boardUrl(game),
});

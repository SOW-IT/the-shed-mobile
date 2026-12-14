// The party games' players: how many, how long a name, and a typed name
// tidied. Guess! and Spot On share it; kept apart from either game's rules,
// so on the web neither game's file carries the other's (gameLoads.tsx).

export const PLAYERS_MAX = 12;
export const NAME_MAX = 16;

/** "Player 3": a player's name until they type one. */
export const defaultName = (index: number) => `Player ${index + 1}`;

/** A typed name, tidied: spaces trimmed and squeezed, cut to NAME_MAX, or the player's number when it's empty. */
export const cleanName = (raw: string, index: number): string => {
  const name = raw.replace(/\s+/g, " ").trim().slice(0, NAME_MAX).trim();
  return name || defaultName(index);
};

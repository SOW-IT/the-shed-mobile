// Guess!'s colours, the same in both themes: a deep blue behind a white word,
// to read across a room, with a green flash for got it and an orange one for
// a pass. Kept beside the game, like the World's palette beside the World.
export const guessColours = {
  play: "#173A78",
  word: "#FFFFFF",
  hint: "rgba(255, 255, 255, 0.78)",
  chip: "rgba(0, 0, 0, 0.28)",
  got: "#23864B",
  pass: "#C8611E",
  /** The setup's chosen deck and the player up next. */
  pick: "#173A78",
  onPick: "#FFFFFF",
} as const;

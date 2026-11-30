/**
 * Who's playing a game, for its card in the arcade's grid: the newest name,
 * then the rest as a count. "Sam is playing", "Sam and Alex are playing",
 * "Sam and 3 others are playing". `short` is the same without "are playing",
 * for a card too narrow for the whole sentence: a name is never cut before
 * the sentence is. `more` says the count was cut off at the scan limit.
 */
export const cardPlayingLine = (names: readonly string[], count: number, more = false): { full: string; short: string } | null => {
  const first = names[0];
  if (count <= 0 || first === undefined) return null;
  if (count === 1 && !more) return { full: `${first} is playing`, short: first };
  const second = names[1];
  if (count === 2 && !more && second !== undefined) return { full: `${first} and ${second} are playing`, short: `${first} and ${second}` };
  const rest = count - 1;
  const others = `${rest}${more ? "+" : ""} ${rest === 1 && !more ? "other" : "others"}`;
  return { full: `${first} and ${others} are playing`, short: `${first} and ${others}` };
};

/**
 * The longest of the lines that fits `width`, at about `charWidth` a
 * character; the shortest when none does (the text then ends in an ellipsis).
 */
export const fittingLine = (line: { full: string; short: string }, width: number, charWidth: number): string =>
  line.full.length * charWidth <= width ? line.full : line.short;

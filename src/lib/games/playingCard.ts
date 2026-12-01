/**
 * Who's playing a game, for its card in the arcade's grid: the newest name,
 * then the rest as a count, longest first. "Sam and 3 others are playing",
 * then without "are playing", then the second name as a count, then the
 * count alone ("Sam +3"). A card shows the longest that fits, so the
 * sentence is shortened before a name is ever cut. `more` says the count was
 * cut off at the scan limit; with one name seen, the card just names them
 * (as `playingLine` does), since there's no count of others to give.
 */
export const cardPlayingLines = (names: readonly string[], count: number, more = false): string[] => {
  const first = names[0];
  if (count <= 0 || first === undefined) return [];
  if (count === 1) return [`${first} is playing`, first];
  const rest = count - 1;
  const plus = more ? "+" : "";
  const others = `${rest}${plus} ${rest === 1 && !more ? "other" : "others"}`;
  const counted = [`${first} and ${others} are playing`, `${first} and ${others}`, `${first} +${rest}${plus}`];
  const second = names[1];
  if (count === 2 && !more && second !== undefined) return [`${first} and ${second} are playing`, `${first} and ${second}`, ...counted.slice(1)];
  return counted;
};

/**
 * The longest of the lines (longest first) that fits `width`, at about
 * `charWidth` a character; the last when none does (it then ends in an
 * ellipsis).
 */
export const fittingLine = (lines: readonly string[], width: number, charWidth: number): string =>
  lines.find((line) => line.length * charWidth <= width) ?? lines.at(-1) ?? "";

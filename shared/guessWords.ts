// The rules for Guess! decks people make themselves, kept on a phone
// (private) or shared through the server (public). The phone and the server
// both clean and check with these, so the two never disagree.

export const DECK_NAME_MAX = 24;
export const WORD_MAX = 32;
export const DECK_WORDS_MAX = 300;
/** Your own decks on one phone. */
export const MY_DECKS_MAX = 30;
/** Other people's shared decks one phone can add to its setup. */
export const ADDED_DECKS_MAX = 60;
/** Fewer words than this and a deck can't be played. */
export const PLAY_MIN = 5;
/** Fewer words than this and a deck can't be made public. */
export const PUBLISH_MIN = 10;
/** Public decks one person can have. */
export const PUBLIC_DECKS_MAX = 10;
/** Reports from different people that hide a public deck until an admin looks. */
export const REPORTS_TO_HIDE = 2;
export const REPORT_REASON_MAX = 200;

/** Spaces trimmed and runs of them made one, as a word or name is shown. */
export const tidy = (text: string): string => text.replace(/\s+/g, " ").trim();

/** Two words are the same word whatever their case. */
export const wordKey = (word: string): string => tidy(word).toLocaleLowerCase();

/** A pasted list split into words: commas, semicolons or new lines between them. */
export const splitWords = (text: string): string[] =>
  text
    .split(/[,;\n\r]+/)
    .map(tidy)
    .filter((word) => word.length > 0);

type AddedWords = {
  words: string[];
  /** Words already in the deck, or in the list twice. */
  repeats: string[];
  /** Words over WORD_MAX. */
  tooLong: string[];
  /** Words left out because the deck was full. */
  overflow: string[];
};

/** `incoming` added to the end of `words`, keeping the limits. */
export const addWords = (words: readonly string[], incoming: readonly string[]): AddedWords => {
  const seen = new Set(words.map(wordKey));
  const next = [...words];
  const repeats: string[] = [];
  const tooLong: string[] = [];
  const overflow: string[] = [];
  for (const raw of incoming) {
    const word = tidy(raw);
    if (!word) continue;
    if (word.length > WORD_MAX) tooLong.push(word);
    else if (seen.has(wordKey(word))) repeats.push(word);
    else if (next.length >= DECK_WORDS_MAX) overflow.push(word);
    else {
      seen.add(wordKey(word));
      next.push(word);
    }
  }
  return { words: next, repeats, tooLong, overflow };
};

/** What's wrong with a deck's name, or null when it's fine. */
export const deckNameProblem = (name: string): string | null => {
  const clean = tidy(name);
  if (!clean) return "Give the deck a name.";
  if (clean.length > DECK_NAME_MAX) return `Keep the name to ${DECK_NAME_MAX} letters.`;
  return null;
};

/**
 * What's wrong with a deck's words, or null when they're fine: no blanks,
 * none too long, none twice, no more than the most a deck holds, and at least
 * `min` of them.
 */
export const deckWordsProblem = (words: readonly string[], min: number): string | null => {
  const seen = new Set<string>();
  for (const word of words) {
    const clean = tidy(word);
    if (!clean) return "A word is blank.";
    if (clean.length > WORD_MAX) return `"${clean.slice(0, WORD_MAX)}…" is too long: keep words to ${WORD_MAX} letters.`;
    if (seen.has(wordKey(clean))) return `"${clean}" is in the deck twice.`;
    seen.add(wordKey(clean));
  }
  if (words.length > DECK_WORDS_MAX) return `A deck holds up to ${DECK_WORDS_MAX} words.`;
  if (words.length < min) return `A deck needs at least ${min} words.`;
  return null;
};

/** How many more words a deck needs before it can be played, 0 when none. */
export const wordsToPlay = (count: number): number => Math.max(0, PLAY_MIN - count);

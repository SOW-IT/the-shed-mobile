// Guess!'s word library: the built-in decks, your own decks (kept on this
// phone, and public when you've shared them) and the shared decks you've added
// from other people. Everything here is pure; guessDeckStore keeps the lists.
import { ADDED_DECKS_MAX, DECK_NAME_MAX, MY_DECKS_MAX, tidy, wordKey, wordsToPlay } from "../../../shared/guessWords";
import { GUESS_DECKS } from "./guessDecks";

/** A public deck's state on the server, as its owner sees it. */
export type PublicStatus = "public" | "hidden" | "takenDown";

/** A deck you made. With `publicId` it's also shared through the server, as of `editedAt` there. */
export type MyDeck = { id: string; name: string; words: string[]; publicId?: string; status?: PublicStatus; editedAt?: number };

/**
 * Someone else's public deck you added to your setup, with its words kept for
 * offline play, as of `editedAt` on the server. `paused` while it's hidden
 * after reports: it can't be played until an admin puts it back.
 */
export type AddedDeck = { id: string; publicId: string; name: string; ownerName: string; words: string[]; editedAt?: number; paused?: boolean };

export type DeckKind = "built-in" | "mine" | "added";

/** A deck as the setup and the library show it. */
export type DeckChoice = {
  id: string;
  title: string;
  /** The tile's second line. */
  blurb: string;
  words: readonly string[];
  kind: DeckKind;
  /** Enough words for a turn. */
  playable: boolean;
};

const MY_PREFIX = "my-";
const SHARED_PREFIX = "shared-";

export const isMyDeckId = (id: string): boolean => id.startsWith(MY_PREFIX);
export const addedDeckId = (publicId: string): string => `${SHARED_PREFIX}${publicId}`;
export const publicIdOf = (id: string): string | null => (id.startsWith(SHARED_PREFIX) ? id.slice(SHARED_PREFIX.length) : null);

export const newMyDeckId = (random: () => number = Math.random): string =>
  `${MY_PREFIX}${Date.now().toString(36)}${Math.floor(random() * 36 ** 6).toString(36)}`;

export const wordCountLabel = (count: number): string => `${count} ${count === 1 ? "word" : "words"}`;

/** Who made a shared deck, as its tile and rows say it: a name, never an email (the server sends "A Leader" when there's none). */
export const madeBy = (ownerName: string): string => `Made by ${ownerName}`;

const myBlurb = (deck: MyDeck): string => {
  const short = wordsToPlay(deck.words.length);
  if (short > 0) return `Add ${short} more ${short === 1 ? "word" : "words"}`;
  return `${deck.publicId ? "Public" : "Yours"}: ${wordCountLabel(deck.words.length)}`;
};

/** Every deck in setup order: built-in, then yours, then the shared ones you added. */
export const deckChoices = (mine: readonly MyDeck[], added: readonly AddedDeck[]): DeckChoice[] => [
  ...GUESS_DECKS.map((deck) => ({ id: deck.id, title: deck.title, blurb: deck.blurb, words: deck.words, kind: "built-in" as const, playable: true })),
  ...mine.map((deck) => ({
    id: deck.id,
    title: deck.name,
    blurb: myBlurb(deck),
    words: deck.words,
    kind: "mine" as const,
    playable: wordsToPlay(deck.words.length) === 0,
  })),
  ...added.map((deck) => ({
    id: deck.id,
    title: deck.name,
    // Hidden first: a tile shows two lines, and a long name would cut off why it's greyed out.
    blurb: deck.paused ? `Hidden after reports, for now. ${madeBy(deck.ownerName)}` : madeBy(deck.ownerName),
    words: deck.words,
    kind: "added" as const,
    playable: !deck.paused && wordsToPlay(deck.words.length) === 0,
  })),
];

/** The deck to play: the one picked, or the first built-in deck when it's gone or too short. */
export const playableChoice = (id: string, choices: readonly DeckChoice[]): DeckChoice => {
  const picked = choices.find((choice) => choice.id === id);
  return picked?.playable ? picked : choices[0];
};

/**
 * Why setup isn't playing the deck you picked, when it isn't: it was deleted,
 * is hidden for now, or is too short to play. Null when it plays your pick.
 */
export const fallbackNote = (id: string, choices: readonly DeckChoice[]): string | null => {
  const first = choices[0];
  if (id === first.id) return null;
  const picked = choices.find((choice) => choice.id === id);
  if (picked?.playable) return null;
  return picked ? `${picked.title} can't be played right now, so this is ${first.title}.` : `The deck you picked isn't here any more, so this is ${first.title}.`;
};

/** A deck's words A-Z, as the library lists them. */
export const sortedWords = (words: readonly string[]): string[] => [...words].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));

type WordMatch = { deckId: string; deckTitle: string; word: string };

/** Words in any deck containing `term` (case ignored), deck by deck, at most `limit`. */
export const searchWords = (term: string, choices: readonly DeckChoice[], limit = 60): WordMatch[] => {
  const needle = wordKey(term);
  if (!needle) return [];
  const matches: WordMatch[] = [];
  for (const choice of choices) {
    for (const word of sortedWords(choice.words)) {
      if (!wordKey(word).includes(needle)) continue;
      matches.push({ deckId: choice.id, deckTitle: choice.title, word });
      if (matches.length >= limit) return matches;
    }
  }
  return matches;
};

/** A name for a new deck that none of yours has yet: "My deck", "My deck 2"... */
export const newDeckName = (mine: readonly MyDeck[]): string => {
  const taken = new Set(mine.map((deck) => wordKey(deck.name)));
  for (let n = 1; ; n++) {
    const name = n === 1 ? "My deck" : `My deck ${n}`;
    if (!taken.has(wordKey(name))) return name;
  }
};

export const canMakeDeck = (mine: readonly MyDeck[]): boolean => mine.length < MY_DECKS_MAX;
export const canAddDeck = (added: readonly AddedDeck[]): boolean => added.length < ADDED_DECKS_MAX;

/** A copy of someone's shared deck, as a private deck of your own. */
export const copyOf = (name: string, words: readonly string[], mine: readonly MyDeck[], id: string): MyDeck => {
  const taken = new Set(mine.map((deck) => wordKey(deck.name)));
  let copy = tidy(name).slice(0, DECK_NAME_MAX);
  for (let n = 2; taken.has(wordKey(copy)); n++) {
    const suffix = ` ${n}`;
    copy = `${tidy(name).slice(0, DECK_NAME_MAX - suffix.length)}${suffix}`;
  }
  return { id, name: copy, words: [...words] };
};

const isStringArray = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === "string");
const STATUSES: readonly PublicStatus[] = ["public", "hidden", "takenDown"];

/** Your decks as saved on the phone, or null when the save can't be read. */
export const restoreMyDecks = (saved: string): MyDeck[] | null => {
  try {
    const parsed: unknown = JSON.parse(saved);
    if (!Array.isArray(parsed)) return null;
    return parsed.flatMap((item: unknown): MyDeck[] => {
      if (typeof item !== "object" || item === null) return [];
      const { id, name, words, publicId, status, editedAt } = item as Record<string, unknown>;
      if (typeof id !== "string" || !isMyDeckId(id) || typeof name !== "string" || !isStringArray(words)) return [];
      return [
        {
          id,
          name,
          words,
          ...(typeof publicId === "string" ? { publicId } : {}),
          ...(STATUSES.includes(status as PublicStatus) ? { status: status as PublicStatus } : {}),
          ...(typeof editedAt === "number" ? { editedAt } : {}),
        },
      ];
    });
  } catch {
    return null;
  }
};

/** The shared decks you added, as saved on the phone, or null when the save can't be read. */
export const restoreAddedDecks = (saved: string): AddedDeck[] | null => {
  try {
    const parsed: unknown = JSON.parse(saved);
    if (!Array.isArray(parsed)) return null;
    return parsed.flatMap((item: unknown): AddedDeck[] => {
      if (typeof item !== "object" || item === null) return [];
      const { publicId, name, ownerName, words, editedAt, paused } = item as Record<string, unknown>;
      if (typeof publicId !== "string" || typeof name !== "string" || typeof ownerName !== "string" || !isStringArray(words)) return [];
      return [
        {
          id: addedDeckId(publicId),
          publicId,
          name,
          ownerName,
          words,
          ...(typeof editedAt === "number" ? { editedAt } : {}),
          ...(paused === true ? { paused } : {}),
        },
      ];
    });
  } catch {
    return null;
  }
};

/** A shared deck as the server has it now (guessDecks.decksByIds). Words only when it changed. */
type FoundDeck =
  | { id: string; state: "gone" }
  | { id: string; state: "removed" }
  | { id: string; state: "paused" }
  | { id: string; state: "live"; mine: boolean; name: string; ownerName: string; status: PublicStatus; editedAt: number; words?: string[] };

/** What the phone asks the server about: each shared deck it keeps, and the edit its copy has. */
export const syncAsks = (mine: readonly MyDeck[], added: readonly AddedDeck[]): { id: string; editedAt: number }[] => {
  // One ask a deck. Kept twice (added, then taken over after a change of account) at different edits, ask as if
  // none were kept, so the words come back for both copies.
  const asks = new Map<string, number>();
  const ask = (id: string, editedAt: number) => asks.set(id, asks.has(id) && asks.get(id) !== editedAt ? 0 : editedAt);
  for (const deck of added) ask(deck.publicId, deck.editedAt ?? 0);
  for (const deck of mine) if (deck.publicId) ask(deck.publicId, deck.editedAt ?? 0);
  return [...asks].map(([id, editedAt]) => ({ id, editedAt })).sort((a, b) => a.id.localeCompare(b.id));
};

/**
 * The shared decks you added, brought up to what the server has: changes come
 * in, a deck hidden after reports waits (and comes back if an admin puts it
 * back), and one that's gone or taken down is let go. Null when nothing
 * changed. A deck the server didn't answer for stays as it is.
 */
export const syncedAddedDecks = (added: readonly AddedDeck[], found: readonly FoundDeck[]): AddedDeck[] | null => {
  const byId = new Map(found.map((deck) => [deck.id, deck]));
  let changed = false;
  const next = added.flatMap((deck): AddedDeck[] => {
    const now = byId.get(deck.publicId);
    if (!now) return [deck];
    if (now.state === "gone" || now.state === "removed") {
      changed = true;
      return [];
    }
    if (now.state === "paused") {
      if (deck.paused) return [deck];
      changed = true;
      return [{ ...deck, paused: true }];
    }
    const words = now.words ?? deck.words;
    if (!deck.paused && now.name === deck.name && now.ownerName === deck.ownerName && now.editedAt === deck.editedAt) return [deck];
    changed = true;
    return [{ id: deck.id, publicId: deck.publicId, name: now.name, ownerName: now.ownerName, words, editedAt: now.editedAt }];
  });
  return changed ? next : null;
};

/**
 * Your decks, with each public one's state as the server has it. Only from an
 * answer to you signed in: signed out, the server can't tell a deck is yours,
 * and a hidden one would look gone. One the server no longer has for you is
 * private again, words kept. Null when nothing changed.
 */
export const syncedMyDecks = (mine: readonly MyDeck[], found: readonly FoundDeck[]): MyDeck[] | null => {
  const byId = new Map(found.map((deck) => [deck.id, deck]));
  let changed = false;
  const next = mine.map((deck): MyDeck => {
    const now = deck.publicId ? byId.get(deck.publicId) : undefined;
    // Paused, removed or live but not yours: an answer for someone else on this phone, which says nothing of your deck.
    if (!now || now.state === "paused" || now.state === "removed" || (now.state === "live" && !now.mine)) return deck;
    if (now.state === "gone") {
      changed = true;
      return { id: deck.id, name: deck.name, words: deck.words };
    }
    if (now.status === deck.status && now.editedAt === deck.editedAt) return deck;
    changed = true;
    return { ...deck, name: now.name, status: now.status, editedAt: now.editedAt, words: now.words ?? deck.words };
  });
  return changed ? next : null;
};

const sameDeck = (a: Pick<MyDeck, "name" | "words">, b: Pick<MyDeck, "name" | "words">): boolean =>
  a.name === b.name && a.words.length === b.words.length && a.words.every((word, i) => word === b.words[i]);

/**
 * Your deck once the server has taken a change: `base` is the deck as it was
 * when the change was asked for, `sent` the name and words it sent, `server`
 * what the server set (its id, state, edit time). A change the server takes
 * late (queued offline, say) must not put old words back: if the deck moved
 * on meanwhile, its newer words stay, and `resend` says to send them too.
 * Null when the deck has gone from the phone.
 */
export const settledMyDeck = (
  mine: readonly MyDeck[],
  base: MyDeck,
  sent: Pick<MyDeck, "name" | "words">,
  server: Partial<MyDeck>
): { decks: MyDeck[]; deck: MyDeck; resend: boolean } | null => {
  const current = mine.find((deck) => deck.id === base.id);
  if (!current) return null;
  const movedOn = !sameDeck(current, base);
  const deck: MyDeck = movedOn ? { ...current, ...server } : { ...current, name: sent.name, words: [...sent.words], ...server };
  return { decks: mine.map((d) => (d.id === deck.id ? deck : d)), deck, resend: movedOn && !sameDeck(current, sent) };
};

/** Your deck made private again, as it is now on the phone: its words kept, its link to the server let go. */
export const madePrivate = (mine: readonly MyDeck[], id: string): MyDeck[] =>
  mine.map((deck) => (deck.id === id ? { id: deck.id, name: deck.name, words: deck.words } : deck));

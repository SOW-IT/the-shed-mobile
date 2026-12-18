import { describe, expect, it } from "vitest";
import { wordKey } from "../../../shared/guessWords";
import { GUESS_DECKS } from "./guessDecks";
import {
  addedDeckId,
  type AddedDeck,
  canMakeDeck,
  copyOf,
  deckChoices,
  isMyDeckId,
  type MyDeck,
  newDeckName,
  newMyDeckId,
  playableChoice,
  publicIdOf,
  restoreAddedDecks,
  restoreMyDecks,
  searchWords,
  sortedWords,
  syncedAddedDecks,
  syncedMyDecks,
  wordCountLabel,
} from "./guessLibrary";

// Agreed with Daniel, 19 Dec 2026 (the guess-words grill).
const SIZES = {
  "bible-people": 52,
  "bible-places": 45,
  "church-life": 46,
  animals: 70,
  food: 48,
  "act-it-out": 70,
  sports: 60,
  "famous-places": 45,
  "everyday-objects": 52,
  "everyday-life": 60,
  "easy-words": 60,
};

const mineDeck = (fields: Partial<MyDeck> = {}): MyDeck => ({ id: "my-a", name: "Youth night", words: ["One", "Two", "Three", "Four", "Five"], ...fields });
const addedDeck = (fields: Partial<AddedDeck> = {}): AddedDeck => ({
  id: addedDeckId("p1"),
  publicId: "p1",
  name: "Camp",
  ownerName: "Sam Lee",
  words: ["Tent", "Torchlight", "Marshmallow", "Campfire", "Canoe"],
  ...fields,
});

describe("the built-in decks", () => {
  it("are the agreed decks, in setup order, each its agreed size", () => {
    expect(Object.fromEntries(GUESS_DECKS.map((deck) => [deck.id, deck.words.length]))).toEqual(SIZES);
    expect(GUESS_DECKS.map((deck) => deck.id)).toEqual(Object.keys(SIZES));
  });

  it("have no word in two decks, case ignored", () => {
    const seen = new Map<string, string>();
    for (const deck of GUESS_DECKS) {
      for (const word of deck.words) {
        expect(seen.get(wordKey(word)), `${word} is in ${deck.id} and ${seen.get(wordKey(word))}`).toBeUndefined();
        seen.set(wordKey(word), deck.id);
      }
    }
  });

  it("moved the sports out of Act it out into Sports, and have Daniel's examples", () => {
    const words = (id: string) => GUESS_DECKS.find((deck) => deck.id === id)?.words ?? [];
    for (const sport of ["Swimming", "Golf", "Soccer", "Karate"]) {
      expect(words("sports")).toContain(sport);
      expect(words("act-it-out")).not.toContain(sport);
    }
    expect(words("sports")).toContain("Figure skating");
    expect(words("animals")).toEqual(expect.arrayContaining(["Cat", "Dog", "Penguin", "Turtle", "Giraffe"]));
    expect(words("easy-words")).toEqual(expect.arrayContaining(["Aeroplane", "Boat"]));
    expect(words("act-it-out")).toEqual(expect.arrayContaining(["Sneezing", "Coughing", "Sleeping"]));
  });
});

describe("the word library", () => {
  it("lists every word of every deck, A-Z", () => {
    const choices = deckChoices([mineDeck()], [addedDeck()]);
    for (const deck of [...GUESS_DECKS, mineDeck(), addedDeck()]) {
      const listed = sortedWords(choices.find((choice) => choice.title === ("title" in deck ? deck.title : deck.name))?.words ?? []);
      expect(new Set(listed)).toEqual(new Set(deck.words));
    }
    expect(sortedWords(["banana", "Apple", "cherry"])).toEqual(["Apple", "banana", "cherry"]);
  });

  it("puts your decks after the built-in ones, then the shared ones you added", () => {
    const choices = deckChoices([mineDeck(), mineDeck({ id: "my-b", name: "Short", words: ["One"] }), mineDeck({ id: "my-c", publicId: "p9" })], [addedDeck()]);
    expect(choices.slice(GUESS_DECKS.length).map((choice) => [choice.title, choice.blurb, choice.kind, choice.playable])).toEqual([
      ["Youth night", "Yours: 5 words", "mine", true],
      ["Short", "Add 4 more words", "mine", false],
      ["Youth night", "Public: 5 words", "mine", true],
      ["Camp", "Shared by Sam Lee", "added", true],
    ]);
    expect(deckChoices([mineDeck({ words: ["A", "B", "C", "D"] })], [])[GUESS_DECKS.length].blurb).toBe("Add 1 more word");
  });

  it("plays the picked deck, or the first deck when it's gone or too short", () => {
    const choices = deckChoices([mineDeck(), mineDeck({ id: "my-b", words: [] })], []);
    expect(playableChoice("my-a", choices).id).toBe("my-a");
    expect(playableChoice("animals", choices).id).toBe("animals");
    expect(playableChoice("my-b", choices).id).toBe("bible-people");
    expect(playableChoice("my-gone", choices).id).toBe("bible-people");
  });

  it("finds words in any deck, case ignored, up to a limit", () => {
    const choices = deckChoices([mineDeck({ words: ["Doggo"] })], []);
    expect(searchWords("  ", choices)).toEqual([]);
    expect(searchWords("DOG", choices).map((match) => `${match.word} (${match.deckTitle})`)).toEqual([
      "Dog (Animals)",
      "Hot dog (Food)",
      "Walking a dog (Act it out)",
      "Doggo (Youth night)",
    ]);
    expect(searchWords("a", choices, 3)).toHaveLength(3);
  });

  it("names and ids new decks", () => {
    expect(newDeckName([])).toBe("My deck");
    expect(newDeckName([mineDeck({ name: "my deck" }), mineDeck({ name: "My deck 2" })])).toBe("My deck 3");
    const id = newMyDeckId(() => 0.5);
    expect(isMyDeckId(id)).toBe(true);
    expect(isMyDeckId("animals")).toBe(false);
    expect(publicIdOf(addedDeckId("abc"))).toBe("abc");
    expect(publicIdOf("animals")).toBeNull();
    expect(canMakeDeck(Array.from({ length: 29 }, () => mineDeck()))).toBe(true);
    expect(canMakeDeck(Array.from({ length: 30 }, () => mineDeck()))).toBe(false);
    expect(wordCountLabel(1)).toBe("1 word");
    expect(wordCountLabel(2)).toBe("2 words");
  });

  it("copies a shared deck under a name none of yours has", () => {
    expect(copyOf("Camp", ["Tent"], [], "my-x")).toEqual({ id: "my-x", name: "Camp", words: ["Tent"] });
    expect(copyOf("Camp", ["Tent"], [mineDeck({ name: "camp" }), mineDeck({ name: "Camp 2" })], "my-x").name).toBe("Camp 3");
    expect(copyOf("A".repeat(24), [], [mineDeck({ name: "A".repeat(24) })], "my-x").name).toBe(`${"A".repeat(22)} 2`);
  });

  it("reads back what it saved, and nothing it can't trust", () => {
    const mine = [mineDeck(), mineDeck({ id: "my-b", publicId: "p2", status: "hidden" })];
    expect(restoreMyDecks(JSON.stringify(mine))).toEqual(mine);
    expect(restoreMyDecks(JSON.stringify([...mine, null, { id: "animals", name: "x", words: [] }, { id: "my-z", name: "z", words: [1] }, { ...mineDeck(), status: "odd" }]))).toEqual([
      ...mine,
      mineDeck(),
    ]);
    expect(restoreMyDecks("{}")).toBeNull();
    expect(restoreMyDecks("not json")).toBeNull();
    const added = [addedDeck()];
    expect(restoreAddedDecks(JSON.stringify(added))).toEqual(added);
    expect(restoreAddedDecks(JSON.stringify([7, { publicId: "p", name: "n", ownerName: "o" }]))).toEqual([]);
    expect(restoreAddedDecks("{}")).toBeNull();
    expect(restoreAddedDecks("{")).toBeNull();
  });
});

describe("shared decks kept on the phone", () => {
  it("follow the server: changed words come in, gone or hidden decks leave", () => {
    const added = [addedDeck(), addedDeck({ id: addedDeckId("p2"), publicId: "p2" }), addedDeck({ id: addedDeckId("p3"), publicId: "p3" }), addedDeck({ id: addedDeckId("p4"), publicId: "p4" })];
    const now = { live: true as const, name: "Camp", ownerName: "Sam Lee", status: "public" as const, words: addedDeck().words };
    expect(syncedAddedDecks(added, [{ id: "p1", ...now }])).toBeNull();
    expect(
      syncedAddedDecks(added, [
        { id: "p1", ...now, words: ["New"] },
        { id: "p2", live: false },
        { id: "p3", ...now, status: "hidden" },
      ])?.map((deck) => [deck.publicId, deck.words.length])
    ).toEqual([
      ["p1", 1],
      ["p4", 5],
    ]);
  });

  it("keep your public decks' state, and turn private ones the server let go", () => {
    const mine = [mineDeck(), mineDeck({ id: "my-b", publicId: "p2", status: "public" }), mineDeck({ id: "my-c", publicId: "p3", status: "public" })];
    const live = { live: true as const, name: "n", ownerName: "o", words: [] };
    expect(syncedMyDecks(mine, [{ id: "p2", ...live, status: "public" }])).toBeNull();
    expect(
      syncedMyDecks(mine, [
        { id: "p2", ...live, status: "hidden" },
        { id: "p3", live: false },
      ])
    ).toEqual([mineDeck(), mineDeck({ id: "my-b", publicId: "p2", status: "hidden" }), mineDeck({ id: "my-c" })]);
  });
});

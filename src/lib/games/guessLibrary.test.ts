import { describe, expect, it } from "vitest";
import { wordKey } from "../../../shared/guessWords";
import { GUESS_DECKS } from "./guessDecks";
import {
  addedDeckId,
  type AddedDeck,
  canAddDeck,
  canMakeDeck,
  copyOf,
  deckChoices,
  fallbackNote,
  isMyDeckId,
  madePrivate,
  type MyDeck,
  newDeckName,
  newMyDeckId,
  playableChoice,
  publicIdOf,
  restoreAddedDecks,
  restoreMyDecks,
  searchWords,
  settledMyDeck,
  sortedWords,
  syncAsks,
  syncedAddedDecks,
  syncedMyDecks,
  wordCountLabel,
} from "./guessLibrary";

// Agreed with Daniel, 19 Dec 2026 (the guess-words grill; the six decks of
// guess-decks-more, "all of them").
const SIZES = {
  "bible-people": 52,
  "bible-places": 45,
  "bible-stories": 60,
  "church-life": 46,
  christmas: 60,
  animals: 70,
  food: 48,
  "act-it-out": 70,
  sports: 60,
  "famous-places": 45,
  "everyday-objects": 52,
  "everyday-life": 60,
  jobs: 60,
  music: 60,
  "weather-nature": 60,
  "australian-things": 60,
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

  // "Truck!" for "Fire truck": a guess that's half the word leaves the clue-giver to rule on it.
  it("have no word that's a whole word of another in the same deck", () => {
    const words = (word: string) => ` ${wordKey(word).replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
    for (const deck of GUESS_DECKS) {
      for (const short of deck.words) {
        const inside = deck.words.filter((long) => long !== short && words(long).includes(words(short)));
        expect(inside, `${short} is inside ${inside.join(", ")} in ${deck.id}`).toEqual([]);
      }
    }
  });

  it("spell the Australian way", () => {
    expect(GUESS_DECKS.find((deck) => deck.id === "sports")?.words).toContain("Bobsleigh");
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

  it("have the proposed words in the six newer decks", () => {
    const words = (id: string) => GUESS_DECKS.find((deck) => deck.id === id)?.words ?? [];
    expect(words("jobs")).toEqual(expect.arrayContaining(["Plumber", "Pilot", "Vet", "Astronaut", "Magician"]));
    expect(words("bible-stories")).toEqual(expect.arrayContaining(["Creation", "The burning bush", "Walking on water", "The prodigal son"]));
    expect(words("christmas")).toEqual(expect.arrayContaining(["Wise men", "Tinsel", "Bon-bon", "Boxing Day", "Christmas tree"]));
    expect(words("music")).toEqual(expect.arrayContaining(["Piano", "Didgeridoo", "Ukulele", "Karaoke"]));
    expect(words("weather-nature")).toEqual(expect.arrayContaining(["Thunderstorm", "Tornado", "Bushfire", "Waterfall"]));
    expect(words("australian-things")).toEqual(expect.arrayContaining(["Thongs", "Esky", "Ute", "Hills Hoist", "Drop bear"]));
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
      ["Camp", "Made by Sam Lee", "added", true],
    ]);
    expect(deckChoices([mineDeck({ words: ["A", "B", "C", "D"] })], [])[GUESS_DECKS.length].blurb).toBe("Add 1 more word");
    expect(deckChoices([], [addedDeck({ paused: true })])[GUESS_DECKS.length].blurb).toBe("Made by Sam Lee. Hidden after reports, for now");
  });

  it("plays the picked deck, or the first deck when it's gone or too short", () => {
    const choices = deckChoices([mineDeck(), mineDeck({ id: "my-b", words: [] })], []);
    expect(playableChoice("my-a", choices).id).toBe("my-a");
    expect(playableChoice("animals", choices).id).toBe("animals");
    expect(playableChoice("my-b", choices).id).toBe("bible-people");
    expect(playableChoice("my-gone", choices).id).toBe("bible-people");
  });

  it("says when setup plays the first deck instead of your pick", () => {
    const choices = deckChoices([mineDeck({ words: ["A", "B"] })], [addedDeck({ paused: true }), addedDeck({ id: addedDeckId("p2"), publicId: "p2" })]);
    expect(fallbackNote(GUESS_DECKS[0].id, choices)).toBeNull();
    expect(fallbackNote("sports", choices)).toBeNull();
    expect(fallbackNote(addedDeckId("p2"), choices)).toBeNull();
    expect(fallbackNote("my-a", choices)).toBe("Youth night can't be played right now, so this is Bible people.");
    expect(fallbackNote(addedDeckId("p1"), choices)).toBe("Camp can't be played right now, so this is Bible people.");
    expect(fallbackNote("my-gone", choices)).toBe("The deck you picked isn't here any more, so this is Bible people.");
  });

  it("finds words in any deck, case ignored, up to a limit", () => {
    const choices = deckChoices([mineDeck({ words: ["Doggo"] })], []);
    expect(searchWords("  ", choices)).toEqual([]);
    expect(searchWords("DOG", choices).map((match) => `${match.word} (${match.deckTitle})`)).toEqual([
      "Dog (Animals)",
      "Hot dog (Food)",
      "Walking a dog (Act it out)",
      "Dog groomer (Jobs)",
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
    const mine = [mineDeck(), mineDeck({ id: "my-b", publicId: "p2", status: "hidden", editedAt: 4 })];
    expect(restoreMyDecks(JSON.stringify(mine))).toEqual(mine);
    expect(restoreMyDecks(JSON.stringify([...mine, null, { id: "animals", name: "x", words: [] }, { id: "my-z", name: "z", words: [1] }, { ...mineDeck(), status: "odd" }]))).toEqual([
      ...mine,
      mineDeck(),
    ]);
    expect(restoreMyDecks("{}")).toBeNull();
    expect(restoreMyDecks("not json")).toBeNull();
    const added = [addedDeck(), addedDeck({ editedAt: 3, paused: true })];
    expect(restoreAddedDecks(JSON.stringify(added))).toEqual(added);
    expect(restoreAddedDecks(JSON.stringify([7, { publicId: "p", name: "n", ownerName: "o" }]))).toEqual([]);
    expect(restoreAddedDecks("{}")).toBeNull();
    expect(restoreAddedDecks("{")).toBeNull();
  });
});

describe("shared decks kept on the phone", () => {
  const live = (fields: Record<string, unknown> = {}) => ({
    state: "live" as const,
    mine: false,
    name: "Camp",
    ownerName: "Sam Lee",
    status: "public" as const,
    editedAt: 5,
    ...fields,
  });

  it("asks about each one with the edit its copy has", () => {
    expect(syncAsks([mineDeck(), mineDeck({ id: "my-b", publicId: "p9", editedAt: 3 })], [addedDeck({ editedAt: 5 }), addedDeck({ id: addedDeckId("p0"), publicId: "p0" })])).toEqual([
      { id: "p0", editedAt: 0 },
      { id: "p1", editedAt: 5 },
      { id: "p9", editedAt: 3 },
    ]);
  });

  it("ask once a deck, for its words again when two copies differ", () => {
    const added = [addedDeck({ editedAt: 1 })];
    expect(syncAsks([mineDeck({ publicId: "p1", editedAt: 1 })], added)).toEqual([{ id: "p1", editedAt: 1 }]);
    expect(syncAsks([mineDeck({ publicId: "p1", editedAt: 2 })], added)).toEqual([{ id: "p1", editedAt: 0 }]);
  });

  it("follow the server: edits come in, hidden ones wait and come back, gone ones leave", () => {
    const at = (publicId: string, fields: Partial<AddedDeck> = {}) => addedDeck({ id: addedDeckId(publicId), publicId, editedAt: 5, ...fields });
    const added = [at("p1"), at("p2"), at("p3"), at("p4"), at("p5", { paused: true }), at("p6", { paused: true })];
    expect(syncedAddedDecks(added, [{ id: "p1", ...live() }, { id: "p5", state: "paused" }])).toBeNull();
    const next = syncedAddedDecks(added, [
      { id: "p1", ...live({ editedAt: 6, words: ["New"] }) },
      { id: "p2", state: "gone" },
      { id: "p3", state: "paused" },
      { id: "p5", ...live() },
      { id: "p6", ...live({ name: "Renamed", editedAt: 7 }) },
    ]);
    expect(next?.map((deck) => [deck.publicId, deck.name, deck.words.length, deck.editedAt, deck.paused ?? false])).toEqual([
      ["p1", "Camp", 1, 6, false],
      ["p3", "Camp", 5, 5, true],
      ["p4", "Camp", 5, 5, false],
      ["p5", "Camp", 5, 5, false],
      ["p6", "Renamed", 5, 7, false],
    ]);
    const choices = deckChoices([], next ?? []);
    expect(choices.find((choice) => choice.id === addedDeckId("p3"))).toMatchObject({ playable: false, blurb: "Made by Sam Lee. Hidden after reports, for now" });
  });

  it("keep your public decks' state, and turn private only what the server let go", () => {
    const mine = [
      mineDeck(),
      mineDeck({ id: "my-b", publicId: "p2", status: "public", editedAt: 5 }),
      mineDeck({ id: "my-c", publicId: "p3", status: "public", editedAt: 5 }),
      mineDeck({ id: "my-d", publicId: "p4", status: "public", editedAt: 5 }),
    ];
    expect(syncedMyDecks(mine, [{ id: "p2", ...live({ mine: true }) }])).toBeNull();
    // An answer that doesn't know they're yours (paused, or not mine) changes nothing.
    expect(syncedMyDecks(mine, [{ id: "p2", state: "paused" }, { id: "p3", ...live() }])).toBeNull();
    expect(
      syncedMyDecks(mine, [
        { id: "p2", ...live({ mine: true, status: "hidden" }) },
        { id: "p3", state: "gone" },
        { id: "p4", ...live({ mine: true, editedAt: 9, name: "Camp out", words: ["A", "B"] }) },
      ])
    ).toEqual([
      mineDeck(),
      mineDeck({ id: "my-b", publicId: "p2", status: "hidden", editedAt: 5, name: "Camp" }),
      mineDeck({ id: "my-c" }),
      mineDeck({ id: "my-d", publicId: "p4", status: "public", editedAt: 9, name: "Camp out", words: ["A", "B"] }),
    ]);
  });

  it("let go of a deck taken down for everyone else, but keep its owner's link on a shared phone", () => {
    const added = [addedDeck({ editedAt: 5 })];
    expect(syncedAddedDecks(added, [{ id: "p1", state: "removed" }])).toEqual([]);
    const mine = [mineDeck({ publicId: "p1", status: "takenDown", editedAt: 5 })];
    expect(syncedMyDecks(mine, [{ id: "p1", state: "removed" }])).toBeNull();
  });

  it("settle a change the server took late without putting old words back", () => {
    const base = mineDeck({ words: ["One", "Two", "Three", "Four", "Five"] });
    const sent = { name: base.name, words: [...base.words, "Six"] };
    // Nothing changed meanwhile: the sent words and the server's fields.
    expect(settledMyDeck([base], base, sent, { editedAt: 7 })).toEqual({ decks: [{ ...base, words: sent.words, editedAt: 7 }], deck: { ...base, words: sent.words, editedAt: 7 }, resend: false });
    // Words added while it waited stay, and go up too.
    const newer = { ...base, words: [...base.words, "Seven"] };
    expect(settledMyDeck([newer], base, base, { publicId: "p9", status: "public" })).toEqual({
      decks: [{ ...newer, publicId: "p9", status: "public" }],
      deck: { ...newer, publicId: "p9", status: "public" },
      resend: true,
    });
    // Moved on to exactly what was sent: nothing more to send.
    expect(settledMyDeck([{ ...base, words: sent.words }], base, sent, { editedAt: 8 })?.resend).toBe(false);
    // Deleted meanwhile.
    expect(settledMyDeck([], base, sent, { editedAt: 7 })).toBeNull();
    expect(settledMyDeck([{ ...base, name: "Renamed" }], base, base, { editedAt: 9 })?.resend).toBe(true);
  });

  it("make a deck private as the phone has it now", () => {
    const now = mineDeck({ publicId: "p1", status: "public", editedAt: 4, words: ["A", "B", "C", "D", "E", "F"] });
    expect(madePrivate([now, mineDeck({ id: "my-b" })], "my-a")).toEqual([{ id: "my-a", name: "Youth night", words: now.words }, mineDeck({ id: "my-b" })]);
  });

  it("cap the shared decks one phone adds", () => {
    expect(canAddDeck(Array.from({ length: 59 }, () => addedDeck()))).toBe(true);
    expect(canAddDeck(Array.from({ length: 60 }, () => addedDeck()))).toBe(false);
  });
});

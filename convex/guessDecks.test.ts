import { describe, expect, test } from "vitest";
import { PUBLIC_DECKS_MAX, PUBLISH_MIN } from "../shared/guessWords";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { ADMIN, asUser, campusSetup, LEADER, STAFF, type T } from "../test/convexFixture";

const GUEST = "guest@example.com";
const OTHER = "other@example.com";
const WORDS = ["Tent", "Campfire", "Canoe", "Marshmallow", "Torch song", "Sleeping bag", "Billy can", "Bush walk", "Night sky", "Flying fox"];

const setup = async () => {
  const t = await campusSetup();
  return { t, staff: asUser(t, STAFF), leader: asUser(t, LEADER), guest: asUser(t, GUEST), other: asUser(t, OTHER), admin: asUser(t, ADMIN) };
};

const rows = (t: T, id: Id<"guessDecks">) =>
  t.run(async (ctx) => ({
    deck: await ctx.db.get("guessDecks", id),
    words: await ctx.db
      .query("guessDeckWords")
      .withIndex("by_deckId", (q) => q.eq("deckId", id))
      .unique(),
    reports: await ctx.db
      .query("guessDeckReports")
      .withIndex("by_deckId_and_reporterEmail", (q) => q.eq("deckId", id))
      .collect(),
  }));

describe("Guess! public decks", () => {
  test("Leaders publish; Guests and signed-out phones can't, but everyone sees public decks", async () => {
    const { t, staff, leader, guest } = await setup();
    expect(await t.query(api.guessDecks.viewer, {})).toBeNull();
    expect(await guest.query(api.guessDecks.viewer, {})).toEqual({ canPublish: false, isAdmin: false });
    expect(await leader.query(api.guessDecks.viewer, {})).toEqual({ canPublish: true, isAdmin: false });

    await expect(t.mutation(api.guessDecks.publish, { name: "Camp", words: WORDS })).rejects.toThrow("Sign in");
    await expect(guest.mutation(api.guessDecks.publish, { name: "Camp", words: WORDS })).rejects.toThrow("Only Staff and campus leaders");

    const id = await staff.mutation(api.guessDecks.publish, { name: "  Camp  ", words: WORDS.map((w) => ` ${w} `) });
    await leader.mutation(api.guessDecks.publish, { name: "Uni life", words: WORDS });
    expect((await t.query(api.guessDecks.listShared, {})).map((d) => [d.name, d.mine])).toEqual([
      ["Uni life", false],
      ["Camp", false],
    ]);
    expect((await guest.query(api.guessDecks.listShared, {})).map((d) => [d.name, d.wordCount, d.mine])).toEqual([
      ["Uni life", 10, false],
      ["Camp", 10, false],
    ]);
    expect((await staff.query(api.guessDecks.listShared, {})).find((d) => d.id === id)?.mine).toBe(true);
    const seen = await guest.query(api.guessDecks.deck, { id });
    expect(seen).toMatchObject({ name: "Camp", words: WORDS, status: "public", mine: false, reported: false, reasons: [] });
    expect(seen?.ownerName).toBeTruthy();
    expect(await t.query(api.guessDecks.deck, { id })).toMatchObject({ name: "Camp", words: WORDS, mine: false, reported: false });
    expect(await guest.query(api.guessDecks.deck, { id: "not-an-id" })).toBeNull();
  });

  test("a public deck keeps the limits", async () => {
    const { staff } = await setup();
    await expect(staff.mutation(api.guessDecks.publish, { name: "Short", words: WORDS.slice(0, PUBLISH_MIN - 1) })).rejects.toThrow(`at least ${PUBLISH_MIN}`);
    await expect(staff.mutation(api.guessDecks.publish, { name: " ", words: WORDS })).rejects.toThrow("Give the deck a name");
    await expect(staff.mutation(api.guessDecks.publish, { name: "Twice", words: [...WORDS, "tent"] })).rejects.toThrow("twice");
    for (let i = 0; i < PUBLIC_DECKS_MAX; i++) await staff.mutation(api.guessDecks.publish, { name: `Deck ${i}`, words: WORDS });
    await expect(staff.mutation(api.guessDecks.publish, { name: "One more", words: WORDS })).rejects.toThrow(`up to ${PUBLIC_DECKS_MAX}`);
  });

  test("only the owner changes or unpublishes it; a phone hears when it's gone", async () => {
    const { t, staff, guest } = await setup();
    const id = await staff.mutation(api.guessDecks.publish, { name: "Camp", words: WORDS });
    await expect(guest.mutation(api.guessDecks.update, { id, name: "Mine now", words: WORDS })).rejects.toThrow("Only the person who shared");
    await staff.mutation(api.guessDecks.update, { id, name: "Camp out", words: [...WORDS, "Billy tea"] });
    expect(await guest.query(api.guessDecks.decksByIds, { ids: [id, "nonsense"] })).toEqual([
      { id, live: true, name: "Camp out", ownerName: STAFF, status: "public", words: [...WORDS, "Billy tea"] },
      { id: "nonsense", live: false },
    ]);
    expect((await t.query(api.guessDecks.decksByIds, { ids: [id] }))[0]).toMatchObject({ live: true, name: "Camp out" });

    // A missing words row (never in practice) is written again on the next change.
    await t.run(async (ctx) => {
      const row = await ctx.db
        .query("guessDeckWords")
        .withIndex("by_deckId", (q) => q.eq("deckId", id))
        .unique();
      if (row) await ctx.db.delete("guessDeckWords", row._id);
    });
    await staff.mutation(api.guessDecks.update, { id, name: "Camp out", words: WORDS });
    expect((await rows(t, id)).words?.words).toEqual(WORDS);

    await guest.mutation(api.guessDecks.report, { id, reason: "Not sure about this one" });
    await expect(guest.mutation(api.guessDecks.unpublish, { id })).rejects.toThrow("Only the person who shared");
    await staff.mutation(api.guessDecks.unpublish, { id });
    expect(await rows(t, id)).toEqual({ deck: null, words: null, reports: [] });
    expect(await guest.query(api.guessDecks.decksByIds, { ids: [id] })).toEqual([{ id, live: false }]);
    await expect(staff.mutation(api.guessDecks.unpublish, { id })).rejects.toThrow("isn't shared any more");
  });

  test("two people's reports hide it until an admin takes it down or puts it back", async () => {
    const { t, staff, guest, other, admin, leader } = await setup();
    const id = await staff.mutation(api.guessDecks.publish, { name: "Camp", words: WORDS });
    await expect(staff.mutation(api.guessDecks.report, { id, reason: "Mine" })).rejects.toThrow("your own deck");
    await expect(guest.mutation(api.guessDecks.report, { id, reason: "  " })).rejects.toThrow("Say what's wrong");
    await expect(guest.mutation(api.guessDecks.report, { id, reason: "x".repeat(201) })).rejects.toThrow("200");
    await expect(t.mutation(api.guessDecks.report, { id, reason: "Rude" })).rejects.toThrow("sign in");

    await guest.mutation(api.guessDecks.report, { id, reason: "Rude word" });
    await guest.mutation(api.guessDecks.report, { id, reason: "Again" });
    expect((await rows(t, id)).deck).toMatchObject({ status: "public", reportCount: 1 });
    expect((await guest.query(api.guessDecks.deck, { id }))?.reported).toBe(true);
    expect(await leader.query(api.guessDecks.reported, {})).toEqual([]);
    expect(await admin.query(api.guessDecks.reported, {})).toEqual([{ id, name: "Camp", ownerName: STAFF, wordCount: 10, reportCount: 1, hidden: false }]);

    await other.mutation(api.guessDecks.report, { id, reason: "Not for church" });
    const hidden = await rows(t, id);
    expect(hidden.deck?.status).toBe("hidden");
    expect(hidden.words?.status).toBe("hidden");
    expect(await guest.query(api.guessDecks.listShared, {})).toEqual([]);
    expect(await leader.query(api.guessDecks.deck, { id })).toBeNull();
    expect(await t.query(api.guessDecks.deck, { id })).toBeNull();
    expect(await t.query(api.guessDecks.decksByIds, { ids: [id] })).toEqual([{ id, live: false }]);
    expect((await staff.query(api.guessDecks.deck, { id }))?.status).toBe("hidden");
    expect((await admin.query(api.guessDecks.deck, { id }))?.reasons.sort()).toEqual(["Not for church", "Rude word"]);
    expect((await admin.query(api.guessDecks.viewer, {}))?.isAdmin).toBe(true);

    await expect(leader.mutation(api.guessDecks.takeDown, { id })).rejects.toThrow("Only admins");
    await expect(leader.mutation(api.guessDecks.restore, { id })).rejects.toThrow("Only admins");
    await admin.mutation(api.guessDecks.restore, { id });
    expect(await rows(t, id)).toMatchObject({ deck: { status: "public", reportCount: 0 }, words: { status: "public" }, reports: [] });
    expect((await rows(t, id)).deck?.reportedAt).toBeUndefined();

    await admin.mutation(api.guessDecks.takeDown, { id });
    expect((await rows(t, id)).deck?.status).toBe("takenDown");
    expect(await admin.query(api.guessDecks.reported, {})).toEqual([]);
    expect((await staff.query(api.guessDecks.decksByIds, { ids: [id] }))[0]).toMatchObject({ live: true, status: "takenDown" });
    await expect(guest.mutation(api.guessDecks.report, { id, reason: "Rude" })).rejects.toThrow("isn't shared any more");
    await expect(staff.mutation(api.guessDecks.update, { id, name: "Camp", words: WORDS })).rejects.toThrow("took this deck down");
    await staff.mutation(api.guessDecks.unpublish, { id });
    await expect(admin.mutation(api.guessDecks.takeDown, { id })).rejects.toThrow("isn't shared any more");
    await expect(admin.mutation(api.guessDecks.restore, { id })).rejects.toThrow("isn't shared any more");
  });

  test("search finds public decks' words for people signed in", async () => {
    const { t, staff, guest, other } = await setup();
    const id = await staff.mutation(api.guessDecks.publish, { name: "Camp", words: WORDS });
    expect((await t.query(api.guessDecks.search, { term: "camp" })).map((d) => d.words)).toEqual([["Campfire"]]);
    expect(await guest.query(api.guessDecks.search, { term: "c" })).toEqual([]);
    expect(await guest.query(api.guessDecks.search, { term: "Campfire" })).toEqual([{ id, name: "Camp", ownerName: STAFF, words: ["Campfire"], mine: false }]);
    expect(await guest.query(api.guessDecks.search, { term: "zebra" })).toEqual([]);
    await guest.mutation(api.guessDecks.report, { id, reason: "Rude" });
    await other.mutation(api.guessDecks.report, { id, reason: "Rude" });
    expect(await guest.query(api.guessDecks.search, { term: "Campfire" })).toEqual([]);
  });
});

import { describe, expect, test, vi } from "vitest";
import { PUBLIC_DECKS_MAX, PUBLISH_MIN } from "../shared/guessWords";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { alike, REPORTS_KEPT } from "./guessDecks";
import { linkUserProfiles } from "./userLink";
import { ADMIN, asUser, type Caller, campusSetup, LEADER, STAFF, type T, YEAR } from "../test/convexFixture";

const GUEST = "guest@example.com";
const OTHER = "other@example.com";
const WORDS = ["Tent", "Campfire", "Canoe", "Marshmallow", "Torch song", "Sleeping bag", "Billy can", "Bush walk", "Night sky", "Flying fox"];
const OTHER_WORDS = ["Bus stop", "Lecture", "Library", "Group chat", "Coffee cart", "Exam week", "Lab coat", "Orientation", "Uni bar", "Tutorial"];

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

const hideByReports = async (one: Caller, two: Caller, id: Id<"guessDecks">) => {
  await one.mutation(api.guessDecks.report, { id, reason: "Rude word" });
  await two.mutation(api.guessDecks.report, { id, reason: "Not for church" });
};

describe("Guess! public decks", () => {
  test("Leaders publish; Guests and signed-out phones can't, but everyone sees public decks", async () => {
    const { t, staff, leader, guest } = await setup();
    expect(await t.query(api.guessDecks.viewer, {})).toBeNull();
    expect(await guest.query(api.guessDecks.viewer, {})).toEqual({ canPublish: false, isAdmin: false });
    expect(await leader.query(api.guessDecks.viewer, {})).toEqual({ canPublish: true, isAdmin: false });

    await expect(t.mutation(api.guessDecks.publish, { name: "Camp", words: WORDS })).rejects.toThrow("Sign in");
    await expect(guest.mutation(api.guessDecks.publish, { name: "Camp", words: WORDS })).rejects.toThrow("Only Staff and campus leaders");

    // A profile whose only role is Member doesn't make someone a Leader.
    await t.run((ctx) => ctx.db.insert("staffProfiles", { email: GUEST, year: YEAR, assignments: [{ role: "Member" }] }));
    expect(await guest.query(api.guessDecks.viewer, {})).toEqual({ canPublish: false, isAdmin: false });
    await expect(guest.mutation(api.guessDecks.publish, { name: "Camp", words: WORDS })).rejects.toThrow("Only Staff and campus leaders");

    const { id, status } = await staff.mutation(api.guessDecks.publish, { name: "  Camp  ", words: WORDS.map((w) => ` ${w} `) });
    expect(status).toBe("public");
    await leader.mutation(api.guessDecks.publish, { name: "Uni life", words: OTHER_WORDS });
    expect((await t.query(api.guessDecks.listShared, {})).map((d) => [d.name, d.mine])).toEqual([
      ["Uni life", false],
      ["Camp", false],
    ]);
    expect((await guest.query(api.guessDecks.listShared, {})).map((d) => [d.name, d.wordCount])).toEqual([
      ["Uni life", 10],
      ["Camp", 10],
    ]);
    expect((await staff.query(api.guessDecks.listShared, {})).find((d) => d.id === id)?.mine).toBe(true);
    expect(await guest.query(api.guessDecks.deck, { id })).toMatchObject({ name: "Camp", words: WORDS, status: "public", mine: false, reported: false, reasons: [], reportCount: 0 });
    expect(await t.query(api.guessDecks.deck, { id })).toMatchObject({ name: "Camp", words: WORDS, mine: false, reported: false });
    expect(await guest.query(api.guessDecks.deck, { id: "not-an-id" })).toBeNull();
  });

  test("a public read never carries an email: an owner with no name on file is A Leader", async () => {
    const { t, staff } = await setup();
    const { id } = await staff.mutation(api.guessDecks.publish, { name: "Camp", words: WORDS });
    expect((await t.query(api.guessDecks.deck, { id }))?.ownerName).toBe("A Leader");
    await t.run((ctx) => ctx.db.insert("directoryUsers", { email: STAFF, name: "Sam Staff" }));
    const named = await staff.mutation(api.guessDecks.publish, { name: "Uni", words: OTHER_WORDS });
    expect((await t.query(api.guessDecks.listShared, {})).find((d) => d.id === named.id)?.ownerName).toBe("Sam Staff");
  });

  test("a public deck keeps the limits", async () => {
    const { staff } = await setup();
    await expect(staff.mutation(api.guessDecks.publish, { name: "Short", words: WORDS.slice(0, PUBLISH_MIN - 1) })).rejects.toThrow(`at least ${PUBLISH_MIN}`);
    await expect(staff.mutation(api.guessDecks.publish, { name: " ", words: WORDS })).rejects.toThrow("Give the deck a name");
    await expect(staff.mutation(api.guessDecks.publish, { name: "Twice", words: [...WORDS, "tent"] })).rejects.toThrow("twice");
    for (let i = 0; i < PUBLIC_DECKS_MAX; i++) await staff.mutation(api.guessDecks.publish, { name: `Deck ${i}`, words: WORDS });
    await expect(staff.mutation(api.guessDecks.publish, { name: "One more", words: WORDS })).rejects.toThrow(`up to ${PUBLIC_DECKS_MAX}`);
  });

  test("only the owner, while still a Leader, changes it; the owner sees it from any device", async () => {
    const { t, staff, guest } = await setup();
    const { id } = await staff.mutation(api.guessDecks.publish, { name: "Camp", words: WORDS });
    expect(await staff.query(api.guessDecks.mine, {})).toEqual([{ id, name: "Camp", wordCount: 10, status: "public" }]);
    expect(await guest.query(api.guessDecks.mine, {})).toEqual([]);
    expect(await t.query(api.guessDecks.mine, {})).toEqual([]);
    expect((await staff.query(api.guessDecks.deck, { id }))?.mine).toBe(true);

    await expect(guest.mutation(api.guessDecks.update, { id, name: "Mine now", words: WORDS })).rejects.toThrow("Only the person who shared");
    const editedAt = await staff.mutation(api.guessDecks.update, { id, name: "Camp out", words: [...WORDS, "Billy tea"] });
    expect((await rows(t, id)).deck).toMatchObject({ name: "Camp out", wordCount: 11, editedAt });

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

    // No longer a Leader: their deck stays up, but can't be changed, only made private.
    await t.run(async (ctx) => {
      const profile = await ctx.db
        .query("staffProfiles")
        .withIndex("by_email_and_year", (q) => q.eq("email", STAFF).eq("year", YEAR))
        .unique();
      if (profile) await ctx.db.delete("staffProfiles", profile._id);
    });
    await expect(staff.mutation(api.guessDecks.update, { id, name: "Camp", words: WORDS })).rejects.toThrow("Only Staff and campus leaders can change a public deck");
    await staff.mutation(api.guessDecks.unpublish, { id });
    expect(await rows(t, id)).toEqual({ deck: null, words: null, reports: [] });
    await expect(staff.mutation(api.guessDecks.unpublish, { id })).rejects.toThrow("isn't shared any more");
  });

  test("a phone hears what changed: words only when edited, hidden decks paused, gone ones gone", async () => {
    const { t, staff, guest, other } = await setup();
    const { id } = await staff.mutation(api.guessDecks.publish, { name: "Camp", words: WORDS });
    const editedAt = (await rows(t, id)).deck?.editedAt ?? 0;
    expect(await guest.query(api.guessDecks.decksByIds, { decks: [{ id, editedAt: 0 }, { id: "nonsense", editedAt: 0 }] })).toEqual({
      signedIn: true,
      decks: [
        { id, state: "live", mine: false, name: "Camp", ownerName: "A Leader", status: "public", editedAt, words: WORDS },
        { id: "nonsense", state: "gone" },
      ],
    });
    // Up to date: no words sent.
    const upToDate = await t.query(api.guessDecks.decksByIds, { decks: [{ id, editedAt }] });
    expect(upToDate.signedIn).toBe(false);
    expect(upToDate.decks[0]).not.toHaveProperty("words");

    await hideByReports(guest, other, id);
    expect((await guest.query(api.guessDecks.decksByIds, { decks: [{ id, editedAt }] })).decks).toEqual([{ id, state: "paused" }]);
    // Signed out, the owner's hidden deck looks paused, never gone.
    expect((await t.query(api.guessDecks.decksByIds, { decks: [{ id, editedAt }] })).decks).toEqual([{ id, state: "paused" }]);
    expect((await staff.query(api.guessDecks.decksByIds, { decks: [{ id, editedAt }] })).decks[0]).toMatchObject({ state: "live", mine: true, status: "hidden" });

    // A phone asks about at most 100.
    const many = Array.from({ length: 120 }, (_, i) => ({ id: `x${i}`, editedAt: 0 }));
    expect((await guest.query(api.guessDecks.decksByIds, { decks: many })).decks).toHaveLength(100);
  });

  test("two people's reports hide it; admins see it, clear one report, take down or put back", async () => {
    const { t, staff, guest, other, admin, leader } = await setup();
    const { id } = await staff.mutation(api.guessDecks.publish, { name: "Camp", words: WORDS });
    await expect(staff.mutation(api.guessDecks.report, { id, reason: "Mine" })).rejects.toThrow("your own deck");
    await expect(guest.mutation(api.guessDecks.report, { id, reason: "  " })).rejects.toThrow("Say what's wrong");
    await expect(guest.mutation(api.guessDecks.report, { id, reason: "x".repeat(201) })).rejects.toThrow("200");
    await expect(t.mutation(api.guessDecks.report, { id, reason: "Rude" })).rejects.toThrow("sign in");

    await guest.mutation(api.guessDecks.report, { id, reason: "Rude word" });
    await guest.mutation(api.guessDecks.report, { id, reason: "Again" });
    expect((await rows(t, id)).deck).toMatchObject({ status: "public", reportCount: 1 });
    expect((await guest.query(api.guessDecks.deck, { id }))?.reported).toBe(true);
    expect(await leader.query(api.guessDecks.forAdmins, {})).toEqual([]);
    expect(await admin.query(api.guessDecks.forAdmins, {})).toEqual([
      { id, name: "Camp", ownerName: "A Leader", wordCount: 10, reportCount: 1, status: "public", held: false, ownerLeft: false },
    ]);
    // One report, unfounded: an admin clears it and the deck stays up.
    expect((await admin.query(api.guessDecks.deck, { id }))?.reportCount).toBe(1);
    await admin.mutation(api.guessDecks.restore, { id });
    expect(await rows(t, id)).toMatchObject({ deck: { status: "public", reportCount: 0 }, reports: [] });
    expect(await admin.query(api.guessDecks.forAdmins, {})).toEqual([]);

    await hideByReports(guest, other, id);
    expect(await rows(t, id)).toMatchObject({ deck: { status: "hidden" }, words: { status: "hidden" } });
    expect(await guest.query(api.guessDecks.listShared, {})).toEqual([]);
    expect(await leader.query(api.guessDecks.deck, { id })).toBeNull();
    expect(await t.query(api.guessDecks.deck, { id })).toBeNull();
    expect((await staff.query(api.guessDecks.deck, { id }))?.status).toBe("hidden");
    expect((await admin.query(api.guessDecks.deck, { id }))?.reasons.sort()).toEqual(["Not for church", "Rude word"]);

    await expect(leader.mutation(api.guessDecks.takeDown, { id })).rejects.toThrow("Only admins");
    await expect(leader.mutation(api.guessDecks.restore, { id })).rejects.toThrow("Only admins");
    await admin.mutation(api.guessDecks.takeDown, { id });
    expect((await rows(t, id)).deck?.status).toBe("takenDown");
    // Taken down, it's still on the admins' list, so it can be put back.
    expect((await admin.query(api.guessDecks.forAdmins, {})).map((d) => [d.id, d.status])).toEqual([[id, "takenDown"]]);
    // Anyone but the owner hears "removed", so a phone someone else signs in on keeps the owner's link.
    expect((await guest.query(api.guessDecks.decksByIds, { decks: [{ id, editedAt: 0 }] })).decks).toEqual([{ id, state: "removed" }]);
    expect((await t.query(api.guessDecks.decksByIds, { decks: [{ id, editedAt: 0 }] })).decks).toEqual([{ id, state: "removed" }]);
    expect((await staff.query(api.guessDecks.decksByIds, { decks: [{ id, editedAt: 0 }] })).decks[0]).toMatchObject({ state: "live", mine: true, status: "takenDown" });
    await expect(guest.mutation(api.guessDecks.report, { id, reason: "Rude" })).rejects.toThrow("isn't shared any more");
    await expect(staff.mutation(api.guessDecks.update, { id, name: "Camp", words: WORDS })).rejects.toThrow("took this deck down");

    await admin.mutation(api.guessDecks.restore, { id });
    expect(await rows(t, id)).toMatchObject({ deck: { status: "public", reportCount: 0 }, words: { status: "public" }, reports: [] });

    // Gone from the server: nothing to take down or put back.
    await staff.mutation(api.guessDecks.unpublish, { id });
    await expect(admin.mutation(api.guessDecks.takeDown, { id })).rejects.toThrow("isn't shared any more");
    await expect(admin.mutation(api.guessDecks.restore, { id })).rejects.toThrow("isn't shared any more");
  });

  test("a take-down sticks: made private, it stays for admins, and a deck like it shared again waits", async () => {
    const { t, staff, admin, guest, other } = await setup();
    const { id } = await staff.mutation(api.guessDecks.publish, { name: "Camp", words: WORDS });
    await hideByReports(guest, other, id);
    await admin.mutation(api.guessDecks.takeDown, { id });
    await staff.mutation(api.guessDecks.unpublish, { id });
    expect(await rows(t, id)).toMatchObject({ deck: { status: "takenDown", ownerLeft: true }, reports: [{}, {}] });
    expect(await staff.query(api.guessDecks.mine, {})).toEqual([]);
    expect((await staff.query(api.guessDecks.decksByIds, { decks: [{ id, editedAt: 0 }] })).decks).toEqual([{ id, state: "gone" }]);
    expect((await guest.query(api.guessDecks.decksByIds, { decks: [{ id, editedAt: 0 }] })).decks).toEqual([{ id, state: "removed" }]);
    expect(await staff.query(api.guessDecks.deck, { id })).toBeNull();
    expect((await admin.query(api.guessDecks.deck, { id }))?.ownerLeft).toBe(true);
    expect((await admin.query(api.guessDecks.forAdmins, {}))[0]).toMatchObject({ id, ownerLeft: true });
    await expect(admin.mutation(api.guessDecks.restore, { id })).rejects.toThrow("made this deck private");
    await expect(staff.mutation(api.guessDecks.unpublish, { id })).rejects.toThrow("isn't shared any more");

    // Mostly the same words under a new name: held, hidden, on the admins' list.
    const again = await staff.mutation(api.guessDecks.publish, { name: "Camp again", words: [...WORDS.slice(0, 6), ...OTHER_WORDS.slice(0, 4)] });
    expect(again.status).toBe("hidden");
    expect(await guest.query(api.guessDecks.listShared, {})).toEqual([]);
    expect((await admin.query(api.guessDecks.forAdmins, {}))[0]).toMatchObject({ id: again.id, status: "hidden", held: true });
    expect((await admin.query(api.guessDecks.deck, { id: again.id }))?.held).toBe(true);
    // Something else entirely goes up at once.
    expect((await staff.mutation(api.guessDecks.publish, { name: "Uni", words: OTHER_WORDS })).status).toBe("public");
    // An admin puts the held one up.
    await admin.mutation(api.guessDecks.restore, { id: again.id });
    expect((await rows(t, again.id)).deck).toMatchObject({ status: "public" });
    expect((await rows(t, again.id)).deck?.held).toBeUndefined();
  });

  test("a long history of decks made private hides no active deck and no take-down", async () => {
    const { t, staff } = await setup();
    // 60 decks reported, hidden and made private since: more than any one read used to take.
    await t.run(async (ctx) => {
      for (let i = 0; i < 60; i++) {
        const deckId = await ctx.db.insert("guessDecks", {
          ownerEmail: STAFF, ownerName: "A Leader", name: `Old ${i}`, wordCount: 10, status: "hidden", reportCount: 2, editedAt: i, ownerLeft: true,
        });
        await ctx.db.insert("guessDeckWords", { deckId, words: OTHER_WORDS.map((w) => `${w} ${i}`), text: "", status: "hidden" });
      }
    });
    for (let i = 0; i < PUBLIC_DECKS_MAX; i++) await staff.mutation(api.guessDecks.publish, { name: `Deck ${i}`, words: WORDS.map((w) => `${w} ${i}`) });
    expect(await staff.query(api.guessDecks.mine, {})).toHaveLength(PUBLIC_DECKS_MAX);
    await expect(staff.mutation(api.guessDecks.publish, { name: "One more", words: OTHER_WORDS })).rejects.toThrow(`up to ${PUBLIC_DECKS_MAX}`);

    // The newest deck taken down and made private, past the 60: its words shared again are still held.
    const last = (await staff.query(api.guessDecks.mine, {})).find((deck) => deck.name === "Deck 9");
    if (!last) throw new Error("Deck 9 should be listed");
    await t.run((ctx) => ctx.db.patch("guessDecks", last.id, { status: "takenDown", ownerLeft: true }));
    const again = await staff.mutation(api.guessDecks.publish, { name: "Again", words: WORDS.map((w) => `${w} 9`) });
    expect(again.status).toBe("hidden");
  });

  test("a Leader whose email changes keeps their decks and reports, one report a deck", async () => {
    const { t, staff, leader } = await setup();
    const moved = "staff.new@sow.org.au";
    const { id } = await staff.mutation(api.guessDecks.publish, { name: "Camp", words: WORDS });
    const { id: uni } = await leader.mutation(api.guessDecks.publish, { name: "Uni life", words: OTHER_WORDS });
    const { id: both } = await leader.mutation(api.guessDecks.publish, { name: "Camp songs", words: WORDS });
    for (const deck of [uni, both]) await staff.mutation(api.guessDecks.report, { id: deck, reason: "Rude word" });
    await asUser(t, moved).mutation(api.guessDecks.report, { id: both, reason: "Not for church" });
    await t.run(async (ctx) => {
      const userId = await ctx.db.insert("users", { email: moved });
      for (const profile of await ctx.db.query("staffProfiles").withIndex("by_email_and_year", (q) => q.eq("email", STAFF)).collect()) {
        await ctx.db.patch("staffProfiles", profile._id, { userId });
      }
      await linkUserProfiles(ctx, userId);
    });
    const after = asUser(t, moved);
    expect(await after.query(api.guessDecks.mine, {})).toMatchObject([{ id, name: "Camp" }]);
    expect((await rows(t, uni)).reports.map((r) => r.reporterEmail)).toEqual([moved]);
    expect((await rows(t, both)).reports.map((r) => [r.reporterEmail, r.reason])).toEqual([[moved, "Not for church"]]);
    // The two reports were one person's: the count says so, and the deck they hid still waits for an admin.
    const merged = (await rows(t, both)).deck;
    expect(merged).toMatchObject({ reportCount: 1, status: "hidden" });
    expect(merged?.reportedAt).toBeDefined();
    expect(await after.query(api.guessDecks.deck, { id: uni })).toMatchObject({ reported: true });
    await after.mutation(api.guessDecks.unpublish, { id });
    expect(await rows(t, id)).toEqual({ deck: null, words: null, reports: [] });
  });

  test("someone who deletes their account and signs in again can't hide a deck alone", async () => {
    vi.useFakeTimers();
    try {
      const { t, staff, leader, guest } = await setup();
      const { id } = await leader.mutation(api.guessDecks.publish, { name: "Camp", words: WORDS });
      await staff.mutation(api.guessDecks.report, { id, reason: "Rude word" });
      const userId = await t.run((ctx) => ctx.db.insert("users", { email: STAFF }));
      await t.mutation(internal.account.wipe, { userId });
      await t.finishAllScheduledFunctions(vi.runAllTimers);
      expect(await rows(t, id)).toMatchObject({ deck: { status: "public", reportCount: 0 }, reports: [] });
      await staff.mutation(api.guessDecks.report, { id, reason: "Rude word" });
      expect(await rows(t, id)).toMatchObject({ deck: { status: "public", reportCount: 1 }, reports: [{ reporterEmail: STAFF }] });
      // A second person still can.
      await guest.mutation(api.guessDecks.report, { id, reason: "Not for church" });
      expect((await rows(t, id)).deck).toMatchObject({ status: "hidden", reportCount: 2 });
    } finally {
      vi.useRealTimers();
    }
  });

  test("a merge of two emails that both shared keeps every deck, past the most one person can share", async () => {
    const { t, leader } = await setup();
    const moved = "leader.new@sow.org.au";
    await t.run(async (ctx) => {
      for (const ownerEmail of [LEADER, moved]) {
        for (let i = 0; i < 6; i++) {
          const deckId = await ctx.db.insert("guessDecks", { ownerEmail, ownerName: "Lee", name: `${ownerEmail} ${i}`, wordCount: 10, status: "public", reportCount: 0, editedAt: 0 });
          await ctx.db.insert("guessDeckWords", { deckId, words: WORDS, text: WORDS.join(" "), status: "public" });
        }
      }
      const userId = await ctx.db.insert("users", { email: moved });
      for (const profile of await ctx.db.query("staffProfiles").withIndex("by_email_and_year", (q) => q.eq("email", LEADER)).collect()) {
        await ctx.db.patch("staffProfiles", profile._id, { userId });
      }
      await linkUserProfiles(ctx, userId);
    });
    expect(await leader.query(api.guessDecks.mine, {})).toEqual([]);
    const after = asUser(t, moved);
    expect(await after.query(api.guessDecks.mine, {})).toHaveLength(12);
    await expect(after.mutation(api.guessDecks.publish, { name: "Uni life", words: OTHER_WORDS })).rejects.toThrow(`up to ${PUBLIC_DECKS_MAX} public decks`);
    for (let i = 0; i < 3; i++) await after.mutation(api.guessDecks.unpublish, { id: (await after.query(api.guessDecks.mine, {}))[0].id });
    expect(await after.query(api.guessDecks.mine, {})).toHaveLength(9);
    expect((await after.mutation(api.guessDecks.publish, { name: "Uni life", words: OTHER_WORDS })).status).toBe("public");
  });

  test("a merge drops each email's report of the other's deck: nobody reports their own", async () => {
    const { t, staff, leader, guest } = await setup();
    const { id: old } = await staff.mutation(api.guessDecks.publish, { name: "Camp", words: WORDS });
    const { id: kept } = await leader.mutation(api.guessDecks.publish, { name: "Uni life", words: OTHER_WORDS });
    await leader.mutation(api.guessDecks.report, { id: old, reason: "Rude word" });
    await staff.mutation(api.guessDecks.report, { id: kept, reason: "Rude word" });
    await t.run(async (ctx) => {
      const userId = await ctx.db.insert("users", { email: LEADER });
      for (const profile of await ctx.db.query("staffProfiles").withIndex("by_email_and_year", (q) => q.eq("email", STAFF)).collect()) {
        await ctx.db.patch("staffProfiles", profile._id, { userId });
      }
      await linkUserProfiles(ctx, userId);
    });
    for (const id of [old, kept]) {
      expect(await rows(t, id)).toMatchObject({ deck: { ownerEmail: LEADER, reportCount: 0, status: "public" }, reports: [] });
      await guest.mutation(api.guessDecks.report, { id, reason: "Not for church" });
      expect((await rows(t, id)).deck).toMatchObject({ reportCount: 1, status: "public" });
    }
  });

  test("a deck keeps only so many reports, so deleting it always fits one mutation", async () => {
    const { t, staff, guest } = await setup();
    const { id } = await staff.mutation(api.guessDecks.publish, { name: "Camp", words: WORDS });
    for (let i = 0; i < REPORTS_KEPT + 1; i++) await asUser(t, `reporter${i}@example.com`).mutation(api.guessDecks.report, { id, reason: "Rude word" });
    expect(await guest.mutation(api.guessDecks.report, { id, reason: "Rude word" })).toBeNull();
    const { deck, reports } = await rows(t, id);
    expect(deck).toMatchObject({ status: "hidden", reportCount: REPORTS_KEPT });
    expect(reports).toHaveLength(REPORTS_KEPT);
  });

  test("each change moves a deck's edit time on, even two in one millisecond", async () => {
    const { staff } = await setup();
    const { id } = await staff.mutation(api.guessDecks.publish, { name: "Camp", words: WORDS });
    const now = vi.spyOn(Date, "now").mockReturnValue(1_000);
    try {
      const first = await staff.mutation(api.guessDecks.update, { id, name: "Camp", words: [...WORDS, "One"] });
      const second = await staff.mutation(api.guessDecks.update, { id, name: "Camp", words: [...WORDS, "Two"] });
      expect(second).toBeGreaterThan(first);
    } finally {
      now.mockRestore();
    }
  });

  test("decks are alike by name or half their words", () => {
    expect(alike({ name: "Camp", words: ["A"] }, { name: " camp ", words: ["B"] })).toBe(true);
    expect(alike({ name: "One", words: ["A", "B", "C", "D"] }, { name: "Two", words: ["a", "b", "X", "Y"] })).toBe(true);
    expect(alike({ name: "One", words: ["A", "B", "C", "D"] }, { name: "Two", words: ["a", "X", "Y", "Z"] })).toBe(false);
  });

  test("search finds public decks' words, signed out too", async () => {
    const { t, staff, guest, other } = await setup();
    const { id } = await staff.mutation(api.guessDecks.publish, { name: "Camp", words: WORDS });
    expect((await t.query(api.guessDecks.search, { term: "camp" })).map((d) => d.words)).toEqual([["Campfire"]]);
    expect(await guest.query(api.guessDecks.search, { term: "c" })).toEqual([]);
    expect(await guest.query(api.guessDecks.search, { term: "Campfire" })).toEqual([{ id, name: "Camp", ownerName: "A Leader", words: ["Campfire"], mine: false }]);
    expect(await guest.query(api.guessDecks.search, { term: "zebra" })).toEqual([]);
    await hideByReports(guest, other, id);
    expect(await guest.query(api.guessDecks.search, { term: "Campfire" })).toEqual([]);
  });
});

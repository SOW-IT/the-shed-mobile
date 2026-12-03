import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import { asUser, newConvex, PINNED_NOW, type T } from "../test/convexFixture";
import { HOME } from "../shared/world";

const ANNA = "anna@sow.org.au";
const BEN = "ben@sow.org.au";
const CARA = "cara@sow.org.au";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(PINNED_NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

const later = (ms: number) => vi.setSystemTime(Date.now() + ms);

const goTo = async (t: T, email: string, to: string) => {
  await asUser(t, email).mutation(api.world.travel, { to });
  later(5000);
};

const roomOf = (t: T, email: string) =>
  t.run(async (ctx) => {
    const member = await ctx.db
      .query("worldMembers")
      .withIndex("by_email", (q) => q.eq("email", email))
      .first();
    if (!member) throw new Error(`${email} isn't in the World`);
    return member.roomId;
  });

/** What someone's chat log shows where they are now: the lines people said, oldest first. */
const said = async (t: T, email: string) => {
  const lines = await asUser(t, email).query(api.world.chatLog, { roomId: await roomOf(t, email) });
  return (lines ?? [])
    .filter((line) => line.kind === undefined)
    .reverse()
    .map(({ text, place, here }) => ({ text, place, here }));
};

const say = async (t: T, email: string, text: string) => {
  await asUser(t, email).mutation(api.world.say, { text });
  later(5000);
};

describe("chat keeps its lines across places", () => {
  test("what you say at home stays in your log in the backyard, out in the World, and back home", async () => {
    const t = newConvex();
    await asUser(t, ANNA).mutation(api.world.join, {});
    await goTo(t, ANNA, "home");
    await say(t, ANNA, "hello from home");
    expect(await said(t, ANNA)).toEqual([{ text: "hello from home", place: HOME, here: true }]);

    await goTo(t, ANNA, "backyard");
    expect(await said(t, ANNA)).toEqual([{ text: "hello from home", place: HOME, here: false }]);

    await goTo(t, ANNA, "garden");
    expect(await said(t, ANNA)).toEqual([{ text: "hello from home", place: HOME, here: false }]);

    // Home is a new room now (the old one went when it emptied), and still hers: no place tag.
    await goTo(t, ANNA, "home");
    expect(await said(t, ANNA)).toEqual([{ text: "hello from home", place: HOME, here: true }]);
  });

  test("a guest keeps what they heard at a home; someone who wasn't there never sees it", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    const ben = asUser(t, BEN);
    await anna.mutation(api.world.join, {});
    const { memberId: benId } = await ben.mutation(api.world.join, {});
    await asUser(t, CARA).mutation(api.world.join, {});
    await goTo(t, ANNA, "home");
    await anna.mutation(api.world.invite, { memberId: benId });
    const [card] = await ben.query(api.world.invites, {});
    await ben.mutation(api.world.travel, { to: "home", invite: card.id });
    later(5000);
    await say(t, ANNA, "welcome in");
    await say(t, BEN, "nice place");

    await goTo(t, BEN, "garden");
    await goTo(t, ANNA, "backyard");
    const heard = [
      { text: "welcome in", place: HOME, here: false },
      { text: "nice place", place: HOME, here: false },
    ];
    expect(await said(t, BEN)).toEqual(heard);
    expect(await said(t, ANNA)).toEqual(heard);
    expect(await said(t, CARA)).toEqual([]);
  });

  test("a line said at home before a guest came in stays out of their log once they leave", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    const ben = asUser(t, BEN);
    await anna.mutation(api.world.join, {});
    const { memberId: benId } = await ben.mutation(api.world.join, {});
    await goTo(t, ANNA, "home");
    await say(t, ANNA, "just me in here");
    await anna.mutation(api.world.invite, { memberId: benId });
    const [card] = await ben.query(api.world.invites, {});
    await ben.mutation(api.world.travel, { to: "home", invite: card.id });
    later(5000);
    // In the room, the room's lines show, as they always have.
    expect(await said(t, BEN)).toEqual([{ text: "just me in here", place: HOME, here: true }]);
    await goTo(t, BEN, "garden");
    expect(await said(t, BEN)).toEqual([]);
  });
});

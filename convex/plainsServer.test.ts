import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import { asUser, newConvex, PINNED_NOW, type T } from "../test/convexFixture";
import { signedHeaders } from "../shared/plainsSignature";
import { questExp, settledProgress } from "../shared/plains";

const ANNA = "anna@sow.org.au";
const SECRET = "room-secret";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(PINNED_NOW);
  process.env.PLAINS_SERVER_SECRET = SECRET;
});
afterEach(() => {
  vi.useRealTimers();
  delete process.env.PLAINS_SERVER_SECRET;
});

const post = async (t: T, path: string, body: unknown, secret = SECRET) => {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  const res = await t.fetch(path, { method: "POST", headers: await signedHeaders(secret, text, Date.now()), body: text });
  return { status: res.status, body: (await res.json()) as unknown };
};

const annaInThePlains = async () => {
  const t = newConvex();
  const anna = asUser(t, ANNA);
  await anna.mutation(api.world.join, {});
  await anna.mutation(api.world.travel, { to: "plains1" });
  vi.setSystemTime(Date.now() + 60_000);
  const userId = await t.run(async (ctx) => await ctx.db.insert("users", { email: ANNA }));
  return { t, anna, userId };
};

describe("the room's way into Convex", () => {
  test("a signed join gives the person's name, look and progress", async () => {
    const { t, userId } = await annaInThePlains();
    const joined = await post(t, "/plains/join", { userId, map: "plains1" });
    expect(joined.status).toBe(200);
    expect(joined.body).toMatchObject({ level: 1, exp: 0, batch: 0, spoils: {} });
    expect(Object.keys(joined.body as object)).toEqual(expect.arrayContaining(["name", "look"]));
    expect((await post(t, "/plains/join", { userId, map: "garden" })).body).toBeNull();
  });

  test("a signed party call reads a party and makes one", async () => {
    const { t, userId } = await annaInThePlains();
    const ben = await t.run(async (ctx) => await ctx.db.insert("users", { email: "ben@sow.org.au" }));
    expect((await post(t, "/plains/party", { op: "of", userId })).body).toEqual({ party: null });
    const made = await post(t, "/plains/party", { op: "join", host: userId, guest: ben });
    expect(made.body).toMatchObject({ party: { leader: userId, members: [userId, ben] } });
    expect((await post(t, "/plains/party", { op: "of", userId: ben })).body).toMatchObject({ party: { leader: userId } });
    expect((await post(t, "/plains/party", { op: "join", host: userId, guest: ben })).body).toEqual({ refused: "same" });
    expect((await post(t, "/plains/party", { op: "kick", userId })).status).toBe(400);
    expect((await post(t, "/plains/party", { op: "of", userId }, "wrong")).status).toBe(401);
  });

  test("a signed admission hands out a new visit, and a milestone names it", async () => {
    const { t, userId } = await annaInThePlains();
    expect((await post(t, "/plains/admit", { userId, map: "plains1" })).body).toMatchObject({ level: 1, visit: 1, visits: [{ visit: 1, batch: 0 }] });
    expect((await post(t, "/plains/admit", { userId: 7, map: "plains1" })).status).toBe(400);
    expect((await post(t, "/plains/admit", "not signed", "wrong")).status).toBe(401);
    const milestone = { userId, map: "plains1", visit: 1, batch: 1, exp: 2, kills: 1, spoils: {}, died: false };
    expect((await post(t, "/plains/milestone", milestone)).body).toMatchObject({ batch: 1, exp: 2 });
    expect((await post(t, "/plains/milestone", { ...milestone, visit: 4 })).body).toBeNull();
    expect((await post(t, "/plains/milestone", { ...milestone, visit: "one" })).status).toBe(400);
    expect((await post(t, "/plains/milestone", { ...milestone, killedAt: { "green-snail": ["soon"] } })).status).toBe(400);
    expect((await post(t, "/plains/milestone", { ...milestone, killedAt: "soon" })).status).toBe(400);
    expect((await post(t, "/plains/milestone", { ...milestone, run: 5 })).status).toBe(400);
    expect((await post(t, "/plains/milestone", { ...milestone, batch: 2, killsBy: { "green-snail": 1 }, killedAt: { "green-snail": [Date.now()] } })).body).toMatchObject({ batch: 2 });
    expect((await post(t, "/plains/milestone", { ...milestone, batch: 3, combat: { readyAt: { dash: Date.now() + 3000, heavy: "soon" } } })).body).toMatchObject({ batch: 3 });
    expect((await post(t, "/plains/admit", { userId, map: "plains1" })).body).toMatchObject({ combat: { readyAt: { dash: Date.now() + 3000 } } });
  });

  test("The Plains is open on production too: the room lets you in, its shop sells, and you can travel there", async () => {
    const { t, userId } = await annaInThePlains();
    process.env.CONVEX_CLOUD_URL = "https://giant-bloodhound-191.convex.cloud";
    try {
      expect((await post(t, "/plains/join", { userId, map: "plains1" })).body).toMatchObject({ level: 1 });
      const anna = asUser(t, ANNA);
      await anna.mutation(api.world.travel, { to: "garden" });
      await expect(anna.mutation(api.plains.buyPotions, { potion: "red-potion", packs: 1 })).resolves.not.toBeNull();
      vi.setSystemTime(Date.now() + 60_000);
      await expect(anna.mutation(api.world.travel, { to: "plains1" })).resolves.not.toThrow();
    } finally {
      delete process.env.CONVEX_CLOUD_URL;
    }
  });

  test("a signed milestone is saved once", async () => {
    const { t, userId } = await annaInThePlains();
    const milestone = { userId, map: "plains1", batch: 1, exp: 84, kills: 55, spoils: { "green-snail-shell": 1 }, died: false };
    expect(await post(t, "/plains/milestone", milestone)).toEqual({ status: 200, body: { level: 2, exp: 10, batch: 1, lost: 0, spoils: { "green-snail-shell": 1 }, gear: {} } });
    expect((await post(t, "/plains/milestone", milestone)).body).toMatchObject({ batch: 1, exp: 10 });
    expect((await post(t, "/plains/milestone", { ...milestone, batch: 2, exp: 0, kills: 0, spoils: {}, fled: true })).body).toMatchObject({ batch: 2, exp: 10, lost: 0 });
    expect((await post(t, "/plains/milestone", { ...milestone, batch: 3, exp: 10, kills: 5, spoils: {}, fled: true })).body).toMatchObject({ batch: 3, exp: 20, lost: 0 });
  });

  test("a milestone can carry a dropped sword, and the join says what you wear", async () => {
    const { t, userId } = await annaInThePlains();
    const milestone = { userId, map: "plains1", batch: 1, exp: 2, kills: 1, spoils: {}, gear: { "bronze-sword": 1 }, died: false };
    expect((await post(t, "/plains/milestone", milestone)).status).toBe(200);
    expect(await t.run(async (ctx) => (await ctx.db.query("plainsProfiles").unique())?.gear)).toEqual({ "bronze-sword": 1 });
    expect((await post(t, "/plains/join", { userId, map: "plains1" })).body).toMatchObject({ equipped: { sword: "starter-sword", helmet: null, body: null } });
    expect((await post(t, "/plains/milestone", { ...milestone, batch: 2, gear: { "bronze-sword": "one" } })).status).toBe(400);
  });

  test("a milestone can carry potions drunk, and the join says how many you hold", async () => {
    const { t, userId } = await annaInThePlains();
    await t.run(async (ctx) => {
      await ctx.db.insert("plainsProfiles", { email: ANNA, level: 1, exp: 0, kills: 0, deaths: 0, spoils: {}, batch: 0, credit: 30, creditAt: Date.now(), savedAt: 0, potions: { "red-potion": 4 } });
    });
    expect((await post(t, "/plains/join", { userId, map: "plains1" })).body).toMatchObject({ potions: { "red-potion": 4 } });
    const milestone = { userId, map: "plains1", batch: 1, exp: 0, kills: 0, spoils: {}, potions: { "red-potion": 3 }, died: false };
    expect((await post(t, "/plains/milestone", milestone)).status).toBe(200);
    expect(await t.run(async (ctx) => (await ctx.db.query("plainsProfiles").unique())?.potions)).toEqual({ "red-potion": 1 });
    expect((await post(t, "/plains/milestone", { ...milestone, batch: 2, potions: { "red-potion": -1 } })).status).toBe(400);
  });

  test("a milestone can say which monsters its kills were, and a bad count is refused", async () => {
    const { t, anna, userId } = await annaInThePlains();
    await anna.mutation(api.plains.acceptQuest, { quest: "snail-trouble" });
    const milestone = { userId, map: "plains1", batch: 1, exp: 4, kills: 2, killsBy: { "green-snail": 2 }, spoils: {}, died: false };
    expect((await post(t, "/plains/milestone", milestone)).status).toBe(200);
    expect((await anna.query(api.plains.mine, {}))?.quests["snail-trouble"]).toMatchObject({ kills: 2 });
    expect((await post(t, "/plains/milestone", { ...milestone, batch: 2, killsBy: { "green-snail": "two" } })).status).toBe(400);
  });

  test("a milestone can carry the HP you left with, and the join hands it back", async () => {
    const { t, userId } = await annaInThePlains();
    const milestone = { userId, map: "plains1", batch: 1, exp: 0, kills: 0, spoils: {}, hp: 17, died: false };
    expect((await post(t, "/plains/milestone", milestone)).status).toBe(200);
    expect((await post(t, "/plains/join", { userId, map: "plains1" })).body).toMatchObject({ hp: 17 });
    expect((await post(t, "/plains/milestone", { ...milestone, batch: 2, hp: -3 })).status).toBe(400);
    expect((await post(t, "/plains/milestone", { ...milestone, batch: 2, hp: "full" })).status).toBe(400);
  });

  test("anything unsigned, signed with another secret, or badly shaped is refused", async () => {
    const { t, userId } = await annaInThePlains();
    const milestone = { userId, map: "plains1", batch: 1, exp: 60, kills: 30, spoils: {}, died: false };
    expect((await post(t, "/plains/milestone", milestone, "forged")).status).toBe(401);
    expect((await post(t, "/plains/join", { userId, map: "plains1" }, "forged")).status).toBe(401);
    const unsigned = await t.fetch("/plains/join", { method: "POST", body: JSON.stringify({ userId, map: "plains1" }) });
    expect(unsigned.status).toBe(401);
    expect((await post(t, "/plains/join", "not json")).status).toBe(401);
    expect((await post(t, "/plains/join", "5")).status).toBe(401);
    expect((await post(t, "/plains/join", { userId: 5, map: "plains1" })).status).toBe(400);
    expect((await post(t, "/plains/milestone", { ...milestone, exp: -1 })).status).toBe(400);
    expect((await post(t, "/plains/milestone", { ...milestone, spoils: { shell: "lots" } })).status).toBe(400);
    expect((await post(t, "/plains/milestone", { ...milestone, spoils: null })).status).toBe(400);
    expect((await post(t, "/plains/milestone", { ...milestone, died: "no" })).status).toBe(400);
    delete process.env.PLAINS_SERVER_SECRET;
    expect((await post(t, "/plains/join", { userId, map: "plains1" })).status).toBe(401);
  });

  test("a signed claim pays a ready quest once and refuses unsigned, bad or not-ready claims; a save from an app that can't see a quest's monster counts its other kills toward it", async () => {
    const { t, anna, userId } = await annaInThePlains();
    await anna.mutation(api.plains.acceptQuest, { quest: "snail-trouble", showsSavedGoal: true });
    expect((await post(t, "/plains/claim", { userId, map: "plains1", quest: "snail-trouble" }, "forged")).status).toBe(401);
    expect((await post(t, "/plains/claim", { userId, map: "plains1", quest: 5 })).status).toBe(400);
    expect((await post(t, "/plains/claim", { userId, map: "plains1", quest: "snail-trouble" })).body).toBeNull();
    await post(t, "/plains/milestone", { userId, map: "plains1", batch: 1, exp: 36, kills: 12, killsBy: { "green-snail": 12 }, unseen: [], spoils: {}, died: false });
    expect((await post(t, "/plains/claim", { userId, map: "plains1", quest: "snail-trouble" })).body).toBeNull();
    vi.setSystemTime(Date.now() + 60_000);
    await post(t, "/plains/milestone", { userId, map: "plains1", batch: 2, exp: 15, kills: 5, killsBy: { "green-snail": 5 }, unseen: ["sprout", "blue-snail"], spoils: {}, died: false });
    const paid = await post(t, "/plains/claim", { userId, map: "plains1", quest: "snail-trouble" });
    expect(paid.status).toBe(200);
    expect(paid.body).toMatchObject({ coins: 0, expGained: questExp("snail-trouble"), ...settledProgress({ level: 1, exp: 51 + questExp("snail-trouble") }), levelled: true });
    expect((await post(t, "/plains/claim", { userId, map: "plains1", quest: "snail-trouble" })).body).toBeNull();
  });
});

import { vi } from "vitest";
import { api } from "../convex/_generated/api";
import type { Doc } from "../convex/_generated/dataModel";
import { FREE_PLOTS } from "../shared/farm";
import { asUser, type T } from "./convexFixture";

export const later = (ms: number) => vi.setSystemTime(Date.now() + ms);

export const go = async (t: T, email: string, to: string, extra: { door?: boolean; invite?: string } = {}) => {
  const reply = await asUser(t, email).mutation(api.world.travel, { to, ...extra });
  later(5000);
  return reply;
};

export const intoBackyard = async (t: T, email: string) => {
  await asUser(t, email).mutation(api.world.join, { backyard: true });
  await go(t, email, "home");
  return await go(t, email, "backyard", { door: true });
};

export const visit = async (t: T, owner: string, guest: string) => {
  const { memberId } = await asUser(t, guest).mutation(api.world.join, { backyard: true });
  await asUser(t, owner).mutation(api.world.invite, { memberId });
  later(5000);
  const [card] = await asUser(t, guest).query(api.world.invites, {});
  await go(t, guest, "home", { invite: card.id });
  return await go(t, guest, "backyard", { door: true });
};

export const memberOf = (t: T, email: string) =>
  t.run(async (ctx) => {
    const member = await ctx.db
      .query("worldMembers")
      .withIndex("by_email", (q) => q.eq("email", email))
      .first();
    const room = member && (await ctx.db.get("worldRooms", member.roomId));
    const state = member && (await ctx.db.query("worldState").withIndex("by_memberId", (q) => q.eq("memberId", member._id)).unique());
    return { member, room, state };
  });

export const farmRow = (t: T, owner: string) => t.run((ctx) => ctx.db.query("worldFarms").withIndex("by_owner", (q) => q.eq("owner", owner)).unique());

export const setFarm = (t: T, owner: string, fields: Partial<Doc<"worldFarms">>) =>
  t.run(async (ctx) => {
    const row = await ctx.db.query("worldFarms").withIndex("by_owner", (q) => q.eq("owner", owner)).unique();
    if (row) await ctx.db.patch("worldFarms", row._id, fields);
    else await ctx.db.insert("worldFarms", { owner, plots: FREE_PLOTS, seeds: {}, crops: {}, ...fields });
  });

export const give = (t: T, email: string, coins: number) =>
  t.run(async (ctx) => {
    const row = await ctx.db.query("worldWallets").withIndex("by_email", (q) => q.eq("email", email)).unique();
    if (row) await ctx.db.patch("worldWallets", row._id, { balance: coins });
    else await ctx.db.insert("worldWallets", { email, balance: coins, earnedDay: "2000-01-01", earnedToday: 0, items: {}, wallpapers: [] });
  });

export const balanceOf = (t: T, email: string) => t.run(async (ctx) => (await ctx.db.query("worldWallets").withIndex("by_email", (q) => q.eq("email", email)).unique())?.balance);

export const ledger = (t: T, email: string) =>
  t.run((ctx) => ctx.db.query("coinLedger").withIndex("by_email_and_at", (q) => q.eq("email", email)).collect());

import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { type Ctx, isOrgEmail, userByEmail } from "./model";
import { knownMemberId, profilesOfMember } from "./staffMembers";

type User = Doc<"users">;
type Member = Doc<"attendanceMembers">;

const ACCOUNTS_MAX = 20;

const memberWithEmail = async (ctx: Ctx, email: string): Promise<Member | null> => {
  const rows = await ctx.db
    .query("attendanceMembers")
    .withIndex("by_email", (q) => q.eq("email", email))
    .take(2);
  return rows.length === 1 ? rows[0] : null;
};

export async function memberOfStaffEmail(ctx: Ctx, email: string): Promise<Member | null> {
  const profile = await ctx.db
    .query("staffProfiles")
    .withIndex("by_email_and_year", (q) => q.eq("email", email))
    .order("desc")
    .first();
  const memberId = profile ? await knownMemberId(ctx, profile) : null;
  return memberId ? await ctx.db.get("attendanceMembers", memberId) : null;
}

export async function memberOfUser(ctx: Ctx, user: User | null): Promise<Member | null> {
  if (!user) return null;
  const kept = user.memberId ? await ctx.db.get("attendanceMembers", user.memberId) : null;
  if (kept) return kept;
  const email = user.email?.trim().toLowerCase();
  if (!email || user.emailVerificationTime === undefined) return null;
  const onStaff = isOrgEmail(email) ? await memberOfStaffEmail(ctx, email) : null;
  return onStaff ?? (await memberWithEmail(ctx, email));
}

const accountsKeptOn = (ctx: Ctx, memberId: Id<"attendanceMembers">) =>
  ctx.db
    .query("users")
    .withIndex("by_memberId", (q) => q.eq("memberId", memberId))
    .take(ACCOUNTS_MAX);

export async function accountsOfMember(ctx: Ctx, member: Member): Promise<User[]> {
  const email = member.email;
  const withEmail = email
    ? await ctx.db
        .query("users")
        .withIndex("email", (q) => q.eq("email", email))
        .take(ACCOUNTS_MAX)
    : [];
  const candidates = new Map([...(await accountsKeptOn(ctx, member._id)), ...withEmail].map((user) => [user._id, user]));
  const accounts: User[] = [];
  for (const user of candidates.values()) {
    if ((await memberOfUser(ctx, user))?._id === member._id) accounts.push(user);
  }
  return accounts;
}

export async function signInEmailsOf(ctx: Ctx, member: Member): Promise<string[]> {
  const accounts = await accountsOfMember(ctx, member);
  for (const { email } of await profilesOfMember(ctx, member._id)) {
    const user = await userByEmail(ctx, email.toLowerCase());
    if (user && (await memberOfUser(ctx, user))?._id === member._id) accounts.push(user);
  }
  return [...new Set(accounts.map((user) => user.email?.toLowerCase() ?? ""))];
}

export async function keepAccountsOn(ctx: MutationCtx, accounts: readonly User[], memberId: Id<"attendanceMembers">) {
  for (const user of accounts) {
    if (user.memberId !== memberId) await ctx.db.patch("users", user._id, { memberId });
  }
}

async function repointAccounts(ctx: MutationCtx, from: Id<"attendanceMembers">, memberId: Id<"attendanceMembers"> | undefined) {
  for (;;) {
    const accounts = await accountsKeptOn(ctx, from);
    for (const user of accounts) await ctx.db.patch("users", user._id, { memberId });
    if (accounts.length < ACCOUNTS_MAX) return;
  }
}

export const moveKeptAccounts = (ctx: MutationCtx, from: Id<"attendanceMembers">, into: Id<"attendanceMembers">) =>
  repointAccounts(ctx, from, into);

export const letGoOfAccounts = (ctx: MutationCtx, memberId: Id<"attendanceMembers">) =>
  repointAccounts(ctx, memberId, undefined);

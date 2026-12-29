import { describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { googleEmail } from "./googleIdentity";
import { ADMIN, asUser, campusSetup, HOUR, LEADER, pinClock, type T, USYD, YEAR } from "../test/convexFixture";

pinClock();

const ANN = "ann@gmail.com";

const account = async (t: T, email: string, { verified = true }: { verified?: boolean } = {}) => {
  const userId = await t.run((ctx) =>
    ctx.db.insert("users", { email, name: "Ann Lee", ...(verified ? { emailVerificationTime: 1 } : {}) })
  );
  return { userId, as: t.withIdentity({ subject: `${userId}|session`, issuer: "test" }) };
};

const member = (t: T, name: string, email?: string) =>
  asUser(t, ADMIN).mutation(api.attendanceMembers.create, { name, email });

const event = async (t: T, name = "Weekly", at = Date.now()) => {
  const eventId = await asUser(t, ADMIN).mutation(api.events.create, {
    name,
    dateStart: at,
    dateEnd: at + 2 * HOUR,
    subgroups: [USYD],
  });
  return { eventId, token: await asUser(t, ADMIN).mutation(api.checkIn.enable, { eventId }) };
};

const cameTo = (t: T, eventId: Id<"events">, memberId: Id<"attendanceMembers">) =>
  t.run((ctx) => ctx.db.insert("attendance", { eventId, memberId, signInTime: Date.now() }));

const roleField = (t: T) =>
  t.run((ctx) =>
    ctx.db.insert("attendanceMetadata", { key: "Role", type: "select", order: 2, values: { "1": "Visitor", "2": "Alumni" } })
  );

describe("which member an account is", () => {
  test("the one with its verified email, however long ago it signed in", async () => {
    const t = await campusSetup();
    const ann = await account(t, "Ann@Gmail.com");
    expect(await ann.as.query(api.memberProfile.summary, {})).toEqual({ matched: false, email: "Ann@Gmail.com" });
    const memberId = await member(t, "Ann Lee", ANN);
    expect(await ann.as.query(api.memberProfile.summary, {})).toMatchObject({ matched: true, memberId });
  });

  test("isn't asked of staff who haven't been to anything, whose SOW email can't go in their details", async () => {
    const t = await campusSetup();
    const staff = await account(t, "new.staff@sow.org.au");
    expect(await staff.as.query(api.memberProfile.summary, {})).toBeNull();
  });

  test("stays for every account through merge after merge, however many there are", async () => {
    const t = await campusSetup();
    const [from, into] = [await member(t, "Ann Lee"), await member(t, "Anne Lee")];
    await cameTo(t, (await event(t)).eventId, into);
    await t.run(async (ctx) => {
      for (let n = 0; n < 45; n++) await ctx.db.insert("users", { email: `ann${n}@gmail.com`, memberId: from });
    });
    await asUser(t, ADMIN).mutation(api.attendanceMembers.merge, {
      removeId: from,
      keep: { memberId: into },
      resolutions: { name: "keep" },
    });
    const links = await t.run(async (ctx) => (await ctx.db.query("users").collect()).flatMap((user) => (user.memberId ? [user.memberId] : [])));
    expect(links).toHaveLength(45);
    expect(new Set(links)).toEqual(new Set([into]));
  });

  test("nobody on a name alone, an unverified email, or an email two members share", async () => {
    const t = await campusSetup();
    await member(t, "Ann Lee");
    const ann = await account(t, ANN);
    expect(await ann.as.query(api.memberProfile.get, {})).toBeNull();
    await member(t, "Bo Lee", "bo@gmail.com");
    const unverified = await account(t, "bo@gmail.com", { verified: false });
    expect(await unverified.as.query(api.memberProfile.get, {})).toBeNull();
    await member(t, "Cy One", "cy@gmail.com");
    await member(t, "Cy Two", "cy@gmail.com");
    const shared = await account(t, "cy@gmail.com");
    expect(await shared.as.query(api.memberProfile.get, {})).toBeNull();
  });

  test("no longer, once a leader corrects the email", async () => {
    const t = await campusSetup();
    const memberId = await member(t, "Ann Lee", ANN);
    const ann = await account(t, ANN);
    expect(await ann.as.query(api.memberProfile.get, {})).toMatchObject({ memberId });
    await asUser(t, ADMIN).mutation(api.attendanceMembers.update, { memberId, name: "Ann Lee", email: "other@gmail.com" });
    expect(await ann.as.query(api.memberProfile.get, {})).toBeNull();
  });

  test("a leader's own account and their SOW one are the same member", async () => {
    const t = await campusSetup();
    const profile = await t.run((ctx) =>
      ctx.db.query("staffProfiles").withIndex("by_email_and_year", (q) => q.eq("email", LEADER).eq("year", YEAR)).unique()
    );
    const memberId = profile?.memberId;
    if (!memberId) throw new Error("the leader has no member");
    await asUser(t, ADMIN).mutation(api.attendanceMembers.update, { memberId, name: "Lee", personalEmail: ANN });
    const [own, sow] = [await account(t, ANN), await account(t, LEADER)];
    expect(await own.as.query(api.memberProfile.get, {})).toMatchObject({ memberId, isMe: true });
    expect(await sow.as.query(api.memberProfile.get, {})).toMatchObject({ memberId, isMe: true });
  });

  test("stays through a merge that drops its email, and is let go when the member is deleted", async () => {
    const t = await campusSetup();
    const keepId = await member(t, "Ann Lee", "ann.uni@gmail.com");
    const removeId = await member(t, "Annie Lee", ANN);
    const [uni, ann] = [await account(t, "ann.uni@gmail.com"), await account(t, ANN)];
    await asUser(t, ADMIN).mutation(api.attendanceMembers.merge, {
      removeId,
      keep: { memberId: keepId },
      resolutions: { name: "keep", email: "keep" },
    });
    const [a, b] = [await uni.as.query(api.memberProfile.get, {}), await ann.as.query(api.memberProfile.get, {})];
    if (!a) throw new Error("the merge lost the account that kept its email");
    expect(b?.memberId).toBe(a.memberId);
    await asUser(t, ADMIN).mutation(api.attendanceMembers.remove, { memberId: a.memberId });
    expect(await ann.as.query(api.memberProfile.get, {})).toBeNull();
    expect((await t.run((ctx) => ctx.db.get("users", ann.userId)))?.memberId).toBeUndefined();
  });

  test("lets go of an account a merge kept, once a leader changes the member's email", async () => {
    const t = await campusSetup();
    const keepId = await member(t, "Ann Lee", "ann.uni@gmail.com");
    const removeId = await member(t, "Annie Lee", ANN);
    const [uni, stranger] = [await account(t, "ann.uni@gmail.com"), await account(t, ANN)];
    await asUser(t, ADMIN).mutation(api.attendanceMembers.merge, {
      removeId,
      keep: { memberId: keepId },
      resolutions: { name: "keep", email: "keep" },
    });
    const merged = await stranger.as.query(api.memberProfile.get, {});
    if (!merged) throw new Error("the merge didn't keep the account");
    const { memberId } = merged;
    await asUser(t, ADMIN).mutation(api.attendanceMembers.update, { memberId, name: "Ann Lee", email: "ann.home@gmail.com" });
    expect(await stranger.as.query(api.memberProfile.get, {})).toBeNull();
    expect(await uni.as.query(api.memberProfile.get, {})).toBeNull();
    const home = await account(t, "ann.home@gmail.com");
    expect(await home.as.query(api.memberProfile.get, {})).toMatchObject({ memberId });
  });

  test("isn't whoever holds a staff profile's address outside SOW", async () => {
    const t = await campusSetup();
    const memberId = await member(t, "Old Lee");
    await t.run((ctx) => ctx.db.insert("staffProfiles", { email: "lee@sowaustralia.com", year: YEAR - 5, memberId }));
    const legacy = await account(t, "lee@sowaustralia.com");
    expect(await legacy.as.query(api.memberProfile.get, {})).toBeNull();
  });

  test("is found for an Apple account whose email was filled in before its check was kept", async () => {
    const t = await campusSetup();
    const memberId = await member(t, "Ann Lee", ANN);
    const ann = await account(t, ANN, { verified: false });
    await t.mutation(internal.account.fillFromApple, { userId: ann.userId, email: ANN, name: null });
    expect(await ann.as.query(api.memberProfile.get, {})).toMatchObject({ memberId });
  });

  test("deleting the account keeps the member and what they came to", async () => {
    const t = await campusSetup();
    const memberId = await member(t, "Ann Lee", ANN);
    const { eventId } = await event(t);
    await cameTo(t, eventId, memberId);
    const ann = await account(t, ANN);
    await t.mutation(internal.account.wipe, { userId: ann.userId });
    expect(await t.run((ctx) => ctx.db.get("attendanceMembers", memberId))).not.toBeNull();
    expect(await asUser(t, ADMIN).query(api.memberProfile.get, { memberId })).toMatchObject({ events: [{ _id: eventId }] });
  });
});

describe("a member profile", () => {
  test("shows a member their own attendance, and nobody else's", async () => {
    const t = await campusSetup();
    const memberId = await member(t, "Ann Lee", ANN);
    const otherId = await member(t, "Bo Lee");
    const [weekly, camp] = [await event(t, "Weekly"), await event(t, "Camp", Date.now() - HOUR)];
    await t.run((ctx) => ctx.db.patch("events", weekly.eventId, { weekly: { year: YEAR, slot: 1, week: 1 } }));
    await cameTo(t, weekly.eventId, memberId);
    await cameTo(t, camp.eventId, memberId);
    const ann = await account(t, ANN);
    const mine = await ann.as.query(api.memberProfile.get, {});
    expect(mine?.events.map((e) => e.name)).toEqual(["Weekly", "Camp"]);
    expect(mine?.isMe).toBe(true);
    expect(mine?.years).toMatchObject([{ weeklies: 1, others: 1 }]);
    expect(await ann.as.query(api.memberProfile.summary, {})).toMatchObject({ weeklies: 1, others: 1 });
    expect(await ann.as.query(api.memberProfile.get, { memberId: otherId })).toBeNull();
    for (const notAMember of ["nope", weekly.eventId, "undefined"]) {
      expect(await asUser(t, ADMIN).query(api.memberProfile.get, { memberId: notAMember })).toBeNull();
    }
    expect(await t.query(api.memberProfile.get, { memberId })).toBeNull();
    expect(await t.query(api.memberProfile.summary, {})).toBeNull();
    expect(await ann.as.query(api.memberProfile.summary, { email: LEADER })).toBeNull();
  });

  test("opens for any leader, with roles over the years and no private notes", async () => {
    const t = await campusSetup();
    const notes = await t.run((ctx) => ctx.db.insert("attendanceMetadata", { key: "Other Information", type: "input", order: 9 }));
    const memberId = await asUser(t, ADMIN).mutation(api.attendanceMembers.create, { name: "Ann Lee", metadata: { [notes]: "shy" } });
    await t.run(async (ctx) => {
      const served = { email: "ann@sow.org.au", name: "Ann Lee", memberId };
      await ctx.db.insert("staffProfiles", { ...served, year: YEAR - 1, assignments: [{ role: "Student Leader", university: USYD }] });
      await ctx.db.insert("staffProfiles", { ...served, year: YEAR - 2, assignments: [{ role: "President", university: USYD }] });
      await ctx.db.insert("staffProfiles", { ...served, year: YEAR - 3 });
    });
    const seen = await asUser(t, LEADER).query(api.memberProfile.get, { memberId });
    expect(seen).toMatchObject({ isMe: false, name: "Ann Lee" });
    expect(seen?.journey).toMatchObject([{ from: YEAR - 2, to: YEAR - 2 }, { from: YEAR - 1, to: YEAR - 1 }]);
    expect(seen?.journey[1].label).toContain("Student Leader");
    expect(JSON.stringify(seen)).not.toContain("shy");
  });

  test("shows a leader another's attendance from their staff email, and where each of them serves or studies", async () => {
    const t = await campusSetup();
    const campus = await t.run((ctx) =>
      ctx.db.insert("attendanceMetadata", { key: "Campus", type: "select", order: 1, values: { "1": USYD } })
    );
    const admin = asUser(t, ADMIN);
    const staff = await account(t, "someone@sow.org.au");
    await admin.mutation(api.admin.setStaffProfile, { email: "someone@sow.org.au", year: YEAR, roles: ["Staff"], department: "Missions" });
    expect(await staff.as.query(api.memberProfile.summary, { email: LEADER })).toMatchObject({ matched: true, weeklies: 0, others: 0, since: null });
    expect(await staff.as.query(api.memberProfile.summary, { email: "nobody@sow.org.au" })).toBeNull();
    const student = await admin.mutation(api.attendanceMembers.create, { name: "Ann Lee", metadata: { [campus]: "1" } });
    expect(await admin.query(api.memberProfile.get, { memberId: student })).toMatchObject({ campus: "USYD" });
    const led = await staff.as.query(api.memberProfile.summary, { email: LEADER });
    if (!led?.matched) throw new Error("the leader has no member");
    expect(await admin.query(api.memberProfile.get, { memberId: led.memberId })).toMatchObject({ campus: "USYD" });
  });

  test("keeps the year someone was marked as alumni, until they aren't", async () => {
    const now = Date.now();
    vi.setSystemTime(now - 110 * 24 * HOUR);
    const t = await campusSetup();
    const role = await roleField(t);
    const memberId = await member(t, "Ann Lee");
    const admin = asUser(t, ADMIN);
    const alumniSteps = async () =>
      (await admin.query(api.memberProfile.get, { memberId }))?.journey.filter((step) => step.label === "Alumni");
    await admin.mutation(api.attendanceMembers.update, { memberId, name: "Ann Lee", metadata: { [role]: "2" } });
    const year = new Date(Date.now()).getFullYear();
    expect(await alumniSteps()).toEqual([{ from: year, to: null, label: "Alumni" }]);
    vi.setSystemTime(now);
    expect(new Date(Date.now()).getFullYear()).toBe(year + 1);
    await admin.mutation(api.attendanceMembers.update, { memberId, name: "Ann M Lee", metadata: { [role]: "2" } });
    expect(await alumniSteps()).toEqual([{ from: year, to: null, label: "Alumni" }]);
    await admin.mutation(api.attendanceMembers.update, { memberId, name: "Ann Lee", metadata: {} });
    expect(await alumniSteps()).toEqual([]);
  });
});

describe("someone whose staff profile has no roles", () => {
  test("can't open another member's profile, by member or by staff email", async () => {
    const t = await campusSetup();
    const memberId = await member(t, "Ann Lee", ANN);
    await t.run((ctx) => ctx.db.insert("staffProfiles", { email: "gone@sow.org.au", year: YEAR, assignments: [] }));
    const gone = asUser(t, "gone@sow.org.au");
    expect(await gone.query(api.memberProfile.get, { memberId })).toBeNull();
    expect(await gone.query(api.memberProfile.summary, { email: LEADER })).toBeNull();
    expect(await asUser(t, LEADER).query(api.memberProfile.get, { memberId })).not.toBeNull();
  });
});

describe("checking in with an account", () => {
  test("signs a matched member straight in, once, and lets them undo it", async () => {
    const t = await campusSetup();
    const memberId = await member(t, "Ann Lee", ANN);
    const { eventId, token } = await event(t);
    const ann = await account(t, ANN);
    expect((await ann.as.query(api.checkIn.page, { token }))?.viewer).toEqual({
      leader: false,
      member: true,
      eventId: null,
      name: "Ann Lee",
      signedIn: false,
    });
    expect(await ann.as.mutation(api.checkIn.signInMyself, { token })).toEqual({ name: "Ann Lee", alreadySignedIn: false, canUndo: true });
    expect(await ann.as.mutation(api.checkIn.signInMyself, { token })).toEqual({ name: "Ann Lee", alreadySignedIn: true, canUndo: true });
    expect(await ann.as.query(api.memberProfile.get, {})).toMatchObject({ memberId, events: [{ _id: eventId }] });
    expect(await ann.as.mutation(api.checkIn.signMyselfOut, { token })).toBe(true);
    expect(await ann.as.mutation(api.checkIn.signMyselfOut, { token })).toBe(false);
  });

  test("can't undo a sign-in a leader made, and says which account did what", async () => {
    const t = await campusSetup();
    const memberId = await member(t, "Ann Lee", ANN);
    const { eventId, token } = await event(t);
    const ann = await account(t, ANN);
    await cameTo(t, eventId, memberId);
    expect(await ann.as.mutation(api.checkIn.signMyselfOut, { token })).toBe(false);
    const other = await event(t, "Camp");
    await ann.as.mutation(api.checkIn.signInMyself, { token: other.token });
    const audit = await t.run((ctx) => ctx.db.query("attendanceAuditLog").collect());
    expect(audit.filter((row) => row.action === "attendance.signIn").map((row) => row.actorEmail)).toEqual([ANN]);
  });

  test("can't undo it once a merge combines it with a sign-in a leader made", async () => {
    const t = await campusSetup();
    const [own, double] = [await member(t, "Ann Lee", ANN), await member(t, "Anne Lee")];
    const { eventId, token } = await event(t);
    const ann = await account(t, ANN);
    await cameTo(t, (await event(t, "Camp")).eventId, own);
    await ann.as.mutation(api.checkIn.signInMyself, { token });
    await cameTo(t, eventId, double);
    await asUser(t, ADMIN).mutation(api.attendanceMembers.merge, { removeId: double, keep: { memberId: own }, resolutions: { name: "keep" } });
    expect(await ann.as.mutation(api.checkIn.signInMyself, { token })).toEqual({ name: "Ann Lee", alreadySignedIn: true, canUndo: false });
    expect(await ann.as.mutation(api.checkIn.signMyselfOut, { token })).toBe(false);
  });

  test("leaves everyone else to the form, and a closed event alone", async () => {
    const t = await campusSetup();
    await member(t, "Ann Lee", ANN);
    const { token } = await event(t);
    const stranger = await account(t, "stranger@gmail.com");
    expect((await stranger.as.query(api.checkIn.page, { token }))?.viewer).toMatchObject({ member: false });
    await expect(stranger.as.mutation(api.checkIn.signInMyself, { token })).rejects.toThrow(/couldn't match/);
    await expect(t.mutation(api.checkIn.signInMyself, { token })).rejects.toThrow(/couldn't match/);
    const past = await event(t, "Old", Date.now() - 48 * HOUR);
    const ann = await account(t, ANN);
    await expect(ann.as.mutation(api.checkIn.signInMyself, { token: past.token })).rejects.toThrow(/closed/);
    await expect(ann.as.mutation(api.checkIn.signMyselfOut, { token: past.token })).rejects.toThrow(/closed/);
  });
});

describe("which Google accounts can sign in", () => {
  const domain = "sow.org.au";

  test("any verified one", () => {
    expect(googleEmail({ email: "Ann@Gmail.com", email_verified: true }, domain)).toBe(ANN);
    expect(googleEmail({ email: "lee@sow.org.au", email_verified: true }, domain)).toBe("lee@sow.org.au");
  });

  test("none that is unverified, has no email, or is on SOW's old domain", () => {
    expect(() => googleEmail({ email: ANN, email_verified: false }, domain)).toThrow(/verified/);
    expect(() => googleEmail({ email: ANN }, domain)).toThrow(/verified/);
    expect(() => googleEmail({ email_verified: true }, domain)).toThrow(/verified/);
    expect(() => googleEmail({ email: "lee@sowaustralia.com", email_verified: true }, domain)).toThrow(/sow\.org\.au/);
  });
});

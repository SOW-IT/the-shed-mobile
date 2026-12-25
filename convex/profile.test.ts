import { describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import { type T, YEAR, ADMIN, asUser, seeded } from "../test/convexFixture";

const signedIn = (t: T, userId: string, email: string) =>
  t.withIdentity({ email, subject: `${userId}|session`, issuer: "test" });

describe("profile.get", () => {
  test("null while auth attaches, and hides future (pre-provisioned) years", async () => {
    const t = await seeded();
    expect(await t.query(api.profile.get, {})).toBeNull();

    const email = "fran@sow.org.au";
    await t.run(async (ctx) => {
      await ctx.db.insert("staffProfiles", {
        email,
        year: YEAR,
        assignments: [{ role: "Staff", department: "Data and IT" }],
      });
      await ctx.db.insert("staffProfiles", {
        email,
        year: YEAR + 1,
        assignments: [{ role: "Staff", department: "Data and IT" }],
      });
    });
    const profile = (await asUser(t, email).query(api.profile.get, { email }))!;
    expect(profile.serviceHistory.map((h) => h.year)).toEqual([YEAR]);
    expect(profile.isMe).toBe(true);
  });

  test("someone else's profile opens for staff, and is null for everyone else", async () => {
    const t = await seeded();
    const email = "pat@sow.org.au";
    const guest = "gus@gmail.com";
    const formerStaff = "finn@sow.org.au";
    const { patId, noEmailId } = await t.run(async (ctx) => {
      await ctx.db.insert("staffProfiles", {
        email,
        year: YEAR,
        name: "Pat Staff",
        assignments: [{ role: "Staff", department: "Data and IT" }],
      });
      const patId = await ctx.db.insert("users", { email });
      await ctx.db.insert("users", { email: guest, name: "Gus Guest" });
      // Two years back: last year's profile still counts for a while after the year changes.
      await ctx.db.insert("staffProfiles", {
        email: formerStaff,
        year: YEAR - 2,
        name: "Finn Former",
        assignments: [{ role: "Staff", department: "Data and IT" }],
      });
      return { patId, noEmailId: await ctx.db.insert("users", { name: "Apple user" }) };
    });

    const finn = asUser(t, formerStaff);
    const noEmail = t.withIdentity({ subject: `${noEmailId}|s`, issuer: "test" });
    for (const who of [t, asUser(t, guest), finn, noEmail]) {
      for (const asked of [email, "PAT@sow.org.au", "pat@sowaustralia.com", "nobody@sow.org.au", patId, "no-such-id"]) {
        expect(await who.query(api.profile.get, { email: asked })).toBeNull();
      }
    }
    expect((await finn.query(api.profile.get, {}))?.serviceHistory.map((h) => h.year)).toEqual([YEAR - 2]);
    expect(await t.query(api.profile.get, {})).toBeNull();

    const viewed = (await asUser(t, ADMIN).query(api.profile.get, { email }))!;
    expect(viewed).toMatchObject({ name: "Pat Staff", isMe: false, hasSignedIn: true });
    expect(viewed.serviceHistory.map((h) => h.year)).toEqual([YEAR]);
    expect(await asUser(t, ADMIN).query(api.profile.get, { email: patId })).toEqual(viewed);
  });

  test("your own profile opens without a staff role: with no email, by email in any letter case, or by link", async () => {
    const t = await seeded();
    const guest = "gus@gmail.com";
    const gusId = await t.run((ctx) => ctx.db.insert("users", { email: guest, name: "Gus Guest" }));
    const gus = asUser(t, guest);
    for (const args of [{}, { email: guest }, { email: " Gus@Gmail.com " }, { email: gusId }]) {
      expect(await gus.query(api.profile.get, args)).toMatchObject({ email: guest, name: "Gus Guest", isMe: true });
    }
  });

  test("falls back to the directory name when no user row or profile name exists", async () => {
    const t = await seeded();
    const email = "nav@sow.org.au";
    await t.run(async (ctx) => {
      await ctx.db.insert("staffProfiles", {
        email,
        year: YEAR,
        assignments: [{ role: "Staff", department: "Data and IT" }],
      });
      await ctx.db.insert("directoryUsers", { email, name: "Nav from Directory" });
    });
    const profile = (await asUser(t, email).query(api.profile.get, { email }))!;
    expect(profile.name).toBe("Nav from Directory");
  });

  test("your own profile says when Google last synced it; nobody else's does", async () => {
    const t = await seeded();
    const email = "gia@sow.org.au";
    const signInAt = Date.UTC(2026, 9, 1);
    const directoryAt = Date.UTC(2026, 9, 5);
    await t.run(async (ctx) => {
      await ctx.db.insert("users", { email, name: "Gia", emailVerificationTime: signInAt });
    });
    expect((await asUser(t, email).query(api.profile.get, {}))!.googleSyncedAt).toBe(signInAt);

    await t.run(async (ctx) => {
      await ctx.db.insert("directoryUsers", { email, name: "Gia" });
      await ctx.db.insert("syncState", { key: "directory", at: directoryAt, detail: "synced 40 people" });
    });
    expect((await asUser(t, email).query(api.profile.get, {}))!.googleSyncedAt).toBe(directoryAt);
    expect((await asUser(t, ADMIN).query(api.profile.get, { email }))!.googleSyncedAt).toBeNull();

    await t.run(async (ctx) => {
      const state = (await ctx.db.query("syncState").first())!;
      await ctx.db.patch("syncState", state._id, { at: directoryAt + 1, detail: "failed: quota" });
    });
    expect((await asUser(t, email).query(api.profile.get, {}))!.googleSyncedAt).toBe(signInAt);

    await t.run(async (ctx) => {
      const state = (await ctx.db.query("syncState").first())!;
      await ctx.db.patch("syncState", state._id, { lastSuccessAt: directoryAt });
    });
    expect((await asUser(t, email).query(api.profile.get, {}))!.googleSyncedAt).toBe(directoryAt);
    await t.run(async (ctx) => {
      const state = (await ctx.db.query("syncState").first())!;
      await ctx.db.patch("syncState", state._id, { lastSuccessAt: undefined });
    });

    await t.run(async (ctx) => {
      const user = (await ctx.db.query("users").withIndex("email", (q) => q.eq("email", email)).first())!;
      await ctx.db.patch("users", user._id, { emailVerificationTime: undefined });
    });
    expect((await asUser(t, email).query(api.profile.get, {}))!.googleSyncedAt).toBeNull();

    const guest = "gia@icloud.com";
    await t.run(async (ctx) => {
      await ctx.db.insert("users", { email: guest, name: "Gia", emailVerificationTime: signInAt });
    });
    expect((await asUser(t, guest).query(api.profile.get, {}))!.googleSyncedAt).toBeNull();
  });
});

describe("profile.get without an email", () => {
  test("your own Profile loads for an Apple account Apple gave no email", async () => {
    const t = await seeded();
    const { userId, churchId } = await t.run(async (ctx) => {
      const churchId = await ctx.db.insert("churches", { name: "Grace Church", nameKey: "grace church", addedBy: ADMIN });
      return { userId: await ctx.db.insert("users", { name: "Apple user" }), churchId };
    });
    const me = t.withIdentity({ subject: `${userId}|s`, issuer: "test" });
    expect(await me.query(api.profile.get, {})).toMatchObject({
      email: "",
      isMe: true,
      name: "Apple user",
      church: null,
      serviceHistory: [],
    });

    await t.run(async (ctx) => ctx.db.patch("users", userId, { churchId, name: undefined }));
    const picked = (await me.query(api.profile.get, {}))!;
    expect(picked.church?._id).toBe(churchId);
    expect(picked.name).toBeNull();

    await t.run(async (ctx) => ctx.db.delete("users", userId));
    expect(await me.query(api.profile.get, {})).toBeNull();
  });
});

describe("profile.setChurch", () => {
  test("sets and clears the church; requires a signed-in user", async () => {
    const t = await seeded();
    const { userId, churchId } = await t.run(async (ctx) => ({
      userId: await ctx.db.insert("users", { email: "gita@sow.org.au", name: "Gita" }),
      churchId: await ctx.db.insert("churches", { name: "Grace Church", nameKey: "grace church", addedBy: ADMIN }),
    }));
    const me = signedIn(t, userId, "gita@sow.org.au");
    const row = () => t.run((ctx) => ctx.db.get("users", userId));

    await me.mutation(api.profile.setChurch, { churchId });
    expect(await row()).toMatchObject({ churchId });

    await me.mutation(api.profile.setChurch, { churchId: null });
    const cleared = await row();
    expect(cleared !== null && "churchId" in cleared).toBe(false);

    const ghostId = await t.run(async (ctx) => {
      const id = await ctx.db.insert("users", { email: "ghost@sow.org.au" });
      await ctx.db.delete("users", id);
      return id;
    });
    await expect(
      signedIn(t, ghostId, "ghost@sow.org.au").mutation(api.profile.setChurch, { churchId: null })
    ).rejects.toThrow(/sign in/);
  });
});

describe("profile avatars", () => {
  test("an upload URL needs a signed-in user", async () => {
    const t = await seeded();
    await expect(t.mutation(api.profile.generateAvatarUploadUrl, {})).rejects.toThrow(/sign in/i);
  });

  test("generates an upload URL and replaces a previous avatar", async () => {
    const t = await seeded();
    const userId = await t.run((ctx) =>
      ctx.db.insert("users", { email: "ivy@sow.org.au", name: "Ivy" })
    );
    const me = signedIn(t, userId, "ivy@sow.org.au");

    const url = await me.mutation(api.profile.generateAvatarUploadUrl, {});
    expect(typeof url).toBe("string");

    const first = await t.run((ctx) =>
      ctx.storage.store(new Blob(["a"], { type: "image/png" }))
    );
    await me.mutation(api.profile.setAvatar, { storageId: first });
    expect(
      await t.run((ctx) => ctx.db.get("users", userId).then((u) => u?.avatarId))
    ).toBe(first);

    const second = await t.run((ctx) =>
      ctx.storage.store(new Blob(["b"], { type: "image/png" }))
    );
    await me.mutation(api.profile.setAvatar, { storageId: second });
    expect(
      await t.run((ctx) => ctx.db.get("users", userId).then((u) => u?.avatarId))
    ).toBe(second);
    expect(await t.run((ctx) => ctx.storage.getUrl(first))).toBeNull();
  });

  test("takes a photo that was just uploaded", async () => {
    const t = await seeded();
    const store = (type: string) => t.run((ctx) => ctx.storage.store(new Blob(["a"], { type })));
    const [older, document, theirs, mine] = [await store("image/png"), await store("application/pdf"), await store("image/png"), await store("image/png")];
    const userId = await t.run(async (ctx) => {
      await ctx.db.insert("users", { email: "jo@sow.org.au", avatarId: theirs });
      return await ctx.db.insert("users", { email: "ivy@sow.org.au", avatarId: mine });
    });
    const me = signedIn(t, userId, "ivy@sow.org.au");
    for (const storageId of [document, theirs]) {
      await expect(me.mutation(api.profile.setAvatar, { storageId })).rejects.toThrow(/choose it again/);
    }
    vi.useFakeTimers();
    vi.setSystemTime(Date.now() + 11 * 60 * 1000);
    await expect(me.mutation(api.profile.setAvatar, { storageId: older })).rejects.toThrow(/choose it again/);
    // The photo already in use, sent again, stays.
    await me.mutation(api.profile.setAvatar, { storageId: mine });
    vi.useRealTimers();
    expect(await t.run(async (ctx) => (await ctx.db.get("users", userId))?.avatarId)).toBe(mine);
    for (const id of [older, document, theirs, mine]) expect(await t.run((ctx) => ctx.storage.getUrl(id))).not.toBeNull();
  });

  test("keeps a file that two profiles show when one of them changes photo", async () => {
    const t = await seeded();
    const store = () => t.run((ctx) => ctx.storage.store(new Blob(["a"], { type: "image/png" })));
    const [both, next] = [await store(), await store()];
    const userId = await t.run(async (ctx) => {
      await ctx.db.insert("users", { email: "jo@sow.org.au", avatarId: both });
      return await ctx.db.insert("users", { email: "ivy@sow.org.au", avatarId: both });
    });
    await signedIn(t, userId, "ivy@sow.org.au").mutation(api.profile.setAvatar, { storageId: next });
    expect(await t.run((ctx) => ctx.storage.getUrl(both))).not.toBeNull();
  });

  test("replaces an avatar whose old file is already gone", async () => {
    const t = await seeded();
    const gone = await t.run(async (ctx) => {
      const id = await ctx.storage.store(new Blob(["a"], { type: "image/png" }));
      await ctx.storage.delete(id);
      return id;
    });
    const userId = await t.run((ctx) =>
      ctx.db.insert("users", { email: "ivy@sow.org.au", name: "Ivy", avatarId: gone })
    );
    const me = signedIn(t, userId, "ivy@sow.org.au");
    const next = await t.run((ctx) =>
      ctx.storage.store(new Blob(["b"], { type: "image/png" }))
    );
    await me.mutation(api.profile.setAvatar, { storageId: next });
    expect(
      await t.run((ctx) => ctx.db.get("users", userId).then((u) => u?.avatarId))
    ).toBe(next);
  });
});

describe("profile.setDevotionalReminders", () => {
  test("toggles devotional reminders preference", async () => {
    const t = await seeded();
    const userId = await t.run((ctx) =>
      ctx.db.insert("users", { email: "devo@sow.org.au", name: "Devo" })
    );
    const me = signedIn(t, userId, "devo@sow.org.au");
    expect((await me.query(api.profile.get, {}))!.devotionalReminders).toBe(true);
    await me.mutation(api.profile.setDevotionalReminders, { enabled: false });
    expect((await me.query(api.profile.get, {}))!.devotionalReminders).toBe(false);
    await me.mutation(api.profile.setDevotionalReminders, { enabled: true });
    expect((await me.query(api.profile.get, {}))!.devotionalReminders).toBe(true);
  });
});

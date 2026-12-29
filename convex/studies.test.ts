import { describe, expect, test, vi } from "vitest";
import { STUDY_LIMITS, type StudyPart } from "../shared/studies";
import { ADMIN, asUser, campusSetup, HOUR, LEADER, pinClock, STAFF, type T, YEAR } from "../test/convexFixture";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

pinClock();

const WRITER = "writer@sow.org.au";
const TEAM = "Training and Development";

const setup = async () => {
  const t = await campusSetup();
  const admin = asUser(t, ADMIN);
  await admin.mutation(api.admin.upsertDepartment, { year: YEAR, name: TEAM, division: "Ministry" });
  await admin.mutation(api.admin.setStaffProfile, { email: WRITER, year: YEAR, roles: ["Staff"], department: TEAM });
  return { t, writer: asUser(t, WRITER), leader: asUser(t, LEADER) };
};

const vine: StudyPart = {
  id: "p1",
  title: "The vine",
  blocks: [
    { type: "passage", id: "b1", reference: "John 15:1-17" },
    { type: "question", id: "b2", text: "What does it mean to abide?" },
  ],
  files: [],
};

const written = async (t: T, title = "Abide", parts: StudyPart[] = [vine]) => {
  const writer = asUser(t, WRITER);
  const studyId = await writer.mutation(api.studies.create, { title });
  await writer.mutation(api.studies.save, { studyId, title, summary: "", tagIds: [], parts, baseRevision: 1 });
  return studyId;
};

const upload = (t: T, type = "application/pdf") => t.run((ctx) => ctx.storage.store(new Blob(["%PDF"], { type })));
const attached = async (t: T, studyId: Id<"studies">) => {
  const storageId = await upload(t);
  await asUser(t, WRITER).mutation(api.studies.addUpload, { studyId, storageId });
  return storageId;
};
const kept = (t: T, storageId: Id<"_storage">) => t.run(async (ctx) => (await ctx.db.system.get("_storage", storageId)) !== null);
const withFile = (storageId: Id<"_storage">): StudyPart => ({ ...vine, files: [{ storageId, name: "Handout.pdf" }] });

describe("who can do what with studies", () => {
  test("the study team and admins write them; other leaders read only published ones; nobody else sees any", async () => {
    const { t, writer, leader } = await setup();
    const studyId = await written(t);
    expect(await writer.query(api.studies.library, {})).toMatchObject({ canEdit: true, studies: [{ title: "Abide", status: "draft", partCount: 1, questionCount: 1 }] });
    expect(await asUser(t, ADMIN).query(api.studies.library, {})).toMatchObject({ canEdit: true });
    expect(await leader.query(api.studies.library, {})).toEqual({ canEdit: false, tags: [], studies: [] });
    expect(await leader.query(api.studies.get, { studyId })).toBeNull();
    await writer.mutation(api.studies.setStatus, { studyId, status: "published" });
    expect(await leader.query(api.studies.library, {})).toMatchObject({ studies: [{ title: "Abide" }] });
    expect(await leader.query(api.studies.get, { studyId })).toMatchObject({ parts: [vine], canEdit: false, canDelete: false, savedBy: null });
    await t.run((ctx) => ctx.db.insert("staffProfiles", { email: "gone@sow.org.au", year: YEAR, assignments: [] }));
    for (const guest of [t, asUser(t, "guest@gmail.com"), asUser(t, "gone@sow.org.au")]) {
      expect(await guest.query(api.studies.library, {})).toBeNull();
      expect(await guest.query(api.studies.get, { studyId })).toBeNull();
    }
  });

  test("there's a most there can be, so the library always shows them all", async () => {
    const { t, writer } = await setup();
    await t.run(async (ctx) => {
      for (let n = 0; n < STUDY_LIMITS.studies; n++) {
        await ctx.db.insert("studies", { title: `Study ${n}`, summary: "", status: "draft", tagIds: [], partCount: 0, questionCount: 0, revision: 1, updatedBy: WRITER, updatedAt: 0 });
      }
    });
    await expect(writer.mutation(api.studies.create, { title: "One more" })).rejects.toThrow(/at most 500 studies/);
  });

  test("the library is in order of title", async () => {
    const { t, writer } = await setup();
    for (const title of ["Mark", "Acts", "John"]) await written(t, title);
    expect((await writer.query(api.studies.library, {}))?.studies.map((study) => study.title)).toEqual(["Acts", "John", "Mark"]);
  });

  test("every change is refused to a leader outside the team, and to a guest", async () => {
    const { t } = await setup();
    const studyId = await written(t);
    for (const email of [LEADER, STAFF]) {
      const other = asUser(t, email);
      await expect(other.mutation(api.studies.create, { title: "Mine" })).rejects.toThrow(/Only admins and Training and Development/);
      await expect(other.mutation(api.studies.save, { studyId, title: "x", summary: "", tagIds: [], parts: [], baseRevision: 2 })).rejects.toThrow(/Only admins/);
      await expect(other.mutation(api.studies.setStatus, { studyId, status: "published" })).rejects.toThrow(/Only admins/);
      await expect(other.mutation(api.studies.remove, { studyId })).rejects.toThrow(/Only admins/);
      await expect(other.mutation(api.studies.generateUploadUrl, {})).rejects.toThrow(/Only admins/);
      await expect(other.mutation(api.studies.addUpload, { studyId, storageId: await upload(t) })).rejects.toThrow(/Only admins/);
      await expect(other.mutation(api.studies.discardUploads, { files: [] })).rejects.toThrow(/Only admins/);
      await expect(other.mutation(api.studies.saveTag, { name: "x" })).rejects.toThrow(/Only admins/);
    }
    await expect(asUser(t, "guest@gmail.com").mutation(api.studies.create, { title: "Mine" })).rejects.toThrow(/sign in as a leader/);
  });

  test("a study that doesn't exist, or an address that isn't one, opens nothing", async () => {
    const { t, writer } = await setup();
    const studyId = await written(t);
    await writer.mutation(api.studies.remove, { studyId });
    expect(await writer.query(api.studies.get, { studyId })).toBeNull();
    expect(await writer.query(api.studies.get, { studyId: "nope" })).toBeNull();
    await expect(writer.mutation(api.studies.setStatus, { studyId, status: "published" })).rejects.toThrow(/couldn't find/);
  });
});

describe("writing a study", () => {
  test("saving over someone else's save is refused", async () => {
    const { t, writer } = await setup();
    const studyId = await written(t);
    const again = { studyId, title: "Abide", summary: "", tagIds: [], parts: [vine] };
    await expect(writer.mutation(api.studies.save, { ...again, baseRevision: 1 })).rejects.toThrow(/Someone else saved/);
    expect(await writer.mutation(api.studies.save, { ...again, baseRevision: 2 })).toBe(3);
    await expect(writer.mutation(api.studies.save, { ...again, title: " ", baseRevision: 3 })).rejects.toThrow(/title/);
  });

  test("an empty one can't be published, nor a published one emptied", async () => {
    const { t, writer } = await setup();
    const studyId = await written(t, "Empty", []);
    await expect(writer.mutation(api.studies.setStatus, { studyId, status: "published" })).rejects.toThrow(/Add a part/);
    await expect(writer.mutation(api.studies.setStatus, { studyId, status: "retired" })).rejects.toThrow(/still a draft/);
    await writer.mutation(api.studies.save, { studyId, title: "Full", summary: "", tagIds: [], parts: [vine], baseRevision: 2 });
    await writer.mutation(api.studies.setStatus, { studyId, status: "published" });
    await writer.mutation(api.studies.setStatus, { studyId, status: "published" });
    await expect(writer.mutation(api.studies.save, { studyId, title: "Full", summary: "", tagIds: [], parts: [], baseRevision: 3 })).rejects.toThrow(/at least one part/);
    await writer.mutation(api.studies.setStatus, { studyId, status: "retired" });
    await expect(writer.mutation(api.studies.save, { studyId, title: "Full", summary: "", tagIds: [], parts: [], baseRevision: 3 })).rejects.toThrow(/at least one part/);
  });

  test("one that was ever published is retired, not deleted, and leaves the library but still opens", async () => {
    const { t, writer, leader } = await setup();
    const studyId = await written(t);
    expect(await writer.query(api.studies.get, { studyId })).toMatchObject({ canDelete: true });
    await writer.mutation(api.studies.setStatus, { studyId, status: "published" });
    await writer.mutation(api.studies.setStatus, { studyId, status: "retired" });
    await expect(writer.mutation(api.studies.remove, { studyId })).rejects.toThrow(/Retire it instead/);
    expect(await leader.query(api.studies.library, {})).toMatchObject({ studies: [] });
    expect(await leader.query(api.studies.get, { studyId })).toMatchObject({ status: "retired" });
  });
});

describe("a study's PDFs", () => {
  test("open from the study, and go when they're taken off it or it's deleted", async () => {
    const { t, writer } = await setup();
    const studyId = await written(t);
    const [first, second, unsaved] = [await attached(t, studyId), await attached(t, studyId), await attached(t, studyId)];
    const save = (parts: StudyPart[], baseRevision: number) =>
      writer.mutation(api.studies.save, { studyId, title: "Abide", summary: "", tagIds: [], parts, baseRevision });
    await save([withFile(first)], 2);
    expect((await writer.query(api.studies.get, { studyId }))?.fileUrls).toMatchObject([{ storageId: first }]);
    await save([withFile(second)], 3);
    expect([await kept(t, first), await kept(t, second)]).toEqual([false, true]);
    await writer.mutation(api.studies.remove, { studyId });
    expect([await kept(t, second), await kept(t, unsaved)]).toEqual([false, false]);
  });

  test("must be PDFs for a study that's still there, and are deleted when they aren't", async () => {
    const { t, writer } = await setup();
    const [studyId, gone] = [await written(t), await written(t, "Gone")];
    await writer.mutation(api.studies.remove, { studyId: gone });
    const refused = async (storageId: Id<"_storage">, to = studyId) => {
      const added = await writer.mutation(api.studies.addUpload, { studyId: to, storageId });
      expect(await kept(t, storageId)).toBe(false);
      return added;
    };
    const why = (text: RegExp) => ({ attached: false, why: expect.stringMatching(text) as string });
    expect(await refused(await upload(t, "image/png"))).toEqual(why(/Only PDFs/));
    expect(await refused(await upload(t), gone)).toEqual(why(/was deleted/));
    const big = await t.run((ctx) =>
      ctx.storage.store(new Blob([new Uint8Array(STUDY_LIMITS.fileBytes + 1)], { type: "application/pdf" }))
    );
    expect(await refused(big)).toEqual(why(/at most/));
    for (let n = 0; n < STUDY_LIMITS.unsavedFiles; n++) await attached(t, studyId);
    expect(await refused(await upload(t))).toEqual(why(/Save the study/));
  });

  test("are attached once, just after uploading, so a saved one can't be taken by another study", async () => {
    const { t, writer } = await setup();
    const [studyId, other] = [await written(t), await written(t, "Mark")];
    const handout = await attached(t, studyId);
    await writer.mutation(api.studies.save, { studyId, title: "Abide", summary: "", tagIds: [], parts: [withFile(handout)], baseRevision: 2 });
    await expect(writer.mutation(api.studies.addUpload, { studyId: other, storageId: handout })).rejects.toThrow(/didn't upload/);
    const older = await upload(t);
    vi.setSystemTime(Date.now() + 2 * HOUR);
    await expect(writer.mutation(api.studies.addUpload, { studyId, storageId: older })).rejects.toThrow(/didn't upload/);
    expect([await kept(t, handout), await kept(t, older)]).toEqual([true, true]);
  });

  test("can only be ones attached to this study", async () => {
    const { t, writer } = await setup();
    const [studyId, other] = [await written(t), await written(t, "Mark")];
    for (const storageId of [await upload(t), await attached(t, other)]) {
      await expect(
        writer.mutation(api.studies.save, { studyId, title: "Abide", summary: "", tagIds: [], parts: [withFile(storageId)], baseRevision: 2 })
      ).rejects.toThrow(/no longer here/);
    }
  });

  test("attached and never saved are cleared, by the editor or after two days, and nothing else is", async () => {
    const { t, writer } = await setup();
    const studyId = await written(t);
    const [saved, unsaved, forgotten] = [await attached(t, studyId), await attached(t, studyId), await attached(t, studyId)];
    const elsewhere = await upload(t);
    await writer.mutation(api.studies.save, { studyId, title: "Abide", summary: "", tagIds: [], parts: [withFile(saved)], baseRevision: 2 });
    await writer.mutation(api.studies.discardUploads, { files: [saved, unsaved, elsewhere] });
    const left = async () => [await kept(t, saved), await kept(t, unsaved), await kept(t, elsewhere), await kept(t, forgotten)];
    await t.mutation(internal.studies.clearOldUploads, {});
    expect(await left()).toEqual([true, false, true, true]);
    vi.setSystemTime(Date.now() + 49 * HOUR);
    await t.mutation(internal.studies.clearOldUploads, {});
    expect(await left()).toEqual([true, false, true, false]);
  });

  test("forgotten ones are all cleared, however many there are", async () => {
    vi.useFakeTimers();
    const { t } = await setup();
    const ids = [await written(t), await written(t, "Mark"), await written(t, "Luke")];
    for (let n = 0; n < 120; n++) await attached(t, ids[n % 3]);
    vi.setSystemTime(Date.now() + 49 * HOUR);
    await t.mutation(internal.studies.clearOldUploads, {});
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await t.run((ctx) => ctx.db.query("studyFiles").collect())).toEqual([]);
  });

  test("give an address to upload to", async () => {
    const { writer } = await setup();
    expect(await writer.mutation(api.studies.generateUploadUrl, {})).toContain("http");
  });
});

describe("tags", () => {
  test("are one list, whatever the capitals, and leave every study when they're removed", async () => {
    const { t, writer } = await setup();
    const studyId = await written(t);
    const tagId = await writer.mutation(api.studies.saveTag, { name: "Apologetics" });
    expect(await writer.mutation(api.studies.saveTag, { name: " apologetics " })).toBe(tagId);
    const other = await writer.mutation(api.studies.saveTag, { name: "Gospel" });
    await expect(writer.mutation(api.studies.saveTag, { tagId: other, name: "APOLOGETICS" })).rejects.toThrow(/already a tag/);
    expect(await writer.mutation(api.studies.saveTag, { tagId, name: "Defending the faith" })).toBe(tagId);
    await writer.mutation(api.studies.save, { studyId, title: "Abide", summary: "", tagIds: [tagId, tagId, other], parts: [vine], baseRevision: 2 });
    expect((await writer.query(api.studies.get, { studyId }))?.tags.map((tag) => tag.name)).toEqual(["Defending the faith", "Gospel"]);
    expect((await writer.query(api.studies.library, {}))?.studies[0].tags).toHaveLength(2);
    await writer.mutation(api.studies.removeTag, { tagId });
    await writer.mutation(api.studies.removeTag, { tagId });
    expect(await writer.query(api.studies.get, { studyId })).toMatchObject({ tagIds: [other] });
    await expect(writer.mutation(api.studies.saveTag, { tagId, name: "Back" })).rejects.toThrow(/isn't in the list/);
    await expect(writer.mutation(api.studies.saveTag, { name: "" })).rejects.toThrow(/name for the tag/);
  });

  test("have a limit, in the list and on one study", async () => {
    const { t, writer } = await setup();
    const studyId = await written(t);
    const tagIds = await t.run(async (ctx) => {
      const ids: Id<"studyTags">[] = [];
      for (let n = 0; n < 60; n++) ids.push(await ctx.db.insert("studyTags", { name: `Tag ${n}`, nameKey: `tag ${n}` }));
      return ids;
    });
    await expect(writer.mutation(api.studies.saveTag, { name: "One more" })).rejects.toThrow(/at most 60 tags/);
    await expect(
      writer.mutation(api.studies.save, { studyId, title: "Abide", summary: "", tagIds: tagIds.slice(0, 9), parts: [vine], baseRevision: 2 })
    ).rejects.toThrow(/at most 8 tags/);
  });
});

import { ConvexError, v } from "convex/values";
import {
  canEditStudies,
  cleanStudyParts,
  cleanStudySummary,
  cleanStudyTag,
  cleanStudyTitle,
  STUDY_LIMITS,
  StudyError,
  type StudyPart,
  studyShape,
  whyNotPublish,
  whyNotSave,
} from "../shared/studies";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, mutation, type MutationCtx, query } from "./_generated/server";
import { type CallerContext, type Ctx, displayName, isAdminProfile } from "./model";
import { optionalLeader } from "./staffMembers";
import { studyPartValidator, studyStatusValidator } from "./studyData";
import { teamsFor } from "./teamJobs";

const SAVED_FILES_MAX = STUDY_LIMITS.parts * STUDY_LIMITS.files;
const PDF = "application/pdf";
const HOUR_MS = 60 * 60 * 1000;
const CLEAR_BATCH = 100;
const KEEP_UPLOADS_MS = 48 * HOUR_MS;

const tagValidator = v.object({ _id: v.id("studyTags"), name: v.string() });

const isEditor = async (ctx: Ctx, caller: CallerContext) =>
  canEditStudies(caller.profile, await isAdminProfile(ctx, caller.profile), (await teamsFor(ctx, caller.year)).studies);

const requireEditor = async (ctx: MutationCtx): Promise<CallerContext> => {
  const caller = await optionalLeader(ctx);
  if (!caller) throw new ConvexError("Please sign in as a leader to do this.");
  if (!(await isEditor(ctx, caller))) {
    throw new ConvexError(`Only admins and ${(await teamsFor(ctx, caller.year)).studies} can write studies.`);
  }
  return caller;
};

const checked = <T>(clean: () => T): T => {
  try {
    return clean();
  } catch (error) {
    throw error instanceof StudyError ? new ConvexError(error.message) : error;
  }
};

const allTags = (ctx: Ctx) => ctx.db.query("studyTags").withIndex("by_nameKey").take(STUDY_LIMITS.tags);

const contentOf = (ctx: Ctx, studyId: Id<"studies">) =>
  ctx.db
    .query("studyContents")
    .withIndex("by_studyId", (q) => q.eq("studyId", studyId))
    .unique();

const requireStudy = async (ctx: MutationCtx, studyId: Id<"studies">) => {
  const [study, content] = [await ctx.db.get("studies", studyId), await contentOf(ctx, studyId)];
  if (!study || !content) throw new ConvexError("We couldn't find that study. It may have been deleted.");
  return { study, content };
};

const filesIn = (parts: readonly StudyPart[]) => parts.flatMap((part) => part.files.map((file) => file.storageId));

const studyFileOf = (ctx: Ctx, storageId: Id<"_storage">) =>
  ctx.db
    .query("studyFiles")
    .withIndex("by_storageId", (q) => q.eq("storageId", storageId))
    .unique();

const filesOfStudy = (ctx: Ctx, studyId: Id<"studies">, saved: boolean, most: number) =>
  ctx.db
    .query("studyFiles")
    .withIndex("by_studyId_and_saved", (q) => q.eq("studyId", studyId).eq("saved", saved))
    .take(most);

const dropFile = async (ctx: MutationCtx, file: Doc<"studyFiles">) => {
  await ctx.storage.delete(file.storageId);
  await ctx.db.delete("studyFiles", file._id);
};

const keepOnly = async (ctx: MutationCtx, studyId: Id<"studies">, wanted: ReadonlySet<Id<"_storage">>) => {
  for (const storageId of wanted) {
    const file = await studyFileOf(ctx, storageId);
    if (file?.studyId !== studyId) throw new ConvexError("One of the PDFs is no longer here. Remove it and attach it again.");
    if (!file.saved) await ctx.db.patch("studyFiles", file._id, { saved: true });
  }
  for (const file of await filesOfStudy(ctx, studyId, true, 2 * SAVED_FILES_MAX)) {
    if (!wanted.has(file.storageId)) await dropFile(ctx, file);
  }
};

export const library = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      canEdit: v.boolean(),
      tags: v.array(tagValidator),
      studies: v.array(
        v.object({
          _id: v.id("studies"),
          title: v.string(),
          summary: v.string(),
          status: studyStatusValidator,
          tagIds: v.array(v.id("studyTags")),
          tags: v.array(tagValidator),
          partCount: v.number(),
          questionCount: v.number(),
          updatedAt: v.number(),
        })
      ),
    })
  ),
  handler: async (ctx) => {
    const caller = await optionalLeader(ctx);
    if (!caller) return null;
    const canEdit = await isEditor(ctx, caller);
    const tags = (await allTags(ctx)).map(({ _id, name }) => ({ _id, name }));
    const rows = canEdit
      ? await ctx.db.query("studies").order("desc").take(STUDY_LIMITS.studies)
      : await ctx.db
          .query("studies")
          .withIndex("by_status", (q) => q.eq("status", "published"))
          .take(STUDY_LIMITS.studies);
    const studies = rows
      .map((study) => ({
        _id: study._id,
        title: study.title,
        summary: study.summary,
        status: study.status,
        tagIds: study.tagIds,
        tags: tags.filter((tag) => study.tagIds.includes(tag._id)),
        partCount: study.partCount,
        questionCount: study.questionCount,
        updatedAt: study.updatedAt,
      }))
      .sort((a, b) => a.title.localeCompare(b.title));
    return { canEdit, tags, studies };
  },
});

export const get = query({
  args: { studyId: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      _id: v.id("studies"),
      title: v.string(),
      summary: v.string(),
      status: studyStatusValidator,
      tagIds: v.array(v.id("studyTags")),
      tags: v.array(tagValidator),
      parts: v.array(studyPartValidator),
      fileUrls: v.array(v.object({ storageId: v.id("_storage"), url: v.union(v.string(), v.null()) })),
      revision: v.number(),
      canEdit: v.boolean(),
      tagChoices: v.array(tagValidator),
      canDelete: v.boolean(),
      savedAt: v.number(),
      savedBy: v.union(v.string(), v.null()),
    })
  ),
  handler: async (ctx, { studyId }) => {
    const caller = await optionalLeader(ctx);
    const id = ctx.db.normalizeId("studies", studyId);
    if (!caller || !id) return null;
    const [study, content] = [await ctx.db.get("studies", id), await contentOf(ctx, id)];
    if (!study || !content) return null;
    const canEdit = await isEditor(ctx, caller);
    if (study.status === "draft" && !canEdit) return null;
    const tags = (await allTags(ctx)).map(({ _id, name }) => ({ _id, name }));
    return {
      _id: study._id,
      title: study.title,
      summary: study.summary,
      status: study.status,
      tagIds: study.tagIds,
      tags: tags.filter((tag) => study.tagIds.includes(tag._id)),
      tagChoices: canEdit ? tags : [],
      parts: content.parts,
      fileUrls: await Promise.all(
        filesIn(content.parts).map(async (storageId) => ({ storageId, url: await ctx.storage.getUrl(storageId) }))
      ),
      revision: study.revision,
      canEdit,
      canDelete: canEdit && study.publishedAt === undefined,
      savedAt: study.updatedAt,
      savedBy: canEdit ? await displayName(ctx, study.updatedBy, caller.year) : null,
    };
  },
});

export const create = mutation({
  args: { title: v.string() },
  returns: v.id("studies"),
  handler: async (ctx, args) => {
    const { email } = await requireEditor(ctx);
    const title = checked(() => cleanStudyTitle(args.title));
    if ((await ctx.db.query("studies").take(STUDY_LIMITS.studies)).length === STUDY_LIMITS.studies) {
      throw new ConvexError(`There can be at most ${STUDY_LIMITS.studies} studies. Delete a draft you don't need first.`);
    }
    const studyId = await ctx.db.insert("studies", {
      title,
      summary: "",
      status: "draft",
      tagIds: [],
      ...studyShape([]),
      revision: 1,
      updatedBy: email,
      updatedAt: Date.now(),
    });
    await ctx.db.insert("studyContents", { studyId, parts: [] });
    return studyId;
  },
});

export const save = mutation({
  args: {
    studyId: v.id("studies"),
    title: v.string(),
    summary: v.string(),
    tagIds: v.array(v.id("studyTags")),
    parts: v.array(studyPartValidator),
    baseRevision: v.number(),
  },
  returns: v.number(),
  handler: async (ctx, args) => {
    const { email } = await requireEditor(ctx);
    const { study, content } = await requireStudy(ctx, args.studyId);
    if (study.revision !== args.baseRevision) {
      throw new ConvexError(
        "Someone else saved this study while you were editing. Save again to replace their changes, or close the editor to keep them."
      );
    }
    const { title, summary, parts } = checked(() => ({
      title: cleanStudyTitle(args.title),
      summary: cleanStudySummary(args.summary),
      parts: cleanStudyParts(args.parts),
    }));
    const problem = study.status === "draft" ? null : whyNotSave(parts);
    if (problem) throw new ConvexError(problem);
    const known = new Set((await allTags(ctx)).map((tag) => tag._id));
    const tagIds = [...new Set(args.tagIds)].filter((tagId) => known.has(tagId));
    if (tagIds.length > STUDY_LIMITS.tagsOnOne) {
      throw new ConvexError(`A study can have at most ${STUDY_LIMITS.tagsOnOne} tags.`);
    }
    await keepOnly(ctx, study._id, new Set(filesIn(parts)));
    await ctx.db.patch("studyContents", content._id, { parts });
    const revision = study.revision + 1;
    await ctx.db.patch("studies", study._id, {
      title,
      summary,
      tagIds,
      ...studyShape(parts),
      revision,
      updatedBy: email,
      updatedAt: Date.now(),
    });
    return revision;
  },
});

export const setStatus = mutation({
  args: { studyId: v.id("studies"), status: v.union(v.literal("published"), v.literal("retired")) },
  returns: v.null(),
  handler: async (ctx, { studyId, status }) => {
    const { email } = await requireEditor(ctx);
    const { study, content } = await requireStudy(ctx, studyId);
    if (study.status === status) return null;
    if (status === "retired" && study.status === "draft") {
      throw new ConvexError("This study is still a draft. Delete it instead.");
    }
    const problem = status === "published" ? whyNotPublish(content.parts) : null;
    if (problem) throw new ConvexError(problem);
    const now = Date.now();
    await ctx.db.patch("studies", studyId, {
      status,
      publishedAt: study.publishedAt ?? now,
      updatedBy: email,
      updatedAt: now,
    });
    return null;
  },
});

export const remove = mutation({
  args: { studyId: v.id("studies") },
  returns: v.null(),
  handler: async (ctx, { studyId }) => {
    await requireEditor(ctx);
    const { study, content } = await requireStudy(ctx, studyId);
    if (study.publishedAt !== undefined) {
      throw new ConvexError("This study has been published, so groups may be using it. Retire it instead.");
    }
    for (const file of [
      ...(await filesOfStudy(ctx, studyId, true, SAVED_FILES_MAX)),
      ...(await filesOfStudy(ctx, studyId, false, STUDY_LIMITS.unsavedFiles)),
    ]) {
      await dropFile(ctx, file);
    }
    await ctx.db.delete("studyContents", content._id);
    await ctx.db.delete("studies", studyId);
    return null;
  },
});

export const generateUploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    await requireEditor(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

const whyNotAttach = async (ctx: MutationCtx, studyId: Id<"studies">, file: { contentType?: string; size: number }): Promise<string | null> => {
  if (!(await ctx.db.get("studies", studyId))) return "This study was deleted, so the PDF wasn't attached.";
  if (file.contentType !== PDF) return "Only PDFs can be attached. Export slides to PDF first.";
  if (file.size > STUDY_LIMITS.fileBytes) return `A PDF can be at most ${STUDY_LIMITS.fileBytes / (1024 * 1024)} MB.`;
  const waiting = await filesOfStudy(ctx, studyId, false, STUDY_LIMITS.unsavedFiles);
  return waiting.length === STUDY_LIMITS.unsavedFiles ? "Save the study before you attach more PDFs." : null;
};

export const addUpload = mutation({
  args: { studyId: v.id("studies"), storageId: v.id("_storage") },
  returns: v.union(
    v.object({ attached: v.literal(true), url: v.union(v.string(), v.null()) }),
    v.object({ attached: v.literal(false), why: v.string() })
  ),
  handler: async (ctx, { studyId, storageId }) => {
    await requireEditor(ctx);
    const file = await ctx.db.system.get("_storage", storageId);
    if (!file || Date.now() - file._creationTime > HOUR_MS || (await studyFileOf(ctx, storageId))) {
      throw new ConvexError("The PDF didn't upload. Try again.");
    }
    const why = await whyNotAttach(ctx, studyId, file);
    if (why) {
      await ctx.storage.delete(storageId);
      return { attached: false as const, why };
    }
    await ctx.db.insert("studyFiles", { studyId, storageId, saved: false });
    return { attached: true as const, url: await ctx.storage.getUrl(storageId) };
  },
});

export const discardUploads = mutation({
  args: { files: v.array(v.id("_storage")) },
  returns: v.null(),
  handler: async (ctx, { files }) => {
    await requireEditor(ctx);
    for (const storageId of files) {
      const file = await studyFileOf(ctx, storageId);
      if (file && !file.saved) await dropFile(ctx, file);
    }
    return null;
  },
});

export const clearOldUploads = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const old = await ctx.db
      .query("studyFiles")
      .withIndex("by_saved", (q) => q.eq("saved", false).lt("_creationTime", Date.now() - KEEP_UPLOADS_MS))
      .take(CLEAR_BATCH);
    for (const file of old) await dropFile(ctx, file);
    if (old.length === CLEAR_BATCH) await ctx.scheduler.runAfter(0, internal.studies.clearOldUploads, {});
    return null;
  },
});

export const saveTag = mutation({
  args: { tagId: v.optional(v.id("studyTags")), name: v.string() },
  returns: v.id("studyTags"),
  handler: async (ctx, { tagId, name: raw }) => {
    await requireEditor(ctx);
    const name = checked(() => cleanStudyTag(raw));
    const nameKey = name.toLowerCase();
    const tags = await allTags(ctx);
    const same = tags.find((tag) => tag.nameKey === nameKey);
    if (same && same._id !== tagId) {
      if (tagId === undefined) return same._id;
      throw new ConvexError(`There's already a tag called ${same.name}.`);
    }
    if (tagId !== undefined) {
      if (!(await ctx.db.get("studyTags", tagId))) throw new ConvexError("That tag isn't in the list any more.");
      await ctx.db.patch("studyTags", tagId, { name, nameKey });
      return tagId;
    }
    if (tags.length >= STUDY_LIMITS.tags) throw new ConvexError(`There can be at most ${STUDY_LIMITS.tags} tags.`);
    return await ctx.db.insert("studyTags", { name, nameKey });
  },
});

export const removeTag = mutation({
  args: { tagId: v.id("studyTags") },
  returns: v.null(),
  handler: async (ctx, { tagId }) => {
    await requireEditor(ctx);
    if (!(await ctx.db.get("studyTags", tagId))) return null;
    for (const study of await ctx.db.query("studies").take(STUDY_LIMITS.studies)) {
      if (study.tagIds.includes(tagId)) {
        await ctx.db.patch("studies", study._id, { tagIds: study.tagIds.filter((id) => id !== tagId) });
      }
    }
    await ctx.db.delete("studyTags", tagId);
    return null;
  },
});

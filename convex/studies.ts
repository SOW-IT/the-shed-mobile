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
} from "../shared/studies";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, type MutationCtx, query } from "./_generated/server";
import { type CallerContext, type Ctx, displayName, isAdminProfile } from "./model";
import { optionalLeader } from "./staffMembers";
import { studyFileValidator, studyPartValidator, studyStatusValidator } from "./studyData";
import { teamsFor } from "./teamJobs";

const LIBRARY_MAX = 500;
const PDF = "application/pdf";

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

const checkNewFiles = async (ctx: MutationCtx, study: Doc<"studies">, files: readonly Id<"_storage">[]) => {
  for (const storageId of files) {
    const file = await ctx.db.system.get("_storage", storageId);
    if (!file || file._creationTime < study._creationTime) {
      throw new ConvexError("A PDF didn't upload. Remove it and attach it again.");
    }
    if (file.contentType !== PDF) throw new ConvexError("Only PDFs can be attached. Export slides to PDF first.");
    if (file.size > STUDY_LIMITS.fileBytes) {
      throw new ConvexError(`A PDF can be at most ${STUDY_LIMITS.fileBytes / (1024 * 1024)} MB.`);
    }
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
      ? await ctx.db.query("studies").order("desc").take(LIBRARY_MAX)
      : await ctx.db
          .query("studies")
          .withIndex("by_status", (q) => q.eq("status", "published"))
          .take(LIBRARY_MAX);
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
    const tags = (await allTags(ctx)).filter((tag) => study.tagIds.includes(tag._id));
    return {
      _id: study._id,
      title: study.title,
      summary: study.summary,
      status: study.status,
      tagIds: study.tagIds,
      tags: tags.map(({ _id, name }) => ({ _id, name })),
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
    const studyId = await ctx.db.insert("studies", {
      title,
      summary: "",
      status: "draft",
      tagIds: [],
      ...studyShape([]),
      revision: 1,
      createdBy: email,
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
        "Someone else saved this study while you were editing. Close the editor and open it again to see their changes."
      );
    }
    const { title, summary, parts } = checked(() => ({
      title: cleanStudyTitle(args.title),
      summary: cleanStudySummary(args.summary),
      parts: cleanStudyParts(args.parts),
    }));
    const problem = study.status === "published" ? whyNotPublish(parts) : null;
    if (problem) throw new ConvexError(problem);
    const known = new Set((await allTags(ctx)).map((tag) => tag._id));
    const tagIds = [...new Set(args.tagIds)].filter((tagId) => known.has(tagId));
    if (tagIds.length > STUDY_LIMITS.tagsOnOne) {
      throw new ConvexError(`A study can have at most ${STUDY_LIMITS.tagsOnOne} tags.`);
    }
    const [before, after] = [new Set(filesIn(content.parts)), new Set(filesIn(parts))];
    await checkNewFiles(ctx, study, [...after].filter((file) => !before.has(file)));
    for (const file of before) if (!after.has(file)) await ctx.storage.delete(file);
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
    for (const file of new Set(filesIn(content.parts))) await ctx.storage.delete(file);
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

export const discardUploads = mutation({
  args: { studyId: v.id("studies"), files: v.array(studyFileValidator) },
  returns: v.null(),
  handler: async (ctx, { studyId, files }) => {
    await requireEditor(ctx);
    const { study, content } = await requireStudy(ctx, studyId);
    const saved = new Set(filesIn(content.parts));
    const unused = [...new Set(files.map((file) => file.storageId))].filter((file) => !saved.has(file));
    for (const storageId of unused) {
      const file = await ctx.db.system.get("_storage", storageId);
      if (file && file.contentType === PDF && file._creationTime >= study._creationTime) await ctx.storage.delete(storageId);
    }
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
    for (const study of await ctx.db.query("studies").take(LIBRARY_MAX)) {
      if (study.tagIds.includes(tagId)) {
        await ctx.db.patch("studies", study._id, { tagIds: study.tagIds.filter((id) => id !== tagId) });
      }
    }
    await ctx.db.delete("studyTags", tagId);
    return null;
  },
});

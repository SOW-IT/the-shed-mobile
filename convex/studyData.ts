import { v } from "convex/values";

export const studyBlockValidator = v.union(
  v.object({ type: v.literal("heading"), id: v.string(), text: v.string() }),
  v.object({ type: v.literal("text"), id: v.string(), text: v.string() }),
  v.object({ type: v.literal("passage"), id: v.string(), reference: v.string() }),
  v.object({ type: v.literal("question"), id: v.string(), text: v.string() })
);

export const studyFileValidator = v.object({ storageId: v.id("_storage"), name: v.string() });

export const studyPartValidator = v.object({
  id: v.string(),
  title: v.string(),
  blocks: v.array(studyBlockValidator),
  files: v.array(studyFileValidator),
});

export const studyStatusValidator = v.union(v.literal("draft"), v.literal("published"), v.literal("retired"));

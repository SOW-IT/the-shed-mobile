import { Id } from "./_generated/dataModel";
import { MutationCtx } from "./_generated/server";

/** Deletes a photo its owner no longer wants, unless another profile shows it too. */
export const dropPhoto = async (ctx: MutationCtx, storageId: Id<"_storage">) => {
  const usedBy = await ctx.db
    .query("users")
    .withIndex("by_avatarId", (q) => q.eq("avatarId", storageId))
    .take(2);
  if (usedBy.length < 2 && (await ctx.db.system.get("_storage", storageId))) await ctx.storage.delete(storageId);
};

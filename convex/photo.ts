import { Doc, Id } from "./_generated/dataModel";
import { MutationCtx, QueryCtx } from "./_generated/server";

export const AVATAR_SMALL_ENOUGH_BYTES = 64 * 1024;

type PhotoCtx = Pick<QueryCtx, "db" | "storage">;

export async function photoUrl(
  ctx: PhotoCtx,
  user: Doc<"users"> | null | undefined,
  directoryUser: Doc<"directoryUsers"> | null | undefined
): Promise<string | null> {
  for (const storageId of [user?.avatarId, directoryUser?.photoId]) {
    if (!storageId) continue;
    const url = await ctx.storage.getUrl(storageId);
    if (url) return url;
  }
  return user?.image ?? null;
}

export async function photoFor(
  ctx: PhotoCtx,
  user: Doc<"users"> | null | undefined,
  email: string | null | undefined
): Promise<string | null> {
  const directoryUser = email
    ? await ctx.db
        .query("directoryUsers")
        .withIndex("by_email", (q) => q.eq("email", email.toLowerCase()))
        .first()
    : null;
  return photoUrl(ctx, user, directoryUser);
}

/** Deletes a photo its owner no longer wants, unless another profile shows it too. */
export const dropPhoto = async (ctx: MutationCtx, storageId: Id<"_storage">) => {
  const usedBy = await ctx.db
    .query("users")
    .withIndex("by_avatarId", (q) => q.eq("avatarId", storageId))
    .take(2);
  if (usedBy.length < 2 && (await ctx.db.system.get("_storage", storageId))) await ctx.storage.delete(storageId);
};

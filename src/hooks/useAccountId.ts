import { useAuthToken } from "@convex-dev/auth/react";
import type { Id } from "@convex/_generated/dataModel";

export const accountIdOf = (token: string | null): Id<"users"> | null => {
  const body = token?.split(".")[1]?.replace(/-/g, "+").replace(/_/g, "/");
  if (!body) return null;
  try {
    const { sub } = JSON.parse(atob(body.padEnd(Math.ceil(body.length / 4) * 4, "="))) as { sub?: string };
    return (sub?.split("|")[0] || null) as Id<"users"> | null;
  } catch {
    return null;
  }
};

export const useAccountId = (): Id<"users"> | null => accountIdOf(useAuthToken());

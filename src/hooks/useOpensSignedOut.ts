import { useAuthToken } from "@convex-dev/auth/react";
import { useConvexAuth } from "convex/react";
import { useGlobalSearchParams, usePathname } from "expo-router";
import { useState } from "react";
import { opensSignedOut } from "@/lib/openingScreen";

/** Whether the app has just opened with nobody signed in, and is on its way to Games (openingScreen.ts). */
export const useOpensSignedOut = (): boolean => {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const hasToken = useAuthToken() !== null;
  const pathname = usePathname();
  const params = useGlobalSearchParams();
  const [wasSignedIn, setWasSignedIn] = useState(false);
  if (isAuthenticated && !wasSignedIn) setWasSignedIn(true);
  return opensSignedOut({ isLoading, isAuthenticated, hasToken }, pathname, params, wasSignedIn);
};
